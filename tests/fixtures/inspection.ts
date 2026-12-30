// Organizer data for tests only. Production import never preloads move-out observations.
import { readFileSync } from "node:fs";
import * as XLSX from "xlsx";
import { importWorkbook } from "../../src/lib/import-workbook";
import { saveObservation } from "../../src/lib/inspection-workflow";
export function sampleInspection() {
  const bytes = readFileSync("public/samples/project-2-inspection.xlsx");
  let inspection = importWorkbook(bytes, "organizer-test.xlsx");
  const workbook = XLSX.read(bytes, { type: "buffer" });
  const rows = XLSX.utils
    .sheet_to_json<unknown[]>(workbook.Sheets["Move-out"], { header: 1, defval: null })
    .slice(1);
  for (const row of rows)
    inspection = saveObservation(inspection, {
      inspectionId: inspection.id,
      expectedRevision: inspection.revision,
      itemId: row[0] as number,
      rating: row[3] as number | null,
      note: (row[4] as string | null) ?? "",
      state: row[3] === null ? "not_checked" : "inspected",
    });
  return inspection;
}
