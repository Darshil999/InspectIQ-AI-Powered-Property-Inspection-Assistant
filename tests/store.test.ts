import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { promises as fs } from "node:fs";
import path from "node:path";
import { importWorkbook } from "../src/lib/import-workbook";
import {
  createInspectionStore,
  RevisionConflictError,
  StorageError,
} from "../src/lib/server/store";

let directory: string;
beforeEach(async () => {
  await fs.mkdir("tmp", { recursive: true });
  directory = await fs.mkdtemp(path.join("tmp", "store-test-"));
});
afterEach(async () => {
  await fs.rm(directory, { recursive: true, force: true });
});
async function record() {
  return importWorkbook(
    await fs.readFile("public/samples/project-2-inspection.xlsx"),
    "sample.xlsx",
  );
}

describe("local inspection persistence", () => {
  it("starts empty and preserves a validated baseline across store instances", async () => {
    const store = createInspectionStore(directory);
    expect(await store.read()).toBeNull();
    const initial = await record();
    await store.write(initial, null);
    expect(await createInspectionStore(directory).read()).toEqual(initial);
  });
  it("rejects a stale import without replacing the current inspection", async () => {
    const store = createInspectionStore(directory);
    const initial = await record();
    await store.write(initial, null);
    await expect(store.write(await record(), null)).rejects.toBeInstanceOf(RevisionConflictError);
    expect((await store.read())?.id).toBe(initial.id);
  });
  it("serializes competing writes so only one expected revision succeeds", async () => {
    const store = createInspectionStore(directory);
    await store.write(await record(), null);
    const next = await record();
    const outcomes = await Promise.allSettled([store.write(next, 1), store.write(next, 1)]);
    expect(outcomes.map((outcome) => outcome.status).sort()).toEqual(["fulfilled", "rejected"]);
    expect((await store.read())?.revision).toBe(2);
    expect((await fs.readdir(directory)).filter((name) => name.endsWith(".tmp"))).toEqual([]);
  });
  it("never silently resets or overwrites damaged storage", async () => {
    const store = createInspectionStore(directory);
    await fs.writeFile(path.join(directory, "inspection.json"), "{ damaged");
    await expect(store.read()).rejects.toBeInstanceOf(StorageError);
    await expect(store.write(await record(), null)).rejects.toBeInstanceOf(StorageError);
    expect(await fs.readFile(path.join(directory, "inspection.json"), "utf8")).toBe("{ damaged");
  });
});
