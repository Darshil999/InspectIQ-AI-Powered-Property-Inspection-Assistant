import { ApiError } from "@google/genai";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

// Test-only transport doubles exercise validation/failure paths; never used by the app or quality evaluation.
const transport = vi.hoisted(() => ({ generate: vi.fn(), metadata: vi.fn() }));
vi.mock("@google/genai", async (original) => ({
  ...(await original<typeof import("@google/genai")>()),
  GoogleGenAI: class {
    models = { generateContent: transport.generate, get: transport.metadata };
  },
}));

import { geminiWireSchema, requestGeminiJson, verifyGeminiAccess } from "../src/lib/server/gemini";

const env = {
  GEMINI_API_KEY: "fictional-transport-test-value",
  GEMINI_MODEL: "test-only",
  GEMINI_MIN_INTERVAL_MS: "1",
  GEMINI_MAX_RETRIES: "0",
};
const schema = z.object({ ready: z.literal(true) });
beforeEach(() => {
  const state = (
    globalThis as typeof globalThis & {
      inspectiqGeminiScheduler?: { nextRequestAt: number; cooldownUntil: number };
    }
  ).inspectiqGeminiScheduler;
  if (state) {
    state.nextRequestAt = 0;
    state.cooldownUntil = 0;
  }
  transport.generate.mockReset();
  transport.metadata.mockReset();
});
afterEach(() => vi.useRealTimers());

describe("Gemini structured-output trust boundary", () => {
  it("records opt-in usage and latency while preserving the validated result", async () => {
    transport.generate.mockResolvedValue({
      text: '{"ready":true}',
      candidates: [{ finishReason: "STOP" }],
      usageMetadata: { promptTokenCount: 20, candidatesTokenCount: 8, totalTokenCount: 28 },
    });
    const attempts: unknown[] = [];
    expect(
      await requestGeminiJson({
        prompt: "Test input",
        schema,
        maxOutputTokens: 100,
        env,
        onAttempt: (a) => attempts.push(a),
      }),
    ).toEqual({ ready: true });
    expect(attempts).toEqual([
      expect.objectContaining({
        status: "validated",
        inputTokens: 20,
        outputTokens: 8,
        totalTokens: 28,
        latencyMs: expect.any(Number),
      }),
    ]);
  });
  it("records sanitized failed attempts without retaining raw credential-bearing errors", async () => {
    transport.generate.mockRejectedValue(
      new ApiError({ status: 503, message: "fictional-private-key-bearing-error" }),
    );
    const attempts: unknown[] = [];
    await expect(
      requestGeminiJson({
        prompt: "Test input",
        schema,
        maxOutputTokens: 100,
        env,
        onAttempt: (a) => attempts.push(a),
      }),
    ).rejects.toMatchObject({ status: "connection_error" });
    expect(attempts).toEqual([expect.objectContaining({ status: "connection_error" })]);
    expect(JSON.stringify(attempts)).not.toContain("fictional-private-key-bearing-error");
  });
  it("simplifies provider decoding constraints while retaining local range validation", () => {
    const strict = z.object({
      count: z.number().int().positive().max(10),
      note: z.string().min(3).max(20),
      label: z.enum(["damage", "maintenance"]).nullable(),
    });
    const wire = JSON.stringify(geminiWireSchema(strict));
    expect(wire).toContain('"enum"');
    expect(wire).toContain('"required"');
    expect(wire).not.toContain('"maximum"');
    expect(wire).not.toContain('"maxLength"');
    expect(strict.safeParse({ count: 100, note: "x", label: "damage" }).success).toBe(false);
  });
  it("accepts only a completed schema-valid response", async () => {
    transport.generate.mockResolvedValue({
      text: '{"ready":true}',
      candidates: [{ finishReason: "STOP" }],
    });
    expect(
      await requestGeminiJson({
        prompt: "Test-only connectivity input",
        schema,
        maxOutputTokens: 100,
        env,
      }),
    ).toEqual({ ready: true });
  });
  it.each(["not JSON", '{"ready":false}', "{}"])(
    "rejects invalid JSON or schema output: %s",
    async (text) => {
      transport.generate.mockResolvedValue({ text, candidates: [{ finishReason: "STOP" }] });
      await expect(
        requestGeminiJson({ prompt: "Test input", schema, maxOutputTokens: 100, env }),
      ).rejects.toMatchObject({ status: "invalid_response" });
    },
  );
  it("rejects a truncated response even if its partial text looks valid", async () => {
    transport.generate.mockResolvedValue({
      text: '{"ready":true}',
      candidates: [{ finishReason: "MAX_TOKENS" }],
    });
    await expect(
      requestGeminiJson({ prompt: "Test input", schema, maxOutputTokens: 100, env }),
    ).rejects.toMatchObject({ status: "invalid_response" });
  });
  it("does not report verified access when model metadata rejects the credential", async () => {
    transport.metadata.mockRejectedValue(
      new ApiError({ status: 400, message: "API_KEY_INVALID fictional-sensitive-request-data" }),
    );
    const result = await verifyGeminiAccess(env);
    expect(result.status).toBe("authentication_error");
    expect(transport.generate).not.toHaveBeenCalled();
    expect(JSON.stringify(result)).not.toContain("fictional-sensitive-request-data");
  });
  it("recovers from a temporary model-metadata failure with bounded retry", async () => {
    vi.useFakeTimers();
    transport.metadata
      .mockRejectedValueOnce(new ApiError({ status: 503, message: "Test-only unavailable" }))
      .mockResolvedValue({
        supportedActions: ["generateContent"],
        inputTokenLimit: 1000,
        outputTokenLimit: 100,
      });
    transport.generate.mockResolvedValue({
      text: '{"ready":true}',
      candidates: [{ finishReason: "STOP" }],
    });
    const pending = verifyGeminiAccess({ ...env, GEMINI_MAX_RETRIES: "2" });
    await vi.runAllTimersAsync();
    expect((await pending).status).toBe("verified");
    expect(transport.metadata).toHaveBeenCalledTimes(2);
    expect(transport.generate).toHaveBeenCalledTimes(1);
  });
  it("recovers from a transient generation failure using only bounded retries", async () => {
    vi.useFakeTimers();
    transport.generate
      .mockRejectedValueOnce(
        new ApiError({ status: 503, message: "Test-only provider unavailable" }),
      )
      .mockResolvedValue({ text: '{"ready":true}', candidates: [{ finishReason: "STOP" }] });
    const pending = requestGeminiJson({
      prompt: "Test-only input",
      schema,
      maxOutputTokens: 100,
      env: { ...env, GEMINI_MAX_RETRIES: "2" },
    });
    await vi.runAllTimersAsync();
    expect(await pending).toEqual({ ready: true });
    expect(transport.generate).toHaveBeenCalledTimes(2);
  });
  it("stops immediately on quota exhaustion instead of burning automatic retries", async () => {
    transport.generate.mockRejectedValue(
      new ApiError({ status: 429, message: "Test-only exhausted quota" }),
    );
    await expect(
      requestGeminiJson({
        prompt: "Test input",
        schema,
        maxOutputTokens: 100,
        env: { ...env, GEMINI_MAX_RETRIES: "2" },
      }),
    ).rejects.toMatchObject({ status: "rate_limited", retryAfterSeconds: 60 });
    expect(transport.generate).toHaveBeenCalledTimes(1);
    await expect(
      requestGeminiJson({
        prompt: "Must not call the provider during cooldown",
        schema,
        maxOutputTokens: 100,
        env,
      }),
    ).rejects.toMatchObject({ status: "rate_limited" });
    expect(transport.generate).toHaveBeenCalledTimes(1);
  });
});
