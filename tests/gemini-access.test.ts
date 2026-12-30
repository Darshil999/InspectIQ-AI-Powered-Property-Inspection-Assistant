import { ApiError } from "@google/genai";
import { describe, expect, it } from "vitest";
import {
  geminiConfiguration,
  geminiRequestPolicy,
  sanitizedGeminiError,
  verifyGeminiAccess,
} from "../src/lib/server/gemini";

describe("safe Gemini configuration", () => {
  it("does not expose a configured secret in public configuration", () => {
    const config = geminiConfiguration({
      GEMINI_API_KEY: "fictional-test-secret-never-a-real-key",
      GEMINI_MODEL: "test-model",
    });
    expect(config).toEqual({ configured: true, model: "test-model" });
    expect(JSON.stringify(config)).not.toContain("fictional-test-secret");
  });
  it("rejects empty and example credentials without a live request", async () => {
    for (const key of ["", "replace_with_your_gemini_api_key", "placeholder"])
      expect((await verifyGeminiAccess({ GEMINI_API_KEY: key })).status).toBe(
        "missing_credentials",
      );
  });
  it("treats application pacing settings as policy rather than measured provider limits", () => {
    expect(geminiRequestPolicy({})).toEqual({ minIntervalMs: 15000, maxRetries: 2, batchSize: 6 });
    expect(
      geminiRequestPolicy({
        GEMINI_MIN_INTERVAL_MS: "-1",
        GEMINI_BATCH_SIZE: "1000",
        GEMINI_MAX_RETRIES: "0",
      }),
    ).toEqual({ minIntervalMs: 15000, maxRetries: 0, batchSize: 6 });
  });
  it.each([429, 403, 404, 400, 503])(
    "sanitizes provider HTTP %s errors without leaking URLs or credentials",
    (status) => {
      const result = sanitizedGeminiError(
        new ApiError({ status, message: "https://example.invalid?key=fictional-secret" }),
      );
      expect(JSON.stringify(result)).not.toContain("fictional-secret");
      expect(result.message).not.toContain("example.invalid");
      expect(result.status).not.toBe("verified");
    },
  );
});
