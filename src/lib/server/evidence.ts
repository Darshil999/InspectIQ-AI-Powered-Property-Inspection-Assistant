import { createHash } from "node:crypto";
import type { Inspection, Suggestion } from "../domain";
import { PROMPT_VERSION, type Comparison } from "../comparison";
import { itemEvidence, validateAssessments, type ItemEvidence } from "../assessment-contract";
import { getEvidenceRevision } from "../inspection-workflow";

export function evidenceHash(input: ItemEvidence, model: string, promptVersion = PROMPT_VERSION) {
  return createHash("sha256")
    .update(JSON.stringify({ promptVersion, model, evidence: input }))
    .digest("hex");
}
export function isGroundedSuggestion(
  inspection: Inspection,
  row: Comparison,
  suggestion: Suggestion,
) {
  if (
    !row.requiresReview ||
    suggestion.itemId !== row.item.id ||
    suggestion.evidenceRevision !== getEvidenceRevision(inspection, row.item.id) ||
    !suggestion.model ||
    !suggestion.promptVersion ||
    !suggestion.evidenceHash
  )
    return false;
  const evidence = itemEvidence(inspection, row);
  if (
    suggestion.evidenceHash !== evidenceHash(evidence, suggestion.model, suggestion.promptVersion)
  )
    return false;
  try {
    validateAssessments({ assessments: [suggestion] }, [evidence]);
    return true;
  } catch {
    return false;
  }
}
