import { NextResponse } from "next/server";
import { assessItems, assessmentRequestSchema } from "@/lib/server/assessment";
import { errorResponse, readJson, requireSameOrigin } from "@/lib/server/http";
import { WorkflowError } from "@/lib/inspection-workflow";
export const runtime = "nodejs";
export async function POST(request: Request) {
  const denied = requireSameOrigin(request);
  if (denied) return denied;
  try {
    const input = assessmentRequestSchema.safeParse(await readJson(request));
    if (!input.success)
      throw new WorkflowError(
        "Choose valid inspection items and reload the current saved version.",
        400,
      );
    const result = await assessItems(input.data);
    const code = result.error?.code;
    const status = !code
      ? 200
      : code === "rate_limited"
        ? 429
        : code === "missing_credentials" || code === "connection_error"
          ? 503
          : code === "authentication_error"
            ? 401
            : 502;
    return NextResponse.json(result, {
      status,
      headers: {
        "Cache-Control": "no-store",
        ...(result.error?.retryAfterSeconds
          ? { "Retry-After": String(result.error.retryAfterSeconds) }
          : {}),
      },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
