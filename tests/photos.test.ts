import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { promises as fs } from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import {
  MAX_PHOTO_BYTES,
  normalizePhoto,
  persistPhoto,
  readPhoto,
  deletePhotoFile,
} from "../src/lib/server/photos";

let directory: string;
beforeEach(async () => {
  await fs.mkdir("tmp", { recursive: true });
  directory = await fs.mkdtemp(path.join("tmp", "photos-test-"));
});
afterEach(async () => {
  await fs.rm(directory, { recursive: true, force: true });
});
const fixture = () =>
  sharp({ create: { width: 128, height: 96, channels: 3, background: "#d5dfd6" } });

describe("safe photograph ingestion", () => {
  it.each(["jpeg", "png", "webp"] as const)("decodes %s and emits a safe JPEG", async (format) => {
    const bytes = await fixture().toFormat(format).toBuffer();
    const result = await normalizePhoto(bytes, `image/${format}`);
    expect((await sharp(result.bytes).metadata()).format).toBe("jpeg");
    expect(result.width).toBe(128);
    expect(result.height).toBe(96);
  });
  it("removes EXIF and camera orientation metadata while rotating correctly", async () => {
    const bytes = await fixture()
      .jpeg()
      .withMetadata({
        orientation: 6,
        exif: { IFD0: { Artist: "FICTIONAL-TEST-METADATA-REMOVE" } },
      })
      .toBuffer();
    expect((await sharp(bytes).metadata()).exif).toBeDefined();
    const result = await normalizePhoto(bytes, "image/jpeg");
    const metadata = await sharp(result.bytes).metadata();
    expect(metadata.exif).toBeUndefined();
    expect(metadata.xmp).toBeUndefined();
    expect(metadata.orientation).toBeUndefined();
    expect([result.width, result.height]).toEqual([96, 128]);
  });
  it("limits output dimensions without cropping the photographed content", async () => {
    const bytes = await sharp({
      create: { width: 3000, height: 1000, channels: 3, background: "#d5dfd6" },
    })
      .jpeg()
      .toBuffer();
    const result = await normalizePhoto(bytes, "image/jpeg");
    expect([result.width, result.height]).toEqual([1600, 533]);
  });
  it("rejects a mismatched declared MIME type", async () => {
    await expect(normalizePhoto(await fixture().png().toBuffer(), "image/jpeg")).rejects.toThrow(
      "contents do not match",
    );
  });
  it("rejects SVG, corrupted JPEG, tiny images, and oversized uploads", async () => {
    await expect(
      normalizePhoto(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'), "image/jpeg"),
    ).rejects.toThrow("contents do not match");
    await expect(
      normalizePhoto(Buffer.from([0xff, 0xd8, 0xff, 0x00]), "image/jpeg"),
    ).rejects.toThrow("safely decoded");
    await expect(
      normalizePhoto(
        await sharp({ create: { width: 10, height: 10, channels: 3, background: "#fff" } })
          .jpeg()
          .toBuffer(),
        "image/jpeg",
      ),
    ).rejects.toThrow("at least 64");
    await expect(normalizePhoto(Buffer.alloc(MAX_PHOTO_BYTES + 1), "image/jpeg")).rejects.toThrow(
      "10 MB",
    );
  });
  it("persists safe generated file names and reads them after a storage instance change", async () => {
    const inspectionId = randomUUID();
    const photo = await persistPhoto(directory, inspectionId, await fixture().jpeg().toBuffer(), {
      itemId: 1,
      phase: "move_in",
      illustrative: true,
      sourceUrl: null,
      attribution: "Synthetic test fixture",
      permission: "Test-generated solid-color fixture",
      caption: "No real property or person",
      licenseName: "Test fixture",
      licenseUrl: null,
      sampleAssetId: null,
    });
    expect(photo.filename).toBe(`${photo.id}.jpg`);
    expect(photo.width).toBe(128);
    expect((await readPhoto(directory, inspectionId, photo.id)).length).toBe(photo.byteSize);
    await deletePhotoFile(directory, inspectionId, photo.id);
    await expect(readPhoto(directory, inspectionId, photo.id)).rejects.toThrow(
      "missing from local storage",
    );
  });
  it("never resolves an arbitrary filesystem path as a photograph", async () => {
    await expect(readPhoto(directory, randomUUID(), "../../.env.local")).rejects.toThrow(
      "reference is invalid",
    );
  });
});
