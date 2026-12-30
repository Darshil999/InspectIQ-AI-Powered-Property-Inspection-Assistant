import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { importWorkbook } from "../src/lib/import-workbook";
import { photoSchema } from "../src/lib/domain";
import {
  addPhotos,
  clearObservation,
  getEvidenceRevision,
  inspectionProgress,
  removePhoto,
  saveObservation,
  touchEvidence,
} from "../src/lib/inspection-workflow";

const source = readFileSync("public/samples/project-2-inspection.xlsx");
const record = () => importWorkbook(source, "sample.xlsx");
function photo(itemId = 1, phase: "move_in" | "move_out" = "move_in") {
  const id = randomUUID();
  return photoSchema.parse({
    id,
    itemId,
    phase,
    filename: `${id}.jpg`,
    mimeType: "image/jpeg",
    illustrative: true,
    attribution: "Fictional test fixture",
    permission: "Test-generated image; no person or real observation",
    sourceUrl: null,
  });
}

describe("room walkthrough and evidence revisions", () => {
  it("starts with all 26 items uninspected, rather than defaulting to a rating", () => {
    expect(inspectionProgress(record())).toMatchObject({
      total: 26,
      pending: 26,
      recorded: 0,
      rated: 0,
      notChecked: 0,
      photoPairs: 0,
    });
  });
  it("saves observations without changing any original baseline value", () => {
    const initial = record();
    const original = structuredClone(initial.baseline);
    const updated = saveObservation(initial, {
      inspectionId: initial.id,
      expectedRevision: 1,
      itemId: 2,
      rating: 4,
      note: " A few small scuffs near the hooks ",
      state: "inspected",
    });
    expect(updated.baseline).toEqual(original);
    expect(updated.observations[0]).toMatchObject({
      itemId: 2,
      rating: 4,
      note: "A few small scuffs near the hooks",
      revision: 1,
    });
    expect(initial.observations).toHaveLength(0);
    expect(inspectionProgress(updated)).toMatchObject({ recorded: 1, rated: 1, pending: 25 });
  });
  it("distinguishes a saved not-checked item from an untouched item", () => {
    const initial = record();
    const updated = saveObservation(initial, {
      inspectionId: initial.id,
      expectedRevision: 1,
      itemId: 26,
      rating: null,
      note: "Covered in snow, not checked",
      state: "not_checked",
    });
    expect(inspectionProgress(updated)).toMatchObject({
      recorded: 1,
      rated: 0,
      notChecked: 1,
      pending: 25,
    });
    expect(updated.observations[0].rating).toBeNull();
  });
  it.each([
    { rating: null, note: "", state: "inspected" as const },
    { rating: null, note: "   ", state: "not_checked" as const },
    { rating: 4, note: "Reason", state: "not_checked" as const },
  ])("rejects invalid missing-rating combinations", (input) => {
    const initial = record();
    expect(() =>
      saveObservation(initial, {
        inspectionId: initial.id,
        expectedRevision: 1,
        itemId: 1,
        ...input,
      }),
    ).toThrow();
  });
  it("does not fill a missing baseline rating when move-out is recorded", () => {
    const initial = record();
    const updated = saveObservation(initial, {
      inspectionId: initial.id,
      expectedRevision: 1,
      itemId: 22,
      rating: 3,
      note: "Three dents and a long scratch",
      state: "inspected",
    });
    expect(updated.baseline.find((item) => item.id === 22)?.rating).toBeNull();
    expect(updated.observations[0].rating).toBe(3);
    expect(updated.suggestions).toEqual([]);
  });
  it("makes unchanged repeated saves idempotent", () => {
    const initial = record();
    const input = {
      inspectionId: initial.id,
      expectedRevision: 1,
      itemId: 1,
      rating: 5,
      note: "",
      state: "inspected" as const,
    };
    const updated = saveObservation(initial, input);
    expect(saveObservation(updated, input)).toBe(updated);
  });
  it("clears a saved entry back to pending while preserving its photographs", () => {
    const initial = record();
    const observed = saveObservation(initial, {
      inspectionId: initial.id,
      expectedRevision: 1,
      itemId: 1,
      rating: 5,
      note: "",
      state: "inspected",
    });
    const withPhoto = addPhotos(observed, [photo()]);
    const cleared = clearObservation(withPhoto, 1);
    expect(inspectionProgress(cleared)).toMatchObject({ pending: 26, recorded: 0 });
    expect(cleared.photos).toHaveLength(1);
    expect(getEvidenceRevision(cleared, 1)).toBeGreaterThan(getEvidenceRevision(withPhoto, 1));
  });
  it("invalidates only the affected item's future AI suggestion and human decision", () => {
    const initial = record();
    for (const itemId of [1, 2]) {
      initial.suggestions.push({
        itemId,
        evidenceRevision: 1,
        status: "suggested",
        label: "normal_wear",
        explanation: "Test fixture only, not a model result",
        evidence: [],
        model: "test-only",
        promptVersion: "test-only",
        evidenceHash: "test-only",
        uncertainty: "",
        runId: "fixture",
        createdAt: new Date().toISOString(),
      });
      initial.decisions.push({
        itemId,
        evidenceRevision: 1,
        label: "normal_wear",
        outcome: "accepted",
        reason: "Test fixture",
        originalSuggestion: null,
        decidedAt: new Date().toISOString(),
      });
    }
    const updated = touchEvidence(initial, 1);
    expect(updated.suggestions.map((entry) => entry.itemId)).toEqual([2]);
    expect(updated.decisions.map((entry) => entry.itemId)).toEqual([2]);
    expect(initial.suggestions).toHaveLength(2);
  });
  it("counts paired items, not individual images, and never counts a photo as an observation", () => {
    const initial = record();
    const updated = addPhotos(initial, [
      photo(1),
      photo(1),
      photo(1, "move_out"),
      photo(9),
      photo(9, "move_out"),
      photo(12),
      photo(12, "move_out"),
    ]);
    expect(inspectionProgress(updated)).toMatchObject({ photoPairs: 3, recorded: 0, pending: 26 });
    expect(
      inspectionProgress(
        removePhoto(
          updated,
          updated.photos.find((entry) => entry.itemId === 9 && entry.phase === "move_out")!.id,
        ),
      ).photoPairs,
    ).toBe(2);
  });
  it("enforces three photos per date and rejects unrelated item IDs", () => {
    const initial = record();
    expect(() => addPhotos(initial, [photo(), photo(), photo(), photo()])).toThrow("at most three");
    expect(() => addPhotos(initial, [photo(999)])).toThrow("unknown inspection item");
    expect(() => clearObservation(initial, 999)).toThrow("not part");
  });
});
