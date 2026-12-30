import { NextResponse } from "next/server";
import { reviewInputSchema, saveDecision } from "@/lib/review";
import { errorResponse, readJson, requireSameOrigin } from "@/lib/server/http";
import { editableInspection } from "@/lib/server/inspection-mutations";
import { inspectionStore } from "@/lib/server/store";
import { geminiConfiguration } from "@/lib/server/gemini";
import { mutationVersionSchema, WorkflowError } from "@/lib/inspection-workflow";
import { z } from "zod";
import { compareInspection } from "@/lib/comparison";
import { isGroundedSuggestion } from "@/lib/server/evidence";
export const runtime = "nodejs";
export async function POST(request: Request) {
  const denied = requireSameOrigin(request);
  if (denied) return denied;
  try {
    const input = reviewInputSchema.safeParse(await readJson(request));
    if (!input.success) throw new WorkflowError(input.error.issues[0].message);
    const current = await editableInspection(input.data.inspectionId, input.data.expectedRevision);
    const updated = saveDecision(current, input.data, geminiConfiguration().model);
    return NextResponse.json({
      inspection:
        updated === current ? current : await inspectionStore.write(updated, current.revision),
    });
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
    if (!current.baseline.some((item) => item.id === input.data.itemId))
      throw new WorkflowError("This inspection item does not exist.", 404);
    return NextResponse.json({
      inspection: await inspectionStore.write(
        {
          ...current,
          decisions: current.decisions.filter((d) => d.itemId !== input.data.itemId),
          suggestions: current.suggestions.filter(
            (s) =>
              s.itemId !== input.data.itemId ||
              isGroundedSuggestion(
                current,
                compareInspection(current).find((row) => row.item.id === s.itemId)!,
                s,
              ),
          ),
        },
        current.revision,
      ),
    });
  } catch (error) {
    return errorResponse(error);
  }
}
