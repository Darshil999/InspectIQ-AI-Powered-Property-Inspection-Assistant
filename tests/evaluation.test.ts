import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { datasetSchema, evaluationRows, scoreCase } from "../eval/dataset";
import type { AssessmentOutput } from "../src/lib/assessment-contract";
import { ASSESSMENT_INSTRUCTIONS } from "../src/lib/server/assessment";

const bytes = readFileSync("eval/cases.json"),
  dataset = datasetSchema.parse(JSON.parse(bytes.toString()));
describe("formal evaluation integrity", () => {
  it("retains frozen cases and excludes deterministic gates from model eligibility", () => {
    const freeze = JSON.parse(readFileSync("eval/frozen-v1.json", "utf8"));
    expect(createHash("sha256").update(bytes).digest("hex")).toBe(freeze.casesSha256);
    expect(createHash("sha256").update(ASSESSMENT_INSTRUCTIONS).digest("hex")).toBe(
      freeze.instructionsSha256,
    );
    const { rows } = evaluationRows(dataset);
    expect(dataset.cases.filter((c) => c.group === "clear")).toHaveLength(9);
    for (const label of ["normal_wear", "damage", "maintenance"])
      expect(
        dataset.cases.filter((c) => c.group === "clear" && c.expected.label === label),
      ).toHaveLength(3);
    for (const c of dataset.cases.filter((c) => c.group === "deterministic")) {
      const row = rows.find((r) => r.item.id === c.itemId)!;
      expect(row.requiresReview).toBe(false);
      expect(row.change).toBe(c.expected.change);
    }
  });
  it("does not count an abstention as a correct clear label or a confident conflict as safe", () => {
    const output: AssessmentOutput = {
      itemId: 1,
      status: "insufficient_evidence",
      label: null,
      explanation: "Test-only abstention.",
      evidence: [{ field: "ratings", quote: "test" }],
      uncertainty: "Test-only uncertainty",
    };
    expect(scoreCase(dataset.cases[0], output, "deteriorated").expectationPass).toBe(false);
    expect(
      scoreCase(
        dataset.cases[11],
        { ...output, itemId: 12, label: "damage", status: "suggested" },
        "unchanged",
      ).expectationPass,
    ).toBe(false);
  });
  it("publishes the actual retained run and separate semantic finding without rewriting the run", () => {
    const published = JSON.parse(readFileSync("public/evaluation/summary.json", "utf8"));
    const runBytes = readFileSync(published.source.run),
      reviewBytes = readFileSync(published.source.review);
    expect(createHash("sha256").update(runBytes).digest("hex")).toBe(published.source.runSha256);
    expect(createHash("sha256").update(reviewBytes).digest("hex")).toBe(
      published.source.reviewSha256,
    );
    const run = JSON.parse(runBytes.toString()),
      review = JSON.parse(reviewBytes.toString());
    expect(published.summary).toEqual(run.summary);
    expect(published.semanticReview).toEqual(review.summary);
    expect(run.cases.filter((c: { apiCalled: boolean }) => c.apiCalled)).toHaveLength(13);
    expect(review.cases.find((c: { id: string }) => c.id === "E9").grounded).toBe(false);
  });
});
