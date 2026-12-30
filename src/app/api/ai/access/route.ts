import { NextResponse } from "next/server";
import { geminiConfiguration, verifyGeminiAccess } from "@/lib/server/gemini";
import { requireSameOrigin } from "@/lib/server/http";

export const runtime = "nodejs";
let checking = false;
let lastAttempt = 0;

export async function GET() {
  return NextResponse.json(geminiConfiguration(), { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  const denied = requireSameOrigin(request);
  if (denied) return denied;
  if (checking || Date.now() - lastAttempt < 15000)
    return NextResponse.json(
      { error: "Wait at least 15 seconds before checking Gemini again." },
      { status: 429 },
    );
  checking = true;
  lastAttempt = Date.now();
  try {
    const result = await verifyGeminiAccess();
    const httpStatus = {
      verified: 200,
      missing_credentials: 503,
      authentication_error: 401,
      rate_limited: 429,
      model_unavailable: 404,
      connection_error: 503,
      invalid_response: 502,
      api_error: 502,
    }[result.status];
    return NextResponse.json(result, {
      status: httpStatus,
      headers: {
        "Cache-Control": "no-store",
        ...(result.retryAfterSeconds ? { "Retry-After": String(result.retryAfterSeconds) } : {}),
      },
    });
  } finally {
    checking = false;
  }
}
