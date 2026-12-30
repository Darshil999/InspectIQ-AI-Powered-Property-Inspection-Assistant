import { Workspace, type WorkspaceSection } from "@/components/workspace";
import { inspectionStore, StorageError } from "@/lib/server/store";
import { geminiConfiguration } from "@/lib/server/gemini";

export const dynamic = "force-dynamic";

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const initialSection: WorkspaceSection =
    typeof params.view === "string" &&
    ["overview", "records", "inspection", "photos", "comparison", "report"].includes(params.view)
      ? (params.view as WorkspaceSection)
      : "overview";
  const initialItemId =
    typeof params.item === "string" && /^\d+$/.test(params.item) ? Number(params.item) : undefined;
  let inspection = null;
  let error: string | null = null;
  try {
    inspection = await inspectionStore.read();
  } catch (cause) {
    error =
      cause instanceof StorageError
        ? cause.message
        : "The inspection could not be loaded. Refresh to retry.";
  }
  return (
    <Workspace
      initialInspection={inspection}
      initialError={error}
      aiConfiguration={geminiConfiguration()}
      initialSection={initialSection}
      initialItemId={initialItemId}
      initialPendingReview={params.review === "pending"}
    />
  );
}
