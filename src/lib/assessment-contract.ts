import { z } from "zod";
import { labelSchema } from "./domain";
import { type Comparison } from "./comparison";
import type { Inspection } from "./domain";
import { getEvidenceRevision, WorkflowError } from "./inspection-workflow";

export const evidenceFieldSchema = z.enum([
  "ageAtMoveIn",
  "moveInNote",
  "moveOutNote",
  "ratings",
  "dates",
]);
export const assessmentOutputSchema = z.object({
  assessments: z
    .array(
      z.object({
        itemId: z.number().int().positive(),
        status: z.enum(["suggested", "needs_review", "insufficient_evidence"]),
        label: labelSchema.nullable(),
        explanation: z.string().min(15).max(900),
        evidence: z
          .array(z.object({ field: evidenceFieldSchema, quote: z.string().min(2).max(4000) }))
          .min(1)
          .max(6),
        uncertainty: z.string().max(600),
      }),
    )
    .min(1)
    .max(10),
});
export type AssessmentOutput = z.infer<typeof assessmentOutputSchema>["assessments"][number];

export function itemEvidence(inspection: Inspection, row: Comparison) {
  const days = Math.round(
    (Date.parse(inspection.moveOutDate) - Date.parse(inspection.moveInDate)) / 86400000,
  );
  return {
    itemId: row.item.id,
    room: row.item.room,
    item: row.item.name,
    evidenceRevision: getEvidenceRevision(inspection, row.item.id),
    change: row.change,
    noteConflict: row.noteConflict,
    fields: {
      ageAtMoveIn: row.item.ageAtMoveIn,
      moveInNote: row.item.note,
      moveOutNote: row.observation?.note ?? "",
      ratings: `Move-in: ${row.item.rating ?? "missing"}/5; Move-out: ${row.observation?.rating ?? "missing"}/5`,
      dates: `Move-in: ${inspection.moveInDate}; Move-out: ${inspection.moveOutDate}; Tenancy: ${days} days`,
    },
    // Photo content is not sent to the model; changes still invalidate dependent review state.
    photoEvidence: row.photos.map((photo) => ({
      id: photo.id,
      phase: photo.phase,
      illustrative: photo.illustrative,
      caption: photo.caption,
    })),
  };
}
export type ItemEvidence = ReturnType<typeof itemEvidence>;

export function validateAssessments(output: unknown, inputs: ItemEvidence[]) {
  const parsed = assessmentOutputSchema.safeParse(output);
  const invalid = () =>
    new WorkflowError(
      "Gemini's assessment failed evidence or business-rule validation. No results from this batch were accepted.",
      502,
    );
  if (!parsed.success) throw invalid();
  const results = parsed.data.assessments;
  if (
    results.length !== inputs.length ||
    new Set(results.map((result) => result.itemId)).size !== results.length
  )
    throw invalid();
  for (const result of results) {
    const source = inputs.find((input) => input.itemId === result.itemId);
    if (
      !source ||
      !["deteriorated", "unchanged"].includes(source.change) ||
      (source.change === "unchanged" && !source.noteConflict)
    )
      throw invalid();
    if (result.evidence.some((evidence) => !source.fields[evidence.field].includes(evidence.quote)))
      throw invalid();
    if (result.status === "suggested" && (!result.label || source.noteConflict)) throw invalid();
    if (result.status === "insufficient_evidence" && result.label !== null) throw invalid();
    if (result.status !== "suggested" && !result.uncertainty.trim()) throw invalid();
    if (
      result.label &&
      (!result.evidence.some((e) => e.field === "moveOutNote") ||
        !result.evidence.some((e) => ["ageAtMoveIn", "ratings", "dates"].includes(e.field)))
    )
      throw invalid();
    if (
      !source.fields.moveOutNote.trim() &&
      (result.status !== "insufficient_evidence" || result.label !== null)
    )
      throw invalid();
    if (
      /[$€£]|\b(?:evict|eviction|deduct|deduction|compensation|liable|liability|charge|charges|charged|chargeable|pay|payment|reimburse|reimbursement|penalty|fees|dollars|euros)\b|\b(?:tenant|resident|landlord|occupant)\s+(?:owes|is responsible|caused)\b/i.test(
        `${result.explanation} ${result.uncertainty}`,
      )
    )
      throw invalid();
  }
  return results;
}
