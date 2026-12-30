import type { Inspection } from "./domain";
import { getEvidenceRevision } from "./inspection-workflow";

export const PROMPT_VERSION = "inspectiq-classification-v2";
export const labelNames = {
  normal_wear: "Normal wear",
  damage: "Damage",
  maintenance: "Maintenance",
} as const;
export const changeNames = {
  deteriorated: "Deteriorated",
  unchanged: "Same rating",
  improved: "Improved",
  cannot_compare: "Cannot compare",
  uninspected: "Not yet inspected",
} as const;
export type Change = keyof typeof changeNames;
const normalizeNote = (note: string) =>
  note
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[.,;:!?]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

export function compareInspection(inspection: Inspection) {
  const observations = new Map(inspection.observations.map((entry) => [entry.itemId, entry]));
  return inspection.baseline.map((item) => {
    const observation = observations.get(item.id);
    const change: Change = !observation
      ? "uninspected"
      : item.rating === null || observation.rating === null
        ? "cannot_compare"
        : observation.rating < item.rating
          ? "deteriorated"
          : observation.rating > item.rating
            ? "improved"
            : "unchanged";
    const notesChanged =
      !!observation && normalizeNote(item.note) !== normalizeNote(observation.note);
    // Conservative text-change signal, not a claim that any new wording proves damage.
    const newNote = normalizeNote(observation?.note ?? "");
    const noteConflict =
      change === "unchanged" &&
      notesChanged &&
      !!newNote &&
      !normalizeNote(item.note).includes(newNote);
    return {
      item,
      observation,
      change,
      notesChanged,
      noteConflict,
      delta:
        observation?.rating != null && item.rating != null
          ? observation.rating - item.rating
          : null,
      requiresReview: change === "deteriorated" || noteConflict,
      missingReason: !observation
        ? "No move-out observation has been saved."
        : item.rating === null && observation.rating === null
          ? "Both inspection ratings are missing."
          : item.rating === null
            ? "The original move-in rating is missing."
            : observation.rating === null
              ? "The move-out item was explicitly not checked."
              : null,
      photos: inspection.photos.filter((photo) => photo.itemId === item.id),
    };
  });
}
export type Comparison = ReturnType<typeof compareInspection>[number];

export function currentSuggestion(inspection: Inspection, itemId: number, model?: string) {
  return inspection.suggestions.find(
    (entry) =>
      entry.itemId === itemId &&
      entry.evidenceRevision === getEvidenceRevision(inspection, itemId) &&
      entry.promptVersion === PROMPT_VERSION &&
      !!entry.evidenceHash &&
      (!model || entry.model === model),
  );
}
export function currentDecision(inspection: Inspection, itemId: number) {
  return inspection.decisions.find(
    (entry) =>
      entry.itemId === itemId && entry.evidenceRevision === getEvidenceRevision(inspection, itemId),
  );
}
export function comparisonSummary(inspection: Inspection) {
  const rows = compareInspection(inspection);
  const count = (change: Change) => rows.filter((row) => row.change === change).length;
  const review = rows.filter((row) => row.requiresReview);
  const decided = review.filter((row) => currentDecision(inspection, row.item.id));
  return {
    total: rows.length,
    deteriorated: count("deteriorated"),
    unchanged: count("unchanged"),
    improved: count("improved"),
    cannot_compare: count("cannot_compare"),
    uninspected: count("uninspected"),
    notesChanged: rows.filter((row) => row.notesChanged).length,
    conflicts: rows.filter((row) => row.noteConflict).length,
    reviewRequired: review.length,
    reviewed: decided.length,
    followUp: decided.filter(
      (row) => currentDecision(inspection, row.item.id)?.outcome === "follow_up",
    ).length,
    remaining: review.length - decided.length,
  };
}
