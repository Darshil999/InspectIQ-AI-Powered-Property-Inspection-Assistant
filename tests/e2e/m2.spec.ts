import { test, expect, type APIRequestContext } from "@playwright/test";
import { mkdir, rm, readFile } from "node:fs/promises";
import path from "node:path";
import * as XLSX from "xlsx";
import type { Inspection } from "../../src/lib/domain";

const origin = "http://127.0.0.1:3100";
const headers = { Origin: origin };
const current = async (request: APIRequestContext): Promise<Inspection> =>
  (await (await request.get("/api/inspection")).json()).inspection;
const version = (inspection: Inspection) => ({
  inspectionId: inspection.id,
  expectedRevision: inspection.revision,
});

test.beforeEach(async ({ request }) => {
  await mkdir(path.resolve("tmp/e2e-data"), { recursive: true });
  await rm(path.resolve("tmp/e2e-data/inspection.json"), { force: true });
  const response = await request.post("/api/import", {
    headers,
    multipart: { source: "organizer_sample", expectedRevision: "none" },
  });
  expect(response.status()).toBe(201);
});

test("records all 26 supplied observations on a phone, restores them and three photo pairs", async ({
  page,
  request,
}) => {
  test.setTimeout(150000);
  const baseline = (await current(request)).baseline;
  const workbook = XLSX.read(await readFile("public/samples/project-2-inspection.xlsx"), {
    type: "buffer",
  });
  const rows = XLSX.utils
    .sheet_to_json<unknown[]>(workbook.Sheets["Move-out"], { header: 1, defval: null })
    .slice(1);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/?view=inspection&item=1");
  await expect(page.getByRole("radio", { checked: true })).toHaveCount(0);
  await page.screenshot({
    path: "tmp/screenshots/m2-mobile-start.png",
    fullPage: true,
    caret: "initial",
  });
  for (const row of rows) {
    const id = row[0] as number;
    const rating = row[3] as number | null;
    const note = (row[4] as string | null) ?? "";
    await expect(page.locator(".item-tag")).toHaveText(`ITEM ${String(id).padStart(2, "0")}`);
    await page
      .getByRole("radio", { name: rating === null ? /Not checked/ : new RegExp(`^${rating} `) })
      .check();
    await page
      .getByRole("textbox", {
        name: rating === null ? "Reason item was not checked" : "Move-out inspection notes",
      })
      .fill(note);
    const saved = page.waitForResponse(
      (response) =>
        response.url().endsWith("/api/observations") && response.request().method() === "POST",
    );
    await page
      .getByRole("button", { name: id === 26 ? "Save" : "Save & next", exact: true })
      .click();
    expect((await saved).status()).toBe(200);
  }
  await expect(page.locator(".progress-heading strong")).toContainText("26 of 26 items recorded");
  await expect(page.locator(".progress-legend")).toContainText("25 rated");
  await expect(page.locator(".progress-legend")).toContainText("1 not checked");
  await expect(page.locator(".progress-legend")).toContainText("0 not yet inspected");
  await expect(page.getByText("Every item is accounted for.")).toBeVisible();
  await page.getByRole("button", { name: "Photo evidence", exact: true }).click();
  await page.getByRole("button", { name: "Add three illustrative pairs" }).click();
  await expect(page.locator(".photo-card")).toHaveCount(6);
  await expect(page.locator(".photo-gallery")).toContainText(
    "do not prove the fictional observations",
  );
  await page.reload();
  await expect(page.locator(".photo-card")).toHaveCount(6);
  for (const image of await page.locator(".photo-card img").all()) {
    await expect(image).toBeVisible();
    expect(await image.evaluate((node) => (node as HTMLImageElement).naturalWidth)).toBeGreaterThan(
      0,
    );
  }
  await page
    .getByRole("button", { name: "Enlarge move-out photograph of Cabinets", exact: true })
    .click();
  await expect(page.getByRole("dialog", { name: "Kitchen · Cabinets" })).toContainText(
    "does not depict the missing door",
  );
  await expect(
    page.getByRole("dialog").getByRole("link", { name: "CC BY-SA 3.0" }),
  ).toHaveAttribute("href", /creativecommons/);
  await page.getByRole("button", { name: "Close enlarged photograph" }).click();
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  await page.screenshot({
    path: "tmp/screenshots/m2-mobile-photos.png",
    fullPage: true,
    caret: "initial",
  });
  const stored = await current(request);
  expect(stored.baseline).toEqual(baseline);
  expect(stored.observations).toHaveLength(26);
  expect(stored.photos).toHaveLength(6);
  expect(stored.baseline.find((item) => item.id === 22)?.rating).toBeNull();
  expect(stored.observations.find((item) => item.itemId === 26)).toMatchObject({
    rating: null,
    state: "not_checked",
    note: "Covered in snow, not checked",
  });
  expect(stored.suggestions).toEqual([]);
  expect(stored.decisions).toEqual([]);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  await page.screenshot({
    path: "tmp/screenshots/m2-desktop-photos.png",
    fullPage: true,
    caret: "initial",
  });
  await page.goto("/?view=inspection&item=9");
  for (const image of await page.locator(".photo-card img").all()) {
    await expect(image).toHaveJSProperty("complete", true);
    await expect(image).not.toHaveJSProperty("naturalWidth", 0);
  }
  await page.screenshot({
    path: "tmp/screenshots/m2-desktop-inspection.png",
    fullPage: true,
    caret: "initial",
  });
  await page.setViewportSize({ width: 320, height: 740 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
  await page.screenshot({
    path: "tmp/screenshots/m2-mobile-320.png",
    fullPage: true,
    caret: "initial",
  });
});

test("validates missing ratings, protects drafts, clears entries and preserves uploaded photos", async ({
  page,
  request,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/?view=inspection&item=1");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "Choose a condition rating",
  );
  await page.getByRole("radio", { name: /Not checked/ }).check();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText("Explain why");
  await page
    .getByRole("textbox", { name: "Reason item was not checked" })
    .fill("Access blocked by staged boxes.");
  page.once("dialog", (dialog) => dialog.dismiss());
  await page.getByRole("button", { name: "Overview", exact: true }).click();
  await expect(page.getByRole("textbox", { name: "Reason item was not checked" })).toHaveValue(
    "Access blocked by staged boxes.",
  );
  page.once("dialog", (dialog) => dialog.dismiss());
  await page.getByRole("link", { name: "InspectIQ home" }).click();
  await expect(page.locator(".observation-editor")).toBeVisible();
  await page.getByRole("button", { name: "Use illustrative pair" }).click();
  await expect(page.locator(".photo-card")).toHaveCount(2);
  await expect(page.getByRole("textbox", { name: "Reason item was not checked" })).toHaveValue(
    "Access blocked by staged boxes.",
  );
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.locator(".observation-state")).toHaveText("Not checked");
  await page.reload();
  await expect(page.getByRole("radio", { name: /Not checked/ })).toBeChecked();
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Clear entry" }).click();
  await expect(page.locator(".observation-state")).toHaveText("Not yet inspected");
  expect((await current(request)).observations).toHaveLength(0);
  await expect(page.locator(".photo-card")).toHaveCount(2);
  await page
    .getByLabel("Upload move-out photograph", { exact: true })
    .setInputFiles("public/sample-photos/door-after.jpg");
  const dialog = page.getByRole("dialog", { name: "Add move-out photograph" });
  await expect(dialog.getByRole("img", { name: "Selected photograph preview" })).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Save photograph" })).toBeDisabled();
  await dialog.getByLabel("Photo source").selectOption("licensed");
  await dialog.getByLabel("Creator credit").fill("Almanta");
  await dialog
    .getByLabel("Source page")
    .fill("https://commons.wikimedia.org/wiki/File:Door_handle_rounded_downwards.jpg");
  await dialog.getByLabel("License name").fill("CC BY-SA 4.0");
  await dialog.getByLabel("License link").fill("https://creativecommons.org/licenses/by-sa/4.0/");
  await dialog.getByRole("checkbox").check();
  await dialog.getByRole("button", { name: "Save photograph" }).click();
  await expect(dialog).not.toBeVisible();
  await expect(page.locator(".photo-card")).toHaveCount(3);
  const photo = (await current(request)).photos.find((photo) => photo.sampleAssetId === null)!;
  expect(photo).toMatchObject({
    attribution: "Almanta",
    illustrative: true,
    licenseName: "CC BY-SA 4.0",
  });
  page.once("dialog", (dialog) => dialog.accept());
  await page
    .getByRole("button", { name: "Remove move-out photograph", exact: true })
    .last()
    .click();
  await expect(page.locator(".photo-card")).toHaveCount(2);
  expect((await request.get(`/api/photos/${photo.id}`)).status()).toBe(404);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
});

test("rejects invalid API data and stale writes without losing the original baseline", async ({
  request,
}) => {
  const initial = await current(request);
  const data = { ...version(initial), itemId: 1, rating: 5, note: "", state: "inspected" };
  expect(
    (await request.post("/api/observations", { headers, data: { ...data, rating: 0 } })).status(),
  ).toBe(422);
  expect(
    (
      await request.post("/api/observations", { headers, data: { ...data, rating: null } })
    ).status(),
  ).toBe(422);
  expect(
    (
      await request.post("/api/observations", {
        headers,
        data: { ...data, rating: null, state: "not_checked" },
      })
    ).status(),
  ).toBe(422);
  const concurrent = await Promise.all(
    [1, 2].map((itemId) =>
      request.post("/api/observations", { headers, data: { ...data, itemId } }),
    ),
  );
  expect(concurrent.map((response) => response.status()).sort()).toEqual([200, 409]);
  const saved = await current(request);
  expect(saved.baseline).toEqual(initial.baseline);
  expect(saved.observations).toHaveLength(1);
  const multipart = {
    ...Object.fromEntries(
      Object.entries(version(saved)).map(([key, value]) => [key, String(value)]),
    ),
    itemId: "1",
    phase: "move_out",
    rightsConfirmed: "yes",
  };
  const invalid = await request.post("/api/photos", {
    headers,
    multipart: {
      ...multipart,
      file: {
        name: "disguised.jpg",
        mimeType: "image/jpeg",
        buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'),
      },
    },
  });
  expect(invalid.status()).toBe(422);
  const oversize = await request.post("/api/photos", {
    headers,
    multipart: {
      ...multipart,
      file: {
        name: "huge.jpg",
        mimeType: "image/jpeg",
        buffer: Buffer.alloc(10 * 1024 * 1024 + 65536),
      },
    },
  });
  expect(oversize.status()).toBe(413);
  const bytes = await readFile("public/sample-photos/door-before.jpg");
  const file = { name: "a-private-original-filename.jpg", mimeType: "image/jpeg", buffer: bytes };
  expect(
    (
      await request.post("/api/photos", {
        headers,
        multipart: { ...multipart, sourceUrl: "javascript:alert(1)", file },
      })
    ).status(),
  ).toBe(422);
  expect(
    (
      await request.post("/api/photos", {
        headers,
        multipart: { ...multipart, itemId: "999", file },
      })
    ).status(),
  ).toBe(404);
  expect(
    (
      await request.post("/api/photos", {
        headers,
        multipart: { ...multipart, expectedRevision: String(initial.revision), file },
      })
    ).status(),
  ).toBe(409);
  expect((await current(request)).photos).toHaveLength(0);
  expect((await current(request)).revision).toBe(saved.revision);
  const valid = await request.post("/api/photos", { headers, multipart: { ...multipart, file } });
  expect(valid.status()).toBe(201);
  const photo = (await valid.json()).inspection.photos[0];
  expect(photo.filename).not.toContain("private");
  const image = await request.get(`/api/photos/${photo.id}`);
  expect(image.status()).toBe(200);
  expect(image.headers()["content-type"]).toBe("image/jpeg");
  expect(image.headers()["x-content-type-options"]).toBe("nosniff");
  expect((await current(request)).baseline).toEqual(initial.baseline);
});

test("reports a conflicting browser save and keeps the draft until explicit reload", async ({
  page,
  request,
}) => {
  await page.goto("/?view=inspection&item=2");
  await page.getByRole("radio", { name: /^4 / }).check();
  await page
    .getByRole("textbox", { name: "Move-out inspection notes" })
    .fill("My unsaved observation");
  const inspection = await current(request);
  await request.post("/api/observations", {
    headers,
    data: {
      ...version(inspection),
      itemId: 2,
      rating: 3,
      note: "Saved in another window",
      state: "inspected",
    },
  });
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText(/changed|reload/i);
  await expect(page.getByRole("textbox", { name: "Move-out inspection notes" })).toHaveValue(
    "My unsaved observation",
  );
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Reload saved data" }).click();
  await expect(page.getByRole("textbox", { name: "Move-out inspection notes" })).toHaveValue(
    "Saved in another window",
  );
  await expect(page.getByRole("radio", { name: /^3 / })).toBeChecked();
});
