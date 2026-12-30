# InspectIQ architecture

InspectIQ is a local Next.js application for one fictional inspection workspace. It deliberately separates numeric comparison, model interpretation, human decisions and report completeness. It is not a hosted or multiuser production service.

```mermaid
flowchart TD
  UI[Responsive React workspace] --> API[Node route handlers]
  XLSX[Organizer XLSX] --> Import[SheetJS parser and domain validation]
  Import --> Store[Atomic JSON store and revision checks]
  API --> Store
  API --> Photos[Sharp validation / normalized local photos]
  Store --> Compare[Stable-ID comparison and note signals]
  Compare --> AI[Gemini text request / source-ID catalog]
  AI --> Validate[Schema, evidence and business validation]
  Validate --> Store
  Store --> Human[Explicit human accept / correct / follow-up]
  Human --> Store
  Store --> Report[Readiness and current-evidence snapshot]
  Photos --> Report
  Report --> HTML[Escaped standalone HTML with embedded images]
  HTML --> PDF[Browser print / PDF]
```

## Boundaries

| Layer           | Files and responsibility                                                                                                                                                                                    |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| UI/navigation   | `src/components/workspace.tsx`, `inspection-workspace.tsx`, `comparison-workspace.tsx`, `photo-manager.tsx`, `report-workspace.tsx`; `src/app/evaluation/page.tsx` displays a retained evaluation snapshot. |
| Domain          | `src/lib/domain.ts`: Zod schemas, stable IDs, original baseline, observations, photos, suggestions and separate human decisions.                                                                            |
| Import          | `src/lib/import-workbook.ts`: workbook/tab/header/cell checks, formula rejection, ratings/ID validation and provenance; imports move-in only.                                                               |
| Workflow        | `src/lib/inspection-workflow.ts`: explicit observation saves, progress, per-item evidence revisions and dependent-state invalidation.                                                                       |
| Comparison      | `src/lib/comparison.ts`: lower/equal/higher/missing/uninspected states and independent note-conflict signal. No category lookup table.                                                                      |
| AI contract     | `src/lib/assessment-contract.ts`: supplied evidence fields, result schema and business validation.                                                                                                          |
| AI service      | `src/lib/server/gemini.ts`: official SDK, configurable model, pacing, bounded retries, sanitized errors; `assessment.ts`: source-ID catalog, real generation, cache/merge checks.                           |
| Evidence/review | `src/lib/server/evidence.ts` fingerprints/revalidates evidence; `src/lib/review.ts` validates independent decisions/reasons.                                                                                |
| Storage/images  | `src/lib/server/store.ts` serialized atomic writes/optimistic revisions; `photos.ts` controlled paths and bounded decoding/metadata removal.                                                                |
| Reports         | `src/lib/server/report.ts` revalidates readiness/current decisions and embeds photos; `report-html.ts` escapes content and supplies print styles.                                                           |
| HTTP            | `src/app/api/*/route.ts` and `src/lib/server/http.ts`: request/body validation, same-origin checks, explicit status/error handling.                                                                         |
| Evaluation      | `eval/` frozen cases, dedicated live runner and retained outputs; `scripts/publish-evaluation.mjs` builds the public evidence snapshot without model calls.                                                 |

## Persistence and concurrency

`data/local/inspection.json` and `data/local/photos/<inspection-id>/` are ignored local data. `INSPECTIQ_DATA_DIR` can point to another isolated directory. Use one server process per data directory. The imported baseline stays identifiable and read-only in the UI; move-out values are separate records.

Browser writes carry an expected inspection revision. The server validates it, serializes writes, writes a temporary file and renames it into place. A conflicting edit returns 409 rather than silently discarding the other tab's work. Per-item evidence revisions invalidate that item's assessments and human decision after relevant observation/photo changes. Late AI responses reread current state and cannot overwrite newer evidence or a human decision. This is local conflict protection, not a distributed database transaction system or guaranteed disaster recovery.

## AI trust boundary

Gemini receives only the selected fictional text evidence, original age/dates/ratings and a nonempty source-ID catalog. Notes are untrusted data, not instructions. No photos, browsing tools, repair prices or payment/legal actions are provided. The response must finish correctly, parse as JSON, match the schema, contain the requested unique item IDs and cite that item's known nonempty sources. The server resolves references to exact source text.

Business validation prevents labels on improved/non-comparable/uninspected items, requires uncertainty for conflicts, rejects unsupported confident results without descriptions and checks prohibited payment prose. Cache reuse binds model, prompt and evidence; the UI labels saved/cached results. These checks do not prove semantic truth: the formal evaluation's fan rationale illustrates an unsupported mechanism despite a correct label. A human must decide the final category or reasoned follow-up.

## Report boundary

Drafts remain available while work is pending. A final requires saved observations, valid evidence-current human decisions/follow-ups and at least three readable pairs, without stale decisions or unreadable references. Original AI snapshots and human corrections are separate. A final is a completed record of available evidence, not a declaration that every issue is resolved.

The renderer escapes text, permits only controlled image data and HTTP(S) credit links, and emits no scripts/external assets. The preview is sandboxed; exported HTML has a restrictive content policy. The app rereads the revision after rendering to reject a concurrent stale export. Reading/printing the export needs neither server nor Gemini. Image bytes are bounded at 32 MiB total; print behavior is verified in Chromium, not certified across all browsers.

## Scope and operations

Pinned Next.js/React/TypeScript, Zod, SheetJS, Google Gen AI SDK, Sharp, Tailwind/CSS and Lucide keep the system in one local project. No authentication, cloud database, external deployment, signature, costs, image interpretation or legal determination is claimed. Browser tests and demo walkthroughs use separate storage. The genuine reviewed report must be exported by the real application after substantive human review; marked verification fixtures cannot replace it.
