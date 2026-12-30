import { describe, expect, it } from "vitest";
import { compareInspection, comparisonSummary } from "../src/lib/comparison";
import { sampleInspection } from "./fixtures/inspection";
describe("independent deterministic comparison", () => {
  it("reconciles all 26 supplied items without changing the observations", () => {
    const inspection = sampleInspection(),
      before = JSON.stringify(inspection);
    expect(comparisonSummary(inspection)).toMatchObject({
      total: 26,
      deteriorated: 18,
      unchanged: 5,
      improved: 1,
      cannot_compare: 2,
      uninspected: 0,
      conflicts: 1,
      reviewRequired: 19,
    });
    expect(
      compareInspection(inspection)
        .filter((r) => r.change === "deteriorated")
        .map((r) => r.item.id),
    ).toEqual([2, 3, 4, 5, 6, 7, 9, 11, 13, 14, 15, 17, 18, 19, 20, 23, 24, 25]);
    expect(JSON.stringify(inspection)).toBe(before);
  });
  it("uses stable IDs rather than list order", () => {
    const inspection = sampleInspection();
    const expected = compareInspection(inspection).map((r) => [r.item.id, r.change]);
    inspection.observations.reverse();
    expect(compareInspection(inspection).map((r) => [r.item.id, r.change])).toEqual(expected);
  });
  it("surfaces the new sink chip while keeping its rating equal", () => {
    const row = compareInspection(sampleInspection()).find((r) => r.item.id === 16)!;
    expect(row).toMatchObject({
      change: "unchanged",
      delta: 0,
      notesChanged: true,
      noteConflict: true,
      requiresReview: true,
    });
    expect(row.observation?.note).toContain("chip");
  });
  it("never labels improvements or either kind of missing rating", () => {
    const rows = compareInspection(sampleInspection());
    expect(rows.find((r) => r.item.id === 12)).toMatchObject({
      change: "improved",
      requiresReview: false,
    });
    expect(rows.filter((r) => r.change === "cannot_compare").map((r) => r.item.id)).toEqual([
      22, 26,
    ]);
    expect(rows.filter((r) => r.change === "cannot_compare").every((r) => !r.requiresReview)).toBe(
      true,
    );
  });
  it("distinguishes untouched items from explicitly recorded missing ratings", () => {
    const inspection = sampleInspection();
    inspection.observations = inspection.observations.filter((o) => o.itemId !== 25);
    expect(compareInspection(inspection).find((r) => r.item.id === 25)?.change).toBe("uninspected");
    expect(compareInspection(inspection).find((r) => r.item.id === 26)?.change).toBe(
      "cannot_compare",
    );
  });
  it("ignores casing, punctuation and whitespace differences while conservatively flagging new text", () => {
    const inspection = sampleInspection();
    const item = inspection.baseline[0];
    item.note = "Light scuff.";
    inspection.observations.find((o) => o.itemId === item.id)!.note = " LIGHT   SCUFF! ";
    expect(compareInspection(inspection)[0]).toMatchObject({
      notesChanged: false,
      noteConflict: false,
    });
  });
});
