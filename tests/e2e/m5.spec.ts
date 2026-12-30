import { test, expect } from "@playwright/test";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { reportInspection } from "../fixtures/report";

test.use({ bypassCSP: true }); // Accessibility instrumentation only; M4 security tests retain normal CSP.
test.beforeEach(async () => {
  await mkdir("tmp/e2e-data", { recursive: true });
  await writeFile(
    "tmp/e2e-data/inspection.json",
    JSON.stringify(await reportInspection("tmp/e2e-data"), null, 2),
  );
});
test("presents retained live evaluation results, the semantic failure and downloadable evidence", async ({
  page,
  request,
}) => {
  const requests: string[] = [];
  page.on("request", (r) => {
    if (r.url().includes("/api/assessments")) requests.push(r.url());
  });
  await page.goto("/");
  await page.getByRole("link", { name: "View measured AI evaluation" }).click();
  await expect(page.getByRole("heading", { name: "AI evidence you can inspect." })).toBeVisible();
  await expect(page.locator(".evaluation-metrics article").nth(0).locator("strong")).toHaveText(
    "9/9",
  );
  await expect(page.locator(".evaluation-metrics article").nth(2).locator("strong")).toHaveText(
    "12/13",
  );
  await expect(
    page.getByRole("heading", {
      name: "A correct label can still have an overconfident explanation.",
    }),
  ).toBeVisible();
  await expect(page.locator(".evaluation-case-table tbody tr")).toHaveCount(15);
  await expect(page.getByText("Unsupported mechanism claim", { exact: true })).toBeVisible();
  const response = await request.get("/evaluation/results.json");
  expect(response.ok()).toBe(true);
  const data = await response.json();
  expect(data.run.summary.clearCorrect).toBe(9);
  expect(data.semanticReview.summary.groundedExplanations).toBe(12);
  expect(requests).toEqual([]);
});
test("passes automated accessibility basics across all screens at phone width", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const source = await readFile("node_modules/axe-core/axe.min.js", "utf8");
  for (const view of [
    "overview",
    "records",
    "inspection",
    "photos",
    "comparison",
    "report",
    "evaluation",
  ]) {
    await page.goto(view === "evaluation" ? "/evaluation" : `/?view=${view}`);
    if (view === "report")
      await expect(
        page.getByRole("button", { name: "Download draft HTML", exact: true }),
      ).toBeEnabled();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      `${view} page overflow`,
    ).toBe(true);
    for (const frame of page.frames()) await frame.addScriptTag({ content: source });
    const violations = await page.evaluate(async () => {
      const axe = (
        window as unknown as {
          axe: {
            run: (
              context: Document,
              options: unknown,
            ) => Promise<{
              violations: {
                id: string;
                impact: string;
                nodes: { target: unknown; failureSummary: string }[];
              }[];
            }>;
          };
        }
      ).axe;
      const result = await axe.run(document, {
        runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21aa"] },
      });
      return result.violations.map((v) => ({
        id: v.id,
        impact: v.impact,
        nodes: v.nodes.map((n) => ({ target: n.target, summary: n.failureSummary })),
      }));
    });
    expect(violations, `${view} accessibility violations`).toEqual([]);
  }
});
test("supports keyboard entry and responsive evaluation without affecting saved reviews", async ({
  page,
}) => {
  const before = await readFile("tmp/e2e-data/inspection.json", "utf8");
  await page.goto("/?view=inspection");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Skip to content" })).toBeFocused();
  await page.keyboard.press("Enter");
  await page.goto("/evaluation");
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await page.screenshot({ path: `tmp/screenshots/m5-evaluation-${width}.png`, fullPage: true });
  }
  expect(await readFile("tmp/e2e-data/inspection.json", "utf8")).toBe(before);
});
