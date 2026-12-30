import { readFile, writeFile, mkdir } from "node:fs/promises";
import { createHash } from "node:crypto";
const runPath = process.argv[2],
  reviewPath = process.argv[3];
if (!runPath || !reviewPath)
  throw Error("Provide the retained run JSON and separate semantic review JSON.");
const [runBytes, reviewBytes, caseBytes] = await Promise.all([
  readFile(runPath),
  readFile(reviewPath),
  readFile("eval/cases.json"),
]);
const run = JSON.parse(runBytes),
  review = JSON.parse(reviewBytes),
  dataset = JSON.parse(caseBytes);
const hash = (bytes) => createHash("sha256").update(bytes).digest("hex");
if (run.runId !== review.runId || run.status !== "completed" || run.casesSha256 !== hash(caseBytes))
  throw Error("Run, cases or semantic review do not match.");
const attempts = run.batches.flatMap((b) => b.attempts),
  latencies = attempts.map((a) => a.latencyMs).sort((a, b) => a - b);
const summary = {
  runId: run.runId,
  evaluatedAt: run.completedAt,
  model: run.model,
  promptVersion: run.promptVersion,
  referenceAuthority: dataset.referenceAuthority,
  summary: run.summary,
  semanticReview: review.summary,
  confusionMatrix: Object.fromEntries(
    ["normal_wear", "damage", "maintenance"].map((label) => {
      const cases = run.cases.filter((c) => c.group === "clear" && c.expected.label === label);
      return [
        label,
        Object.fromEntries(
          ["normal_wear", "damage", "maintenance", "no_accepted_label"].map((predicted) => [
            predicted,
            cases.filter((c) => (c.output?.label ?? "no_accepted_label") === predicted).length,
          ]),
        ),
      ];
    }),
  ),
  latencyMs: {
    min: latencies[0] ?? null,
    median: latencies.length
      ? (latencies[Math.floor((latencies.length - 1) / 2)] +
          latencies[Math.floor(latencies.length / 2)]) /
        2
      : null,
    max: latencies.at(-1) ?? null,
  },
  tokenUsageAvailable: attempts.every((a) => a.totalTokens !== undefined),
  caseResults: run.cases.map((c) => ({
    id: c.id,
    name: dataset.cases.find((d) => d.id === c.id).name,
    group: c.group,
    expected: c.expected,
    change: c.change,
    apiCalled: c.apiCalled,
    status:
      c.output?.status ??
      (c.group === "deterministic" ? "not_sent" : c.apiCalled ? "rejected" : "not_attempted"),
    label: c.output?.label ?? null,
    passed: c.score.expectationPass,
    explanation:
      c.output?.explanation ??
      (c.group === "deterministic"
        ? "Deterministic application gate; no model request."
        : "No accepted assessment; inspect the retained batch failure and attempt metadata."),
    semantic: review.cases.find((r) => r.id === c.id) ?? null,
  })),
  limitations: [
    "Only nine clear examples, three per category; synthetic developer-defined references, not official answers or expert ground truth.",
    "Exact examples were frozen before the calls, but scenario families and the production prompt were known during development; not a blinded held-out study.",
    "One label-correct fan rationale asserts an unverified wear mechanism. Age-at-move-in wording was imprecise in two rationales.",
    "One model, one pass and one developer-assisted semantic reviewer cannot establish real-world production accuracy or general prompt-injection resistance.",
    "No image interpretation, repair costs, responsibility or legal decisions are evaluated. All actual final inspection decisions require human review.",
  ],
  source: {
    run: runPath,
    review: reviewPath,
    casesSha256: run.casesSha256,
    runSha256: hash(runBytes),
    reviewSha256: hash(reviewBytes),
  },
};
await mkdir("public/evaluation", { recursive: true });
await writeFile("public/evaluation/summary.json", JSON.stringify(summary, null, 2) + "\n");
await writeFile(
  "public/evaluation/results.json",
  JSON.stringify({ run, dataset, semanticReview: review }, null, 2) + "\n",
);
await writeFile("public/evaluation/methodology.md", await readFile("eval/README.md"));
console.log(
  JSON.stringify({
    publishedRun: run.runId,
    cases: run.cases.length,
    clearCorrect: run.summary.clearCorrect,
    semanticGrounded: review.summary.groundedExplanations,
  }),
);
