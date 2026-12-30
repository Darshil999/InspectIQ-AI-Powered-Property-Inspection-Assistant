# InspectIQ verification record

## M1: completed December 29, 2026

Scope: initialization, architecture/data models, Excel import, baseline overview and room browser, local baseline persistence, and early live Gemini access verification. The application is running locally at `http://127.0.0.1:3000` using a production build. No deployment or Git mutations were performed.

### Actual results

| Check performed | Observed result |
| --- | --- |
| Clean dependency installation, final cross-platform lockfile | Passed; Windows and Linux native test bindings are present. npm install audit reported zero known vulnerabilities. |
| `npm.cmd run test` | **48 tests passed across five files**. Import/domain, local storage, origin checks, Gemini configuration/error sanitization, JSON validation, bounded transient retry and quota-stop behavior. |
| `npm.cmd run test:e2e` | **4 Chromium tests passed**. Actual sample/file imports, all seven rooms, missing baseline, reload persistence, invalid import preserves current record, room search, phone layout, origin rejection, safe public configuration. |
| `npm.cmd run lint` | Passed, no lint errors or warnings. |
| `npm.cmd run typecheck` | Passed. |
| `npm.cmd run build` | Passed; production routes for the workspace, import, inspection read, and Gemini access compiled successfully. |
| Production start and browser smoke test | Passed: sample baseline loaded with 26 items/seven rooms; original observations preserved; no move-out data/AI suggestions prefilled; grouped records render; no browser runtime errors observed. |
| Live Gemini CLI probe | `gemini-3.5-flash-lite` model metadata and real schema-valid generation succeeded at 7:38 p.m. ET; observed combined latency **765 ms** for that probe. |
| Production UI's live Gemini connection button | Passed on the selected model: actual API response `verified`, visible verified state, then baseline browsing succeeded. |
| `node scripts/verify-boundaries.mjs` | Passed: configured credentials absent from repository candidate files and production client assets; `.env.local` ignored; no OpenAI runtime dependency; cross-platform native bindings locked. Re-run after additional public files are added. |
| Source workbook reproduction | Public sample bytes exactly equal the organizer workbook. Metadata identifies openpyxl and the organizer, not the entrant. No real tenant data or photos supplied. |
| Mobile/desktop visual inspection | Captured and inspected desktop overview/records and 390 px mobile overview/records, plus the production overview. No horizontal overflow in the tested phone workflow. Broader accessibility/device review remains M5. |
| Read-only Git verification | Existing references unchanged; index unchanged; no staged changes created. `git diff --check` passed; Git notes that the original README uses CRLF normalization. |

The Gemini transport doubles in unit tests are explicitly test-only failure fixtures. They are not model-generated classification results, evaluation evidence, or demo responses. The live checks sent only a small connectivity prompt requesting a `ready: true` JSON object; this is not an inspection assessment.

### Issues found and resolved

- Initial OpenAI request returned a rate/quota error. The user then chose Google Gemini; removed the OpenAI SDK and replaced runtime configuration, server boundary, UI wording, environment example and documentation.
- First Gemini key was rejected as invalid. The user replaced it locally; the replacement key succeeded. Neither key nor raw credential-bearing errors were printed.
- `gemini-3.8-flash` initially succeeded once, then returned repeated temporary provider errors through both CLI and production UI. Added bounded metadata and generation retries with safe failure states. A single explicitly selected alternate probe verified documented free-tier `gemini-3.5-flash-lite`, which became the visible/configurable default and then passed the production UI check. This was an explicit model selection, not a hidden fallback or fabricated response.
- The initial origin check rejected valid `127.0.0.1` browser requests because Next normalizes its internal URL to localhost. Fixed comparison against the browser Host authority; tests cover legitimate local and rejected external/missing origins.
- PowerShell blocks the `npm.ps1` shim in this environment; commands use `npm.cmd`. The initial TS runner encountered a sandbox/Node compatibility problem; the final API-check script uses native Node TypeScript support and no extra TS runner.
- npm's lockfile regeneration from an installed tree dropped optional native platform packages. Recreated the final lockfile from a clean install after selecting all dependencies and verified the Windows/Linux entries. Previous generated dependency backups were removed from ignored workspace tmp after successful checks.
- Installed the Chromium revision required by the project's Playwright version. Fixed strict browser-test selectors that overlapped Next dev status/route announcers; tests target the actual application regions. Final suite passes.
- Production smoke harness initially omitted an absolute API URL, then exposed the genuine temporary provider errors described above. Corrected the harness and verified the final model through the real UI. The failed attempts were not counted as successful verification.

### Quotas and remaining limits

Google documents project-specific RPM/TPM/RPD limits and a free tier for the selected model. The API-key access probe does **not** expose exact active project quotas or billing-tier status. No numeric active quota or unlimited free capacity is claimed. Inspect active limits in Google AI Studio; no quota-exhaustion load test was performed.

The application defaults to a 15-second generation interval, a maximum of two transient retries, and a six-item future classification batch. Quota responses stop automatic retries and cause cooldown handling. These values are application policies, not measured Google limits. Evidence-bound assessment caching and item batching are M3 work, not implemented classification features in M1.

No classification accuracy, deterioration decisions or quality-evaluation results exist yet. The 48 deterministic/unit checks and four browser checks are **not** AI classification accuracy. Photos/move-out entry are M2; comparisons/classification/review M3; reports/difficult cases M4; actual quality evaluation and comprehensive refinement M5; final artifacts/release checks M6. The broader security/accessibility/release audit remains part of those milestones.

The application is a localhost single-process prototype using atomic JSON persistence and optimistic revision checks. It does not provide authentication, cloud synchronization or offline support. npm reports deprecation notices for the selected compatible ESLint release and a transitive DOMException package; its install audit reported zero known vulnerabilities. No production-security certification is implied.

### Simple manual verification

1. Open `http://127.0.0.1:3000`. The fictional sample is already imported from the production smoke test. Confirm Maple Court / apartment 210, **26 items**, **seven rooms**, and **one missing baseline rating**.
2. Open **View move-in records**, choose **Bedroom**, and check that Walls is **Not checked**, retaining the note about boxes. Use room filters/search, and refresh to confirm persistence. Resize the browser to a phone viewport.
3. Return to Overview and use **Check Google Gemini connection**. This makes a real small API request; the app must show the actual success or error. Allow for provider availability and project limits. You may also use `npm.cmd run ai:check`.
4. To verify import, choose the included workbook or **Load organizer sample**, confirming replacement if asked. Try an invalid XLSX and confirm a helpful error without replacing the existing baseline. Do not enter real personal information.

If the local review server is no longer running, `npm.cmd run start` serves the existing production build; `npm.cmd run dev` starts development mode. No code writing is required for these checks.

### Files created or modified for M1

Modified: `README.md`; updated the requested safeguards and plan in `AGENTS.md`, `.gitignore`, and `docs/IMPLEMENTATION_PLAN.md` (these were already uncommitted planning files).

Created application/configuration files:

- `.env.example`, `.prettierrc.json`, `package.json`, `package-lock.json`, `tsconfig.json`, `next-env.d.ts`, `next.config.ts`, `postcss.config.mjs`, `eslint.config.mjs`, `vitest.config.ts`, `playwright.config.ts`.
- `src/app/layout.tsx`, `src/app/page.tsx`, `src/app/globals.css`.
- `src/app/api/import/route.ts`, `src/app/api/inspection/route.ts`, `src/app/api/ai/access/route.ts`.
- `src/components/workspace.tsx`.
- `src/lib/domain.ts`, `src/lib/import-workbook.ts`, `src/lib/server/store.ts`, `src/lib/server/http.ts`, `src/lib/server/gemini.ts`.
- `scripts/check-ai.mjs`, `scripts/verify-boundaries.mjs`.
- `public/icon.svg`, `public/samples/project-2-inspection.xlsx`, `public/samples/README.md`.
- `tests/import-workbook.test.ts`, `tests/store.test.ts`, `tests/http.test.ts`, `tests/gemini-access.test.ts`, `tests/gemini-response.test.ts`, `tests/e2e/m1.spec.ts`.
- `docs/THIRD_PARTY.md`, `docs/VERIFICATION.md`.

Ignored local artifacts: `.env.local`, dependency/cache/build folders, normal baseline storage, isolated browser-test data, test traces and review screenshots. The API key was supplied by the user only in the ignored local environment file. Original organizer references remain unchanged and their pre-existing tracking was not modified.

Suggested manual commit message: `feat: initialize InspectIQ with validated Excel import and Gemini access checks`.

**M1 milestone boundary:** M1 was subsequently approved and M2 explicitly authorized by the user. The M2 checkpoint follows.

## M2: completed December 29, 2026

Scope: complete mobile move-out entry, photos and persistent local storage. The production review application is running at `http://127.0.0.1:3000`. **Stop for the user's review; M3 is not authorized.** No deployment, staging, commit, push or other Git mutation was performed.

### Functionality delivered

- Room-by-room walkthrough of all 26 original items in seven rooms, with room and item navigation, original move-in evidence, large native condition radio controls, inspection notes, Save and Save & next, saved/unsaved indicators and separate progress totals.
- Three distinct states: untouched/pending, inspected with a rating, and explicitly not checked with a null rating and required reason. Clear entry returns an observation to pending without removing photos or altering the baseline. Missing baseline item 22 remains null even when a move-out rating is saved.
- Before/after uploads and local previews, mobile camera input, enlarged views with source/license information, explicit deletion, per-date limits, rights attestation and honest illustrative disclosure. Photos save independently of an unfinished observation.
- Six acquired and visually inspected Wikimedia photos, in three consistent pairs for items 1, 9 and 12. Attribution, CC BY-SA licenses, original sources and processing changes are documented in `public/sample-photos/README.md` and `manifest.json`. The app's sample-kit action fills only empty matching phases and never copies observations or classifications.
- Validated image decoding, bounded upload streams, metadata removal, orientation normalization, JPEG reencoding, generated file names, controlled UUID paths and local image serving. Original move-in records remain unchanged.
- Atomic revision-checked JSON saves plus on-disk image storage; refresh and restart restoration; explicit conflicts instead of lost updates; per-item evidence revisions and invalidation of that item's future AI/human decisions for M3. The Gemini provider/configuration and safe error boundary remain compatible.

### Actual tests and results

| Check performed | Observed result |
| --- | --- |
| `npm.cmd run test` | **73 tests passed in seven files**. Includes original import/store/Gemini checks plus observation state validation, progress, baseline preservation, photo limits/pairing, evidence invalidation, streamed body bounds, stable conflict handling, JPEG/PNG/WebP ingestion, metadata removal/rotation, resize without cropping, corrupt/oversized/mismatched image rejection, controlled paths and disk read/delete. |
| `npm.cmd run test:e2e` | **8 Chromium tests passed**, final run 22.2 seconds: four M1 regressions plus four M2 workflows. All 26 supplied move-out observations were entered through the actual mobile UI at 390 px; three photo pairs added and restored; invalid/missing ratings, unsaved navigation, clear-to-pending, licensed upload preview/credits/deletion, invalid/oversized photo APIs, stale/concurrent saves and explicit reload verified. Tests use separate `tmp/e2e-data`. |
| Concurrent API writes | One successful save and one HTTP 409, with the original baseline preserved and no lost second update. Invalid ratings and invalid photo input leave the saved revision unchanged. |
| `npm.cmd run typecheck` and `npm.cmd run lint` | Both passed. |
| `npm.cmd run build` | Passed; production routes include observations and photo create/read/delete/sample-kit APIs. |
| Real production browser workflow | Entered the supplied 26 fictional observations through the actual phone-sized UI, added all six photos through the app, checked the original baseline unchanged, and observed **zero browser/page errors**. No hidden move-out importer or classification lookup was added. |
| Real production-server restart | Stopped and restarted the production process. The entire saved inspection JSON and all six served image byte hashes matched the pre-restart snapshot exactly. All 26 observations and six photos restored in the UI. |
| Production responsive checks | No document overflow at **320, 390, 768 and 1440 px**. Captured screenshots at all four widths; visually inspected desktop/mobile walkthrough and paired-photo gallery. Enlarged photo dialog and Escape dismissal worked. No production browser errors, including hydration errors, observed. |
| Actual image assets | All six stock images were inspected; matching subject pairs, no people or identifying details observed. Source/license metadata retained. The cabinet/dishwasher captions explicitly disclose that the stock views do not depict the fictional missing door or replacement. |
| Live `npm.cmd run ai:check` | Real `gemini-3.5-flash-lite` metadata plus schema-valid generation succeeded at **8:17 p.m. ET**, observed combined latency **905 ms**. This confirms connectivity only, not classification accuracy or exact project quotas. |
| Credential and lockfile boundaries | `node scripts/verify-boundaries.mjs` passed against repository candidate files and production client assets. `.env.local` remains ignored; no OpenAI SDK, no configured credential in checked source/client files. Sharp 0.35.6 promoted to a direct dependency; manifest/root lock dependencies match, and all 16 cross-platform native test binding entries remain locked. |
| Read-only Git checks | `git --no-optional-locks diff --check` passed. Original references were not changed; no staged files created. The existing index SHA-256 remained unchanged through the final verification. |

The 73 automated unit/integration checks and eight browser tests are deterministic application tests, **not AI classification evaluation**. Test-only solid-color image fixtures and future-suggestion fixtures are identified in their test source and are not used as demonstration photos or model outputs.

### Failures found and fixed

- Initial new browser-test setup expected HTTP 200 for workbook creation; corrected the assertion to the existing HTTP 201 contract. Narrowed alert selectors to the application main region so Next's route announcer is excluded.
- At 320 px, four mobile navigation buttons retained a flex gap beside zero-width labels, causing horizontal overflow. Fixed button sizing/gaps and compact-logo spacing; verified no overflow at all four production widths. Mobile text fields use 16 px to avoid browser text-field zoom.
- The global serialized store can originate in a different route bundle/module instance. A concurrent revision error originally failed an `instanceof` check and became HTTP 500. Added stable internal error codes across route bundles; the real concurrent test now receives HTTP 409 and the client retains the draft until explicitly reloaded.
- Screenshot caret hiding raced React hydration and caused test-only attribute mismatch warnings. Captures now preserve the initial caret styling; final browser runs and the production smoke check report no hydration errors. Photo screenshots wait for real image decoding; previews are loaded eagerly.
- Added navigation protection for the home logo as well as sidebar/room changes, distinct dialog IDs for accessible multi-item photo galleries, return-to-item scrolling after Save & next, and explicit separation of photos saved while rating/notes remain unsaved.

### Review state and simple manual verification

The normal local application currently holds **all 26 supplied fictional move-out observations**, entered through the actual UI during production verification, plus **six licensed illustrative photos / three complete pairs**. There are 25 rated items, one not-checked move-out item (26), zero pending observations and no AI suggestions/human decisions. This prepared verification state is local/ignored; fresh workbook imports still create an empty move-out inspection. It must not be presented as an automatic import or as live entry in the eventual video. Clear the demonstration room before recording its real entry in M6.

1. Open `http://127.0.0.1:3000/?view=inspection&item=1`. Resize to a phone width. Confirm room/item navigation, progress counts and original move-in evidence.
2. Select **Entrance → Walls**. The move-out rating is 4 with the supplied scuff note. Edit and **Save**, or use **Save & next**, then refresh to verify restoration. To demonstrate a new entry, use **Clear entry**, confirm that it becomes **Not yet inspected**, and re-enter the supplied value. Its photos/baseline remain intact.
3. Open **Balcony → Floor tiles**. It shows **Not checked**, no rating and the snow explanation. A not-checked entry cannot save without a reason. Open **Bedroom → Walls** to see the original missing baseline rating preserved separately.
4. Open **Photo evidence**. Confirm the door, cabinets and dishwasher each have both dates' images. Enlarge a photograph to read its creator, source, license and illustrative caveat. **Manage this item** returns to its walkthrough.
5. In a walkthrough item's photo panel, choose a permitted JPEG/PNG/WebP. Verify preview and ownership/reuse confirmation; select a licensed public source to enter credits and license links. Save, refresh and reopen. Remove only the added test photo if desired. Do not upload people or identifying information.
6. For a conflict check, open the same item in two tabs. Save an edit in the first, then attempt a different save in the second. The second retains its form and reports a conflict. Use **Reload saved data** to load the saved version. Restarting with `npm.cmd run start` also preserves saved records/photos.

### Files created or modified for M2

Created:

- `src/app/inspection.css`.
- `src/components/inspection-workspace.tsx`, `src/components/photo-manager.tsx`.
- `src/lib/inspection-workflow.ts`, `src/lib/server/inspection-mutations.ts`, `src/lib/server/photos.ts`.
- `src/app/api/observations/route.ts`, `src/app/api/photos/route.ts`, `src/app/api/photos/[id]/route.ts`, `src/app/api/photos/sample/route.ts`.
- `tests/inspection-workflow.test.ts`, `tests/photos.test.ts`, `tests/e2e/m2.spec.ts`.
- `public/sample-photos/README.md`, `manifest.json`, `door-before.jpg`, `door-after.jpg`, `cabinets-before.jpg`, `cabinets-after.jpg`, `dishwasher-before.jpg`, `dishwasher-after.jpg`.

Modified: `AGENTS.md`, `.env.example`, `README.md`, `package.json`, `package-lock.json`, `docs/IMPLEMENTATION_PLAN.md`, `docs/THIRD_PARTY.md`, `docs/VERIFICATION.md`, `src/app/page.tsx`, `src/app/globals.css`, `src/components/workspace.tsx`, `src/lib/domain.ts`, `src/lib/server/store.ts`, `src/lib/server/http.ts`, `tests/http.test.ts`, `tests/e2e/m1.spec.ts`.

Ignored local evidence: production inspection/photos in `data/local/`, isolated E2E data/traces, responsive screenshots, production smoke harness and pre-restart hash snapshot in `tmp/`. Credentials were neither changed nor printed. `.env.example` adds only a commented storage-directory option; `.env.local` remains private.

### Remaining limitations and milestone boundary

No known blocker remains for the authorized M2 scope. This is local, single-process storage, with explicit saves and no offline synchronization. Unsaved drafts are intentionally not restored. Up to three photos per item/date; HEIC and animated images are unsupported. Real phone hardware/camera capture and browsers other than the installed Chromium were not exercised. Broader accessibility/device testing remains M5. Licensing/content attestations are not automated rights or identity checks.

The stock pairs demonstrate photo handling and visual consistency; they do not substantiate the fictional defects. Missing photos remain explicit. Comparison, Gemini inspection classification and human review are M3; portable report generation is M4; actual classification evaluation is M5. Existing Gemini pacing/retry configuration remains intact, and exact Google project quotas are still unknown. No classification quality score is claimed.

At approximately 8:20 p.m. ET, about **15 hours 40 minutes** remain before the December 30 noon deadline. Original M3-M6 estimates total 7 hours 45 minutes; preserve review/recording/submission time and recalculate on authorization. The user retains manual control of commits, public repository visibility and submission.

Suggested commit message: `feat: add mobile move-out inspections and licensed photo evidence`.

**Milestone boundary: STOP. Await the user's explicit authorization before starting M3.**
