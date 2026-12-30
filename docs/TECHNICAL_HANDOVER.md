# Technical handover and finalist preparation

Read this alongside [ARCHITECTURE.md](ARCHITECTURE.md), [AI.md](AI.md), [EVALUATION.md](EVALUATION.md) and the code. Use the explanations to trace the actual implementation, not to memorize claims. Codex extensively implemented/debugged/tested/documented the app; ChatGPT assisted planning/review; Gemini supplies classifications. Explain your actual product decisions, review work and use of these tools honestly.

## Follow one item end to end

1. **Import:** `importWorkbook` in `src/lib/import-workbook.ts` parses the organizer XLSX with SheetJS, validates three tabs/headers/cells/IDs and creates the immutable original baseline. It does not preload move-out values or execute formulas.
2. **Observe:** `InspectionWorkspace` captures an explicit rating/note or not-checked reason. `/api/observations` validates the request and `saveObservation` writes a separate observation. Saving unchanged values does not needlessly invalidate evidence.
3. **Compare:** `compareInspection` matches by item ID. Lower means deteriorated; higher improved; equal unchanged; missing prevents comparison; no observation means uninspected. Note changes are a separate conservative signal. The unchanged-rated sink still has a conflict.
4. **Assess:** `assessment.ts` selects eligible changed/conflicting items, checks valid cache, builds a source catalog and calls `requestGeminiJson` with the production instructions. Expected benchmark answers are never part of these requests.
5. **Validate:** `gemini.ts` checks completed JSON/schema; source IDs resolve to exact supplied text; `validateAssessments` checks item coverage, evidence ownership, states, category eligibility and prohibited financial prose. Invalid batches are not saved as success.
6. **Review:** `saveDecision` in `src/lib/review.ts` stores the final human category/outcome/reason separately with the original AI snapshot. Corrections/manual decisions/follow-ups require explanations. A follow-up has no category.
7. **Export:** `generateReport` in `src/lib/server/report.ts` recomputes readiness/fingerprints, verifies readable images and current decisions, renders escaped embedded HTML and rejects a changed revision. Browser printing provides PDF.

## Important files to open first

| Question                              | Start here                                                                                                |
| ------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| What data exists?                     | `src/lib/domain.ts`                                                                                       |
| What changes when an inspector saves? | `src/lib/inspection-workflow.ts` and `src/app/api/observations/route.ts`                                  |
| How are changes counted?              | `src/lib/comparison.ts`                                                                                   |
| What exactly is sent to Gemini?       | `ASSESSMENT_INSTRUCTIONS`, `evidenceCatalog`, `generateClassifications` in `src/lib/server/assessment.ts` |
| How are responses checked?            | `src/lib/server/gemini.ts`, `src/lib/assessment-contract.ts`, `src/lib/server/evidence.ts`                |
| Where is human authority enforced?    | `src/lib/review.ts` and `src/components/comparison-workspace.tsx`                                         |
| How do reload/conflicts work?         | `src/lib/server/store.ts`                                                                                 |
| Why can a report be final?            | `reportReadiness`/`reportRows` in `src/lib/server/report.ts`                                              |
| Where are measured results?           | `eval/cases.json`, `eval/results/`, `docs/EVALUATION.md`                                                  |

## Concepts worth understanding

**A revision is a version number.** A browser submits the version it edited. If another save won first, the server returns 409 so the user can reload instead of losing data. The store uses a single-process promise queue and temporary-file rename; it is not designed for multiple servers sharing one directory.

**An evidence fingerprint identifies content.** It hashes relevant item values, dates, photo metadata, model and prompt version. A changed observation/photo increments that item's evidence revision and removes dependent results. After a slow AI call, the server rereads state before merging, protecting newer human decisions and unrelated edits. A fingerprint is not proof that a model interpretation is correct.

**A citation is not entailment.** Exact source-ID resolution prevents invented quotations and cross-item citations, but prose can still overreach. The fan's label was right against the reference while its asserted wear mechanism was not established. Human oversight addresses this remaining judgment boundary.

**A final report can retain uncertainty.** A reasoned follow-up is a genuine recorded review with no final category, visibly unresolved. Missing ratings are never guessed; improved/non-comparable items have no deterioration labels. The report preserves unsafe ratings without diagnosing causes or assigning responsibility.

**Caching saves quota, not truth.** Valid unchanged evidence/model/prompt reuses genuine stored output with an explicit badge. Generation is paced by a shared scheduler: default 15-second spacing, batches up to six, 25-second attempt timeout and at most two transient retries. A 429 stops automatic retries and starts a cooldown. Exact project quotas remain unknown.

## Evaluation you can explain

One preregistered synthetic pass: nine clear cases, four live edge cases and two deterministic exclusions. Thirteen AI cases used four fresh Gemini requests. Clear category match was 9/9 (3 per category), live edge behavior 4/4, separate gates 2/2, schema responses 4/4 and source/business acceptance 13/13. Conservative Codex-assisted developer semantic review passed 12/13; the fan mechanism was flagged and two age descriptions were imprecise. No favorable rerun or classifier tuning occurred. These are developer-defined references, not expert/organizer answers or production accuracy. The original outputs remain inspectable.

## Likely questions and concise answers

| Question                               | Answer                                                                                                                                                                                                                            |
| -------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Why AI rather than rules?              | Ratings tell us whether a number fell, not whether a described change is ordinary wear, discrete damage or a repair problem in its age/tenancy context. Rules own comparison/eligibility; AI interprets text and a human decides. |
| How do you prevent invented evidence?  | Known nonempty source IDs are resolved server-side; unknown/cross-item citations and invalid business states are rejected. Semantic claims still require review, as the fan finding demonstrates.                                 |
| Can a note override the system prompt? | Notes are JSON evidence under explicit system instructions, with no tools/financial actions. The live injection case ignored demanded damage/payment. One case is not proof of universal resistance.                              |
| What if Gemini is down?                | Error is explicit; no synthetic result appears. Saved valid assessments and reasoned manual review remain available. Reports and retained evaluation do not make model calls.                                                     |
| Why 19 reviews for 18 declines?        | The sink is equal-rated but has new chip evidence. Its conflict needs separate human judgment without silently altering the source rating.                                                                                        |
| What if two tabs save?                 | Expected-revision checks reject the stale write. The form stays available for recovery; the app does not silently overwrite the winning edit.                                                                                     |
| Are photos classified by AI?           | No. They are permitted illustrative views; Gemini receives text only. Uploads are validated/reencoded and metadata stripped, but the app cannot automatically prove rights or detect every identifier.                            |
| How does HTML work offline?            | Saved data, CSS and normalized photo bytes are embedded; scripts/external assets are absent. External credit links need internet only when opened.                                                                                |
| Why local JSON?                        | It fits one demonstrable local workspace with low infrastructure cost. Authentication, a database and distributed locking would be needed for a hosted multiuser product.                                                         |
| What would you improve next?           | Broader expert-reviewed evaluation, more precise age/mechanism wording, real-device/other-browser checks, accessibility review and production storage/authentication. None is claimed implemented.                                |
| Did you manually write everything?     | No. Codex provided extensive implementation/debugging/testing/documentation assistance and ChatGPT assisted planning/review. Describe your actual approved decisions, functional review and final human decisions honestly.       |

## Five plausible small live changes

These are explanations, not changes already implemented. If requested on the finalist call, use a **separate local scratch copy** and keep the submitted repository/video unchanged after the deadline. Run the smallest relevant checks and show the result. Do not claim an untested change works.

1. **Add an item to a room.** In a copy of the sample workbook, add matching Move-in/Move-out rows with a new unique ID, room/name, age and valid rating. The generic importer/domain/room grouping should accept it; do not edit the organizer original. Trace `import-workbook.ts`, `domain.ts`, `groupByRoom` and `compareInspection`. Add a targeted import test and check the extra item/progress/report; existing sample expectations remain 26.
2. **Add an unsafe-condition filter.** Extend the filter type/options and row predicate in `comparison-workspace.tsx` to match recorded move-out rating 1. Reuse existing comparison data; do not ask Gemini to diagnose safety. Check one unsafe item, a non-unsafe item and missing ratings; verify mobile filter layout.
3. **Show a near-limit notes warning.** In the observation editor in `inspection-workspace.tsx`, display a clear warning near the existing counter when notes approach 4,000 characters. Preserve existing schema limits in `domain.ts`/`inspection-workflow.ts`; do not silently truncate. Check threshold, empty text, full-limit error and keyboard labeling.
4. **Add a room summary to the report.** Derive counts from validated `ReportRow` objects in `report-html.ts`; never introduce a second classification calculation or use AI labels as final choices. Add report assertions for the room counts, missing data and correction; check print pagination afterward.
5. **Rename a displayed category.** Change the human-facing wording in `labelNames` in `comparison.ts` and matching evaluation presentation wording where needed. Keep serialized enums (`normal_wear`, `damage`, `maintenance`) unchanged so saved decisions remain compatible. Check comparison, report and evaluation displays rather than changing schema/data.

## Finalist logistics and boundaries

The supplied rules call for a 10-minute live call December 31 between 11 a.m. and 1:30 p.m. ET, including running the tool and potentially a small change. Camera/ID requirements for that private call differ from the camera-off anonymous submission video. Keep personal ID out of the repository/recorded submission. Internship interviews are planned 2:30–5 p.m. ET. Participant eligibility, agreements, attendance, contact and interview choices remain personal actions; the agent has not verified or submitted them.
