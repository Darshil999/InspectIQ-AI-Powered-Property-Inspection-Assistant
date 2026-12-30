import { NextResponse } from "next/server";
import { z } from "zod";
import { addPhotos, mutationVersionSchema, WorkflowError } from "@/lib/inspection-workflow";
import { boundedRequest, errorResponse, requireSameOrigin } from "@/lib/server/http";
import { editableInspection } from "@/lib/server/inspection-mutations";
import { inspectionDataDirectory, inspectionStore } from "@/lib/server/store";
import { deletePhotoFile, MAX_PHOTO_BYTES, persistPhoto } from "@/lib/server/photos";

export const runtime = "nodejs";
const uploadSchema = mutationVersionSchema.extend({
  itemId: z.number().int().positive(),
  phase: z.enum(["move_in", "move_out"]),
  caption: z.string().max(500).default(""),
  attribution: z.string().max(300).default("Inspector-provided illustrative photograph"),
  sourceUrl: z
    .string()
    .url()
    .regex(/^https?:\/\//)
    .nullable()
    .default(null),
  licenseName: z.string().min(1).max(200).default("Uploader-owned photograph"),
  licenseUrl: z
    .string()
    .url()
    .regex(/^https?:\/\//)
    .nullable()
    .default(null),
  rightsConfirmed: z.literal("yes"),
});

export async function POST(request: Request) {
  const denied = requireSameOrigin(request);
  if (denied) return denied;
  let saved: { id: string; inspectionId: string } | null = null;
  try {
    let form: FormData;
    try {
      form = await (await boundedRequest(request, MAX_PHOTO_BYTES + 65536)).formData();
    } catch (error) {
      if (error instanceof WorkflowError) throw error;
      throw new WorkflowError("The photo upload is unreadable. Choose the file again.", 400);
    }
    const input = uploadSchema.safeParse({
      inspectionId: form.get("inspectionId"),
      expectedRevision: Number(form.get("expectedRevision")),
      itemId: Number(form.get("itemId")),
      phase: form.get("phase"),
      caption: form.get("caption") ?? "",
      attribution: form.get("attribution") || undefined,
      sourceUrl: form.get("sourceUrl") || null,
      licenseName: form.get("licenseName") || undefined,
      licenseUrl: form.get("licenseUrl") || null,
      rightsConfirmed: form.get("rightsConfirmed"),
    });
    if (!input.success) throw new WorkflowError(input.error.issues[0].message);
    const current = await editableInspection(input.data.inspectionId, input.data.expectedRevision);
    if (!current.baseline.some((item) => item.id === input.data.itemId))
      throw new WorkflowError("This inspection item does not exist.", 404);
    if (
      current.photos.filter(
        (photo) => photo.itemId === input.data.itemId && photo.phase === input.data.phase,
      ).length >= 3
    )
      throw new WorkflowError(
        "This date already has three photographs. Remove one before adding another.",
      );
    const file = form.get("file");
    if (!(file instanceof File)) throw new WorkflowError("Choose a photograph to upload.", 400);
    const photo = await persistPhoto(
      inspectionDataDirectory,
      current.id,
      Buffer.from(await file.arrayBuffer()),
      {
        itemId: input.data.itemId,
        phase: input.data.phase,
        illustrative: true,
        caption: input.data.caption.trim(),
        attribution: input.data.attribution.trim(),
        sourceUrl: input.data.sourceUrl,
        licenseName: input.data.licenseName,
        licenseUrl: input.data.licenseUrl,
        permission:
          "Uploader confirms ownership or reuse permission and that no identifying details appear. This is an illustrative photograph for a fictional inspection.",
        sampleAssetId: null,
      },
      file.type,
    );
    saved = { id: photo.id, inspectionId: current.id };
    const inspection = await inspectionStore.write(addPhotos(current, [photo]), current.revision);
    return NextResponse.json({ inspection }, { status: 201 });
  } catch (error) {
    if (saved)
      await deletePhotoFile(inspectionDataDirectory, saved.inspectionId, saved.id).catch(() => {});
    return errorResponse(error);
  }
}
