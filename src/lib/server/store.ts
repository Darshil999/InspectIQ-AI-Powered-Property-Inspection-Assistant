import { promises as fs } from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { inspectionSchema, type Inspection } from "../domain";

export class StorageError extends Error {
  readonly code = "INSPECTIQ_STORAGE_ERROR";
}
export class RevisionConflictError extends Error {
  readonly code = "INSPECTIQ_REVISION_CONFLICT";
}

// The global write queue can outlive a route module during development reloads.
// Stable codes preserve safe error handling across separately bundled routes.
export function isStoreError(
  error: unknown,
  code: "INSPECTIQ_STORAGE_ERROR" | "INSPECTIQ_REVISION_CONFLICT",
): error is Error {
  return error instanceof Error && "code" in error && error.code === code;
}

export function createInspectionStore(directory: string) {
  const filename = path.join(directory, "inspection.json");
  let queue: Promise<unknown> = Promise.resolve();

  async function read(): Promise<Inspection | null> {
    let content: string;
    try {
      content = await fs.readFile(filename, "utf8");
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
      throw new StorageError(
        "The saved inspection could not be read. Check local file permissions.",
      );
    }
    try {
      return inspectionSchema.parse(JSON.parse(content));
    } catch {
      throw new StorageError(
        "The saved inspection is damaged or has an unsupported format. It has not been reset or overwritten. Restore a valid local backup before continuing.",
      );
    }
  }

  async function write(inspection: Inspection, expectedRevision: number | null) {
    const task = queue.then(async () => {
      const current = await read();
      if ((current?.revision ?? null) !== expectedRevision)
        throw new RevisionConflictError(
          "This inspection changed in another window. Reload saved data or refresh before retrying.",
        );
      const validated = inspectionSchema.parse({
        ...inspection,
        revision: (current?.revision ?? 0) + 1,
      });
      const temporary = path.join(directory, `${randomUUID()}.tmp`);
      try {
        await fs.mkdir(directory, { recursive: true });
        await fs.writeFile(temporary, JSON.stringify(validated, null, 2), {
          encoding: "utf8",
          flag: "wx",
        });
        await fs.rename(temporary, filename);
        return validated;
      } catch {
        await fs.rm(temporary, { force: true }).catch(() => {});
        throw new StorageError(
          "The inspection could not be saved. Your previous record has been preserved. Check disk space and permissions, then retry.",
        );
      }
    });
    queue = task.catch(() => {});
    return task;
  }
  return { read, write };
}

const globalStore = globalThis as typeof globalThis & {
  inspectiqStore?: ReturnType<typeof createInspectionStore>;
};
export const inspectionDataDirectory =
  process.env.INSPECTIQ_DATA_DIR || path.join(process.cwd(), "data", "local");
export const inspectionStore = (globalStore.inspectiqStore ??=
  createInspectionStore(inspectionDataDirectory));
