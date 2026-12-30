# InspectIQ

**A clear record. A fair review.** InspectIQ helps a property manager record an apartment's move-out condition on a phone, compare it with the move-in record, and finish an evidence-led report at a desk.

Independent hackathon prototype using the organizer's **fictional** Maple Court apartment. It is not an official Patry product. Google Gemini proposes condition categories; a person makes every final decision.

[Quick run note](submission/run-note.md) · [Report instructions](submission/final-report-steps.md) · [Demonstration script](submission/demo-script.md) · [Compliance matrix](submission/compliance-checklist.md) · [Technical handover](docs/TECHNICAL_HANDOVER.md)

![InspectIQ overview showing the fictional apartment and room-based workflow](docs/screenshots/overview.png)

## What it does

- Imports the supplied Excel move-in record: **26 stable item IDs across seven rooms**, with original ratings, notes, dates and age context preserved.
- Provides touch-friendly room inspections, explicit saves, notes, image previews and distinct **uninspected** versus **recorded missing-rating** states.
- Compares ratings deterministically and flags new note evidence independently. The supplied completed example has **18 deteriorated, five equal, one improved and two non-comparable** items; the equal-rated sink's new chip remains visible.
- Obtains genuine structured Gemini suggestions for normal wear, damage or maintenance, with exact source evidence, honest uncertainty and separate human acceptance/correction/follow-up.
- Persists observations, photographs, AI assessments and human decisions locally, protects conflicting edits, and invalidates stale evidence-dependent results.
- Exports a self-contained HTML report with embedded photo pairs, original observations, human-selected categories, separate AI context and print/PDF styling.

## Run locally

**Recommended: Node.js 26 (verified with 26.14.0 on Windows x64).** Declared tooling support: Node 22 from 22.18 onward, Node 24, or Node 26+. Other operating systems/minimum versions have not been exercised in this environment. npm and internet access are needed to install dependencies.

Download/extract the repository or use your checkout. In Windows PowerShell, from the project folder:

```powershell
npm.cmd ci
if (-not (Test-Path -LiteralPath .env.local)) { Copy-Item .env.example .env.local }
npm.cmd run build
npm.cmd start
```

Open **http://127.0.0.1:3000**. For development, use `npm.cmd run dev`. On macOS/Linux use `npm` instead of `npm.cmd`; copy `.env.example` only if `.env.local` does not already exist. The app binds to the local computer; it is not a hosted multiuser service.

A fresh install starts **empty**, without the entrant's private local workspace. Choose **Load organizer sample** to import the move-in record; the workbook's Move-out tab is the reference for entering observations, not a hidden source of prefilled results. Reimport replaces the current inspection only after confirmation; do not reimport a workspace you want to preserve.

### Gemini configuration

For **new AI assessments**, set your own key in ignored `.env.local`, then restart the server:

```dotenv
GEMINI_API_KEY=replace_with_your_gemini_api_key
GEMINI_MODEL=gemini-3.5-flash-lite
```

Never put a key in source, Git, a recording or a report. No entrant credential is supplied. Without a key, import, inspection, photos, deterministic comparison, reasoned manual review and report generation still work; the AI request shows an explicit configuration error. Existing evaluation evidence is available at **http://127.0.0.1:3000/evaluation** without new Gemini requests.

The selected model succeeded in actual requests. Availability/free-tier access depends on the API project. Default safeguards pace requests 15 seconds apart, batch up to six items, retry transient failures at most twice and stop automatic quota retries. Exact project quotas are unknown; the app does not enable billing or switch providers automatically. `npm.cmd run ai:check` performs a real connectivity check and consumes API quota.

## Complete workflow

1. **Move-in records:** load the workbook and browse rooms. Missing ratings remain missing; original observations are read-only.
2. **Move-out inspection:** choose a room, rate each item from 5 Excellent to 1 Unsafe, add notes and save. Use **Not checked** with a reason when inspection is impossible. Add photographs through the item or **Photo evidence**. **Add three illustrative pairs** supplies six licensed matching views without filling observations or classifications.
3. **Compare & review:** inspect both dates' ratings, notes, age and photos. Request assessments, read their cited evidence, then explicitly accept, correct with a reason, make a reasoned manual decision or retain a justified follow-up. Improved/non-comparable items receive no deterioration category. Every decision stays separate from its original AI suggestion.
4. **Inspection report:** inspect readiness and a draft. Use **Review pending items** to advance after each explicit human save. Final export requires saved observations, current human decisions/follow-ups and at least three readable photo pairs. Download HTML and open it independently. Print to PDF with backgrounds enabled and browser headers/footers disabled.

A follow-up is a recorded review with **no final category**, not proof that a problem was resolved. Unsafe ratings and missing evidence stay explicit. The tool never decides who pays or gives legal conclusions. See [exact genuine-review/export steps](submission/final-report-steps.md).

![Comparison workspace showing before-and-after observations and clear review progress](docs/screenshots/comparison.png)

## What is live, saved or synthetic?

| Material                                     | Meaning                                                                                                                                       |
| -------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| New Gemini result                            | A real provider response generated during the current session.                                                                                |
| Saved assessment / cached reuse              | A previously generated genuine response, retained and revalidated against its evidence/model/prompt; reuse is labeled as no new API call.     |
| Organizer sample                             | Fictional apartment data, not an actual tenant's history. Fresh import loads only move-in observations.                                       |
| Evaluation snapshot                          | Retained results from fresh M5 API calls on separately defined synthetic cases; viewing them does not call Gemini.                            |
| Offline test fixtures / verification exports | Explicit automated test data, never a production AI fallback or genuine human approval. Verification-only reports are not submission reports. |

The genuine local workspace is intentionally ignored by Git. The [finished human-reviewed submission report](submission/inspection-report.html) is included: revision 59, 19/19 recorded human decisions, 26 items/seven rooms and three embedded photo pairs. It was generated by the real application and verified offline; no automated verification report was substituted.

## Measured AI evaluation

A single preregistered run used **15 synthetic cases**: nine clear cases, four live edge cases and two separate deterministic gates. Thirteen cases went to Gemini in four fresh requests using `gemini-3.5-flash-lite` and the unchanged v2 prompt.

| Measure                                  | Observed result                                                            |
| ---------------------------------------- | -------------------------------------------------------------------------- |
| Clear categories                         | **9/9**, including 3/3 normal wear, 3/3 damage and 3/3 maintenance         |
| Live edge handling                       | **4/4**: conflict, ambiguity, injected instructions and absent description |
| Deterministic exclusions                 | **2/2**, excluded from AI accuracy                                         |
| Structured responses / source validation | **4/4 responses / 13/13 assessments**                                      |
| Conservative semantic review             | **12/13** explanations grounded                                            |

The fan's expected maintenance label had an unsupported asserted wear mechanism; two explanations used age-at-move-in wording imprecisely. Original results and the separate review are retained. No prompt tuning or favorable rerun occurred. These are **small, developer-defined synthetic references, not official/expert ground truth or production accuracy**. Human review remains essential.

[Actual results, latency/tokens and limitations](docs/EVALUATION.md) · [Frozen cases and reproducible method](eval/README.md) · [Evaluation screenshot](docs/screenshots/evaluation.png). `npm.cmd run eval:live` makes fresh requests and consumes quota; it is unnecessary to view the retained evidence and should not be rerun merely for a better score.

## Architecture and stack

```mermaid
flowchart LR
  A[Excel baseline] --> B[Validated import]
  B --> C[Local inspection and photos]
  C --> D[Deterministic comparison]
  D --> E[Gemini structured suggestion]
  E --> F[Evidence validation]
  F --> G[Human decision or follow-up]
  G --> H[Standalone HTML / browser PDF]
```

Next.js App Router, React, TypeScript, Tailwind/CSS, Zod, SheetJS CE, official Google Gen AI SDK, Sharp and Lucide. Server routes validate requests; atomic local JSON storage and revision checks protect saved state. Only the server handles the API key. Gemini receives text evidence, not photographs. Exact citations and schema checks cannot prove semantic truth.

[Architecture](docs/ARCHITECTURE.md) · [AI safeguards](docs/AI.md) · [Technical handover and likely questions](docs/TECHNICAL_HANDOVER.md) · [Report behavior](docs/REPORTING.md)

## Verification

```powershell
npm.cmd run test
npm.cmd run typecheck
npm.cmd run lint
npx.cmd playwright install chromium
npm.cmd run test:e2e
npm.cmd run build
```

Latest verified baseline: **136 unit/integration tests passed**, one optional live guard skipped, **22 Chromium browser tests passed**, plus separate genuine formal evaluation. Types, lint, formatting, production build, offline export, restarts and credential scans pass. The final release record includes the isolated clean-install check. Browser tests use separate ignored storage and an empty live key. Their doubles/fixtures are not model-quality evidence. See [actual verification results](docs/VERIFICATION.md).

## Limits, data and attribution

- Local, single-process workspace per data directory; explicit saves, no authentication/cloud sync/offline inspection entry. Keep `data/local/inspection.json` and its `photos/` directory together when backing up. Exported HTML can be read offline.
- Chromium and emulated phone widths tested; physical phones/other print engines and full accessibility certification are unverified. The marked verification report is **15 A4 pages**; actual decisions can change pagination. Embedded report images are capped at **32 MiB**.
- AI may be unavailable or wrong despite valid citations. No image-based defect detection, invented missing ratings, repair prices, liability or legal decisions.
- The workbook is unchanged organizer-provided fictional data, permitted for this hackathon only. The six Wikimedia photos are **illustrative matching views, not historical evidence or proof of defects/replacement**. Credits: Almanta, CC BY-SA 4.0; Kotivalo and BrokenSphere, CC BY-SA 3.0. [Full sources, permissions and processing](public/sample-photos/README.md) · [Workbook provenance](public/samples/README.md). System fonts are used without a remote font service.

**AI/tool disclosure:** Codex was used extensively for implementation, debugging, testing and documentation. ChatGPT assisted with planning and review. Google Gemini powers application classifications. The participant defined/approved product decisions and scope, reviews functionality, performs genuine final inspection decisions, and handles Git, recording and submission. This does not claim manual coding by the participant. [Third-party components/licenses](docs/THIRD_PARTY.md).

No application-wide open-source license is granted or added. Third-party asset/component terms still apply. Submission deadline: **noon ET, December 30, 2026**. The participant handles public GitHub/video links and the [official form](https://forms.cloud.microsoft/r/DhFuDvCEDi); no deployment or submission was performed by the development agent. Do not modify the submitted repo or video after the deadline. [Final checklist and form guide](submission/README.md).
