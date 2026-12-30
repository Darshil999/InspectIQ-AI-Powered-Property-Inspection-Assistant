import { z } from "zod";
import { decisionSchema, labelSchema, type Inspection } from "./domain";
import { compareInspection, currentDecision, currentSuggestion } from "./comparison";
import { getEvidenceRevision, mutationVersionSchema, WorkflowError } from "./inspection-workflow";

export const reviewInputSchema = mutationVersionSchema.extend({
  itemId: z.number().int().positive(),
  evidenceRevision: z.number().int().positive(),
  outcome: z.enum(["accepted", "corrected", "follow_up", "manual"]),
  label: labelSchema.nullable(),
  reason: z.string().max(2000),
  suggestionRunId: z.string().nullable(),
});
export function saveDecision(
  inspection: Inspection,
  input: z.infer<typeof reviewInputSchema>,
  model: string,
  now = new Date(),
): Inspection {
  const row = compareInspection(inspection).find((row) => row.item.id === input.itemId);
  if (!row) throw new WorkflowError("This inspection item does not exist.", 404);
  if (!row.requiresReview)
    throw new WorkflowError(
      "This item needs no deterioration label. Improved, missing-rating and uninspected items cannot be labeled.",
    );
  if (input.evidenceRevision !== getEvidenceRevision(inspection, input.itemId))
    throw new WorkflowError(
      "The evidence changed. Reload and review the current observations.",
      409,
    );
  const suggestion = currentSuggestion(inspection, input.itemId, model);
  if (input.suggestionRunId !== (suggestion?.runId ?? null))
    throw new WorkflowError(
      "The AI assessment changed. Reload it before saving this decision.",
      409,
    );
  if (input.outcome === "follow_up") {
    if (input.label !== null || !input.reason.trim())
      throw new WorkflowError("Follow-up needs a reason and no final category.");
  } else if (!input.label) throw new WorkflowError("Choose a final condition category.");
  if (
    input.outcome === "accepted" &&
    (!suggestion || suggestion.status !== "suggested" || suggestion.label !== input.label)
  )
    throw new WorkflowError(
      "Only an evidence-current, supported AI suggestion can be accepted unchanged.",
    );
  if (input.outcome === "corrected" && (!suggestion?.label || suggestion.label === input.label))
    throw new WorkflowError("A correction must change the existing AI category.");
  if (input.outcome !== "accepted" && !input.reason.trim())
    throw new WorkflowError(
      "Explain this correction, manual decision or follow-up for the report.",
    );
  const decision = decisionSchema.parse({
    itemId: input.itemId,
    evidenceRevision: input.evidenceRevision,
    label: input.label,
    outcome: input.outcome,
    reason: input.reason.trim(),
    decidedAt: now.toISOString(),
    originalSuggestion: suggestion ?? null,
  });
  const previous = currentDecision(inspection, input.itemId);
  if (
    previous &&
    previous.label === decision.label &&
    previous.outcome === decision.outcome &&
    previous.reason === decision.reason
  )
    return inspection;
  return {
    ...inspection,
    decisions: [...inspection.decisions.filter((d) => d.itemId !== input.itemId), decision],
  };
}
