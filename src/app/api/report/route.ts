import { NextResponse } from "next/server";
import { errorResponse, readJson, requireSameOrigin } from "@/lib/server/http";
import {
  generateReport,
  reportRequestSchema,
  embedReportPhotos,
  reportReadiness,
  ReportNotReadyError,
} from "@/lib/server/report";
import { inspectionStore } from "@/lib/server/store";
import { WorkflowError } from "@/lib/inspection-workflow";
export const runtime = "nodejs";
export async function GET() {
  try {
    const inspection = await inspectionStore.read();
    if (!inspection) throw new WorkflowError("Load an inspection first.", 404);
    return NextResponse.json(
      {
        inspectionId: inspection.id,
        revision: inspection.revision,
        readiness: reportReadiness(inspection, await embedReportPhotos(inspection)),
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    if (error instanceof ReportNotReadyError)
      return NextResponse.json(
        { error: error.message, readiness: error.readiness },
        { status: 422, headers: { "Cache-Control": "no-store" } },
      );
    return errorResponse(error);
  }
}
export async function POST(request: Request) {
  const denied = requireSameOrigin(request);
  if (denied) return denied;
  try {
    const input = reportRequestSchema.safeParse(await readJson(request));
    if (!input.success)
      throw new WorkflowError(
        "Choose draft or final and reload the current inspection version.",
        400,
      );
    return NextResponse.json(await generateReport(input.data), {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    if (error instanceof ReportNotReadyError)
      return NextResponse.json(
        { error: error.message, readiness: error.readiness },
        { status: 422, headers: { "Cache-Control": "no-store" } },
      );
    return errorResponse(error);
  }
}
