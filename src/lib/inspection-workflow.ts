import { z } from "zod";
import { observationSchema, type Inspection, type Photo } from "./domain";

export class WorkflowError extends Error {
  constructor(
    message: string,
    public status = 422,
  ) {
    super(message);
  }
}

export const mutationVersionSchema = z.object({
  inspectionId: z.string().uuid(),
  expectedRevision: z.number().int().positive(),
});
export const observationInputSchema = mutationVersionSchema.extend({
  itemId: z.number().int().positive(),
  rating: z.number().int().min(1).max(5).nullable(),
  note: z.string().max(4000),
  state: z.enum(["inspected", "not_checked"]),
});

export function getEvidenceRevision(inspection: Inspection, itemId: number) {
  return (
    inspection.evidenceRevisions[String(itemId)] ??
    inspection.observations.find((entry) => entry.itemId === itemId)?.revision ??
    0
  );
}

export function touchEvidence(inspection: Inspection, itemId: number): Inspection {
  return {
    ...inspection,
    evidenceRevisions: {
      ...inspection.evidenceRevisions,
      [itemId]: getEvidenceRevision(inspection, itemId) + 1,
    },
    suggestions: inspection.suggestions.filter((entry) => entry.itemId !== itemId),
    decisions: inspection.decisions.filter((entry) => entry.itemId !== itemId),
    assessmentFailures: inspection.assessmentFailures.filter((entry) => entry.itemId !== itemId),
  };
}

export function saveObservation(
  inspection: Inspection,
  input: z.infer<typeof observationInputSchema>,
  now = new Date(),
): Inspection {
  if (!inspection.baseline.some((item) => item.id === input.itemId))
    throw new WorkflowError("This item is not part of the current inspection.", 404);
  const observation = observationSchema.safeParse({
    itemId: input.itemId,
    rating: input.rating,
    note: input.note.trim(),
    state: input.state,
    revision: getEvidenceRevision(inspection, input.itemId) + 1,
    savedAt: now.toISOString(),
  });
  if (!observation.success) throw new WorkflowError(observation.error.issues[0].message);
  const previous = inspection.observations.find((entry) => entry.itemId === input.itemId);
  if (
    previous &&
    previous.rating === observation.data.rating &&
    previous.note === observation.data.note &&
    previous.state === observation.data.state
  )
    return inspection;
  const updated = touchEvidence(inspection, input.itemId);
  return {
    ...updated,
    observations: [
      ...updated.observations.filter((entry) => entry.itemId !== input.itemId),
      observation.data,
    ],
  };
}

export function clearObservation(inspection: Inspection, itemId: number): Inspection {
  if (!inspection.baseline.some((item) => item.id === itemId))
    throw new WorkflowError("This item is not part of the current inspection.", 404);
  const updated = touchEvidence(inspection, itemId);
  return {
    ...updated,
    observations: updated.observations.filter((entry) => entry.itemId !== itemId),
  };
}

export function addPhotos(inspection: Inspection, photos: Photo[]): Inspection {
  for (const photo of photos) {
    if (!inspection.baseline.some((item) => item.id === photo.itemId))
      throw new WorkflowError("The photograph refers to an unknown inspection item.", 404);
    const count = [...inspection.photos, ...photos].filter(
      (entry) => entry.itemId === photo.itemId && entry.phase === photo.phase,
    ).length;
    if (count > 3)
      throw new WorkflowError(
        "Use at most three photos per item and inspection date. Remove a photo before adding another.",
      );
  }
  let updated = { ...inspection, photos: [...inspection.photos, ...photos] };
  for (const itemId of new Set(photos.map((photo) => photo.itemId)))
    updated = touchEvidence(updated, itemId);
  return updated;
}

export function removePhoto(inspection: Inspection, photoId: string): Inspection {
  const photo = inspection.photos.find((entry) => entry.id === photoId);
  if (!photo) throw new WorkflowError("This photograph no longer belongs to the inspection.", 404);
  return touchEvidence(
    { ...inspection, photos: inspection.photos.filter((entry) => entry.id !== photoId) },
    photo.itemId,
  );
}

export function inspectionProgress(inspection: Inspection) {
  const rated = inspection.observations.filter((entry) => entry.state === "inspected").length;
  const notChecked = inspection.observations.filter(
    (entry) => entry.state === "not_checked",
  ).length;
  const recorded = rated + notChecked;
  const photoPairs = inspection.baseline.filter(
    (item) =>
      inspection.photos.some((photo) => photo.itemId === item.id && photo.phase === "move_in") &&
      inspection.photos.some((photo) => photo.itemId === item.id && photo.phase === "move_out"),
  ).length;
  return {
    total: inspection.baseline.length,
    recorded,
    rated,
    notChecked,
    pending: inspection.baseline.length - recorded,
    percent: Math.round((recorded / inspection.baseline.length) * 100),
    photoPairs,
  };
}
