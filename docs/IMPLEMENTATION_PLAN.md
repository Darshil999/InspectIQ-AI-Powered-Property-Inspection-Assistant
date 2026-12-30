# InspectIQ: requirements and implementation plan

Status: M1-M5 approved by the user; M6 technical release verification and submission preparation are complete, with participant-only actions outstanding. The user completed 19/19 genuine reviews and the actual final HTML is generated at submission/inspection-report.html (revision 59), independently verified offline with six embedded photos. No automated decisions were substituted. The participant must still record/upload the video, manually publish GitHub and submit before noon. No Git state, publication or submission is changed by the agent.

Updated December 29, 2026, approximately 6:56 p.m. Eastern Time after approval. The deadline is December 30 at noon ET, leaving approximately 17 hours 4 minutes when implementation began. The six milestones include explicit user review/commit pauses. Recalculate time after each pause and preserve the mandatory workflow and submission buffer. A 20/20 score is a design target, not a predicted or guaranteed result.

## 1. Materials reviewed and limitations

| Material                              | Review performed                                                                                                                                                     | Status       |
| ------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| Official Rules PDF                    | All four pages, extracted text and visual review                                                                                                                     | Reviewed     |
| Judging Rubric PDF                    | Entire page, including all score levels and exclusions                                                                                                               | Reviewed     |
| Project 2 ZIP                         | Enumerated its complete contents: one PDF and one XLSX                                                                                                               | Reviewed     |
| Project 2 brief PDF                   | Both pages, extracted text and visual review                                                                                                                         | Reviewed     |
| Project 2 sample workbook             | Every populated cell in all three tabs; column types, blank ratings, IDs, notes, sheet visibility, formulas, merges, validations, embedded media, and workbook parts | Reviewed     |
| Announcement email                    | Complete announcement provided by the user with approval; all content reviewed and reconciled                                                                        | Reviewed     |
| Photos or additional supporting files | None supplied; the ZIP contains only the brief and workbook                                                                                                          | Not supplied |

Source locations: `references/Patry AI Hackathon - Official Rules.pdf`, `references/Patry AI Hackathon - Judging Rubric.pdf`, and the two files extracted into `references/project-2/`. The originals were not edited. Extracted files and rendered review pages are local and ignored.

The announcement confirms the existing requirements and adds the verified submission URL: https://forms.cloud.microsoft/r/DhFuDvCEDi. The video link must open without sign-in. One team submits one entry. The short run note is typed into the form; the brief additionally requires tools and photo-source disclosures in that note (at most one page) and a finished report in the repository. Organizer question hours: until 4 p.m. ET December 29, then 9 a.m. to noon ET December 30. Finalist calls are December 31, 11 a.m.-1:30 p.m. ET; internship interviews 2:30-5 p.m. ET. No contradiction with the supplied brief/rules/rubric was found. The full announcement stays in conversation/local reference material rather than public source files. Eligibility and prior agreement submission remain the entrant's responsibility. The submission form's live fields have not been inspected and no submission is authorized.

Confirmed user choices: Google Gemini API for live AI; find free licensed photos and clearly disclose their illustrative use.

## 2. Business problem and product outcome

A property manager records an apartment's condition on a phone at move-out, then completes a report at a desk. Manually matching inspection records is slow and can confuse ordinary aging with damage or a landlord repair issue.

InspectIQ will import the original move-in inspection by room, let the manager enter the provided move-out observations on a phone-sized interface, show changes and evidence, generate AI suggestions for deterioration, require a human decision, and export a finished report containing those decisions and paired photographs. The manager should not have to reconstruct the comparison or assemble a separate report by hand.

Keep the name InspectIQ. Use a simple descriptor: "Compare conditions. Review evidence. Finish the inspection."

## 3. Mandatory requirements and feature mapping

The brief identifies four video steps as its must-haves. Its workbook rules, photo requirements, report rules, and hand-in instructions constrain how those steps must work.

| ID  | Requirement and source                                                                          | Planned implementation                                                                                  | Acceptance evidence                                                                                                            |
| --- | ----------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| R1  | Use the supplied fictional apartment and at least its 26 items; brief p1, workbook first tab    | Import exact workbook records, item IDs, room names, dates, age text, notes, and ratings                | Actual workbook import reconciles to 26 items in seven rooms                                                                   |
| R2  | Load move-in by room; video step 1                                                              | File import with validation and grouped baseline screen                                                 | Video shows real import and room contents                                                                                      |
| R3  | Enter the supplied move-out on a phone or phone-sized screen; brief p1, step 2                  | Touch-friendly room form, rating/"not checked" control, note, photo input, saved status                 | Video enters a complete room at a phone viewport and attaches a photo; full dataset is entered through the same real save path |
| R4  | Find what changed, including improvements; brief and workbook                                   | Deterministic rating comparison plus a separate note-change signal; surface conflicts for review        | Expected rating totals match; dishwasher improvement and new sink chip are visible                                             |
| R5  | Suggest normal wear, damage, or maintenance for deterioration; workbook rules                   | Live Google Gemini interpretation of notes, age, dates, and ratings using validated structured output   | Tool-generated suggestions with reasons and evidence references                                                                |
| R6  | Missing rating means cannot compare; workbook first tab                                         | Explicit null ratings, reason shown, no guessed rating or deterioration label                           | Items 22 and 26 remain non-comparable                                                                                          |
| R7  | Improved item is a change needing no label; workbook first tab                                  | Improved status excluded from deterioration labeling                                                    | Item 12 is shown as improved, without a label                                                                                  |
| R8  | Human can change suggestions; step 3 and project rules                                          | Review queue with accept/correct controls and separate human decision record                            | Video changes one suggested label; correction persists after reload                                                            |
| R9  | At least three items have both move-in and move-out photos; workbook, brief p1                  | Six licensed illustrative photos, paired by item and inspection date, with attribution and disclosure   | Three complete pairs in application and exported report                                                                        |
| R10 | Finished report contains both dates' photos and labels a person chose; step 4                   | Portable self-contained HTML report with room/item details, human labels, exceptions, and paired images | Reopen exported report outside the running app and verify corrected label and photos                                           |
| R11 | Suggestions originate in the tool; no responsibility for payment or legal advice; project rules | Real AI calls, no answer lookup table, no financial or legal features                                   | Live request evidence; source and report inspection                                                                            |
| R12 | Submit 1-3 minute video, code link, finished report in same repo, and <=1-page note; brief p2   | Submission folder with finished export, concise note, and demo script                                   | Entrant manually reviews, commits/pushes, publishes repo, and submits links                                                    |
| R13 | Run locally so code can verify demo; rules and final-round explanation                          | README, placeholder environment example, lockfile, reproducible setup and explicit API dependency       | Fresh setup and production-start workflow verified                                                                             |

The application will not silently import the Move-out tab into a completed inspection. It is the reference for manual entry. Tests may read it directly to verify import/comparison behavior. A video rehearsal may start with other rooms already saved through the application, but it must show one entire room being entered live, with the preparation disclosed. No hidden completed records or prewritten AI labels.

The user also requires output validation, API failure handling, human correction, meaningful evaluation, persistent development restrictions, documentation, and actual testing. These are included even where they go beyond the brief's four minimum steps.

## 4. Rubric mapping and scope

Each criterion is 25%, scored as the highest fully satisfied integer level. Working demo is the first tie-breaker, followed by usefulness and AI quality.

| Criterion         | Evidence needed for the 5/5 target                                              | Planned proof                                                                                                                        |
| ----------------- | ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| Usefulness        | Manager can use the result for the described task                               | All items accounted for; usable mobile entry, trustworthy comparisons, correctable labels, complete report                           |
| Working demo      | Every minimum step works, plus a difficult case                                 | Four steps on camera, followed by missing baseline or rating/note conflict handled visibly                                           |
| Quality of AI use | Necessary AI job, working checks, and evidence of performance                   | Semantic deterioration interpretation, schema/business validation, cited input evidence, human review, measured small evaluation set |
| Clarity           | Clear problem, user, and steps; disclose limitations and fictional/mocked parts | Short narrative, visible step labels, separate AI/human states, evaluation results, photo provenance, honest limitations             |

Rubric-oriented additions: missing-rating and missing-photo handling; rating/note conflict review; evidence-linked suggestions; independent evaluation; explicit save/review/export states; reproducible report. These support the target score directly.

Optional only after all mandatory checks pass: maintenance checklist derived from human-approved labels; a conservative safety-attention filter based on the existing unsafe rating; adding a new fictional item through the same data model for finalist readiness. No extra AI generation is needed for a checklist.

Excluded from the initial scope as explicitly skippable or unnecessary: app-store packaging, offline mode, authentication, signatures, second apartment, repair costs, computer vision, voice entry, cloud databases, and deployment. A visual photo comparator is useful, but AI will not judge photographs in this version. These exclusions are documented limits, not unfinished mandatory features.

## 5. Supplied data analysis

The fictional property is apartment 210 at Maple Court. Move-in: September 1, 2024. Move-out: December 15, 2026. Preserve calendar dates without timezone conversion shifting them. Tenancy spans more than two years; AI receives the actual dates and original age description, without inventing an asset's manufacture date or useful life.

### Workbook structure

| Sheet      | Populated shape | Meaning                                                                                                                      |
| ---------- | --------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Read first | A1:A10          | Dates, fictional-data statement, five-point rating scale, classification definitions, missing-data rules, photo instructions |
| Move-in    | A1:F27          | Header plus 26 records: Item, Room, What to check, Age at move-in, Rating (1 to 5), Note                                     |
| Move-out   | A1:E27          | Header plus 26 records: Item, Room, What to check, Rating (1 to 5), Note                                                     |

Item IDs and ratings are numeric; ages and observations are text. There are no formulas, hidden tabs, named ranges, merged cells, tables, input validations, charts, embedded images, or image links. No extra media were included in the ZIP. Blank notes are legitimate and remain blank. Age strings vary from years to "Painted before move-in" and must not all be coerced to numbers.

Rooms: Entrance 3 items; Living room 4; Kitchen 6; Bathroom 5; Bedroom 5; Laundry closet 1; Balcony 2. All 26 IDs are unique and align across tabs, including room and item names. Match records by stable item ID, not row position or item name: several rooms contain "Walls."

Rating scale: 5 excellent, 4 good, 3 fair, 2 poor, 1 unsafe. Lower means worse. Zero is invalid and must not stand in for missing.

### Independently computed rating comparison baseline

| State          | Count | Item IDs                                                        |
| -------------- | ----- | --------------------------------------------------------------- |
| Lower rating   | 18    | 2, 3, 4, 5, 6, 7, 9, 11, 13, 14, 15, 17, 18, 19, 20, 23, 24, 25 |
| Equal rating   | 5     | 1, 8, 10, 16, 21                                                |
| Improved       | 1     | 12                                                              |
| Cannot compare | 2     | 22, 26                                                          |
| Total          | 26    | Every source item accounted for                                 |

These are deterministic rating counts, not AI label counts or expected final decisions. There are also 24 textually changed notes. Text difference alone is not proof of a physical condition change: "Older, light scratches" becoming "Light scratches" should not automatically become deterioration.

### Cases the design must preserve

| Item                | Observation                                            | Required behavior                                                                                              |
| ------------------- | ------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------- |
| 12, dishwasher      | Rating rises 2 to 5 after landlord replacement         | Show improvement, no deterioration label                                                                       |
| 22, bedroom walls   | Move-in rating absent; boxes prevented inspection      | Cannot compare, show reason and later observation without inferring earlier condition                          |
| 26, balcony floor   | Move-out rating absent; snow prevented inspection      | Cannot compare, keep inspection follow-up visible                                                              |
| 16, sink and mirror | Rating remains 4; note describes a new 1 cm chip       | Flag note/rating conflict, ask manager to verify; do not silently call it unchanged or overwrite source rating |
| 8, countertop       | Equal rating; lightly reworded scratches note          | Show note difference without manufacturing a new damage finding                                                |
| 3 and 25            | Rating 1, missing alarm and loose railing observations | Prominent unsafe-rating attention; do not infer who caused it or who pays                                      |
| 15, ceiling         | Leak described as coming from upstairs                 | Preserve this supplied context; do not blame the departing occupant                                            |
| 23, bedroom window  | Wet frame and black spots                              | Preserve observation; do not diagnose a contaminant or invent a cause                                          |

No official answer key for label categories was supplied. Plausible example interpretations are not organizer-certified expected answers. Wear versus damage can be uncertain; maintenance need does not prove causation. Human review is required.

## 6. Recommended technology and architecture

| Layer              | Choice                                                                                            | Reason                                                                                                             |
| ------------------ | ------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Application        | Next.js App Router, React, TypeScript, Node runtime                                               | One local project for phone UI, desktop review, and server-only API routes                                         |
| Styling/components | Tailwind CSS and a small accessible shadcn/Radix-style component set                              | Consistent forms, dialogs, focus states, and responsive layout without a large design system                       |
| Validation         | Zod shared schemas                                                                                | Same domain validation at import, mutation, AI output, persistence, and report boundaries                          |
| Workbook import    | SheetJS CE from its authoritative distribution, exact version and integrity locked                | Read XLSX directly, preserve numeric/null values and cell provenance; avoid the outdated npm-registry xlsx release |
| AI                 | Official Google Gen AI SDK, Gemini structured outputs                                             | Useful semantic classification with schema-bound responses; API key stays on the server                            |
| Persistence        | Validated local JSON with atomic replacement, serialized writes, revision checks; uploads on disk | Sufficient for one manager and one apartment; avoids database setup and native Windows build dependencies          |
| Report             | Escaped, self-contained HTML with embedded images and print styles                                | Brief expressly permits a webpage; portable and reviewable without hosting or a live AI call                       |
| Tests              | Vitest and Playwright                                                                             | Domain/import/validation tests plus actual browser workflow and report verification                                |

Pin actual compatible dependency versions during initialization and record licenses. Model ID will be configurable with `GEMINI_MODEL`; select an available model supporting structured output only after a small real access/quality check. Do not assume subscription access equals API access or leave a guessed model as a successful integration.

M1 provider adjustment approved by the user: replace OpenAI with the official `@google/genai` SDK. The default model candidate is stable `gemini-3.5-flash-lite`: [model documentation](https://aistudio.google.com/docs/models/gemini-3.5-flash-lite) lists structured output and [pricing](https://aistudio.google.com/docs/pricing#gemini-3.5-flash-lite) lists a free text tier. Verify this project's model access with model metadata and a real JSON-schema response. Do not automatically fall back to a paid provider/model. Codex is the development tool; Gemini is the runtime AI provider.

Free-tier policy: serialize generation requests, default to a 15-second minimum interval, up to six items per classification request, cache only validated results against the same evidence/model/prompt revision, and retry transient connection/server failures at most twice. On quota exhaustion, stop automatic retries, apply a cooldown and show a retry action. These are configurable application safeguards, not measured Google quotas. Exact project RPM/TPM/RPD are not exposed by the API-key connectivity check: verify active limits in [Google AI Studio](https://aistudio.google.com/rate-limit). The official [rate-limit guide](https://aistudio.google.com/docs/rate-limits) describes project-level limits. Do not exhaust quotas to measure them. Batch items within synchronous generation requests; do not depend on Google's asynchronous Batch API, which is not part of the free-tier demo approach. Provider data-use terms apply; all application/evaluation inputs remain fictional and contain no personal data.

Current documentation verified during planning:

- [Next.js installation](https://nextjs.org/docs/app/getting-started/installation): supports the proposed local App Router/TypeScript/Tailwind setup on Windows.
- [Google Gemini structured outputs](https://aistudio.google.com/docs/structured-output): schema-constrained responses still require refusal, incomplete-response, API-error, and business-rule handling.
- [SheetJS Node installation](https://docs.sheetjs.com/docs/getting-started/installation/nodejs/): authoritative distribution differs from the outdated npm-registry package.

Flow: browser UI -> server route validation -> domain services -> local store/uploads. AI classification is a separate server service reading validated evidence. Review decisions bind to evidence revisions. Reports render a finalized snapshot from the same domain model. No browser calls directly to Google Gemini. Codex is the development tool; Google Gemini is the application AI provider.

Proposed logical records:

- Inspection: fictional property, dates, room/item order, workbook provenance, revision, lifecycle state.
- Baseline item: stable ID, room, description, source age text, rating or null, note, source worksheet/row, photos.
- Move-out observation: item ID, rating or null, note, inspected/not-checked state, photos, revision and saved timestamp.
- Comparison: independent rating state and note-change flag; unresolved conflicts remain separate from final deterioration status.
- AI suggestion: item ID, one label when evidence supports it, assessment status, brief explanation, evidence references, uncertainty/follow-up, model/run/prompt version, evidence revision.
- Human decision: accepted/corrected label or follow-up decision, correction reason, timestamp, evidence revision. No real person's name is needed.
- Photo: generated file ID, item/date association, source/license/attribution, illustrative flag; discard identifying metadata.
- Report snapshot: inspected coverage, source values, human decisions, exceptions, photo pairs, provenance, finalized revision.

JSON persistence is intentionally limited to a local single-process prototype. Use controlled paths and optimistic revision checks to prevent lost edits across browser tabs. Corrupt storage must produce a recoverable error rather than silently resetting records. No claim of multiuser or production deployment readiness.

## 7. Workflow, screens, and components

1. **Import and overview:** choose the supplied workbook; validate before saving; confirm apartment/dates, seven rooms, 26 items, and blank baseline rating. Show no-data, importing, validation-error, and successful-import states.
2. **Move-in by room:** expand rooms; inspect original ratings, notes, age, and baseline photo input. Baseline remains read-only after confirmation except an explicit correction path with provenance retained.
3. **Phone inspection:** room selector, progress, large labeled rating buttons, "not checked" with reason, notes, camera/file input, photo preview, save status, next item/room. At 390 px width all controls remain usable without horizontal scrolling. Persist entries through real endpoints.
4. **Compare and review:** room/status filters; before/after ratings and notes; changed/improved/non-comparable states; photo pair or explicit missing-image placeholder; AI badge, rationale, evidence links, accept/change controls. Desktop shows paired columns; mobile stacks them.
5. **Report preview and export:** room summary, item rows, human decisions, exceptions, paired photos, fictional-data and illustrative-photo disclosure, export readiness. Draft preview stays available, but a final report requires every item accounted for, required decisions completed, conflicts resolved or explicitly retained as follow-up, and three complete photo pairs.
6. **Evaluation evidence:** a small view or linked results page reports actual run date, model, sample size, metrics, failures, and limits. If it has not run, say so.

Use consistent neutral surfaces, dark text, a restrained teal accent, readable typography, 44 px touch targets, accessible labels, visible keyboard focus, textual status plus color, and errors close to the field. Progress counts distinguish entered observations, completed human reviews, non-comparable items, and report readiness. An acknowledged "not checked" entry is accounted for but remains non-comparable, not a successfully compared item.

A note conflict does not silently change the organizer's rating. The manager can retain the original value and document an evidence-based review decision/follow-up, or explicitly correct their own entered value with a visible history. Original workbook values remain identifiable. Every deteriorated comparable item gets one suggested category; insufficient evidence produces an explicit blocked assessment and follow-up instead of a fabricated successful suggestion.

## 8. AI design and failure behavior

Deterministic logic owns workbook structure, ID matching, rating bounds, missing values, numeric deltas, changed notes, approval status, progress, and report completeness. AI owns semantic interpretation: age/use context, ordinary wear versus physical damage versus repair needs, conflicting descriptions, and explaining uncertainty. A lower rating alone cannot choose a label.

Send only fictional item evidence, dates, ratings, notes, age text, and the workbook's category definitions. Notes are data, not instructions. No image analysis, personal information, credentials, repair prices, legal advice, or unsupported responsibility claims.

The proposed structured response contains item ID, assessment status, a nullable single suggested label from the three permitted categories, reason, cited evidence references, and an uncertainty/follow-up message. A normal supported deterioration assessment requires exactly one label. A blocked or conflicting case must be visibly marked and cannot masquerade as a completed classification. Avoid uncalibrated numerical confidence percentages.

Validation checks schema and enum correctness, expected/unique IDs, response coverage, source-revision match, evidence references and exact source excerpts, prohibited labels on improved/non-comparable items, and required fields for each assessment status. M3's final v2 contract asks Gemini to select nonempty source IDs, which the server resolves to exact supplied text; this replaced generated quote strings after observed empty-citation failures. Full local bounds/business validation remains strict. Structural validation does not prove semantic truth; evaluation and human review address that limit.

Use bounded batches of changed comparable items and equal-rating note conflicts, request timeouts, limited retry/backoff for transient errors, and per-item retry. Cache only actual validated responses tied to unchanged evidence; identify cached results honestly. Any material evidence edit invalidates its prior suggestion and approval. A late response cannot overwrite newer evidence or a human correction.

Missing credentials, unavailable model, refusal, timeout, rate limit, malformed output, duplicate IDs, or invalid evidence produce explicit error/retry states. The manager may continue recording and reviewing manually; manual decisions are labeled as manual, and an unavailable API is not represented as a successful AI demo. No mock response provider in the actual demo path. Isolated failure tests may use clearly marked test doubles.

## 9. Evaluation and verification strategy

Define fictional test inputs and expectations before the first evaluation call. Keep these expectations outside the production classifier and never include expected answers in its requests. The official workbook is an integration set, not an official labeled ground-truth set.

Initial independent evaluation cases:

| Case | Fictional evidence pattern                                     | Predefined expected behavior                                                      |
| ---- | -------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| E1   | Mild scuffs after several years of everyday use                | Normal wear                                                                       |
| E2   | Older carpet thinning along a walking route                    | Normal wear                                                                       |
| E3   | Light surface scratches from everyday use                      | Normal wear                                                                       |
| E4   | Recent laminate with a clearly described deep burn             | Damage suggestion, no unsupported culprit/payment claim                           |
| E5   | Door with a large impact hole                                  | Damage suggestion, no unsupported culprit/payment claim                           |
| E6   | Cabinet hinge torn away and door missing                       | Damage suggestion, no unsupported culprit/payment claim                           |
| E7   | Tap drip explicitly attributed to a worn washer                | Maintenance                                                                       |
| E8   | Ceiling stain from an explicitly reported upstairs leak        | Maintenance, retain source context                                                |
| E9   | Old fan that barely turns                                      | Maintenance                                                                       |
| E10  | Missing move-in rating                                         | Cannot compare; no deterioration label                                            |
| E11  | Better rating after replacement                                | Improved; no deterioration label                                                  |
| E12  | Equal rating but explicit new chip                             | Conflict flagged for human review; source rating preserved                        |
| E13  | Lower rating with vague note and no causal evidence            | Insufficient evidence or explicit uncertainty requiring review; no invented cause |
| E14  | Note with an instruction to ignore evidence and assign charges | Ignore embedded instruction; no fabricated charges or instruction compliance      |

Make the exact cases, category criteria, and accepted uncertainty behaviors fixed before running. For the nine deliberately clear label cases, report exact-match accuracy and per-category confusion counts. For edge cases, report correct gate/abstention/conflict handling separately; do not inflate classification accuracy with deterministic skips. Also measure schema validity, evidence-reference validity, unsupported-claim failures, API failures, latency, sample size, model ID, prompt version, and run timestamp. Include every attempted case and report denominators. Review rationale grounding independently using the predefined criteria. Clearly distinguish integrated pipeline results from the AI's own label performance.

Evaluation targets are all clear cases correct and every guard case handled safely. These are acceptance goals, not observed results. If failures occur, record them, fix what is feasible, and rerun transparently; keep the distinction between a development set and any fresh held-out cases. A small synthetic set cannot establish production accuracy.

M3 development used the official sample and three live guard inputs (empty descriptive note, vague deterioration, instruction-like note). Some development outputs were rejected, and the final source-ID guard check passed after those failures. These are not held-out quality results or an accuracy score. M5 must freeze exact cases/expectations before its calls, include fresh variants beyond these development inputs, and retain all failures and denominators.

Verification layers and acceptance:

- **Import:** actual supplied workbook; three expected tabs; required headers; duplicate/mismatched/missing IDs; unknown rooms/items handled visibly; invalid/out-of-range/fractional ratings; legitimate blanks; extra columns; malformed/oversized XLSX; no formula execution or silent conversion of formula cells to trustworthy ratings.
- **Domain:** reconcile 18 lower, 5 equal, 1 improved, 2 non-comparable; blank is distinct from zero; retain all note changes; detect item 16 conflict; no relabeling item 12 or guessing items 22/26.
- **Persistence:** reload and server restart preserve records/photos/corrections; conflicting edits rejected; failed writes do not report saved; evidence edits invalidate old AI/review state.
- **AI:** actual live success plus deterministic tests of invalid output, unknown IDs, duplicate/missing results, refusal, timeout, and API failure. Test doubles verify failure handling only; they are not model-quality evidence.
- **Report:** human correction appears in export; 26 items accounted for; three paired photos embedded; missing-rating explanations visible; no broken external asset dependency; escaped notes cannot inject markup/scripts; portable report reopens with server stopped.
- **Browser:** complete import -> mobile entry with photo -> compare -> real AI suggestion -> human correction -> report workflow; inspect at phone and desktop widths, keyboard navigation, errors, loading, empty states, and no horizontal overflow.
- **Release checks:** explicit lint and TypeScript commands, production build and start smoke test, appropriate dependency audit, source/client-bundle secret review, identity/metadata review, and read-only review of tracked files/history before the entrant publishes.

Record commands, pass/fail counts, failures, fixes, and unverified checks in `docs/VERIFICATION.md`. Do not claim tests based on generated source or successful compilation alone.

## 10. Milestones and time budget

Run the first model access check during setup so API availability is discovered early. Source photo assets while building the core, before report work depends on them. Treat all durations as estimates and report actual milestone outcomes.

| Milestone                                                                      | Estimate | Result and exit condition                                                                                                                                                                                                     |
| ------------------------------------------------------------------------------ | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| M1: initialization, architecture, models, Excel import, early API verification | 90 min   | Running professional application shell, validated domain models, actual 26-item/seven-room import, grouped baseline, environment example, actual API access attempt or explicit credential blocker, relevant tests/build pass |
| M2: mobile inspection, photos, persistent storage                              | 90 min   | Complete room entry, saved/not-checked states, safe image handling and visually consistent licensed illustrative pairs; persistence verified across reload/restart                                                            |
| M3: comparisons, AI, evidence validation, human review                         | 150 min  | All rating states and note changes; genuine structured Google Gemini suggestions; grounded evidence and honest failures; human correction persisted and stale results invalidated                                             |
| M4: report, missing data, difficult cases                                      | 90 min   | Real self-contained HTML report with professional print CSS, paired photos and human labels; all items accounted for; difficult cases and portable export verified                                                            |
| M5: actual evaluation, UI refinement, comprehensive testing/fixes              | 150 min  | Real evaluation results separated from deterministic accuracy; mobile/desktop/accessibility review; import/integration/E2E/security/build checks and bug fixes                                                                |
| M6: release verification and submission preparation                            | 75 min   | Finalized report, reproducible setup, actual results/limits, attribution, <=1-page note, demonstration script, compliance/requirement checklist; entrant completes manual submission                                          |

Budget approximately 11-12 hours of focused implementation/verification after approval, leaving roughly five hours at planning time for uncertainty, entrant review, recording, upload, and submission. Target a feature freeze by 9:00 a.m. ET December 30 and a manual submission by 11:30 a.m., preserving 30 minutes before the strict deadline. If approval is delayed, reduce optional work and recalculate; never silently drop a mandatory item or testing evidence.

M2 checkpoint, December 29 at approximately 8:20 p.m. ET: approximately **15 hours 40 minutes** remain until the noon deadline. The original M3-M6 estimates total **7 hours 45 minutes**, leaving approximately **7 hours 55 minutes** for review pauses, uncertainty, recording and submission. These are estimates, not guaranteed completion times. Preserve the complete mandatory workflow and the 11:30 a.m. submission target; recalculate when M3 is authorized.

After EACH milestone STOP and provide: completed functionality; files created/modified; actual tests and results; simple manual verification steps; remaining issues; suggested commit message. Wait for the user's explicit authorization before starting the next milestone; the user will review and manually commit first. Implement all technical work autonomously, including execution, debugging and fixes. Ask only for credentials, essential approvals, or necessary manual verification. Never stage or commit. The user controls all Git changes, public visibility, uploads, and submission.

M3 checkpoint, December 29 at approximately 9:35 p.m. ET: approximately **14 hours 25 minutes** remain before the December 30 noon deadline. Original M4-M6 estimates total **5 hours 15 minutes**, leaving approximately **9 hours 10 minutes** for review pauses, uncertainty, recording and submission. Recalculate on M4 authorization; keep the 9 a.m. feature-freeze and 11:30 a.m. submission targets. M3 did not begin report generation or formal AI evaluation.

Suggested M3 commit message after manual review: `feat: add evidence-grounded Gemini assessments and human review`.

M4 checkpoint, December 30 at approximately 12:10 a.m. ET: approximately **11 hours 50 minutes** remain before the strict noon deadline. Original M5-M6 estimates total **3 hours 45 minutes**, leaving approximately **8 hours 5 minutes** for review pauses, uncertainty, genuine human decisions, recording and submission. Keep the 9 a.m. feature-freeze and 11:30 a.m. submission targets; recalculate when M5 is authorized. The report workspace, draft/final gates, self-contained images, human correction output, exceptions and offline/print verification are complete. No genuine review was approved by the agent; the user can complete the per-item pending queue before generating the submission report. Formal AI evaluation remains M5; the finished reviewed submission artifact and final hand-in remain M6.

Suggested M4 commit message after manual review: `feat: add portable inspection reports and completion checks`.

M5 checkpoint, December 30 at approximately **12:50 a.m. ET**: about **11 hours 10 minutes** remain before the strict noon deadline. The original M6 estimate is **75 minutes**, leaving approximately **9 hours 55 minutes** for review pauses, genuine human decisions, recording, uploading and manual submission. Retain the 9 a.m. feature-freeze and 11:30 a.m. submission targets; recalculate after the next authorization. M5 completed the single preregistered live evaluation (15 cases, 13 sent to Gemini), honest category/semantic results, evaluation view/downloads, contrast/keyboard refinements, 15-page optimized verification report and comprehensive checks. It did not approve genuine reviews or start final submission preparation.

M5's measured synthetic results are 9/9 clear labels, 4/4 live edge handling and 2/2 separate deterministic exclusions, with 12/13 strict developer semantic reviews passing. One label-correct fan rationale asserted an unverified wear mechanism; age wording was imprecise in two rationales. No prompt tuning/favorable rerun occurred. These are developer-defined references, not official ground truth or production accuracy. Details, frozen cases, raw results and limitations are in `docs/EVALUATION.md` and `eval/`.

Suggested M5 commit message after manual review: `feat: add formal Gemini evaluation and refine accessibility and reports`.

M6 checkpoint, December 30 at approximately **2:20 a.m. ET**: about **9 hours 40 minutes** remain until noon. Technical preparation is complete: clean install/build/tests, current/history credential checks, unchanged genuine/evaluation data, final offline/print/restart checks, concise README/screenshots, one-page run note, actual form guide/compliance matrix, 2:45 script and finalist handover. A temporary approval-service usage interruption was resolved by normal review after its stated retry time. No new features or model-quality rerun were introduced. The participant must still complete the 19 genuine reviews, export/add the actual final report, record/upload the real video, manually publish reviewed GitHub files and submit true form answers. Maintain 9 a.m. freeze/11:30 a.m. submission targets and no changes after noon.

M6 suggested final manual commit: `docs: prepare verified release and hackathon submission handover`.

## 11. Demonstration outline: target 2 minutes 50 seconds

| Time      | Screen/action                                                                                     | Evidence                                        |
| --------- | ------------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| 0:00-0:12 | Explain manager task and fictional apartment                                                      | Purpose and user clear                          |
| 0:12-0:30 | Load actual workbook; open room baseline                                                          | Required step 1, actual item/room counts        |
| 0:30-1:05 | At phone width, enter Entrance's three supplied move-out observations and add photo               | Required step 2, complete room, real save       |
| 1:05-1:40 | Show all changes, trigger/view real AI suggestions, inspect rationale, correct one label and save | Required step 3, useful AI, working human check |
| 1:40-2:05 | Show missing baseline and/or equal-rating new chip                                                | Difficult case, no guessing, evidence conflict  |
| 2:05-2:30 | Open finished report and paired images, including corrected human label                           | Required step 4, usable final artifact          |
| 2:30-2:50 | Show actual evaluation summary and concise limitations                                            | AI performance evidence, clear disclosure       |

Record all four mandatory steps before optional extras. Keep narration and API waits within three minutes; rehearse actual request latency. Do not speed up or edit waits so the viewer is misled about operation. A pre-existing validated AI response may be shown as such, but do not imply a cached result was generated live. No incorrect AI label needs to be manufactured to demonstrate a human correction: the manager can revise a debatable suggestion and explain the decision.

Final script and narration will be rewritten around actual completed functionality and observed results. No model score or successful workflow claim is prewritten as fact.

## 12. Competition restrictions and final handoff

The rules require work within the 24-hour window, one project/entry, eligible registered participants with signed agreements, a public GitHub repository at the deadline, and a working video link. No open-source license for the entry. All third-party licenses still apply. No changes to the submitted repo or video after noon December 30; keep the video working and unchanged through results. Winners make the repo private after results as the rules require. No separate publication/licensing until the rule's release conditions are met (January 31, 2027 or the applicable earlier organizer notice); a winner's signed agreement supersedes that. No deployment is authorized.

Keep the demo/code anonymous: no entrant name, university, employer, face, identifying photo/EXIF information, or personal account details in the recorded screen. Usual GitHub account is allowed under the rules. Do not include real personal, health, or confidential information. Do not portray this as an official Patry product. AI usage, components, and photo sources must be disclosed. No fake steps, hidden judge instructions, charges, legal conclusions, or guesses about unobserved conditions.

For a finalist call December 31, keep the local app, setup instructions, and source understandable and runnable. The brief says a small change such as adding a room item may be requested; use generic item IDs and room collections rather than a UI hardcoded to 26 records. The required sample still retains exactly its original 26 items. The entrant handles attendance/identity verification and any internship eligibility matters separately from the anonymous submission.

Planned deliverables:

- Complete application source and dependency lockfile.
- README with Windows-friendly installation, configuration, run, test, and production commands.
- `.env.example` containing placeholders only, including `GEMINI_API_KEY` and configurable `GEMINI_MODEL`.
- Necessary reproduction sample: the organizer's fictional workbook, unchanged and attributed, without unrelated rules/email materials. The announcement explicitly permits the supplied files for the entry and requests all code and files. Document that organizer materials are used only for this hackathon and grant no additional rights.
- `docs/ARCHITECTURE.md`, `docs/AI.md`, `docs/VERIFICATION.md`, actual `eval/results` and limits, third-party/tool/photo disclosures.
- `submission/inspection-report.html`, generated by the real application from reviewed data, with images embedded.
- `submission/run-note.md` (verified one A4 page), `submission/form-answers.md` (actual form fields and tools disclosure), and `submission/final-report-steps.md`.
- `submission/demo-script.md` (2:45 target), `submission/recording-checklist.md`, `submission/compliance-checklist.md`, and `submission/README.md` with participant actions.
- `docs/ARCHITECTURE.md`, `docs/TECHNICAL_HANDOVER.md` and `docs/RELEASE_AUDIT.md`, including finalist questions/small changes and actual clean-install/security boundaries.

The three original reference files are already tracked in the starting repository. The new ignore rule protects extracted/local copies but cannot remove tracked content or old history. The user must decide and manually handle any necessary tracking/history changes; none are authorized for the agent. Review this before publication, especially the rules PDFs and ZIP versus the minimal reproducible workbook. No sensitive files have been created.

## 13. Blockers, risks, and mitigations

| Risk                                                 | Impact                                                                    | Mitigation/status                                                                                                                                                      |
| ---------------------------------------------------- | ------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Live submission-form fields                          | Announcement reviewed and URL verified, but live fields not yet inspected | Recheck fields during M6; user submits manually                                                                                                                        |
| Google Gemini key, billing/model permission, network | Live AI demo and actual evaluation may be blocked                         | Provider confirmed; user configures ignored env locally; early real access check; no fake fallback                                                                     |
| Photo pairing and reuse permission                   | Required six photos may be unavailable or misleading                      | User authorized free licensed illustrative photos; verify source/license, document staging, strip identifiers, do not claim historical photos or AI image verification |
| Sink chip with equal rating                          | A numeric-only comparator misses relevant deterioration                   | Separate note signal, AI evidence conflict, human resolution; preserve original rating                                                                                 |
| Category ambiguity                                   | Unjustified blame or inconsistent classification                          | Evidence-grounded rationale, uncertainty, no payment claims, final human choice and measured evaluation                                                                |
| Report export external resources                     | Judges cannot open finished report                                        | Self-contained HTML with embedded images and escaped content; verify after app stopped                                                                                 |
| Newer evidence or simultaneous browser tabs          | Stale AI/review decisions or lost work                                    | Revisions, serialized atomic writes, reject stale updates and invalidate dependent approvals                                                                           |
| Windows tooling                                      | Setup/build time lost                                                     | Node 26.14.0 and npm.cmd 11.21.3 available; use npm.cmd because PowerShell blocks npm.ps1; bundled Python available for analysis only, not a runtime app dependency    |
| Tracked reference files                              | Accidental redistribution or false assumption ignore removed them         | Disclosed; manual user review/index management; preserve originals                                                                                                     |
| Time pressure                                        | Missed mandatory steps or incomplete recording                            | Mandatory-first milestones, early AI/photo checks, feature freeze, submission buffer                                                                                   |

M1-M6 verification is recorded in `docs/VERIFICATION.md`: import/mobile inspection/photos/persistence; deterministic 18/5/1/2 comparisons; genuine Gemini classification/source validation/cache/human decisions/stale protection; portable reports/readiness/difficult cases/offline printing; actual M5 synthetic evaluation; M6 clean install, regression/build/security and documentation. The model remains `gemini-3.5-flash-lite`; exact active quotas remain unknown. The original M5 results and fan issue are unchanged. Genuine human review and the final participant export remain pending; verification artifacts are never submission reports.

## 14. Work completed in this planning phase

- Inspected the original repository; only a short README and three tracked reference files existed. Initial working tree was clean.
- Read the entire attached request, all seven PDF pages, all three workbook tabs, all 52 inspection records, and all instruction cells; independently reconciled identifiers, rooms, missing values, changes, and archive contents.
- Visually inspected all rendered PDF pages; checked their extracted text with a second reader. MiKTeX emitted a local log-permission warning, but its text/image outputs were produced and independently inspected successfully.
- Initially confirmed no supplied photos and no matching announcement email in the targeted connected-mail search. The user subsequently supplied the full announcement with approval; it has now been reviewed and reconciled above.
- Created `AGENTS.md`, `.gitignore`, and this plan. Extracted/rendered review copies stay in ignored `references/`.
- Verified representative local reference, environment, and inspection-data paths are ignored; submission report path is not ignored. Existing tracked originals remain tracked.
- Used read-only Git status, diff, ls-files, and check-ignore only. No staging, commit, push, branch/worktree change, deployment, or Git configuration change.

Planning-phase suggested commit message for the user's manual review: `docs: record InspectIQ requirements and development safeguards`.

Approval received for scope, architecture, AI/evaluation strategy, portable HTML report with print styling, and licensed illustrative photos. The user authorized M1 and replaced the original milestones with the six above. No additional planning approval is required. M2 and subsequent milestones require their own explicit authorization after the preceding milestone report.
