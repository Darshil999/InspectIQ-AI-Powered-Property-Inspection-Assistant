import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { createInspectionStore, StorageError } from "../src/lib/server/store";
import {
  assessItems,
  evidenceCatalog,
  resolveEvidenceReferences,
} from "../src/lib/server/assessment";
import { compareInspection } from "../src/lib/comparison";
import { itemEvidence } from "../src/lib/assessment-contract";
import { GeminiRequestError } from "../src/lib/server/gemini";
import { saveObservation } from "../src/lib/inspection-workflow";
import { saveDecision } from "../src/lib/review";
import { sampleInspection } from "./fixtures/inspection";
import type { ItemEvidence } from "../src/lib/assessment-contract";

let directory: string;
let store: ReturnType<typeof createInspectionStore>;
beforeEach(async () => {
  await mkdir("tmp", { recursive: true });
  directory = await mkdtemp("tmp/assessment-test-");
  store = createInspectionStore(directory);
  await store.write(sampleInspection(), null);
});
afterEach(async () => {
  await rm(directory, { recursive: true, force: true });
});
// These outputs deliberately exercise persistence/control flow, not AI quality.
const output = (inputs: ItemEvidence[]) => ({
  assessments: inputs.map((input) => ({
    itemId: input.itemId,
    status: "suggested",
    label: "normal_wear",
    explanation: "Test fixture cites only the supplied condition note and ratings.",
    evidence: [
      { field: "moveOutNote", quote: input.fields.moveOutNote },
      { field: "ratings", quote: input.fields.ratings },
    ],
    uncertainty: "",
  })),
});
async function request(itemIds = [2]) {
  const current = (await store.read())!;
  return { inspectionId: current.id, expectedRevision: current.revision, itemIds };
}
const model = "test-only-model";
async function generated() {
  return assessItems(await request(), { store, model, generate: async (inputs) => output(inputs) });
}

describe("assessment orchestration with isolated persistent storage", () => {
  it("does not misreport a local save failure as a model validation error", async () => {
    const write = vi.fn(async () => {
      throw new StorageError("Test-only disk failure");
    });
    await expect(
      assessItems(await request(), {
        store: { read: store.read, write },
        model,
        generate: async (inputs) => output(inputs),
      }),
    ).rejects.toBeInstanceOf(StorageError);
    expect(write).toHaveBeenCalledTimes(1);
  });
  it("revalidates saved evidence citations before reusing a cache entry", async () => {
    const first = await generated(),
      changed = first.inspection;
    changed.suggestions[0].evidence[0].quote = "A fabricated saved quote";
    await store.write(changed, changed.revision);
    const generate = vi.fn(async (inputs: ItemEvidence[]) => output(inputs));
    const next = await assessItems(await request(), { store, model, generate });
    expect(next.generatedItemIds).toEqual([2]);
    expect(next.cachedItemIds).toEqual([]);
    expect(generate).toHaveBeenCalledTimes(1);
  });
  it("resolves model-selected IDs to exact source text and excludes empty fields", async () => {
    const inspection = (await store.read())!,
      rows = compareInspection(inspection);
    const inputs = [2, 3].map((id) =>
      itemEvidence(
        inspection,
        rows.find((row) => row.item.id === id)!,
      ),
    );
    inputs[0].fields.moveOutNote = "";
    expect(evidenceCatalog(inputs).some((entry) => entry.id === "2:moveOutNote")).toBe(false);
    const wire = {
      assessments: [
        {
          itemId: 3,
          status: "suggested" as const,
          label: "damage" as const,
          explanation: "Test fixture",
          uncertainty: "",
          evidenceRefs: ["3:moveOutNote", "3:ratings"],
        },
      ],
    };
    expect(resolveEvidenceReferences(wire, inputs).assessments[0].evidence[0].quote).toBe(
      inputs[1].fields.moveOutNote,
    );
    expect(() =>
      resolveEvidenceReferences(
        { ...wire, assessments: [{ ...wire.assessments[0], evidenceRefs: ["2:ratings"] }] },
        inputs,
      ),
    ).toThrow("unknown, empty or unrelated");
    expect(() =>
      resolveEvidenceReferences(
        {
          ...wire,
          assessments: [{ ...wire.assessments[0], evidenceRefs: ["3:ratings", "3:ratings"] }],
        },
        inputs,
      ),
    ).toThrow("repeated");
  });
  it("batches requests and reuses actual validated saved results without another model call", async () => {
    const generate = vi.fn(async (inputs: ItemEvidence[]) => output(inputs));
    const input = await request([2, 3]);
    const first = await assessItems(input, { store, model, generate, batchSize: 1 });
    expect(first.generatedItemIds).toEqual([2]);
    expect(first.remainingItemIds).toEqual([3]);
    const restored = createInspectionStore(directory);
    const second = await assessItems(await request([2]), { store: restored, model, generate });
    expect(second.apiCalled).toBe(false);
    expect(second.cachedItemIds).toEqual([2]);
    expect(generate).toHaveBeenCalledTimes(1);
  });
  it("changes the evidence/model cache key without changing source observations", async () => {
    const first = await generated(),
      before = first.inspection.observations;
    const second = await assessItems(await request(), {
      store,
      model: "different-test-model",
      generate: async (inputs) => output(inputs),
    });
    expect(second.generatedItemIds).toEqual([2]);
    expect(second.inspection.suggestions[0].evidenceHash).not.toBe(
      first.inspection.suggestions[0].evidenceHash,
    );
    expect(second.inspection.observations).toEqual(before);
    expect(second.inspection.baseline).toEqual(first.inspection.baseline);
  });
  it.each([12, 22, 26])("blocks non-eligible item %s before a model call", async (id) => {
    const generate = vi.fn();
    await expect(assessItems(await request([id]), { store, model, generate })).rejects.toThrow(
      "must not receive",
    );
    expect(generate).not.toHaveBeenCalled();
  });
  it("deduplicates simultaneous generation requests", async () => {
    let release!: (value: unknown) => void, started!: () => void;
    const ready = new Promise<void>((resolve) => (started = resolve));
    const pending = new Promise((resolve) => (release = resolve));
    let inputs: ItemEvidence[] = [];
    const input = await request();
    const first = assessItems(input, {
      store,
      model,
      generate: async (batch) => {
        inputs = batch;
        started();
        return pending;
      },
    });
    await ready;
    await expect(assessItems(input, { store, model, generate: vi.fn() })).rejects.toThrow(
      "already running",
    );
    release(output(inputs));
    expect((await first).generatedItemIds).toEqual([2]);
  });
  it("discards a late result after the assessed evidence changes", async () => {
    let release!: (value: unknown) => void, started!: () => void;
    const ready = new Promise<void>((resolve) => (started = resolve)),
      pending = new Promise((resolve) => (release = resolve));
    let inputs: ItemEvidence[] = [];
    const first = assessItems(await request(), {
      store,
      model,
      generate: async (batch) => {
        inputs = batch;
        started();
        return pending;
      },
    });
    await ready;
    const current = (await store.read())!;
    await store.write(
      saveObservation(current, {
        inspectionId: current.id,
        expectedRevision: current.revision,
        itemId: 2,
        rating: 4,
        note: "A new fictional observation",
        state: "inspected",
      }),
      current.revision,
    );
    release(output(inputs));
    const result = await first;
    expect(result.staleItemIds).toEqual([2]);
    expect(result.inspection.suggestions).toHaveLength(0);
    expect(result.inspection.observations.find((o) => o.itemId === 2)?.note).toBe(
      "A new fictional observation",
    );
  });
  it("merges valid AI results with an unrelated concurrent edit", async () => {
    const result = await assessItems(await request(), {
      store,
      model,
      generate: async (inputs) => {
        const current = (await store.read())!;
        await store.write(
          saveObservation(current, {
            inspectionId: current.id,
            expectedRevision: current.revision,
            itemId: 3,
            rating: 2,
            note: "Unrelated edited observation",
            state: "inspected",
          }),
          current.revision,
        );
        return output(inputs);
      },
    });
    expect(result.generatedItemIds).toEqual([2]);
    expect(result.inspection.observations.find((o) => o.itemId === 3)?.note).toBe(
      "Unrelated edited observation",
    );
  });
  it("does not overwrite a human decision made while generation is in flight", async () => {
    const result = await assessItems(await request(), {
      store,
      model,
      generate: async (inputs) => {
        const current = (await store.read())!;
        await store.write(
          saveDecision(
            current,
            {
              inspectionId: current.id,
              expectedRevision: current.revision,
              itemId: 2,
              evidenceRevision: inputs[0].evidenceRevision,
              suggestionRunId: null,
              outcome: "manual",
              label: "maintenance",
              reason: "Test-only manual review of available evidence.",
            },
            model,
          ),
          current.revision,
        );
        return output(inputs);
      },
    });
    expect(result.staleItemIds).toEqual([2]);
    expect(result.inspection.decisions[0].label).toBe("maintenance");
    expect(result.inspection.suggestions).toHaveLength(0);
  });
  it.each(["invalid_response", "rate_limited", "connection_error", "missing_credentials"] as const)(
    "records an honest %s state without a fabricated suggestion",
    async (code) => {
      const generate = vi.fn(async () => {
        throw new GeminiRequestError(
          code,
          "Fixed test-only error",
          code === "rate_limited" ? 60 : undefined,
        );
      });
      const result = await assessItems(await request(), { store, model, generate });
      expect(result.error?.code).toBe(code);
      expect(result.inspection.suggestions).toHaveLength(0);
      expect(result.inspection.assessmentFailures[0].code).toBe(code);
      expect(generate).toHaveBeenCalledTimes(1);
    },
  );
  it("rejects invalid evidence output, never caching it as success", async () => {
    const result = await assessItems(await request(), {
      store,
      model,
      generate: async (inputs) => {
        const result = output(inputs);
        result.assessments[0].evidence[0].quote = "An invented observation";
        return result;
      },
    });
    expect(result.error?.code).toBe("invalid_response");
    expect(result.inspection.suggestions).toEqual([]);
  });
  it("preserves the original AI suggestion separately from a corrected human label across storage instances", async () => {
    const result = await generated(),
      current = result.inspection,
      suggestion = current.suggestions[0];
    const updated = saveDecision(
      current,
      {
        inspectionId: current.id,
        expectedRevision: current.revision,
        itemId: 2,
        evidenceRevision: suggestion.evidenceRevision,
        suggestionRunId: suggestion.runId,
        outcome: "corrected",
        label: "maintenance",
        reason: "Test-only reviewer correction, not a quality evaluation.",
      },
      model,
    );
    await store.write(updated, current.revision);
    const restored = (await createInspectionStore(directory).read())!;
    expect(restored.suggestions[0].label).toBe("normal_wear");
    expect(restored.decisions[0].label).toBe("maintenance");
    expect(restored.decisions[0].originalSuggestion).toEqual(suggestion);
  });
  it("supports accepted suggestions, explicit follow-up, and invalidation after observation changes", async () => {
    const result = await generated(),
      current = result.inspection,
      suggestion = current.suggestions[0];
    const base = {
      inspectionId: current.id,
      expectedRevision: current.revision,
      itemId: 2,
      evidenceRevision: suggestion.evidenceRevision,
      suggestionRunId: suggestion.runId,
    };
    expect(
      saveDecision(
        current,
        { ...base, outcome: "accepted", label: suggestion.label, reason: "" },
        model,
      ).decisions[0].outcome,
    ).toBe("accepted");
    const reviewed = saveDecision(
      current,
      {
        ...base,
        outcome: "follow_up",
        label: null,
        reason: "Inspect this condition before deciding.",
      },
      model,
    );
    const edited = saveObservation(reviewed, {
      inspectionId: current.id,
      expectedRevision: current.revision,
      itemId: 2,
      rating: 3,
      note: "Updated evidence",
      state: "inspected",
    });
    expect(edited.suggestions).toHaveLength(0);
    expect(edited.decisions).toHaveLength(0);
    expect(edited.assessmentFailures).toHaveLength(0);
  });
  it("rejects stale evidence, stale AI, unsupported acceptance and unreasoned corrections", async () => {
    const result = await generated(),
      current = result.inspection,
      suggestion = current.suggestions[0];
    const base = {
      inspectionId: current.id,
      expectedRevision: current.revision,
      itemId: 2,
      evidenceRevision: suggestion.evidenceRevision,
      suggestionRunId: suggestion.runId,
      outcome: "corrected" as const,
      label: "damage" as const,
      reason: "Evidence reviewed",
    };
    expect(() => saveDecision(current, { ...base, evidenceRevision: 99 }, model)).toThrow(
      "evidence changed",
    );
    expect(() => saveDecision(current, { ...base, suggestionRunId: "old" }, model)).toThrow(
      "assessment changed",
    );
    expect(() => saveDecision(current, { ...base, outcome: "accepted" }, model)).toThrow(
      "accepted unchanged",
    );
    expect(() => saveDecision(current, { ...base, reason: "" }, model)).toThrow("Explain");
  });
});
