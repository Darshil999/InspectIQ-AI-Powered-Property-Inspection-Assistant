// Automated verification decisions only. Never used by production or as genuine human approval.
import { readFile } from "node:fs/promises";
import { sampleInspection } from "./inspection";
import { addPhotos, getEvidenceRevision } from "../../src/lib/inspection-workflow";
import { saveDecision } from "../../src/lib/review";
import { compareInspection } from "../../src/lib/comparison";
import { persistPhoto } from "../../src/lib/server/photos";
import type { Inspection } from "../../src/lib/domain";
import manifest from "../../public/sample-photos/manifest.json" with { type: "json" };
import recorded from "./gemini-m3-live.json" with { type: "json" };

export async function reportInspection(directory: string) {
  let inspection = sampleInspection();
  inspection.verificationOnly = true;
  const photos = [];
  for (const asset of manifest.photos)
    photos.push(
      await persistPhoto(
        directory,
        inspection.id,
        await readFile(`public/sample-photos/${asset.filename}`),
        {
          itemId: asset.itemId,
          phase: asset.phase as "move_in" | "move_out",
          illustrative: true,
          caption: asset.caption,
          attribution: asset.attribution,
          sourceUrl: asset.sourceUrl,
          licenseName: asset.licenseName,
          licenseUrl: asset.licenseUrl,
          permission: asset.permission,
          sampleAssetId: asset.id,
        },
      ),
    );
  inspection = addPhotos(inspection, photos);
  inspection.suggestions = structuredClone(recorded.suggestions) as Inspection["suggestions"];
  for (const row of compareInspection(inspection).filter((row) => row.requiresReview)) {
    const suggestion = inspection.suggestions.find((s) => s.itemId === row.item.id);
    const followUp = row.item.id === 16,
      corrected = row.item.id === 2;
    inspection = saveDecision(
      inspection,
      {
        inspectionId: inspection.id,
        expectedRevision: inspection.revision,
        itemId: row.item.id,
        evidenceRevision: getEvidenceRevision(inspection, row.item.id),
        suggestionRunId: suggestion?.runId ?? null,
        outcome: followUp ? "follow_up" : corrected ? "corrected" : "manual",
        label: followUp ? null : corrected ? "damage" : "maintenance",
        reason: followUp
          ? "VERIFICATION ONLY: inspect the chip and reconcile the unchanged rating; no final category."
          : corrected
            ? "VERIFICATION ONLY: deliberately different category to test export correction; not a substantive review."
            : "VERIFICATION ONLY: automated manual-decision fixture for report generation.",
      },
      "gemini-3.5-flash-lite",
    );
  }
  return inspection;
}
