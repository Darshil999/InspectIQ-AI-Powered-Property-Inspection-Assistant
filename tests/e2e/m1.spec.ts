import { test, expect } from "@playwright/test";
import { mkdir, rm } from "node:fs/promises";
import path from "node:path";

test.beforeAll(async () => {
  const directory = path.resolve("tmp/e2e-data");
  const allowed = path.resolve("tmp") + path.sep;
  if (!directory.startsWith(allowed)) throw new Error("Unexpected test data directory");
  await rm(directory, { recursive: true, force: true });
  await mkdir(directory, { recursive: true });
});

test.beforeEach(async () => {
  await rm(path.resolve("tmp/e2e-data/inspection.json"), { force: true });
});

test("imports the organizer workbook, displays every room and preserves a missing baseline", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Every detail, accounted for." })).toBeVisible();
  await page.screenshot({
    path: "tmp/screenshots/m1-desktop-empty.png",
    fullPage: true,
    caret: "initial",
  });
  await page.getByRole("button", { name: "Load organizer sample" }).last().click();
  await expect(page.getByRole("main").getByRole("status")).toContainText(
    "26 items across 7 rooms are saved",
  );
  await page.screenshot({
    path: "tmp/screenshots/m1-desktop-overview.png",
    fullPage: true,
    caret: "initial",
  });
  await page.getByRole("button", { name: "View move-in records", exact: true }).click();
  await expect(page.getByRole("table")).toHaveCount(7);
  await page.screenshot({
    path: "tmp/screenshots/m1-desktop-records.png",
    fullPage: true,
    caret: "initial",
  });
  await page.getByRole("button", { name: "Bedroom", exact: true }).click();
  await expect(page.getByRole("table")).toHaveCount(1);
  await expect(page.getByText("Not checked, boxes in the way", { exact: true })).toBeVisible();
  await expect(page.getByText("Not checked", { exact: true })).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "The starting point, documented." }),
  ).toBeVisible();
  const data = await (await page.request.get("/api/inspection")).json();
  expect(data.inspection.baseline).toHaveLength(26);
  expect(data.inspection.observations).toEqual([]);
  expect(data.inspection.suggestions).toEqual([]);
});

test("shows validation errors without replacing saved inspection", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Load organizer sample" }).last().click();
  await expect(page.getByRole("main").getByRole("status")).toContainText("imported successfully");
  page.on("dialog", (dialog) => dialog.accept());
  await page.locator('input[type="file"]').setInputFiles({
    name: "broken.xlsx",
    mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    buffer: Buffer.from("not a workbook"),
  });
  await expect(
    page.getByRole("region", { name: "Bring in your baseline" }).getByRole("alert"),
  ).toContainText("not a valid .xlsx workbook");
  const data = await (await page.request.get("/api/inspection")).json();
  expect(data.inspection.baseline).toHaveLength(26);
});

test("supports file import, room search, and a phone viewport without overflow", async ({
  page,
}) => {
  await page.goto("/");
  page.on("dialog", (dialog) => dialog.accept());
  await page
    .locator('input[type="file"]')
    .setInputFiles("public/samples/project-2-inspection.xlsx");
  await expect(page.getByRole("main").getByRole("status")).toContainText("imported successfully");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({
    path: "tmp/screenshots/m1-mobile-overview.png",
    fullPage: true,
    caret: "initial",
  });
  await page.getByRole("button", { name: "Move-in records", exact: true }).click();
  await page.getByRole("textbox", { name: "Search move-in records" }).fill("Dishwasher");
  await expect(page.getByRole("table")).toHaveCount(1);
  await expect(page.getByText("Door sticks, loud", { exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
  await page.screenshot({
    path: "tmp/screenshots/m1-mobile.png",
    fullPage: true,
    caret: "initial",
  });
});

test("blocks cross-origin mutations and does not expose credential fields", async ({ request }) => {
  const denied = await request.post("/api/import", {
    headers: { Origin: "https://unrelated.invalid" },
    multipart: { source: "organizer_sample", expectedRevision: "none" },
  });
  expect(denied.status()).toBe(403);
  const config = await (await request.get("/api/ai/access")).json();
  expect(Object.keys(config).sort()).toEqual(["configured", "model"]);
});
