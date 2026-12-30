# InspectIQ-AI-Powered-Property-Inspection-Assistant.

**InspectIQ** is an evidence-led workspace for move-in and move-out apartment inspections. This independent hackathon prototype uses fictional organizer-provided data. It is not an official Patry product.

## Current milestone

M1 and M2 implement the dashboard, validated Excel import, original move-in records, mobile room-by-room move-out entry, licensed illustrative photo pairs, safe uploads/previews, explicit missing-rating states, persistent local saves, and a real Gemini API access check. Comparison/AI classification/human review (M3), report export (M4), actual AI evaluation (M5), and final submission artifacts (M6) remain future milestones. No classification results are mocked or prefilled.

## Run locally

Requires Node.js **22.18 or newer** and npm. The current development environment uses Node 26.14. On Windows PowerShell use `npm.cmd` if script execution policy blocks `npm.ps1`; no policy change is necessary.

```powershell
npm.cmd ci
if (-not (Test-Path -LiteralPath .env.local)) { Copy-Item .env.example .env.local }
npm.cmd run dev
```

If `.env.local` already exists, preserve it instead of copying over it. Add your own Google AI Studio key to `GEMINI_API_KEY` in that ignored local file. The sample import works without a key. Never paste a credential into the application source, Git, an issue, or a screen recording.

Open [InspectIQ locally](http://127.0.0.1:3000). The server binds to the local computer. A phone-sized browser viewport is supported; this is not a hosted multiuser service.

Select **Load organizer sample**, or choose `public/samples/project-2-inspection.xlsx` through **Choose an Excel workbook**. Import validates the file and loads **26 move-in items in seven rooms**. Browse **Move-in records**, filter **Bedroom**, and observe the missing wall rating and its original explanation. A fresh import leaves move-out observations empty. Reimport explicitly asks before replacing the current inspection, including its observations and photo links.

Only the supplied workbook layout is supported: `Read first`, `Move-in`, and `Move-out` tabs with their original headers. Formula cells, invalid ratings, mismatched/duplicate IDs, unreadable workbooks, and files above 2 MB are rejected. Empty ratings remain null rather than zero or an inferred condition. Errors show worksheet/cell context when available.

## Inspect rooms and collect photographs

Open **Move-out inspection**, choose a room and item, then select a condition from **5 Excellent** to **1 Unsafe**. Enter observations and use **Save** or **Save & next**. The original move-in rating, age and note stay visible and unchanged. If an item cannot be inspected, select **Not checked** and enter the required reason. An untouched item is **Not yet inspected**; it is distinct from a saved entry with a missing rating. Progress shows rated, not-checked and pending counts separately. Recording every item does not approve any classification.

Rating/note changes require an explicit save. Unsaved changes are marked and protected by navigation/refresh warnings; unsaved drafts are not restored after closing the page. Failed saves retain the form. **Reload saved data** recovers the latest version after a conflicting edit in another tab. **Clear entry** removes only that item's move-out observation and returns it to pending; photos and move-in records remain. The current section/item is retained in the URL when refreshed.

Use **Choose photo** for either inspection date, or the camera button for move-out on supported devices. Review the preview, confirm ownership/reuse permission and absence of identifying details, and save. Public licensed uploads expose creator, source and license fields. Photos save independently of ratings/notes. Open a saved image to enlarge it and read its source/permission; remove a photo explicitly if necessary.

JPEG, PNG and WebP still photos are supported, up to **10 MB**, **40 megapixels**, with a minimum **64 × 64** size and at most **three photos per item/date**. The server verifies file contents, normalizes orientation, scales within 1600 × 1600 pixels without cropping, reencodes as JPEG and strips EXIF/XMP. Original filenames are discarded. HEIC, SVG, animated/multipage files and corrupted images are rejected with an error. Camera capture depends on the browser/device; choosing a supported file is always available.

In **Photo evidence**, select **Add three illustrative pairs** to add six included licensed Wikimedia photographs for the door/lock, cabinets and dishwasher. Existing photos are preserved. These matching stock views are **illustrative, not historical apartment photos or proof of the fictional defects**. Credits, license links and processing notes are included in the interface and the [photo-source record](public/sample-photos/README.md). No AI image generation or simulated damage was used.

Saved observations, photo metadata and the immutable imported baseline persist in ignored `data/local/inspection.json`. Image bytes live in `data/local/photos/<inspection-id>/`; keep that whole directory together when backing up. Refreshing or restarting the application preserves saved data. The included E2E tests use separate storage and never replace the normal inspection. A different local directory can be configured with `INSPECTIQ_DATA_DIR`; do not run multiple server processes against the same data directory. This is a single-workspace local prototype, with no cloud sync or offline mode.

## Gemini configuration and live access check

The application AI provider is **Google Gemini**, using Google's official **`@google/genai`** SDK. **Codex** is used for development. No OpenAI SDK is used by the application.

```dotenv
GEMINI_API_KEY=replace_with_your_gemini_api_key
GEMINI_MODEL=gemini-3.5-flash-lite
GEMINI_MIN_INTERVAL_MS=15000
GEMINI_MAX_RETRIES=2
GEMINI_BATCH_SIZE=6
```

The default model is listed as stable with structured-output support and a free text tier in the current [Google model documentation](https://aistudio.google.com/docs/models/gemini-3.5-flash-lite) and [pricing](https://aistudio.google.com/docs/pricing#gemini-3.5-flash-lite). Availability still depends on the API project. Configure a different supported text model explicitly if needed; the app does not silently switch providers or enable billing.

```powershell
npm.cmd run ai:check
```

This performs a real model-availability request followed by a small JSON-schema generation request. Success verifies connectivity/model access, not inspection-classification accuracy. The dashboard also provides **Check Google Gemini connection**. Errors are sanitized; no raw provider error, request headers or key-bearing URL is printed.

Exact active requests-per-minute, tokens-per-minute and requests-per-day quotas must be checked in [Google AI Studio](https://aistudio.google.com/rate-limit); the connectivity check cannot read those project limits. The interval, retry and batch settings above are conservative application policies, not measured Google quotas. Quota errors stop automatic retries and require a later retry; transient network/server errors have bounded retries. No quota-exhaustion load test is performed. Assessment batching and evidence-bound caching will use this boundary in M3; they are not completed classification features in M1.

The free tier is subject to Google's terms and data-use policy. Use only the supplied fictional inspection and fictional evaluation cases. No personal, confidential or real tenant data belongs in this prototype.

## Verification commands

```powershell
npm.cmd run test
npm.cmd run typecheck
npm.cmd run lint
npm.cmd run build
npx.cmd playwright install chromium
npm.cmd run test:e2e
npm.cmd run start
```

Browser tests use isolated ignored data at `tmp/e2e-data`, on port 3100, and do not overwrite the normal inspection. `start` serves the production build on port 3000. Actual outcomes and remaining checks are recorded in [docs/VERIFICATION.md](docs/VERIFICATION.md).

## Structure and data boundaries

- `src/app`: Next.js page and server API routes.
- `src/components`: responsive overview/import, baseline browser, room walkthrough and paired photo management.
- `src/lib/domain.ts`: shared validated data models; ratings, source provenance, future observations, AI suggestions and human decisions remain distinct.
- `src/lib/import-workbook.ts`: typed workbook parsing and source-cell validation.
- `src/lib/server/store.ts`: atomic local JSON writes, validation and revision conflict detection.
- `src/lib/inspection-workflow.ts`: observation validation, progress, photo pairing and per-item evidence revisions; changed evidence invalidates that item's future AI/review results.
- `src/lib/server/photos.ts`: bounded image decoding, metadata removal and controlled local file storage.
- `src/lib/server/gemini.ts`: server-side Gemini configuration, sanitized failures, structured-response validation and shared request pacing.
- `tests`: actual workbook/domain/storage tests and Chromium workflow checks.

The original workbook is preserved under `public/samples/` with its [provenance and permitted-use note](public/samples/README.md). Six illustrative photos and their source/license manifest are under `public/sample-photos/`. Photo licenses apply to those assets; no open-source license is granted for the application.

## Competition and development controls

Deadline: **December 30, 2026 at noon Eastern Time**. The announcement confirms the [submission form](https://forms.cloud.microsoft/r/DhFuDvCEDi). The final submission must include a public repository, a 1-3 minute video accessible without sign-in, a generated finished report in this repository, and the short run/tools/photo-source note described by the brief.

The user handles all Git operations, public visibility and submission. No open-source license is added to this entry. Dependency licenses still apply. Do not change the submitted repository or video after the deadline. Original reference files were already tracked in the starting checkout; ignore rules do not remove their existing tracking or history.

See [AGENTS.md](AGENTS.md) for persistent restrictions, [the approved six-milestone plan](docs/IMPLEMENTATION_PLAN.md), and [third-party disclosures](docs/THIRD_PARTY.md). Stop after each milestone for manual review and explicit authorization of the next one.
