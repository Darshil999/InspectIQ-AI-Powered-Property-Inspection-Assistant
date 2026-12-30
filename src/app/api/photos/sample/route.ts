import { readFile } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import { NextResponse } from "next/server";
import { addPhotos, mutationVersionSchema, WorkflowError } from "@/lib/inspection-workflow";
import { errorResponse, readJson, requireSameOrigin } from "@/lib/server/http";
import { editableInspection } from "@/lib/server/inspection-mutations";
import { inspectionDataDirectory, inspectionStore } from "@/lib/server/store";
import { deletePhotoFile, persistPhoto } from "@/lib/server/photos";
import type { Photo } from "@/lib/domain";
import manifest from "../../../../../public/sample-photos/manifest.json";

export const runtime = "nodejs";
const targets: Record<number, string> = { 1: "Door and lock", 9: "Cabinets", 12: "Dishwasher" };

export async function POST(request: Request) {
  const denied = requireSameOrigin(request);
  if (denied) return denied;
  const saved: Photo[] = [];
  let inspectionId = "";
  try {
    const input = mutationVersionSchema
      .extend({ itemId: z.number().int().positive().optional() })
      .safeParse(await readJson(request));
    if (!input.success) throw new WorkflowError("The inspection version is invalid.", 400);
    const current = await editableInspection(input.data.inspectionId, input.data.expectedRevision);
    inspectionId = current.id;
    for (const asset of manifest.photos) {
      if (input.data.itemId && asset.itemId !== input.data.itemId) continue;
      if (
        !current.baseline.some((item) => item.id === asset.itemId && item.name === targets[item.id])
      )
        continue;
      if (
        current.photos.some((photo) => photo.itemId === asset.itemId && photo.phase === asset.phase)
      )
        continue;
      const bytes = await readFile(
        path.join(process.cwd(), "public", "sample-photos", asset.filename),
      );
      saved.push(
        await persistPhoto(inspectionDataDirectory, current.id, bytes, {
          itemId: asset.itemId,
          phase: asset.phase as "move_in" | "move_out",
          illustrative: true,
          caption: asset.caption,
          attribution: asset.attribution,
          sourceUrl: asset.sourceUrl,
          licenseName: asset.licenseName,
          licenseUrl: asset.licenseUrl,
          permission: asset.permission,
          sampleAssetId: asset.id,
        }),
      );
    }
    if (!saved.length)
      return NextResponse.json({
        inspection: current,
        added: 0,
        message: "No empty matching photo slots were found. Existing photographs were preserved.",
      });
    const inspection = await inspectionStore.write(addPhotos(current, saved), current.revision);
    return NextResponse.json({
      inspection,
      added: saved.length,
      message:
        "Licensed illustrative photographs added to empty slots. Existing photos and original observations were preserved.",
    });
  } catch (error) {
    await Promise.all(
      saved.map((photo) =>
        deletePhotoFile(inspectionDataDirectory, inspectionId, photo.id).catch(() => {}),
      ),
    );
    return errorResponse(error);
  }
}
