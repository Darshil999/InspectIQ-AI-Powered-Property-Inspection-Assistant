import * as XLSX from "xlsx";
import { randomUUID } from "node:crypto";
import {
  baselineItemSchema,
  inspectionSchema,
  type BaselineItem,
  type ImportNotice,
  type Inspection,
} from "./domain";

export const MAX_WORKBOOK_BYTES = 2 * 1024 * 1024;
export const MAX_ITEMS = 500;
const MAX_COLUMNS = 20;

export type ImportIssue = { sheet?: string; cell?: string; message: string };
export class WorkbookImportError extends Error {
  constructor(public issues: ImportIssue[]) {
    super(issues[0]?.message ?? "The workbook could not be imported.");
    this.name = "WorkbookImportError";
  }
}

const headers = {
  "Move-in": ["Item", "Room", "What to check", "Age at move-in", "Rating (1 to 5)", "Note"],
  "Move-out": ["Item", "Room", "What to check", "Rating (1 to 5)", "Note"],
};

function fail(message: string, sheet?: string, cell?: string): never {
  throw new WorkbookImportError([{ message, sheet, cell }]);
}

function readSheet(workbook: XLSX.WorkBook, name: string): unknown[][] {
  const sheet = workbook.Sheets[name];
  if (!sheet) fail(`The workbook is missing the "${name}" worksheet.`, name);
  const range = XLSX.utils.decode_range(sheet["!fullref"] ?? sheet["!ref"] ?? "A1");
  if (range.e.r > MAX_ITEMS || range.e.c >= MAX_COLUMNS)
    fail(
      `"${name}" exceeds the supported limit of ${MAX_ITEMS} items and ${MAX_COLUMNS} columns.`,
      name,
    );
  for (const [address, cell] of Object.entries(sheet)) {
    if (address.startsWith("!")) continue;
    if ((cell as XLSX.CellObject).f)
      fail(
        "Formula cells are not supported. Use original inspection values, not calculated ratings or notes.",
        name,
        address,
      );
    if ((cell as XLSX.CellObject).t === "e")
      fail(
        "The workbook contains an Excel error. Correct the cell before importing.",
        name,
        address,
      );
  }
  return XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    defval: null,
    blankrows: true,
    raw: true,
  });
}

function text(
  value: unknown,
  field: string,
  sheet: string,
  cell: string,
  required = false,
): string {
  if (value === null || value === undefined || value === "") {
    if (required) fail(`${field} is required.`, sheet, cell);
    return "";
  }
  if (typeof value !== "string") fail(`${field} must be text.`, sheet, cell);
  const normalized = value.trim();
  if (required && !normalized) fail(`${field} is required.`, sheet, cell);
  if (normalized.length > (field === "Note" ? 4000 : 200))
    fail(`${field} is too long.`, sheet, cell);
  return normalized;
}

function rating(value: unknown, sheet: string, cell: string): number | null {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value !== "number" || !Number.isInteger(value) || value < 1 || value > 5)
    fail(
      "Rating must be a whole number from 1 to 5, or blank when not checked. Text and zero are not valid ratings.",
      sheet,
      cell,
    );
  return value;
}

function id(value: unknown, sheet: string, cell: string): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 1)
    fail("Item must be a positive, whole-number identifier.", sheet, cell);
  return value;
}

function validateHeaders(rows: unknown[][], sheet: keyof typeof headers, notices: ImportNotice[]) {
  headers[sheet].forEach((expected, index) => {
    if (rows[0]?.[index] !== expected)
      fail(
        `Expected column "${expected}" at ${XLSX.utils.encode_col(index)}1. Use the supplied workbook layout.`,
        sheet,
        `${XLSX.utils.encode_col(index)}1`,
      );
  });
  if ((rows[0]?.length ?? 0) > headers[sheet].length)
    notices.push({
      code: "extra_columns",
      message: `Additional columns in ${sheet} were ignored; only the documented inspection columns were imported.`,
    });
}

function isEmptyRow(row: unknown[]) {
  return row.every((value) => value === null || value === undefined || value === "");
}

export function importWorkbook(bytes: Buffer, filename: string, now = new Date()): Inspection {
  if (!filename.toLowerCase().endsWith(".xlsx")) fail("Choose an .xlsx inspection workbook.");
  if (!bytes.length) fail("The workbook is empty.");
  if (bytes.length > MAX_WORKBOOK_BYTES) fail("The workbook must be 2 MB or smaller.");
  if (bytes[0] !== 0x50 || bytes[1] !== 0x4b) fail("This file is not a valid .xlsx workbook.");
  let workbook: XLSX.WorkBook;
  try {
    workbook = XLSX.read(bytes, {
      type: "buffer",
      cellFormula: true,
      cellHTML: false,
      cellText: false,
      sheetRows: MAX_ITEMS + 2,
    });
  } catch {
    fail("This workbook is damaged, password-protected, or not a readable .xlsx file.");
  }
  const notices: ImportNotice[] = [];
  const instructionRows = readSheet(workbook, "Read first");
  const instructions = instructionRows
    .map((row) => row[0])
    .filter((value): value is string => typeof value === "string")
    .join("\n");
  const propertyMatch = instructions.match(/apartment\s+(\d+)\s+at\s+([^\.\n]+)\./i);
  const dates = instructions.match(
    /moved in on\s+(\d{4}-\d{2}-\d{2})\s+and left on\s+(\d{4}-\d{2}-\d{2})/i,
  );
  if (!propertyMatch || !dates || !/made up|made-up/i.test(instructions))
    fail(
      'The "Read first" tab must identify the fictional apartment and both inspection dates in the supplied format.',
      "Read first",
    );

  const rows = readSheet(workbook, "Move-in");
  validateHeaders(rows, "Move-in", notices);
  const items: BaselineItem[] = [];
  const seen = new Set<number>();
  for (let index = 1; index < rows.length; index++) {
    const row = rows[index];
    if (isEmptyRow(row)) continue;
    const n = index + 1;
    const itemId = id(row[0], "Move-in", `A${n}`);
    if (seen.has(itemId))
      fail(
        `Item ${itemId} appears more than once. Each item needs a unique ID.`,
        "Move-in",
        `A${n}`,
      );
    seen.add(itemId);
    const item = baselineItemSchema.safeParse({
      id: itemId,
      room: text(row[1], "Room", "Move-in", `B${n}`, true),
      name: text(row[2], "What to check", "Move-in", `C${n}`, true),
      ageAtMoveIn: text(row[3], "Age at move-in", "Move-in", `D${n}`),
      rating: rating(row[4], "Move-in", `E${n}`),
      note: text(row[5], "Note", "Move-in", `F${n}`),
      source: { sheet: "Move-in", row: n },
    });
    if (!item.success) fail(item.error.issues[0].message, "Move-in", `A${n}`);
    items.push(item.data);
    if (item.data.rating === null)
      notices.push({
        code: "missing_baseline_rating",
        itemId,
        message: `Item ${itemId}, ${item.data.room} / ${item.data.name}, has no move-in rating. It cannot be compared; the missing rating will not be guessed.`,
      });
  }
  if (!items.length) fail("The Move-in worksheet has no inspection items.", "Move-in");

  // Validate the reference sheet's identity/shape, but never load its observations into the inspection.
  const referenceRows = readSheet(workbook, "Move-out");
  validateHeaders(referenceRows, "Move-out", notices);
  const referenceIds = new Set<number>();
  for (let index = 1; index < referenceRows.length; index++) {
    const row = referenceRows[index];
    if (isEmptyRow(row)) continue;
    const n = index + 1;
    const itemId = id(row[0], "Move-out", `A${n}`);
    if (referenceIds.has(itemId))
      fail(`Duplicate item ${itemId} in Move-out.`, "Move-out", `A${n}`);
    referenceIds.add(itemId);
    const baseline = items.find((item) => item.id === itemId);
    if (!baseline)
      fail(`Move-out item ${itemId} has no matching Move-in record.`, "Move-out", `A${n}`);
    if (
      text(row[1], "Room", "Move-out", `B${n}`, true) !== baseline.room ||
      text(row[2], "What to check", "Move-out", `C${n}`, true) !== baseline.name
    )
      fail(
        `Room or item name for ID ${itemId} does not match its Move-in record.`,
        "Move-out",
        `B${n}`,
      );
    rating(row[3], "Move-out", `D${n}`);
    text(row[4], "Note", "Move-out", `E${n}`);
  }
  const missingReference = items.find((item) => !referenceIds.has(item.id));
  if (missingReference) fail(`Move-out is missing item ${missingReference.id}.`, "Move-out");
  if (workbook.SheetNames.some((name) => !["Read first", "Move-in", "Move-out"].includes(name)))
    notices.push({ code: "extra_sheets", message: "Additional worksheets were not imported." });
  notices.push({
    code: "reference_only",
    message:
      "Only move-in records were loaded. Move-out observations must be entered during the inspection; the reference tab was not prefilled.",
  });

  const inspection = inspectionSchema.safeParse({
    schemaVersion: 1,
    id: randomUUID(),
    revision: 1,
    property: { name: propertyMatch[2].trim(), unit: propertyMatch[1], fictional: true },
    moveInDate: dates[1],
    moveOutDate: dates[2],
    importedAt: now.toISOString(),
    sourceFilename: filename.replace(/^.*[\\/]/, "").slice(0, 200),
    baseline: items,
    notices,
    observations: [],
    photos: [],
    suggestions: [],
    decisions: [],
  });
  if (!inspection.success)
    fail(`The inspection metadata is invalid: ${inspection.error.issues[0].message}`, "Read first");
  return inspection.data;
}
