# InspectIQ reports

M4 adds a report workspace and downloadable standalone HTML generated from the saved inspection. M5 adds print/accessibility refinement and a separate [formal synthetic evaluation](EVALUATION.md). The user must complete genuine review before generating the submission report; the application never approves AI output automatically.

## Review and export

1. Open **Inspection report**. Check observation, review and photo-pair readiness. Draft preview/download remain available while reviews are pending.
2. Select **Review pending items**. Compare the two observations, age context, ratings, photos and cited AI evidence. Explicitly accept a supported suggestion, correct it with a reason, make a reasoned manual decision, or record a reasoned follow-up with no category. Each saved decision advances the pending queue; nothing is approved by navigation.
3. When the queue is empty, select **Open report workspace**. Resolve any remaining readiness blockers and generate final HTML.
4. Open the downloaded file independently. To produce a PDF, print from the workspace or the downloaded file. Choose Save as PDF, A4, background graphics on, and browser headers/footers off. Verify the resulting document before sharing.

Corrections retain both the human-selected category and the original AI suggestion. The sink's provisional assessment needs a reasoned decision or explicit follow-up. A follow-up counts as reviewed while remaining visibly unresolved and without a final category. It does not claim that a repair or safety issue has been resolved.

## Completion and difficult cases

| Case                                              | Export behavior                                                                                                                   |
| ------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| No saved move-out observation                     | Distinct pending inspection state; blocks final export.                                                                           |
| Explicitly recorded missing rating                | Cannot compare; no inferred value or deterioration category. The sample's items 22 and 26 remain explicit exceptions.             |
| Improvement                                       | Preserves both ratings and notes; no deterioration category. Sample item 12 records the dishwasher replacement.                   |
| Equal rating with new note evidence               | Keeps the original rating and exposes the conflict. Sample item 16 retains the new sink-chip note and human resolution/follow-up. |
| Pending or outdated human decision                | No final category; blocks final export. Reopen outdated reviews explicitly, then review the current evidence.                     |
| Outdated/invalid AI                               | Excluded from report evidence. A valid reasoned manual decision does not require a new model request.                             |
| Unsafe recorded rating                            | Prominent on-site attention notice and original observation, without an invented cause, diagnosis or automatic category.          |
| No photo pair for an individual item              | Explicit missing-photo disclosure. Three complete readable item pairs are required overall.                                       |
| Referenced image is missing, invalid or too large | Draft placeholder and blocker. Restore the file or explicitly remove its reference; do not fabricate a replacement.               |
| Gemini unavailable                                | Existing valid assessments/decisions and reports remain usable. Report generation makes no model calls.                           |

The final gate requires at least the supplied 26 items, a saved observation for every item, current valid human decisions/follow-ups for every eligible review, at least three readable item photo pairs, and no unreadable referenced photographs or invalid saved decisions. The imported sample retains all 26 original IDs and seven rooms. Counts and room collections are computed from saved data rather than copied into report results.

## Data integrity and portability

`GET /api/report` reads readiness. Same-origin `POST /api/report` takes the inspection ID, expected revision and draft/final mode. It validates stored data, recomputes evidence fingerprints, checks linked original AI snapshots and human outcome rules, reads controlled photo files, and rechecks the current revision after rendering. Concurrent inspection edits reject the export with a reload message rather than returning a stale final. Export does not write observations, decisions or assessments.

Current AI suggestions must pass the current prompt/evidence checks. A human decision's original AI snapshot may retain its recorded prompt version when its fingerprint and source-grounding checks still match the unchanged evidence. Corrections, manual decisions and follow-ups require reasons. Improved, non-comparable and uninspected items cannot acquire final deterioration categories.

The script-free HTML contains inline styles and embedded JPEG/PNG/WebP data URLs. Photos are fully decoded and checked for unexpected metadata/animation; original normalized bytes are embedded. The total image-byte budget is **32 MiB** per export. A report exceeding it remains a draft with explicit missing-image blockers; reduce/remove unnecessary photos before final generation. Individual upload limits still apply.

Source notes, model explanations, human reasons and attribution are HTML-escaped. External attribution links accept only HTTP(S), have no-referrer/opener protection, and need internet only if opened. The document's restrictive content policy blocks scripts and external asset loading. The in-app preview is sandboxed with scripts disabled. The exported document contains fictional inspection evidence, not local storage paths, credentials or original upload filenames.

## Verification and limits

M4 tests use an isolated inspection marked `verificationOnly: true`. This flag cannot be changed by report requests. Test exports show **VERIFICATION ONLY**, identify automated decisions individually and retain verification text in print page footers. These artifacts are ignored under `tmp/` and are not submission deliverables. The genuine local record remains byte-for-byte unchanged with 19 genuine Gemini assessments and zero human decisions at the M4 handoff.

Verified in Chromium: all 26 items/seven rooms/six decoded photographs, human correction versus original AI, missing ratings, improvement, conflict/follow-up, unsafe flags, hostile text escaping, final gating, stale evidence, mobile widths, offline reopening after all app servers stopped, and A4 PDF rendering. M5 reduced the same final verification fixture from **20 to 15 tagged A4 pages**, retaining every item, room, source observation, decision, AI explanation, photo and permission. Print uses compact full-width review panels, smaller uncropped photos and two-column credits; supporting fields point to the exact values already printed in the source tables/header rather than duplicate their quotations. Full quotations remain visible in HTML. Every final page was rendered and inspected, with representative pages checked at full size. The flexible 8–12-page target was not reached; item grouping and readability were retained. Actual human decisions may change the final page count. See [VERIFICATION.md](VERIFICATION.md) for counts and checks.

Only Chromium and emulated viewports have been exercised. Other print engines and physical devices may differ. PDFs contain selectable text and embedded/subset fonts, but no PDF/UA accessibility certification is claimed. Source-photo credits and illustrative limitations remain in the document; the photos are not actual historical inspection evidence. Reports make no payment, liability or legal determination. The genuine final submission artifact is deferred until substantive human review and M6 release preparation.
