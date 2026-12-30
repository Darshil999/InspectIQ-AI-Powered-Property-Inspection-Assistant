import { readFileSync } from "node:fs";
import * as XLSX from "xlsx";
import { describe, expect, it } from "vitest";
import {
  importWorkbook,
  MAX_WORKBOOK_BYTES,
  WorkbookImportError,
} from "../src/lib/import-workbook";
import { groupByRoom, inspectionSchema } from "../src/lib/domain";

const source = readFileSync("public/samples/project-2-inspection.xlsx");
function changed(mutate: (workbook: XLSX.WorkBook) => void) {
  const workbook = XLSX.read(source, { type: "buffer" });
  mutate(workbook);
  return XLSX.write(workbook, { type: "buffer", bookType: "xlsx" }) as Buffer;
}

describe("actual organizer workbook", () => {
  it("imports all 26 unique baseline items in the correct seven rooms", () => {
    const result = importWorkbook(source, "sample.xlsx");
    expect(result.baseline).toHaveLength(26);
    expect(new Set(result.baseline.map((item) => item.id)).size).toBe(26);
    expect(groupByRoom(result.baseline).map((room) => [room.name, room.items.length])).toEqual([
      ["Entrance", 3],
      ["Living room", 4],
      ["Kitchen", 6],
      ["Bathroom", 5],
      ["Bedroom", 5],
      ["Laundry closet", 1],
      ["Balcony", 2],
    ]);
    expect(result.property).toEqual({ name: "Maple Court", unit: "210", fictional: true });
    expect([result.moveInDate, result.moveOutDate]).toEqual(["2024-09-01", "2026-12-15"]);
  });
  it("preserves missing ratings and their reason without converting blanks to zero", () => {
    const result = importWorkbook(source, "sample.xlsx");
    const walls = result.baseline.find((item) => item.id === 22);
    expect(walls?.rating).toBeNull();
    expect(walls?.note).toBe("Not checked, boxes in the way");
    expect(result.notices).toContainEqual(
      expect.objectContaining({ code: "missing_baseline_rating", itemId: 22 }),
    );
    expect(result.baseline.filter((item) => item.rating !== null)).toHaveLength(25);
  });
  it("preserves text ages, empty notes and original cell provenance", () => {
    const result = importWorkbook(source, "sample.xlsx");
    expect(result.baseline[0].note).toBe("");
    expect(result.baseline[1].ageAtMoveIn).toBe("Painted before move-in");
    expect(result.baseline[1].source).toEqual({ sheet: "Move-in", row: 3 });
    expect(result.baseline[25].note).toBe("Small crack by the door");
  });
  it("never preloads move-out data, photos, decisions or AI classifications", () => {
    const result = importWorkbook(source, "sample.xlsx");
    expect(result.observations).toEqual([]);
    expect(result.photos).toEqual([]);
    expect(result.suggestions).toEqual([]);
    expect(result.decisions).toEqual([]);
    expect(JSON.stringify(result)).not.toContain("Fist-sized hole");
  });
  it("matches reference items by ID rather than worksheet row order", () => {
    const bytes = changed((workbook) => {
      const rows = XLSX.utils.sheet_to_json<unknown[]>(workbook.Sheets["Move-out"], {
        header: 1,
        defval: null,
      });
      workbook.Sheets["Move-out"] = XLSX.utils.aoa_to_sheet([rows[0], ...rows.slice(1).reverse()]);
    });
    expect(importWorkbook(bytes, "sample.xlsx").baseline).toHaveLength(26);
  });
});

describe("invalid and ambiguous import inputs", () => {
  it.each([0, 6, -1, 2.5, "4"])("rejects invalid rating %s rather than guessing", (value) => {
    const bytes = changed((workbook) => {
      workbook.Sheets["Move-in"].E2 = { t: typeof value === "number" ? "n" : "s", v: value };
    });
    expect(() => importWorkbook(bytes, "sample.xlsx")).toThrow("Rating must be a whole number");
  });
  it("rejects duplicate IDs with the source cell", () => {
    const bytes = changed((workbook) => {
      workbook.Sheets["Move-in"].A3.v = 1;
    });
    try {
      importWorkbook(bytes, "sample.xlsx");
      throw new Error("Expected rejection");
    } catch (error) {
      expect(error).toBeInstanceOf(WorkbookImportError);
      expect((error as WorkbookImportError).issues[0].cell).toBe("A3");
    }
  });
  it("rejects missing required columns", () => {
    const bytes = changed((workbook) => {
      workbook.Sheets["Move-in"].E1.v = "Score";
    });
    expect(() => importWorkbook(bytes, "sample.xlsx")).toThrow('Expected column "Rating (1 to 5)"');
  });
  it("rejects missing worksheets", () => {
    const bytes = changed((workbook) => {
      workbook.SheetNames = workbook.SheetNames.filter((name) => name !== "Read first");
      delete workbook.Sheets["Read first"];
    });
    expect(() => importWorkbook(bytes, "sample.xlsx")).toThrow('missing the "Read first"');
  });
  it("rejects reference ID/name mismatches", () => {
    const bytes = changed((workbook) => {
      workbook.Sheets["Move-out"].B2.v = "Wrong room";
    });
    expect(() => importWorkbook(bytes, "sample.xlsx")).toThrow("does not match");
  });
  it("rejects missing reference items", () => {
    const bytes = changed((workbook) => {
      for (const col of ["A", "B", "C", "D", "E"]) delete workbook.Sheets["Move-out"][`${col}27`];
    });
    expect(() => importWorkbook(bytes, "sample.xlsx")).toThrow("missing item 26");
  });
  it("rejects formula cells even when they contain a plausible cached rating", () => {
    const bytes = changed((workbook) => {
      workbook.Sheets["Move-in"].E2 = { t: "n", v: 5, f: "2+3" };
    });
    expect(() => importWorkbook(bytes, "sample.xlsx")).toThrow("Formula cells are not supported");
  });
  it("rejects impossible calendar dates", () => {
    const bytes = changed((workbook) => {
      workbook.Sheets["Read first"].A2.v = String(workbook.Sheets["Read first"].A2.v).replace(
        "2024-09-01",
        "2024-02-30",
      );
    });
    expect(() => importWorkbook(bytes, "sample.xlsx")).toThrow("real calendar date");
  });
  it("reports extra columns without treating them as inspection data", () => {
    const bytes = changed((workbook) => {
      workbook.Sheets["Move-in"].G1 = { t: "s", v: "Extra" };
      workbook.Sheets["Move-in"]["!ref"] = "A1:G27";
    });
    expect(
      importWorkbook(bytes, "sample.xlsx").notices.some(
        (notice) => notice.code === "extra_columns",
      ),
    ).toBe(true);
  });
  it.each([
    [Buffer.from("plain text"), "sample.xlsx"],
    [Buffer.alloc(0), "sample.xlsx"],
    [source, "sample.csv"],
    [Buffer.alloc(MAX_WORKBOOK_BYTES + 1), "sample.xlsx"],
  ] as const)("rejects empty, oversized and incorrectly typed files", (bytes, name) => {
    expect(() => importWorkbook(bytes, name)).toThrow(WorkbookImportError);
  });
  it("rejects a truncated ZIP", () => {
    expect(() => importWorkbook(Buffer.from([0x50, 0x4b, 0x03, 0x04]), "sample.xlsx")).toThrow(
      WorkbookImportError,
    );
  });
  it("allows fictional additional items when all references align", () => {
    const bytes = changed((workbook) => {
      XLSX.utils.sheet_add_aoa(
        workbook.Sheets["Move-in"],
        [[27, "Study", "Desk", "2 years", 4, "Fictional added item"]],
        { origin: -1 },
      );
      XLSX.utils.sheet_add_aoa(workbook.Sheets["Move-out"], [[27, "Study", "Desk", 4, ""]], {
        origin: -1,
      });
    });
    expect(importWorkbook(bytes, "sample.xlsx").baseline).toHaveLength(27);
  });
});

describe("persisted domain integrity", () => {
  it("rejects records that refer to an unknown baseline item", () => {
    const result = importWorkbook(source, "sample.xlsx");
    result.observations.push({
      itemId: 999,
      rating: 4,
      note: "Fictional",
      state: "inspected",
      revision: 1,
      savedAt: new Date().toISOString(),
    });
    expect(inspectionSchema.safeParse(result).success).toBe(false);
  });
});
