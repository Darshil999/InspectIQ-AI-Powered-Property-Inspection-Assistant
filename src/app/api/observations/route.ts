import { NextResponse } from "next/server";
import { z } from "zod";
import {
  clearObservation,
  mutationVersionSchema,
  observationInputSchema,
  saveObservation,
  WorkflowError,
} from "@/lib/inspection-workflow";
import { errorResponse, readJson, requireSameOrigin } from "@/lib/server/http";
import { editableInspection } from "@/lib/server/inspection-mutations";
import { inspectionStore } from "@/lib/server/store";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const denied = requireSameOrigin(request);
  if (denied) return denied;
  try {
    const input = observationInputSchema.safeParse(await readJson(request));
    if (!input.success) throw new WorkflowError(input.error.issues[0].message);
    const current = await editableInspection(input.data.inspectionId, input.data.expectedRevision);
    const updated = saveObservation(current, input.data);
    const inspection =
      updated === current ? current : await inspectionStore.write(updated, current.revision);
    return NextResponse.json({ inspection });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(request: Request) {
  const denied = requireSameOrigin(request);
  if (denied) return denied;
  try {
    const input = mutationVersionSchema
      .extend({ itemId: z.number().int().positive() })
      .safeParse(await readJson(request));
    if (!input.success) throw new WorkflowError("The inspection/item reference is invalid.", 400);
    const current = await editableInspection(input.data.inspectionId, input.data.expectedRevision);
    return NextResponse.json({
      inspection: await inspectionStore.write(
        clearObservation(current, input.data.itemId),
        current.revision,
      ),
    });
  } catch (error) {
    return errorResponse(error);
  }
}
