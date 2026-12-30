import { readFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { importWorkbook, MAX_WORKBOOK_BYTES } from "@/lib/import-workbook";
import { inspectionStore } from "@/lib/server/store";
import { errorResponse, requireSameOrigin } from "@/lib/server/http";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const denied = requireSameOrigin(request);
  if (denied) return denied;
  const length = Number(request.headers.get("content-length"));
  if (length > MAX_WORKBOOK_BYTES + 65536)
    return NextResponse.json({ error: "The workbook must be 2 MB or smaller." }, { status: 413 });
  try {
    const form = await request.formData();
    const expected = form.get("expectedRevision");
    const expectedRevision =
      expected === "none"
        ? null
        : typeof expected === "string" && /^\d+$/.test(expected)
          ? Number(expected)
          : undefined;
    if (expectedRevision === undefined)
      return NextResponse.json(
        { error: "Refresh the page before importing this workbook." },
        { status: 400 },
      );
    let bytes: Buffer;
    let filename: string;
    if (form.get("source") === "organizer_sample") {
      filename = "Project 2 sample data.xlsx";
      bytes = await readFile(
        path.join(process.cwd(), "public", "samples", "project-2-inspection.xlsx"),
      );
    } else {
      const file = form.get("file");
      if (!(file instanceof File))
        return NextResponse.json({ error: "Choose an .xlsx workbook to import." }, { status: 400 });
      if (file.size > MAX_WORKBOOK_BYTES)
        return NextResponse.json(
          { error: "The workbook must be 2 MB or smaller." },
          { status: 413 },
        );
      bytes = Buffer.from(await file.arrayBuffer());
      filename = file.name;
    }
    const imported = importWorkbook(bytes, filename);
    const inspection = await inspectionStore.write(imported, expectedRevision);
    return NextResponse.json({ inspection }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
