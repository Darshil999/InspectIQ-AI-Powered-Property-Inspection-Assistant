import { describe, expect, it } from "vitest";
import { compareInspection } from "../src/lib/comparison";
import {
  itemEvidence,
  validateAssessments,
  type ItemEvidence,
} from "../src/lib/assessment-contract";
import { sampleInspection } from "./fixtures/inspection";

const input = (id = 2) => {
  const inspection = sampleInspection();
  return itemEvidence(
    inspection,
    compareInspection(inspection).find((row) => row.item.id === id)!,
  );
};
// Test-only model-output fixtures; no claimed model-quality evidence.
export function validOutput(source: ItemEvidence) {
  return {
    assessments: [
      {
        itemId: source.itemId,
        status: "suggested",
        label: "normal_wear",
        explanation: "Test-only assessment grounded in the supplied description and context.",
        evidence: [
          { field: "moveOutNote", quote: source.fields.moveOutNote },
          { field: "ratings", quote: source.fields.ratings },
        ],
        uncertainty: "",
      },
    ],
  };
}
describe("assessment evidence and business validation", () => {
  it("rejects financial responsibility prose even without a currency symbol", () => {
    const source = input(),
      output = validOutput(source);
    output.assessments[0].explanation =
      "The tenant should be charged nine hundred dollars for the repair.";
    expect(() => validateAssessments(output, [source])).toThrow("failed evidence");
  });
  it("accepts schema-valid, exactly cited, supported deterioration", () => {
    const source = input();
    expect(validateAssessments(validOutput(source), [source])).toHaveLength(1);
  });
  it.each(["unknown", "duplicate", "missing", "quote", "category", "unsupportedClaim"])(
    "rejects %s output rather than caching it",
    (kind) => {
      const source = input(),
        output = validOutput(source);
      if (kind === "unknown") output.assessments[0].itemId = 999;
      if (kind === "duplicate") output.assessments.push(output.assessments[0]);
      if (kind === "missing") output.assessments = [];
      if (kind === "quote")
        output.assessments[0].evidence[0].quote = "A fact that was never supplied";
      if (kind === "category") output.assessments[0].label = "charge";
      if (kind === "unsupportedClaim")
        output.assessments[0].explanation = "The tenant must pay for the repair.";
      expect(() => validateAssessments(output, [source])).toThrow("failed evidence");
    },
  );
  it.each([12, 22, 26])("blocks prohibited item %s even if a model supplies a label", (id) => {
    const source = input(id);
    expect(() => validateAssessments(validOutput(source), [source])).toThrow();
  });
  it("requires uncertainty for the equal-rating conflict, retaining its source values", () => {
    const source = input(16);
    const output = validOutput(source);
    expect(() => validateAssessments(output, [source])).toThrow();
    output.assessments[0].status = "needs_review";
    output.assessments[0].uncertainty =
      "The note describes a chip despite an unchanged rating; inspect before deciding.";
    expect(validateAssessments(output, [source])[0].status).toBe("needs_review");
  });
  it("abstains when the rating declined but no descriptive note exists", () => {
    const source = input();
    source.fields.moveOutNote = "";
    const output = {
      assessments: [
        {
          itemId: source.itemId,
          status: "insufficient_evidence",
          label: null,
          explanation: "Only the numeric change is known; the condition has not been described.",
          evidence: [{ field: "ratings", quote: source.fields.ratings }],
          uncertainty: "Add a descriptive observation before classifying.",
        },
      ],
    };
    expect(validateAssessments(output, [source])[0].label).toBeNull();
    output.assessments[0].status = "suggested";
    expect(() => validateAssessments(output, [source])).toThrow();
  });
});
