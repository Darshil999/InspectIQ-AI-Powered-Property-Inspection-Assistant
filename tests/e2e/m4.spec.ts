import { test, expect, type APIRequestContext } from "@playwright/test";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { reportInspection } from "../fixtures/report";
import type { Inspection } from "../../src/lib/domain";

const directory = path.resolve("tmp/e2e-data"),
  filename = path.join(directory, "inspection.json");
const headers = { Origin: "http://127.0.0.1:3100" };
const current = async (request: APIRequestContext): Promise<Inspection> =>
  (await (await request.get("/api/inspection")).json()).inspection;
const version = (inspection: Inspection) => ({
  inspectionId: inspection.id,
  expectedRevision: inspection.revision,
});
async function install(inspection: Inspection) {
  await writeFile(filename, JSON.stringify(inspection, null, 2));
}
test.beforeEach(async () => {
  await mkdir(directory, { recursive: true });
  await rm(filename, { force: true });
  await install(await reportInspection(directory));
});

test("keeps pending reviews unapproved and advances an explicit single-item review queue", async ({
  page,
  request,
}) => {
  let inspection = await current(request);
  inspection.decisions = [];
  await install(inspection);
  const before = await readFile(filename, "utf8");
  await page.goto("/?view=report");
  await expect(
    page.getByRole("button", { name: "Download final verification HTML" }),
  ).toBeDisabled();
  await expect(page.getByRole("button", { name: "Review pending items (19)" })).toBeEnabled();
  const document = page.frameLocator('iframe[title="Inspection report document"]');
  await expect(document.locator(".inspection-item")).toHaveCount(26);
  await expect(document.locator(".room-section")).toHaveCount(7);
  expect(await readFile(filename, "utf8")).toBe(before);
  const blocked = await request.post("/api/report", {
    headers,
    data: { ...version(inspection), mode: "final" },
  });
  expect(blocked.status()).toBe(422);
  expect((await blocked.json()).readiness.pendingReviewIds).toHaveLength(19);
  await page.getByRole("button", { name: "Review pending items (19)" }).click();
  await expect(page).toHaveURL(/view=comparison.*review=pending/);
  await expect(page.locator('[data-item-id="2"]')).toBeVisible();
  await page.getByRole("button", { name: "Accept suggestion", exact: true }).click();
  await expect(page.locator(".comparison-detail-heading h2")).toHaveText("Smoke alarm");
  expect((await current(request)).decisions).toHaveLength(1);
  await page.getByLabel("Final condition category").selectOption("follow_up");
  await page
    .getByLabel("Decision explanation")
    .fill("VERIFICATION ONLY: explicit follow-up fixture; no substantive human approval.");
  await page.getByRole("button", { name: "Record follow-up" }).click();
  await expect(page.locator(".comparison-item")).toHaveCount(17);
  await page.getByRole("button", { name: "Inspection report", exact: true }).click();
  await expect(page.getByRole("button", { name: "Review pending items (17)" })).toBeEnabled();
  inspection = await current(request);
  expect(inspection.decisions).toHaveLength(2);
  expect(inspection.verificationOnly).toBe(true);
});

test("returns to a ready report after the last explicit review in the queue", async ({
  page,
  request,
}) => {
  const inspection = await current(request);
  inspection.decisions = inspection.decisions.filter((d) => d.itemId !== 2);
  await install(inspection);
  await page.goto("/?view=report");
  await page.getByRole("button", { name: "Review pending items (1)" }).click();
  await page.getByRole("button", { name: "Accept suggestion", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Review queue complete" })).toBeVisible();
  await page.getByRole("button", { name: "Open report workspace" }).click();
  await expect(
    page.getByRole("button", { name: "Download final verification HTML" }),
  ).toBeEnabled();
  expect((await current(request)).decisions).toHaveLength(19);
});

test("downloads a self-contained verification final with all rooms, pairs, correction and exceptions", async ({
  page,
  request,
  context,
}) => {
  await page.goto("/?view=report");
  await expect(
    page.getByRole("button", { name: "Download final verification HTML" }),
  ).toBeEnabled();
  const before = await readFile(filename, "utf8"),
    downloaded = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download final verification HTML" }).click();
  const download = await downloaded;
  expect(download.suggestedFilename()).toContain("verification-final");
  const exported = path.resolve("tmp/m4-verification-final.html");
  await download.saveAs(exported);
  expect(await readFile(filename, "utf8")).toBe(before);
  const requests: string[] = [];
  const exportedPage = await context.newPage();
  exportedPage.on("request", (request) => {
    if (/^https?:/.test(request.url())) requests.push(request.url());
  });
  await context.setOffline(true);
  await exportedPage.goto(pathToFileURL(exported).href);
  await expect(exportedPage.locator(".report-status")).toContainText("VERIFICATION ONLY");
  await expect(exportedPage.locator(".inspection-item")).toHaveCount(26);
  await expect(exportedPage.locator(".room-section")).toHaveCount(7);
  await expect(exportedPage.locator("img")).toHaveCount(6);
  for (const image of await exportedPage.locator("img").all()) {
    await expect(image).toHaveJSProperty("complete", true);
    await expect(image).not.toHaveJSProperty("naturalWidth", 0);
    expect(await image.getAttribute("src")).toMatch(/^data:image\/jpeg;base64,/);
  }
  await expect(exportedPage.locator("#item-2 .final-category")).toHaveText("Damage");
  await expect(exportedPage.locator("#item-2 .ai-context>strong")).toHaveText("Normal wear");
  await expect(exportedPage.locator("#item-16 .final-category")).toHaveText(
    "Follow-up required - no final category",
  );
  await expect(exportedPage.locator("#item-16")).toContainText("Conflicting evidence");
  await expect(exportedPage.locator("#item-12")).toContainText("An improvement is recorded");
  await expect(exportedPage.locator("#item-12 .final-category")).toHaveCount(0);
  await expect(exportedPage.locator("#item-22")).toContainText(
    "original move-in rating is missing",
  );
  await expect(exportedPage.locator("#item-26")).toContainText("Covered in snow, not checked");
  await expect(exportedPage.locator(".unsafe")).not.toHaveCount(0);
  await expect(exportedPage.locator(".photo-sources")).toContainText("CC BY-SA 4.0");
  await expect(exportedPage.locator(".photo-sources")).toContainText("CC BY-SA 3.0");
  expect(
    await exportedPage.locator('script, link[rel="stylesheet"], [onclick], [onerror]').count(),
  ).toBe(0);
  expect(requests).toEqual([]);
  for (const width of [1200, 390, 320]) {
    await exportedPage.setViewportSize({ width, height: 900 });
    expect(
      await exportedPage.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    ).toBe(true);
    await exportedPage.screenshot({
      path: `tmp/screenshots/m4-export-${width}.png`,
      fullPage: true,
      caret: "initial",
    });
  }
  await context.setOffline(false);
  const inspection = await current(request);
  expect(
    (
      await request.post("/api/report", {
        headers,
        data: { ...version(inspection), mode: "final", verificationOnly: false },
      })
    ).status(),
  ).toBe(200);
});

test("escapes hostile source text and AI/human prose without executing or fetching it", async ({
  page,
  request,
}) => {
  const inspection = await current(request),
    attack =
      '<img src="https://unrelated.invalid/pixel" onerror="alert(1)"><script>alert(1)</script>';
  inspection.property.name = attack;
  inspection.baseline[0].note = attack;
  inspection.decisions.find((d) => d.itemId === 2)!.reason = `VERIFICATION ONLY: ${attack}`;
  inspection.decisions.find((d) => d.itemId === 2)!.originalSuggestion!.explanation =
    `Verification-only escaping fixture: ${attack}`;
  inspection.photos[0].attribution = attack;
  await install(inspection);
  const requests: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("unrelated.invalid")) requests.push(request.url());
  });
  await page.goto("/?view=report");
  const document = page.frameLocator('iframe[title="Inspection report document"]');
  await expect(document.locator(".inspection-item")).toHaveCount(26);
  await expect(document.locator("h1")).toHaveText("Property condition report");
  await expect(document.locator("#item-1 .source-note").first()).toHaveText(attack);
  await expect(document.locator("#item-2 .human-decision p")).toContainText(attack);
  expect(await document.locator("script,[onerror],[onclick]").count()).toBe(0);
  expect(requests).toEqual([]);
  const response = await request.post("/api/report", {
    headers,
    data: { ...version(inspection), mode: "final" },
  });
  expect(response.status()).toBe(200);
  const html = (await response.json()).html;
  expect(html).toContain("&lt;script&gt;");
  expect(html).not.toContain('<img src="https://unrelated');
});

test("blocks unreadable photo files and recovers an outdated review without hiding stale AI", async ({
  page,
  request,
}) => {
  const inspection = await current(request),
    photo = inspection.photos[0];
  await rm(path.join(directory, "photos", inspection.id, `${photo.id}.jpg`));
  const result = await request.post("/api/report", {
    headers,
    data: { ...version(inspection), mode: "final" },
  });
  expect(result.status()).toBe(422);
  expect((await result.json()).readiness).toMatchObject({
    photoPairs: 2,
    missingPhotoIds: [photo.id],
  });
  const draft = await request.post("/api/report", {
    headers,
    data: { ...version(inspection), mode: "draft" },
  });
  expect(draft.status()).toBe(200);
  expect((await draft.json()).html).toContain("Recorded photograph unavailable");
  const stale = await reportInspection(directory);
  stale.observations.find((o) => o.itemId === 2)!.note += " Newly recorded verification detail.";
  await install(stale);
  await page.goto("/?view=report");
  await expect(
    page.getByRole("button", { name: "Download final verification HTML" }),
  ).toBeDisabled();
  await expect(page.getByRole("button", { name: "Reopen outdated review" })).toBeVisible();
  const document = page.frameLocator('iframe[title="Inspection report document"]');
  await expect(document.locator("#item-2 .human-decision")).toContainText("outdated or invalid");
  await expect(document.locator("#item-2 .ai-context")).toContainText("excluded");
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Reopen outdated review" }).click();
  await expect(page.getByRole("button", { name: "Review pending items (1)" })).toBeEnabled();
  const reopened = await current(request);
  expect(reopened.suggestions.some((s) => s.itemId === 2)).toBe(false);
  expect(reopened.decisions.some((d) => d.itemId === 2)).toBe(false);
  expect(
    (
      await request.post("/api/report", {
        headers,
        data: { ...version(reopened), expectedRevision: reopened.revision - 1, mode: "draft" },
      })
    ).status(),
  ).toBe(409);
  expect(
    (
      await request.post("/api/report", {
        headers: { Origin: "https://unrelated.invalid" },
        data: { ...version(reopened), mode: "draft" },
      })
    ).status(),
  ).toBe(403);
});

test("provides responsive preview and routes the print action to the loaded report", async ({
  page,
}) => {
  await page.goto("/?view=report");
  await expect(
    page.getByRole("button", { name: "Download final verification HTML" }),
  ).toBeEnabled();
  const document = page.frameLocator('iframe[title="Inspection report document"]');
  await expect(document.locator(".inspection-item")).toHaveCount(26);
  await page.evaluate(() => {
    const frame = globalThis.document.querySelector("iframe")!;
    frame.contentWindow!.print = () => {
      globalThis.document.documentElement.dataset.reportPrint = "called";
    };
  });
  await page.getByRole("button", { name: "Print / Save as PDF" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-report-print", "called");
  for (const width of [1440, 768, 390, 320]) {
    await page.setViewportSize({ width, height: width < 540 ? 844 : 1000 });
    expect(
      await page.evaluate(() => globalThis.document.documentElement.scrollWidth <= innerWidth),
    ).toBe(true);
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
    await page.screenshot({
      path: `tmp/screenshots/m4-workspace-${width}-ready.png`,
      fullPage: true,
      caret: "initial",
    });
  }
});
