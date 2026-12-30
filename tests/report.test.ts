import { beforeAll, afterAll, describe, it, expect, vi } from "vitest";
import { mkdir, mkdtemp, rm, readFile } from "node:fs/promises";
import { reportInspection } from "./fixtures/report";
import type { Inspection } from "../src/lib/domain";
import {
  reportRows,
  reportReadiness,
  embedReportPhotos,
  generateReport,
  ReportNotReadyError,
  type ReportImages,
  type ReportSnapshot,
} from "../src/lib/server/report";
import { renderReport, escapeHtml } from "../src/lib/server/report-html";
import { getEvidenceRevision, saveObservation } from "../src/lib/inspection-workflow";
import { createInspectionStore } from "../src/lib/server/store";
import path from "node:path";

let directory: string, base: Inspection, images: ReportImages;
beforeAll(async () => {
  await mkdir("tmp", { recursive: true });
  directory = await mkdtemp("tmp/report-test-");
  base = await reportInspection(directory);
  images = await embedReportPhotos(base, directory);
});
afterAll(async () => {
  const target = path.resolve(directory);
  if (!target.startsWith(path.resolve("tmp") + path.sep))
    throw Error("Unexpected report-test cleanup directory");
  await rm(target, { recursive: true, force: true });
});
const snapshot = (
  inspection = base,
  mode: "draft" | "final" = "draft",
  photos = images,
): ReportSnapshot => ({
  inspection,
  rows: reportRows(inspection),
  images: photos,
  readiness: reportReadiness(inspection, photos),
  mode,
  generatedAt: "2026-12-30T03:00:00.000Z",
  reportId: `IQ-TEST-R${inspection.revision}`,
});
const record = () => structuredClone(base);
const itemHtml = (html: string, id: number) =>
  html.split(`data-item-id="${id}"`)[1].split("</article>")[0];

describe("report readiness and review integrity", () => {
  it("accounts for all 26 items, seven rooms and three readable photo pairs", () => {
    expect(reportReadiness(base, images)).toMatchObject({
      ready: true,
      total: 26,
      rooms: 7,
      recorded: 26,
      reviewRequired: 19,
      reviewed: 19,
      photoPairs: 3,
      verificationOnly: true,
      pendingReviewIds: [],
      missingRatingIds: [22, 26],
      followUpIds: [16],
    });
  });
  it("does not approve pending real reviews to generate a draft", async () => {
    const inspection = record();
    inspection.verificationOnly = false;
    inspection.decisions = [];
    const before = JSON.stringify(inspection);
    const result = await generateReport(
      { inspectionId: inspection.id, expectedRevision: inspection.revision, mode: "draft" },
      { store: { read: async () => inspection }, directory },
    );
    expect(result.readiness.pendingReviewIds).toHaveLength(19);
    expect(result.readiness.humanCounts).toEqual({
      normal_wear: 0,
      damage: 0,
      maintenance: 0,
      follow_up: 0,
    });
    expect(result.html).toContain("DRAFT / NOT FINAL");
    expect(JSON.stringify(inspection)).toBe(before);
    await expect(
      generateReport(
        { inspectionId: inspection.id, expectedRevision: inspection.revision, mode: "final" },
        { store: { read: async () => inspection }, directory },
      ),
    ).rejects.toBeInstanceOf(ReportNotReadyError);
  });
  it("distinguishes uninspected from recorded missing ratings", () => {
    const inspection = record();
    inspection.observations = inspection.observations.filter((o) => o.itemId !== 25);
    inspection.decisions = inspection.decisions.filter((d) => d.itemId !== 25);
    inspection.suggestions = inspection.suggestions.filter((s) => s.itemId !== 25);
    expect(reportReadiness(inspection, images)).toMatchObject({
      ready: false,
      uninspectedIds: [25],
      missingRatingIds: [22, 26],
    });
  });
  it("keeps improvements and non-comparable cases free of deterioration categories", () => {
    const rows = reportRows(base);
    expect(
      rows.filter((r) => [12, 22, 26].includes(r.item.id)).every((r) => !r.decision && !r.ai),
    ).toBe(true);
    const html = renderReport(snapshot());
    for (const id of [12, 22, 26])
      expect(itemHtml(html, id)).not.toContain('class="final-category"');
    expect(itemHtml(html, 12)).toContain("An improvement is recorded");
    expect(itemHtml(html, 22)).toContain("original move-in rating is missing");
    expect(itemHtml(html, 26)).toContain("Covered in snow, not checked");
  });
  it("shows the correction independently from the original AI and retains uncertain follow-up", () => {
    const html = renderReport(snapshot(base, "final")),
      walls = itemHtml(html, 2),
      sink = itemHtml(html, 16);
    expect(walls).toContain('class="final-category">Damage');
    expect(walls).toContain("Normal wear");
    expect(walls).toContain("deliberately different category");
    expect(sink).toContain("Follow-up required - no final category");
    expect(sink).toContain("Conflicting evidence");
    expect(sink).toContain("Provisional / uncertain assessment");
  });
  it("excludes stale AI and linked decisions even if a changed note kept the old revision", () => {
    const inspection = record();
    inspection.observations.find((o) => o.itemId === 2)!.note += " New evidence.";
    const ready = reportReadiness(inspection, images);
    expect(ready.ready).toBe(false);
    expect(ready.invalidReviewIds).toContain(2);
    expect(ready.staleAIIds).toContain(2);
    const row = reportRows(inspection).find((r) => r.item.id === 2)!;
    expect(row.decision).toBeNull();
    expect(row.ai).toBeNull();
  });
  it("blocks labels left on ineligible items without displaying them as final", () => {
    const inspection = record();
    inspection.decisions.push({
      itemId: 12,
      evidenceRevision: getEvidenceRevision(inspection, 12),
      label: "damage",
      outcome: "manual",
      reason: "VERIFICATION ONLY: invalid legacy artifact",
      decidedAt: new Date().toISOString(),
      originalSuggestion: null,
    });
    expect(
      reportReadiness(inspection, images).blockers.some((b) => b.code === "ineligible_review"),
    ).toBe(true);
    expect(reportRows(inspection).find((r) => r.item.id === 12)?.decision).toBeNull();
  });
  it("flags unsafe recorded ratings without inventing a cause or automatic category", () => {
    const ready = reportReadiness(base, images);
    expect(ready.unsafeIds.length).toBeGreaterThan(0);
    const html = renderReport(snapshot());
    expect(html).toContain("Unsafe move-out ratings");
    expect(html).toContain("does not establish the cause or a diagnosis");
  });
  it("blocks missing referenced files and insufficient pairs while keeping draft placeholders", () => {
    const photo = base.photos[0],
      missing = { ...images, [photo.id]: { dataUrl: null, error: "Verification missing image" } };
    expect(reportReadiness(base, missing)).toMatchObject({
      ready: false,
      photoPairs: 2,
      missingPhotoIds: [photo.id],
    });
    expect(renderReport(snapshot(base, "draft", missing))).toContain(
      "Recorded photograph unavailable",
    );
  });
  it("requires a correction/manual/follow-up explanation and valid linked AI snapshot", () => {
    const inspection = record();
    inspection.decisions.find((d) => d.itemId === 2)!.reason = "";
    expect(reportReadiness(inspection, images).invalidReviewIds).toContain(2);
    const invalid = record();
    invalid.decisions.find((d) => d.itemId === 2)!.originalSuggestion!.evidenceHash = "invalid";
    expect(reportReadiness(invalid, images).invalidReviewIds).toContain(2);
  });
  it("does not require Gemini availability for reasoned manual decisions or existing evidence", async () => {
    const fetch = vi
      .spyOn(globalThis, "fetch")
      .mockRejectedValue(new Error("Verification offline"));
    try {
      const result = await generateReport(
        { inspectionId: base.id, expectedRevision: base.revision, mode: "final" },
        { store: { read: async () => base }, directory },
      );
      expect(result.readiness.ready).toBe(true);
      expect(fetch).not.toHaveBeenCalled();
    } finally {
      fetch.mockRestore();
    }
  });
});

describe("portable report rendering and snapshot consistency", () => {
  it("renders all original items/rooms and embeds all six exact image data URLs", () => {
    const html = renderReport(snapshot(base, "final"));
    expect(html.match(/class="inspection-item"/g) ?? []).toHaveLength(26);
    expect(html.match(/class="room-section"/g) ?? []).toHaveLength(7);
    expect(html.match(/<img src="data:image\//g) ?? []).toHaveLength(6);
    for (const image of Object.values(images)) expect(html).toContain(image.dataUrl!);
    expect(html).not.toMatch(/<script\b|<link\b|<img[^>]+src="https?:|src="\/api\//i);
    expect(html).toContain("script-src 'none'");
    expect(html).toContain("VERIFICATION ONLY");
    expect(html).not.toContain("HUMAN-REVIEWED DECISION");
  });
  it("escapes hostile text in source notes, human explanations, AI prose and attribution", () => {
    const inspection = record();
    const attack =
      '<img src="https://unrelated.invalid/x" onerror="alert(1)"><script>alert(1)</script>';
    inspection.property.name = attack;
    inspection.baseline[0].note = attack;
    inspection.decisions.find((d) => d.itemId === 2)!.reason = attack;
    inspection.decisions.find((d) => d.itemId === 2)!.originalSuggestion!.explanation = attack;
    inspection.photos[0].attribution = attack;
    const html = renderReport(snapshot(inspection));
    expect(html).toContain(escapeHtml(attack));
    expect(html).not.toContain("<script>");
    expect(html).not.toContain('<img src="https://unrelated');
    expect(html).toContain("&lt;script&gt;");
  });
  it("contains print pagination, source permissions and illustrative limitations", () => {
    const html = renderReport(snapshot());
    expect(html).toContain("@media print");
    expect(html).toContain("@page");
    expect(html).toContain("counter(page)");
    expect(html).toContain("break-inside:avoid");
    expect(html).toContain("CC BY-SA 4.0");
    expect(html).toContain("CC BY-SA 3.0");
    expect(html).toContain("not historical apartment images");
  });
  it("generates a final verification export without any store writes", async () => {
    const store = createInspectionStore(directory);
    const saved = await store.write(base, null),
      before = await readFile(`${directory}/inspection.json`, "utf8");
    const result = await generateReport(
      { inspectionId: saved.id, expectedRevision: saved.revision, mode: "final" },
      { store, directory, now: new Date("2026-12-30T03:00:00Z") },
    );
    expect(result.filename).toContain("verification-final");
    expect(result.filename).not.toMatch(/[\\/<>]/);
    expect(await readFile(`${directory}/inspection.json`, "utf8")).toBe(before);
    expect(result.snapshot.mode).toBe("final");
  });
  it("rejects an outdated version and a changed record during image loading", async () => {
    await expect(
      generateReport(
        { inspectionId: base.id, expectedRevision: base.revision + 1, mode: "draft" },
        { store: { read: async () => base }, directory },
      ),
    ).rejects.toMatchObject({ status: 409 });
    let reads = 0;
    await expect(
      generateReport(
        { inspectionId: base.id, expectedRevision: base.revision, mode: "final" },
        {
          store: {
            read: async () => (++reads === 1 ? base : { ...base, revision: base.revision + 1 }),
          },
          directory,
        },
      ),
    ).rejects.toMatchObject({ status: 409 });
  });
  it("invalidates report readiness after an ordinary evidence edit", () => {
    const edited = saveObservation(base, {
      inspectionId: base.id,
      expectedRevision: base.revision,
      itemId: 2,
      rating: 4,
      note: "Verification new observation",
      state: "inspected",
    });
    expect(reportReadiness(edited, images).pendingReviewIds).toContain(2);
    expect(edited.suggestions.some((s) => s.itemId === 2)).toBe(false);
  });
});
