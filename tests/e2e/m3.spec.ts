import { test, expect, type APIRequestContext } from "@playwright/test";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import * as XLSX from "xlsx";
import { compareInspection, PROMPT_VERSION } from "../../src/lib/comparison";
import { itemEvidence } from "../../src/lib/assessment-contract";
import { evidenceHash } from "../../src/lib/server/assessment";
import type { Inspection } from "../../src/lib/domain";
import recorded from "../fixtures/gemini-m3-live.json" with { type: "json" };

const headers = { Origin: "http://127.0.0.1:3100" };
const current = async (request: APIRequestContext): Promise<Inspection> =>
  (await (await request.get("/api/inspection")).json()).inspection;
const version = (record: Inspection) => ({
  inspectionId: record.id,
  expectedRevision: record.revision,
});

test.beforeEach(async ({ request }) => {
  await mkdir(path.resolve("tmp/e2e-data"), { recursive: true });
  await rm(path.resolve("tmp/e2e-data/inspection.json"), { force: true });
  expect(
    (
      await request.post("/api/import", {
        headers,
        multipart: { source: "organizer_sample", expectedRevision: "none" },
      })
    ).status(),
  ).toBe(201);
  let inspection = await current(request);
  const workbook = XLSX.read(await readFile("public/samples/project-2-inspection.xlsx"), {
    type: "buffer",
  });
  for (const row of XLSX.utils
    .sheet_to_json<unknown[]>(workbook.Sheets["Move-out"], { header: 1, defval: null })
    .slice(1)) {
    const response = await request.post("/api/observations", {
      headers,
      data: {
        ...version(inspection),
        itemId: row[0],
        rating: row[3],
        note: row[4] ?? "",
        state: row[3] === null ? "not_checked" : "inspected",
      },
    });
    expect(response.status()).toBe(200);
    inspection = (await response.json()).inspection;
  }
  const photos = await request.post("/api/photos/sample", { headers, data: version(inspection) });
  expect(photos.status()).toBe(200);
  inspection = (await photos.json()).inspection;
  // Recorded real outputs are cached test fixtures only. The test server has an empty API key.
  // Verify exact evidence/prompt/model identity before installing them in isolated storage.
  for (const suggestion of recorded.suggestions) {
    const row = compareInspection(inspection).find((row) => row.item.id === suggestion.itemId)!;
    expect(suggestion.promptVersion).toBe(PROMPT_VERSION);
    expect(suggestion.evidenceHash).toBe(
      evidenceHash(itemEvidence(inspection, row), suggestion.model),
    );
  }
  inspection.suggestions = recorded.suggestions as Inspection["suggestions"];
  await writeFile(
    path.resolve("tmp/e2e-data/inspection.json"),
    JSON.stringify(inspection, null, 2),
  );
});

test("shows all numeric outcomes, note conflicts, improvements, missing data and paired evidence", async ({
  page,
  request,
}) => {
  await page.goto("/?view=comparison");
  await expect(page.locator(".comparison-stat > strong")).toHaveText(["18", "5", "1", "2", "0"]);
  await expect(page.locator(".comparison-item")).toHaveCount(26);
  await page.getByLabel("Comparison room").selectOption("Bathroom");
  await expect(page.locator(".comparison-item")).toHaveCount(5);
  await page.getByLabel("Review status").selectOption("conflicts");
  await expect(page.locator(".comparison-item")).toHaveCount(1);
  await expect(page.locator(".evidence-conflict")).toContainText("Unchanged rating");
  await expect(page.locator(".condition-value>strong")).toHaveText(["4/5", "4/5"]);
  await expect(page.getByRole("region", { name: "Gemini assessment" })).toContainText("Uncertain");
  await page.getByLabel("Comparison room").selectOption("all");
  await page.getByLabel("Review status").selectOption("all");
  await page.getByLabel("Condition change").selectOption("improved");
  await expect(page.locator(".comparison-item")).toHaveCount(1);
  await expect(page.locator(".comparison-detail-heading h2")).toHaveText("Dishwasher");
  await expect(page.locator(".classification-gate")).toContainText("not applicable");
  await expect(page.getByRole("region", { name: "Human review" })).toHaveCount(0);
  await expect(page.locator(".comparison-photos .photo-card")).toHaveCount(2);
  await page.getByLabel("Condition change").selectOption("cannot_compare");
  await expect(page.locator(".comparison-item")).toHaveCount(2);
  await page.locator('[data-item-id="22"]').click();
  await expect(page.locator(".missing-evidence")).toContainText("move-in rating is missing");
  await page.locator('[data-item-id="26"]').click();
  await expect(page.locator(".condition-note").last()).toHaveText("Covered in snow, not checked");
  await expect(page.locator(".missing-evidence")).toContainText("explicitly not checked");
  const before = await current(request);
  expect(
    (
      await request.delete("/api/observations", {
        headers,
        data: { ...version(before), itemId: 25 },
      })
    ).status(),
  ).toBe(200);
  await page.reload();
  await expect(page.locator(".comparison-stat > strong")).toHaveText(["17", "5", "1", "2", "1"]);
  expect((await current(request)).baseline).toEqual(before.baseline);
});

test("accepts then corrects a genuine recorded suggestion and restores the independent human label", async ({
  page,
  request,
}) => {
  await page.goto("/?view=comparison");
  await page.getByRole("button", { name: "Accept suggestion", exact: true }).click();
  await expect(page.locator(".saved-human-decision")).toContainText("Normal wear");
  await page.getByRole("button", { name: "Edit decision", exact: true }).click();
  await page.getByLabel("Final condition category").selectOption("damage");
  await page.getByRole("button", { name: "Save correction", exact: true }).click();
  await expect(page.getByRole("region", { name: "Human review" }).getByRole("alert")).toContainText(
    "Explain",
  );
  await page
    .getByLabel("Decision explanation")
    .fill("Workflow test correction only; this is not a substantive inspection decision.");
  await page.getByRole("button", { name: "Save correction", exact: true }).click();
  await expect(page.locator(".review-state-badge")).toHaveText("Human corrected");
  await page.reload();
  await expect(page.locator(".saved-human-decision")).toContainText("Damage");
  await expect(page.locator(".assessment-result>strong")).toHaveText("Normal wear");
  const stored = await current(request),
    decision = stored.decisions.find((d) => d.itemId === 2)!;
  expect(decision.originalSuggestion).toEqual(stored.suggestions.find((s) => s.itemId === 2));
  const cache = page.waitForResponse((response) => response.url().endsWith("/api/assessments"));
  await page.getByRole("button", { name: "Reuse saved assessment" }).click();
  const result = await (await cache).json();
  expect(result.apiCalled).toBe(false);
  expect(result.cachedItemIds).toEqual([2]);
  await expect(page.locator(".ai-source-badge")).toHaveText("Cached · no new API call");
  await expect(page.locator(".saved-human-decision")).toContainText("Damage");
  for (const width of [1440, 768, 390, 320]) {
    await page.setViewportSize({ width, height: width < 540 ? 844 : 1000 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
    await page.screenshot({
      path: `tmp/screenshots/m3-review-${width}.png`,
      fullPage: true,
      caret: "initial",
    });
  }
});

test("records follow-up for uncertainty and requires a reason for a manual conflict decision", async ({
  page,
  request,
}) => {
  await page.goto("/?view=comparison");
  await page.getByLabel("Review status").selectOption("conflicts");
  await page.getByLabel("Final condition category").selectOption("follow_up");
  await page.getByRole("button", { name: "Record follow-up" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText("Explain");
  await page
    .getByLabel("Decision explanation")
    .fill("Inspect the chip and reconcile the unchanged rating before final categorization.");
  await page.getByRole("button", { name: "Record follow-up" }).click();
  await expect(page.locator(".saved-human-decision")).toContainText("Retained for follow-up");
  expect((await current(request)).decisions.find((d) => d.itemId === 16)?.label).toBeNull();
  await page.getByRole("button", { name: "Edit decision" }).click();
  await page.getByLabel("Final condition category").selectOption("damage");
  await page
    .getByLabel("Decision explanation")
    .fill(
      "Test-only manual review of the explicitly described new chip; original rating retained.",
    );
  await page.getByRole("button", { name: "Save human decision" }).click();
  expect((await current(request)).decisions.find((d) => d.itemId === 16)).toMatchObject({
    outcome: "manual",
    label: "damage",
  });
  await expect(page.locator(".assessment-status")).toContainText("Uncertain");
});

test("rejects prohibited labels and shows a real missing-credentials failure with manual review available", async ({
  page,
  request,
}) => {
  for (const itemId of [12, 22, 26]) {
    const inspection = await current(request);
    expect(
      (
        await request.post("/api/assessments", {
          headers,
          data: { ...version(inspection), itemIds: [itemId] },
        })
      ).status(),
    ).toBe(422);
  }
  const inspection = await current(request);
  expect(
    (
      await request.post("/api/reviews", {
        headers: { Origin: "https://unrelated.invalid" },
        data: {},
      })
    ).status(),
  ).toBe(403);
  expect(
    (
      await request.post("/api/assessments", {
        headers: { Origin: "https://unrelated.invalid" },
        data: {},
      })
    ).status(),
  ).toBe(403);
  expect(
    (
      await request.post("/api/reviews", {
        headers,
        data: {
          ...version(inspection),
          itemId: 12,
          evidenceRevision: 1,
          suggestionRunId: null,
          outcome: "manual",
          label: "damage",
          reason: "Not allowed on improved item",
        },
      })
    ).status(),
  ).toBe(422);
  const response = await request.post("/api/assessments", {
    headers,
    data: { ...version(inspection), itemIds: [3] },
  });
  expect(response.status()).toBe(503);
  const failure = await response.json();
  expect(failure.error.code).toBe("missing_credentials");
  expect(failure.apiCalled).toBe(false);
  await page.goto("/?view=comparison");
  await page.locator('[data-item-id="3"]').click();
  await expect(page.locator(".ai-source-badge")).toHaveText("AI error");
  await expect(page.getByLabel("Final condition category")).toBeEnabled();
  await expect(page.getByRole("button", { name: "Assess this item", exact: true })).toBeDisabled();
  expect((await current(request)).suggestions.some((s) => s.itemId === 3)).toBe(false);
});

test("invalidates stale AI and review after evidence edits, and protects unsaved review drafts", async ({
  page,
  request,
}) => {
  await page.goto("/?view=comparison");
  await page.getByRole("button", { name: "Accept suggestion", exact: true }).click();
  await expect(page.locator(".saved-human-decision")).toBeVisible();
  const inspection = await current(request),
    observation = inspection.observations.find((o) => o.itemId === 2)!;
  const edited = await request.post("/api/observations", {
    headers,
    data: {
      ...version(inspection),
      ...observation,
      note: observation.note + " Additional fictional observation.",
    },
  });
  expect(edited.status()).toBe(200);
  await page.reload();
  await expect(page.locator(".ai-source-badge")).toHaveText("Pending assessment");
  const restored = await current(request);
  expect(restored.suggestions.some((s) => s.itemId === 2)).toBe(false);
  expect(restored.decisions.some((d) => d.itemId === 2)).toBe(false);
  expect(restored.baseline).toEqual(inspection.baseline);
  await page.getByLabel("Final condition category").selectOption("maintenance");
  await page.getByLabel("Decision explanation").fill("An unsaved review draft");
  page.once("dialog", (dialog) => dialog.dismiss());
  await page.getByRole("button", { name: "Overview", exact: true }).click();
  await expect(page.getByLabel("Decision explanation")).toHaveValue("An unsaved review draft");
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByLabel("Search comparisons").fill("scuffs");
  await expect(page.getByLabel("Decision explanation")).toHaveValue("");
});
