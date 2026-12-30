import { ApiError, GoogleGenAI, type Model } from "@google/genai";
import { z } from "zod";

const DEFAULT_MODEL = "gemini-3.5-flash-lite";
type Environment = Record<string, string | undefined>;
const probeSchema = z.object({ ready: z.literal(true) });

export type AccessResult = {
  status:
    | "verified"
    | "missing_credentials"
    | "authentication_error"
    | "rate_limited"
    | "model_unavailable"
    | "connection_error"
    | "invalid_response"
    | "api_error";
  model: string;
  message: string;
  checkedAt: string | null;
  latencyMs?: number;
  modelAvailable?: boolean;
  inputTokenLimit?: number;
  outputTokenLimit?: number;
  retryAfterSeconds?: number;
  providerHttpStatus?: number;
  failedStage?: "model_metadata" | "structured_output";
  quotaLimits: "Check active project limits in Google AI Studio; exact RPM/TPM/RPD are not exposed by this API check.";
};

const quotaDisclosure =
  "Check active project limits in Google AI Studio; exact RPM/TPM/RPD are not exposed by this API check." as const;

function positiveInteger(value: string | undefined, fallback: number, maximum: number) {
  const number = Number(value);
  return Number.isSafeInteger(number) && number > 0 && number <= maximum ? number : fallback;
}

export function geminiConfiguration(env: Environment = process.env) {
  const key = env.GEMINI_API_KEY?.trim();
  return {
    configured: Boolean(key && !/replace_with|your[_-]?gemini|placeholder/i.test(key)),
    model: env.GEMINI_MODEL?.trim() || DEFAULT_MODEL,
  };
}

export function geminiRequestPolicy(env: Environment = process.env) {
  return {
    minIntervalMs: positiveInteger(env.GEMINI_MIN_INTERVAL_MS, 15000, 120000),
    maxRetries: env.GEMINI_MAX_RETRIES === "0" ? 0 : positiveInteger(env.GEMINI_MAX_RETRIES, 2, 3),
    batchSize: positiveInteger(env.GEMINI_BATCH_SIZE, 6, 10),
  };
}

export class GeminiRequestError extends Error {
  validationIssues?: { path: string; code: string }[];
  status: AccessResult["status"];
  retryAfterSeconds?: number;
  providerHttpStatus?: number;
  constructor(
    status: AccessResult["status"],
    message: string,
    retryAfterSeconds?: number,
    providerHttpStatus?: number,
  ) {
    super(message);
    this.status = status;
    this.retryAfterSeconds = retryAfterSeconds;
    this.providerHttpStatus = providerHttpStatus;
  }
}

// The SDK's raw error may include a credential-bearing URL. Only fixed messages escape this module.
export function sanitizedGeminiError(error: unknown): GeminiRequestError {
  const status = error instanceof ApiError ? error.status : undefined;
  const privateMessage = error instanceof Error ? error.message : "";
  if (/API_KEY_INVALID|API key not valid|INVALID_API_KEY/i.test(privateMessage))
    return new GeminiRequestError(
      "authentication_error",
      "Google reports that the Gemini API key is invalid. Replace GEMINI_API_KEY with a valid Google AI Studio key for the intended project, then retry.",
    );
  if (
    /API_KEY_SERVICE_BLOCKED|API_KEY_HTTP_REFERRER_BLOCKED|API_KEY_IP_ADDRESS_BLOCKED/i.test(
      privateMessage,
    )
  )
    return new GeminiRequestError(
      "authentication_error",
      "Google reports that API-key restrictions block this request. Check the key's API, IP, and application restrictions locally.",
    );
  if (status === 429)
    return new GeminiRequestError(
      "rate_limited",
      "Gemini reported a project rate or quota limit. Wait before retrying and check the model's active free-tier limits in Google AI Studio.",
      60,
    );
  if (status === 401 || status === 403)
    return new GeminiRequestError(
      "authentication_error",
      "Gemini rejected access. Check the API key, API restrictions, region, and project permissions locally.",
    );
  if (status === 404)
    return new GeminiRequestError(
      "model_unavailable",
      "The configured Gemini model is not available to this project. Check GEMINI_MODEL against the project's model list.",
    );
  if (status === 400)
    return new GeminiRequestError(
      "api_error",
      "Gemini rejected the request configuration. Check the key and model's structured-output support. No valid assessment was recorded.",
    );
  if (status && status >= 500)
    return new GeminiRequestError(
      "connection_error",
      "Gemini is temporarily unavailable. Retry later; no successful result has been recorded.",
      undefined,
      status,
    );
  return new GeminiRequestError(
    "connection_error",
    "Gemini could not be reached or returned an unreadable response. Check the connection and retry.",
  );
}

type Scheduler = { queue: Promise<unknown>; nextRequestAt: number; cooldownUntil: number };
const shared = globalThis as typeof globalThis & { inspectiqGeminiScheduler?: Scheduler };
const scheduler = (shared.inspectiqGeminiScheduler ??= {
  queue: Promise.resolve(),
  nextRequestAt: 0,
  cooldownUntil: 0,
});

function clientFor(env: Environment) {
  return new GoogleGenAI({
    apiKey: env.GEMINI_API_KEY?.trim(),
    httpOptions: { timeout: 25000, retryOptions: { attempts: 1 } },
  });
}

async function scheduledRequest<T>(
  operation: () => Promise<T>,
  env: Environment,
  retries: number,
): Promise<T> {
  const policy = geminiRequestPolicy(env);
  const task = scheduler.queue.then(async () => {
    if (scheduler.cooldownUntil > Date.now())
      throw new GeminiRequestError(
        "rate_limited",
        "Gemini is cooling down after a provider limit or temporary failure. Wait before retrying.",
        Math.ceil((scheduler.cooldownUntil - Date.now()) / 1000),
      );
    for (let attempt = 0; ; attempt++) {
      const delay = Math.max(scheduler.nextRequestAt, scheduler.cooldownUntil) - Date.now();
      if (delay > 0) await new Promise((resolve) => setTimeout(resolve, delay));
      scheduler.nextRequestAt = Date.now() + policy.minIntervalMs;
      try {
        return await operation();
      } catch (cause) {
        const error = cause instanceof GeminiRequestError ? cause : sanitizedGeminiError(cause);
        if (error.status === "rate_limited")
          scheduler.cooldownUntil = Date.now() + (error.retryAfterSeconds ?? 60) * 1000;
        const transient = error.status === "rate_limited" || error.status === "connection_error";
        if (!transient || attempt >= retries || error.status === "rate_limited") throw error;
        // Quota errors require an explicit later retry; don't burn a daily allowance with a retry loop.
        scheduler.cooldownUntil = Date.now() + Math.min(2000 * 2 ** attempt, 8000);
      }
    }
  });
  scheduler.queue = task.catch(() => {});
  return task;
}

export function geminiWireSchema(schema: z.ZodType) {
  // Large numeric/string bounds multiply Gemini's constrained-decoding states.
  // Keep object shape, required fields, enums and nullability on the wire;
  // enforce every length/range/coverage constraint locally after generation.
  const omitted = new Set([
    "$schema",
    "minimum",
    "maximum",
    "exclusiveMinimum",
    "exclusiveMaximum",
    "maxLength",
    "minItems",
    "maxItems",
    "format",
  ]);
  function simplify(value: unknown): unknown {
    if (Array.isArray(value)) return value.map(simplify);
    if (value && typeof value === "object")
      return Object.fromEntries(
        Object.entries(value)
          .filter(([key]) => !omitted.has(key))
          .map(([key, child]) => [key, simplify(child)]),
      );
    return value;
  }
  return simplify(z.toJSONSchema(schema)) as Record<string, unknown>;
}

// Opt-in evaluation instrumentation. Never contains credentials, headers or raw provider errors.
export type GeminiAttempt = {
  startedAt: string;
  latencyMs: number;
  status: "validated" | AccessResult["status"];
  finishReason?: string;
  inputTokens?: number;
  outputTokens?: number;
  totalTokens?: number;
  thoughtTokens?: number;
  returnedText?: string;
};

export async function requestGeminiJson<T>(options: {
  prompt: string;
  systemInstruction?: string;
  schema: z.ZodType<T>;
  maxOutputTokens: number;
  env?: Environment;
  retries?: number;
  onAttempt?: (attempt: GeminiAttempt) => void;
}): Promise<T> {
  const env = options.env ?? process.env;
  const config = geminiConfiguration(env);
  if (!config.configured)
    throw new GeminiRequestError(
      "missing_credentials",
      "Configure GEMINI_API_KEY in the ignored .env.local file before using Gemini.",
    );
  return scheduledRequest(
    async () => {
      const started = Date.now();
      const attempt: GeminiAttempt = {
        startedAt: new Date(started).toISOString(),
        latencyMs: 0,
        status: "api_error",
      };
      try {
        const response = await clientFor(env).models.generateContent({
          model: config.model,
          contents: options.prompt,
          config: {
            ...(options.systemInstruction ? { systemInstruction: options.systemInstruction } : {}),
            responseMimeType: "application/json",
            responseJsonSchema: geminiWireSchema(options.schema),
            maxOutputTokens: options.maxOutputTokens,
          },
        });
        const candidate = response.candidates?.[0];
        attempt.finishReason = candidate?.finishReason;
        attempt.inputTokens = response.usageMetadata?.promptTokenCount;
        attempt.outputTokens = response.usageMetadata?.candidatesTokenCount;
        attempt.totalTokens = response.usageMetadata?.totalTokenCount;
        attempt.thoughtTokens = response.usageMetadata?.thoughtsTokenCount;
        attempt.returnedText = response.text;
        if (!candidate || candidate.finishReason !== "STOP" || !response.text)
          throw new GeminiRequestError(
            "invalid_response",
            "Gemini returned a blocked or incomplete response. It has not been accepted as a valid assessment.",
          );
        let decoded: unknown;
        try {
          decoded = JSON.parse(response.text);
        } catch {
          throw new GeminiRequestError(
            "invalid_response",
            "Gemini's response failed structured-output validation. It has not been accepted as a valid assessment.",
          );
        }
        const parsed = options.schema.safeParse(decoded);
        if (!parsed.success) {
          const error = new GeminiRequestError(
            "invalid_response",
            "Gemini's response failed structured-output validation. It has not been accepted as a valid assessment.",
          );
          error.validationIssues = parsed.error.issues.map((issue) => ({
            path: issue.path.map(String).join("."),
            code: issue.code,
          }));
          throw error;
        }
        attempt.status = "validated";
        return parsed.data;
      } catch (cause) {
        attempt.status = (
          cause instanceof GeminiRequestError ? cause : sanitizedGeminiError(cause)
        ).status;
        throw cause;
      } finally {
        attempt.latencyMs = Date.now() - started;
        options.onAttempt?.(attempt);
      }
    },
    env,
    options.retries ?? geminiRequestPolicy(env).maxRetries,
  );
}

export async function verifyGeminiAccess(env: Environment = process.env): Promise<AccessResult> {
  const config = geminiConfiguration(env);
  if (!config.configured)
    return {
      status: "missing_credentials",
      model: config.model,
      message:
        "Gemini access has not been verified. Configure GEMINI_API_KEY in the ignored .env.local file, then run the connection check.",
      checkedAt: null,
      quotaLimits: quotaDisclosure,
    };
  const started = Date.now();
  const base = {
    model: config.model,
    checkedAt: new Date().toISOString(),
    quotaLimits: quotaDisclosure,
  };
  let model: Model | undefined;
  let stage: "model_metadata" | "structured_output" = "model_metadata";
  try {
    // Metadata failures are not generation quota usage, but still receive bounded backoff.
    for (let attempt = 0; ; attempt++) {
      try {
        model = await clientFor(env).models.get({ model: config.model });
        break;
      } catch (cause) {
        const error = sanitizedGeminiError(cause);
        if (error.status !== "connection_error" || attempt >= geminiRequestPolicy(env).maxRetries)
          throw error;
        await new Promise((resolve) => setTimeout(resolve, Math.min(2000 * 2 ** attempt, 8000)));
      }
    }
    if (model.supportedActions && !model.supportedActions.includes("generateContent"))
      throw new GeminiRequestError(
        "model_unavailable",
        "The configured model does not advertise text generation support. Choose a structured-output text model.",
      );
    stage = "structured_output";
    await requestGeminiJson({
      prompt:
        'This is a connectivity check, not an inspection assessment. Return JSON with "ready" set to true.',
      schema: probeSchema,
      maxOutputTokens: 1024,
      env,
      retries: geminiRequestPolicy(env).maxRetries,
    });
    return {
      ...base,
      status: "verified",
      latencyMs: Date.now() - started,
      modelAvailable: true,
      inputTokenLimit: model.inputTokenLimit,
      outputTokenLimit: model.outputTokenLimit,
      message:
        "A real Gemini request succeeded and returned validated structured output. Model availability and connectivity are verified. Classification quality and exact project quotas have not been evaluated by this check.",
    };
  } catch (cause) {
    const error = cause instanceof GeminiRequestError ? cause : sanitizedGeminiError(cause);
    return {
      ...base,
      status: error.status,
      modelAvailable: model ? true : error.status === "model_unavailable" ? false : undefined,
      message: error.message,
      retryAfterSeconds: error.retryAfterSeconds,
      providerHttpStatus: error.providerHttpStatus,
      failedStage: stage,
    };
  }
}
