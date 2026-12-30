import { inspectionStore, RevisionConflictError } from "./store";
import { WorkflowError } from "../inspection-workflow";

export async function editableInspection(inspectionId: string, expectedRevision: number) {
  const inspection = await inspectionStore.read();
  if (!inspection)
    throw new WorkflowError("Import a move-in workbook before recording the inspection.", 404);
  if (inspection.id !== inspectionId || inspection.revision !== expectedRevision)
    throw new RevisionConflictError(
      "This inspection changed in another window. Reload saved data before trying again; your unsaved form has not been submitted.",
    );
  return inspection;
}
