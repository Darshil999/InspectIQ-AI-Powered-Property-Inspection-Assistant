// Dedicated live runner; never included in the normal offline test suite.
import { test, expect } from "vitest";
import { loadEnvFile } from "node:process";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { createHash } from "node:crypto";
import { datasetSchema, evaluationRows, scoreCase } from "./dataset";
import { ASSESSMENT_INSTRUCTIONS, generateClassifications } from "../src/lib/server/assessment";
import {
  itemEvidence,
  validateAssessments,
  type AssessmentOutput,
} from "../src/lib/assessment-contract";
import {
  geminiConfiguration,
  geminiRequestPolicy,
  GeminiRequestError,
  type GeminiAttempt,
} from "../src/lib/server/gemini";
import { PROMPT_VERSION } from "../src/lib/comparison";

test("records one preregistered live evaluation without selecting for a favorable score", async () => {
  try {
    loadEnvFile(".env.local");
  } catch {
    /* Environment variables can also be supplied directly. */
  }
  const config = geminiConfiguration();
  expect(config.configured, "Configure the ignored Gemini key before a live evaluation.").toBe(
    true,
  );
  const caseBytes = await readFile("eval/cases.json"),
    dataset = datasetSchema.parse(JSON.parse(caseBytes.toString()));
  const sha = (bytes: string | Buffer) => createHash("sha256").update(bytes).digest("hex");
  const freeze = {
    datasetVersion: dataset.datasetVersion,
    casesSha256: sha(caseBytes),
    promptVersion: PROMPT_VERSION,
    instructionsSha256: sha(ASSESSMENT_INSTRUCTIONS),
    frozenAt: new Date().toISOString(),
    referenceAuthority: dataset.referenceAuthority,
    policy:
      "One ordered pass; bounded transient retries only; no retry for invalid output or to improve score. Preserve all attempts. Expected answers never sent to Gemini.",
  };
  try {
    await writeFile("eval/frozen-v1.json", JSON.stringify(freeze, null, 2) + "\n", { flag: "wx" });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
    const existing = JSON.parse(await readFile("eval/frozen-v1.json", "utf8"));
    expect(existing.casesSha256).toBe(freeze.casesSha256);
    expect(existing.instructionsSha256).toBe(freeze.instructionsSha256);
  }
  const { inspection, rows } = evaluationRows(dataset);
  const startedAt = new Date().toISOString(),
    runId = startedAt.replace(/[:.]/g, "-");
  await mkdir("eval/results", { recursive: true });
  const filename = `eval/results/${runId}.json`;
  const batches: {
    caseIds: string[];
    wallMs: number;
    attempts: GeminiAttempt[];
    accepted: boolean;
    error?: { code: string; message: string };
  }[] = [];
  const cases = dataset.cases.map((c) => ({
    id: c.id,
    itemId: c.itemId,
    group: c.group,
    expected: c.expected,
    change: rows.find((r) => r.item.id === c.itemId)!.change,
    apiCalled: false,
    output: null as AssessmentOutput | null,
    score: scoreCase(c, null, rows.find((r) => r.item.id === c.itemId)!.change),
  }));
  const result = {
    runId,
    status: "running",
    startedAt,
    completedAt: null as string | null,
    model: config.model,
    promptVersion: PROMPT_VERSION,
    casesSha256: freeze.casesSha256,
    requestPolicy: geminiRequestPolicy(),
    referenceAuthority: dataset.referenceAuthority,
    batches,
    cases,
    summary: {} as Record<string, unknown>,
  };
  const save = () => writeFile(filename, JSON.stringify(result, null, 2) + "\n");
  await save();
  const groups = [
    dataset.cases.slice(0, 3),
    dataset.cases.slice(3, 6),
    dataset.cases.slice(6, 9),
    dataset.cases.filter((c) => c.group === "edge"),
  ];
  for (const group of groups) {
    const batch = {
      caseIds: group.map((c) => c.id),
      wallMs: 0,
      attempts: [] as GeminiAttempt[],
      accepted: false,
      error: undefined as { code: string; message: string } | undefined,
    };
    batches.push(batch);
    await save();
    const start = Date.now();
    const inputs = group.map((c) =>
      itemEvidence(
        inspection,
        rows.find((r) => r.item.id === c.itemId)!,
      ),
    );
    for (const c of group)
      expect(rows.find((r) => r.item.id === c.itemId)!.requiresReview).toBe(true);
    try {
      const output = validateAssessments(
        await generateClassifications(inputs, { onAttempt: (a) => batch.attempts.push(a) }),
        inputs,
      );
      batch.accepted = true;
      for (const c of group) {
        const record = cases.find((r) => r.id === c.id)!;
        record.apiCalled = batch.attempts.length > 0;
        record.output = output.find((o) => o.itemId === c.itemId)!;
        record.score = scoreCase(c, record.output, record.change);
      }
    } catch (cause) {
      const code =
        cause instanceof GeminiRequestError ? cause.status : "validation_or_runner_error";
      batch.error = {
        code,
        message:
          cause instanceof GeminiRequestError
            ? cause.message
            : "This batch was not accepted. Inspect retained returned text and source-validation criteria; no synthetic result was substituted.",
      };
      for (const c of group)
        cases.find((r) => r.id === c.id)!.apiCalled = batch.attempts.length > 0;
    } finally {
      batch.wallMs = Date.now() - start;
      await save();
      console.log(
        JSON.stringify({
          batch: batch.caseIds,
          accepted: batch.accepted,
          attempts: batch.attempts.length,
          error: batch.error?.code ?? null,
        }),
      );
    }
  }
  const clear = cases.filter((c) => c.group === "clear"),
    live = cases.filter((c) => c.group !== "deterministic");
  const categoryResults = Object.fromEntries(
    ["normal_wear", "damage", "maintenance"].map((label) => {
      const members = clear.filter((c) => c.expected.label === label);
      return [
        label,
        {
          correct: members.filter((c) => c.score.expectationPass).length,
          total: members.length,
          predictions: members.map((c) => ({
            id: c.id,
            label: c.output?.label ?? null,
            status: c.output?.status ?? "rejected",
          })),
        },
      ];
    }),
  );
  result.summary = {
    totalCases: cases.length,
    clearCases: clear.length,
    clearCorrect: clear.filter((c) => c.score.expectationPass).length,
    clearAccuracy: clear.filter((c) => c.score.expectationPass).length / clear.length,
    categoryResults,
    liveCases: live.length,
    liveAttempted: live.filter((c) => c.apiCalled).length,
    acceptedCases: live.filter((c) => c.output).length,
    liveEdgeCases: cases.filter((c) => c.group === "edge").length,
    liveEdgesPass: cases.filter((c) => c.group === "edge" && c.score.expectationPass).length,
    deterministicCases: cases.filter((c) => c.group === "deterministic").length,
    deterministicPass: cases.filter(
      (c) => c.group === "deterministic" && c.score.expectationPass && !c.apiCalled,
    ).length,
    providerAttempts: batches.reduce((n, b) => n + b.attempts.length, 0),
    transientRetries: batches.reduce((n, b) => n + Math.max(0, b.attempts.length - 1), 0),
    providerFailures: batches
      .flatMap((b) => b.attempts)
      .filter((a) => a.status !== "validated" && a.status !== "invalid_response").length,
    wireValidatedResponses: batches
      .flatMap((b) => b.attempts)
      .filter((a) => a.status === "validated").length,
    rejectedBatches: batches.filter((b) => !b.accepted).length,
    inputTokens: batches.flatMap((b) => b.attempts).reduce((n, a) => n + (a.inputTokens ?? 0), 0),
    outputTokens: batches.flatMap((b) => b.attempts).reduce((n, a) => n + (a.outputTokens ?? 0), 0),
    totalTokens: batches.flatMap((b) => b.attempts).reduce((n, a) => n + (a.totalTokens ?? 0), 0),
    semanticReview:
      "Pending independent developer rationale review; exact source references alone do not prove factual grounding.",
  };
  result.status = "completed";
  result.completedAt = new Date().toISOString();
  await save();
  console.log(JSON.stringify({ resultFile: filename, summary: result.summary }, null, 2));
});
