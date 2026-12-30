import { NextResponse } from "next/server";
import { mutationVersionSchema, removePhoto, WorkflowError } from "@/lib/inspection-workflow";
import { errorResponse, readJson, requireSameOrigin } from "@/lib/server/http";
import { editableInspection } from "@/lib/server/inspection-mutations";
import { inspectionDataDirectory, inspectionStore } from "@/lib/server/store";
import { deletePhotoFile, readPhoto } from "@/lib/server/photos";

export const runtime = "nodejs";
type Context = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: Context) {
  try {
    const { id } = await context.params;
    const inspection = await inspectionStore.read();
    if (!inspection || !inspection.photos.some((photo) => photo.id === id))
      throw new WorkflowError("This photograph is not part of the current inspection.", 404);
    const bytes = await readPhoto(inspectionDataDirectory, inspection.id, id);
    return new Response(new Uint8Array(bytes), {
      headers: {
        "Content-Type": "image/jpeg",
        "Cache-Control": "private, no-store",
        "Content-Length": String(bytes.length),
        "Content-Disposition": 'inline; filename="inspection-photo.jpg"',
      },
    });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(request: Request, context: Context) {
  const denied = requireSameOrigin(request);
  if (denied) return denied;
  try {
    const { id } = await context.params;
    const input = mutationVersionSchema.safeParse(await readJson(request));
    if (!input.success) throw new WorkflowError("The inspection version is invalid.", 400);
    const current = await editableInspection(input.data.inspectionId, input.data.expectedRevision);
    const inspection = await inspectionStore.write(removePhoto(current, id), current.revision);
    await deletePhotoFile(inspectionDataDirectory, current.id, id).catch(() => {});
    return NextResponse.json({ inspection });
  } catch (error) {
    return errorResponse(error);
  }
}
