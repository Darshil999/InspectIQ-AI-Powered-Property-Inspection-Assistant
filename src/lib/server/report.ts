import sharp from "sharp";
import { z } from "zod";
import { inspectionSchema, type Inspection, type Decision, type Suggestion } from "../domain";
import {
  compareInspection,
  comparisonSummary,
  PROMPT_VERSION,
  type Comparison,
} from "../comparison";
import { getEvidenceRevision, mutationVersionSchema, WorkflowError } from "../inspection-workflow";
import { inspectionDataDirectory, inspectionStore } from "./store";
import { readPhoto } from "./photos";
import { isGroundedSuggestion } from "./evidence";
import { renderReport } from "./report-html";

export type ReportMode = "draft" | "final";
export type EmbeddedPhoto = { dataUrl: string | null; error?: string };
export type ReportImages = Record<string, EmbeddedPhoto>;
export type ReportIssue = { code: string; message: string; itemId?: number };
export type ReportRow = Comparison & {
  decision: Decision | null;
  ai: Suggestion | null;
  invalidDecision: boolean;
  excludedAI: boolean;
};
export type ReportReadiness = {
  ready: boolean;
  total: number;
  rooms: number;
  recorded: number;
  reviewRequired: number;
  reviewed: number;
  pendingReviewIds: number[];
  invalidReviewIds: number[];
  uninspectedIds: number[];
  photoPairs: number;
  requiredPhotoPairs: number;
  missingPhotoIds: string[];
  unsafeIds: number[];
  followUpIds: number[];
  missingRatingIds: number[];
  staleAIIds: number[];
  blockers: ReportIssue[];
  warnings: ReportIssue[];
  verificationOnly: boolean;
  humanCounts: { normal_wear: number; damage: number; maintenance: number; follow_up: number };
};
export type ReportSnapshot = {
  inspection: Inspection;
  rows: ReportRow[];
  images: ReportImages;
  readiness: ReportReadiness;
  mode: ReportMode;
  generatedAt: string;
  reportId: string;
};
export const MAX_REPORT_IMAGE_BYTES = 32 * 1024 * 1024;
export const reportRequestSchema = mutationVersionSchema.extend({
  mode: z.enum(["draft", "final"]),
});

export class ReportNotReadyError extends WorkflowError {
  readonly readiness: ReportReadiness;
  constructor(readiness: ReportReadiness) {
    super(
      "Final export is blocked. Complete the pending inspection/reviews and required readable photo pairs; draft preview remains available.",
      422,
    );
    this.readiness = readiness;
  }
}

export function reportRows(inspection: Inspection): ReportRow[] {
  return compareInspection(inspection).map((row) => {
    const rawDecision = inspection.decisions.find((d) => d.itemId === row.item.id);
    const rawAI = inspection.suggestions.find((s) => s.itemId === row.item.id);
    const currentAI =
      rawAI &&
      rawAI.promptVersion === PROMPT_VERSION &&
      isGroundedSuggestion(inspection, row, rawAI)
        ? rawAI
        : null;
    let decision: Decision | null = null;
    if (
      rawDecision &&
      row.requiresReview &&
      rawDecision.evidenceRevision === getEvidenceRevision(inspection, row.item.id)
    ) {
      const original = rawDecision.originalSuggestion;
      const linkedValid = !original || isGroundedSuggestion(inspection, row, original);
      const finalLabel = rawDecision.label !== null;
      const reason = !!rawDecision.reason.trim();
      const outcomeValid =
        rawDecision.outcome === "follow_up"
          ? !finalLabel && reason
          : rawDecision.outcome === "manual"
            ? finalLabel && reason
            : rawDecision.outcome === "accepted"
              ? finalLabel &&
                !!original &&
                original.status === "suggested" &&
                original.label === rawDecision.label
              : finalLabel && reason && !!original?.label && original.label !== rawDecision.label;
      if (linkedValid && outcomeValid) decision = rawDecision;
    }
    return {
      ...row,
      decision,
      ai: decision?.originalSuggestion ?? currentAI,
      invalidDecision: !!rawDecision && !decision,
      excludedAI: !!rawAI && !currentAI,
    };
  });
}

export function reportReadiness(inspection: Inspection, images: ReportImages): ReportReadiness {
  const rows = reportRows(inspection),
    required = rows.filter((row) => row.requiresReview),
    pending = required.filter((row) => !row.decision);
  const uninspectedIds = rows
    .filter((row) => row.change === "uninspected")
    .map((row) => row.item.id);
  const invalidReviewIds = rows.filter((row) => row.invalidDecision).map((row) => row.item.id);
  const missingPhotoIds = inspection.photos
    .filter((photo) => !images[photo.id]?.dataUrl)
    .map((photo) => photo.id);
  const photoPairs = rows.filter((row) =>
    ["move_in", "move_out"].every((phase) =>
      row.photos.some((photo) => photo.phase === phase && !!images[photo.id]?.dataUrl),
    ),
  ).length;
  const unsafeIds = rows.filter((row) => row.observation?.rating === 1).map((row) => row.item.id);
  const followUpIds = rows
    .filter((row) => row.decision?.outcome === "follow_up")
    .map((row) => row.item.id);
  const missingRatingIds = rows
    .filter((row) => row.change === "cannot_compare")
    .map((row) => row.item.id);
  const staleAIIds = rows.filter((row) => row.excludedAI).map((row) => row.item.id);
  const blockers: ReportIssue[] = [],
    warnings: ReportIssue[] = [];
  if (rows.length < 26)
    blockers.push({
      code: "minimum_items",
      message: `${rows.length} original items loaded; the project requires at least 26.`,
    });
  for (const itemId of uninspectedIds)
    blockers.push({
      code: "uninspected",
      itemId,
      message: "No move-out observation has been saved.",
    });
  for (const row of pending)
    blockers.push({
      code: row.invalidDecision ? "invalid_review" : "pending_review",
      itemId: row.item.id,
      message: row.invalidDecision
        ? "The saved decision is outdated or invalid. Reopen and review current evidence."
        : "A human decision or explicit reasoned follow-up is still required.",
    });
  for (const row of rows.filter((row) => row.invalidDecision && !row.requiresReview))
    blockers.push({
      code: "ineligible_review",
      itemId: row.item.id,
      message:
        "A saved label is not applicable to this condition. Reopen the review before final export.",
    });
  if (photoPairs < 3)
    blockers.push({
      code: "photo_pairs",
      message: `${photoPairs} complete readable photo pairs; at least three are required.`,
    });
  if (missingPhotoIds.length)
    blockers.push({
      code: "unreadable_photos",
      message: `${missingPhotoIds.length} referenced photograph(s) are unreadable, missing or exceed the export size limit. Restore or remove them.`,
    });
  for (const row of rows) {
    if (row.change === "cannot_compare")
      warnings.push({ code: "missing_rating", itemId: row.item.id, message: row.missingReason! });
    if (row.noteConflict)
      warnings.push({
        code: "note_conflict",
        itemId: row.item.id,
        message: "The note contains new information while the rating remains unchanged.",
      });
    if (row.decision?.outcome === "follow_up")
      warnings.push({ code: "follow_up", itemId: row.item.id, message: row.decision.reason });
    if (row.observation?.rating === 1)
      warnings.push({
        code: "unsafe_rating",
        itemId: row.item.id,
        message:
          "An unsafe move-out rating was recorded. Prompt on-site human attention is needed; this does not establish a cause.",
      });
    if (
      !["move_in", "move_out"].every((phase) =>
        row.photos.some((photo) => photo.phase === phase && images[photo.id]?.dataUrl),
      )
    )
      warnings.push({
        code: "missing_pair",
        itemId: row.item.id,
        message: "A complete photo pair is not available for this item.",
      });
    if (row.excludedAI)
      warnings.push({
        code: "stale_ai",
        itemId: row.item.id,
        message:
          "An outdated or invalid AI suggestion is excluded from the current report evidence.",
      });
  }
  const humanCounts = { normal_wear: 0, damage: 0, maintenance: 0, follow_up: 0 };
  for (const row of rows)
    if (row.decision?.outcome === "follow_up") humanCounts.follow_up++;
    else if (row.decision?.label) humanCounts[row.decision.label]++;
  return {
    ready: !blockers.length,
    total: rows.length,
    rooms: new Set(rows.map((row) => row.item.room)).size,
    recorded: rows.length - uninspectedIds.length,
    reviewRequired: required.length,
    reviewed: required.length - pending.length,
    pendingReviewIds: pending.map((row) => row.item.id),
    invalidReviewIds,
    uninspectedIds,
    photoPairs,
    requiredPhotoPairs: 3,
    missingPhotoIds,
    unsafeIds,
    followUpIds,
    missingRatingIds,
    staleAIIds,
    blockers,
    warnings,
    verificationOnly: inspection.verificationOnly,
    humanCounts,
  };
}

export async function embedReportPhotos(
  inspection: Inspection,
  directory = inspectionDataDirectory,
): Promise<ReportImages> {
  const images: ReportImages = {};
  let total = 0;
  for (const photo of inspection.photos) {
    try {
      const bytes = await readPhoto(directory, inspection.id, photo.id);
      if (total + bytes.length > MAX_REPORT_IMAGE_BYTES) throw Error("size");
      if (photo.byteSize && photo.byteSize !== bytes.length) throw Error("changed file");
      const processor = sharp(bytes, { failOn: "warning", limitInputPixels: 40_000_000 }),
        metadata = await processor.metadata();
      if (
        !["jpeg", "png", "webp"].includes(metadata.format ?? "") ||
        metadata.exif ||
        metadata.xmp ||
        (metadata.pages ?? 1) > 1
      )
        throw Error("unsupported file");
      await processor.stats();
      total += bytes.length;
      images[photo.id] = {
        dataUrl: `data:image/${metadata.format};base64,${bytes.toString("base64")}`,
      };
    } catch {
      images[photo.id] = {
        dataUrl: null,
        error:
          "Photograph unavailable or invalid. Restore it or remove its reference before final export.",
      };
    }
  }
  return images;
}

type Store = Pick<typeof inspectionStore, "read">;
export async function generateReport(
  input: z.infer<typeof reportRequestSchema>,
  options: { store?: Store; directory?: string; now?: Date } = {},
) {
  const store = options.store ?? inspectionStore;
  const saved = await store.read();
  if (!saved)
    throw new WorkflowError("Import and complete an inspection before generating a report.", 404);
  if (saved.id !== input.inspectionId || saved.revision !== input.expectedRevision)
    throw new WorkflowError(
      "The inspection changed. Reload its current evidence and decisions before exporting.",
      409,
    );
  const inspection = inspectionSchema.parse(saved),
    images = await embedReportPhotos(inspection, options.directory);
  const readiness = reportReadiness(inspection, images);
  if (input.mode === "final" && !readiness.ready) throw new ReportNotReadyError(readiness);
  const snapshot: ReportSnapshot = {
    inspection,
    rows: reportRows(inspection),
    images,
    readiness,
    mode: input.mode,
    generatedAt: (options.now ?? new Date()).toISOString(),
    reportId: `IQ-${inspection.id.slice(0, 8).toUpperCase()}-R${inspection.revision}`,
  };
  const html = renderReport(snapshot);
  const latest = await store.read();
  if (!latest || latest.id !== inspection.id || latest.revision !== inspection.revision)
    throw new WorkflowError(
      "The inspection changed while the report was being built. Reload and regenerate the report; no outdated final was exported.",
      409,
    );
  const slug = `${inspection.property.name}-${inspection.property.unit}`
    .normalize("NFKD")
    .replace(/[^a-zA-Z0-9-]+/g, "-")
    .toLowerCase()
    .slice(0, 70);
  const date = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Toronto",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  })
    .format(new Date(snapshot.generatedAt))
    .replace(/[^0-9-]/g, "-");
  return {
    html,
    filename: `inspectiq-${slug}-${inspection.verificationOnly ? "verification-" : ""}${input.mode}-${date}.html`,
    readiness,
    snapshot: {
      inspectionId: inspection.id,
      revision: inspection.revision,
      mode: input.mode,
      generatedAt: snapshot.generatedAt,
      reportId: snapshot.reportId,
    },
  };
}
export { comparisonSummary };
