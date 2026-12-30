import sharp from "sharp";
import { promises as fs } from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { photoSchema, type Photo } from "../domain";
import { WorkflowError } from "../inspection-workflow";

export const MAX_PHOTO_BYTES = 10 * 1024 * 1024;
export const MAX_PHOTO_PIXELS = 40_000_000;

function imageFormat(bytes: Buffer) {
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "jpeg";
  if (bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return "png";
  if (bytes.subarray(0, 4).toString() === "RIFF" && bytes.subarray(8, 12).toString() === "WEBP")
    return "webp";
  return null;
}

export async function normalizePhoto(bytes: Buffer, declaredMime: string) {
  if (!bytes.length || bytes.length > MAX_PHOTO_BYTES)
    throw new WorkflowError("Choose a photograph between 1 byte and 10 MB.", 413);
  const format = imageFormat(bytes);
  if (!format || declaredMime !== `image/${format}`)
    throw new WorkflowError(
      "The file contents do not match a supported JPEG, PNG or WebP photograph.",
    );
  try {
    const processor = sharp(bytes, { limitInputPixels: MAX_PHOTO_PIXELS, failOn: "warning" });
    const metadata = await processor.metadata();
    if (!metadata.width || !metadata.height || metadata.width < 64 || metadata.height < 64)
      throw new WorkflowError("Choose a photograph at least 64 pixels wide and high.");
    if ((metadata.pages ?? 1) > 1)
      throw new WorkflowError(
        "Animated and multi-page images are not supported. Choose one still photograph.",
      );
    const { data, info } = await processor
      .rotate()
      .resize({ width: 1600, height: 1600, fit: "inside", withoutEnlargement: true })
      .flatten({ background: "#ffffff" })
      .jpeg({ quality: 85 })
      .toBuffer({ resolveWithObject: true });
    return { bytes: data, width: info.width, height: info.height, byteSize: data.length };
  } catch (error) {
    if (error instanceof WorkflowError) throw error;
    throw new WorkflowError(
      "This image could not be safely decoded. Use a JPEG, PNG or WebP still photo under 40 megapixels.",
    );
  }
}

function photoPath(directory: string, inspectionId: string, photoId: string) {
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  if (!uuid.test(inspectionId) || !uuid.test(photoId))
    throw new WorkflowError("The photograph reference is invalid.", 400);
  return path.join(directory, "photos", inspectionId, `${photoId}.jpg`);
}

export async function persistPhoto(
  directory: string,
  inspectionId: string,
  bytes: Buffer,
  metadata: Omit<
    Photo,
    "id" | "filename" | "mimeType" | "width" | "height" | "byteSize" | "addedAt"
  >,
  declaredMime = "image/jpeg",
): Promise<Photo> {
  const normalized = await normalizePhoto(bytes, declaredMime);
  const id = randomUUID();
  const photo = photoSchema.parse({
    ...metadata,
    id,
    filename: `${id}.jpg`,
    mimeType: "image/jpeg",
    width: normalized.width,
    height: normalized.height,
    byteSize: normalized.byteSize,
    addedAt: new Date().toISOString(),
  });
  const filename = photoPath(directory, inspectionId, id);
  try {
    await fs.mkdir(path.dirname(filename), { recursive: true });
    await fs.writeFile(filename, normalized.bytes, { flag: "wx" });
  } catch {
    throw new WorkflowError(
      "The photograph could not be saved. Check disk space and local file permissions, then retry.",
      503,
    );
  }
  return photo;
}

export async function readPhoto(directory: string, inspectionId: string, photoId: string) {
  try {
    return await fs.readFile(photoPath(directory, inspectionId, photoId));
  } catch (error) {
    if (error instanceof WorkflowError) throw error;
    throw new WorkflowError("The photograph is missing from local storage. Upload it again.", 404);
  }
}

export async function deletePhotoFile(directory: string, inspectionId: string, photoId: string) {
  await fs.rm(photoPath(directory, inspectionId, photoId), { force: true });
}
