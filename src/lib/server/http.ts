import { NextResponse } from "next/server";
import { WorkbookImportError } from "../import-workbook";
import { isStoreError } from "./store";
import { WorkflowError } from "../inspection-workflow";

export function requireSameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  const requestUrl = new URL(request.url);
  // Next may normalize request.url to localhost while the browser uses 127.0.0.1.
  // The browser's Host header preserves the actual requested authority.
  const requestedOrigin = `${requestUrl.protocol}//${request.headers.get("host") ?? requestUrl.host}`;
  if (!origin || origin !== requestedOrigin)
    return NextResponse.json(
      { error: "This action must come from the InspectIQ application." },
      { status: 403 },
    );
  return null;
}

export function errorResponse(error: unknown) {
  if (error instanceof WorkflowError)
    return NextResponse.json({ error: error.message }, { status: error.status });
  if (error instanceof WorkbookImportError)
    return NextResponse.json(
      { error: "Import could not be completed.", issues: error.issues },
      { status: 422 },
    );
  if (isStoreError(error, "INSPECTIQ_REVISION_CONFLICT"))
    return NextResponse.json({ error: error.message }, { status: 409 });
  if (isStoreError(error, "INSPECTIQ_STORAGE_ERROR"))
    return NextResponse.json({ error: error.message }, { status: 503 });
  return NextResponse.json(
    { error: "The request could not be completed. Your saved inspection has not been replaced." },
    { status: 500 },
  );
}

export async function boundedRequest(request: Request, maxBytes: number): Promise<Request> {
  const length = Number(request.headers.get("content-length"));
  if (length > maxBytes)
    throw new WorkflowError("This upload is too large. Choose a smaller file.", 413);
  const reader = request.body?.getReader();
  if (!reader) throw new WorkflowError("The request body is missing.", 400);
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel();
      throw new WorkflowError("This upload is too large. Choose a smaller file.", 413);
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new Request(request.url, {
    method: request.method,
    headers: request.headers,
    body: bytes,
  });
}

export async function readJson(request: Request): Promise<unknown> {
  try {
    return await (await boundedRequest(request, 65536)).json();
  } catch (error) {
    if (error instanceof WorkflowError) throw error;
    throw new WorkflowError("The request contains unreadable JSON.", 400);
  }
}
