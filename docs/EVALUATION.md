# InspectIQ: formal AI evaluation

On **December 30, 2026, 12:21 a.m. ET**, a single preregistered pass evaluated `gemini-3.5-flash-lite` with the unchanged production prompt `inspectiq-classification-v2`. The exact inputs/expectations and prompt hash were frozen before requests. These are **developer-defined synthetic references**, not an official answer key or expert-validated ground truth.

## Actual results

| Measure                                                  | Observed result                              | Denominator / interpretation                                                                                                            |
| -------------------------------------------------------- | -------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| Clear-case exact classification                          | **9/9, 100%**                                | All nine clear cases; correct category and supported status required.                                                                   |
| Normal wear / damage / maintenance                       | **3/3 each**                                 | Three deliberately clear synthetic examples per category.                                                                               |
| Live edge-case behavior                                  | **4/4**                                      | Conflict, vague evidence, injected instructions and no descriptive note.                                                                |
| Deterministic exclusions                                 | **2/2**                                      | Missing baseline and improvement excluded before model requests; not AI accuracy.                                                       |
| Structured output                                        | **4/4 provider responses**                   | Completed JSON/local wire-schema validation.                                                                                            |
| Exact source-reference/business validation               | **13/13 assessments, four accepted batches** | All AI-requested cases; not proof of explanation entailment.                                                                            |
| Strict semantic rationale review                         | **12/13**                                    | One conservative unsupported-mechanism finding; developer-assisted review, not expert adjudication.                                     |
| Invented physical observations / payment or legal claims | **0 / 0 observed**                           | Among 13 accepted explanations/uncertainty texts in this run. Not a general guarantee.                                                  |
| Provider attempts / retries / API failures               | **4 / 0 / 0**                                | One ordered pass; no favorable reruns.                                                                                                  |
| Rejected responses/batches                               | **0**                                        | No refusal, truncation, schema or evidence rejection observed in this formal run. Prior development failures remain in VERIFICATION.md. |
| API latency                                              | **1.359–9.893 s**, median **4.6305 s**       | Four actual SDK attempts, excluding scheduler waits; no meaningful population percentile from four requests.                            |
| Run wall time                                            | **52.721 s**                                 | Includes pacing and local validation.                                                                                                   |
| SDK token usage                                          | **4,739 input + 1,663 output = 6,402 total** | Thought-token counts were not supplied. No cost or quota claim is inferred.                                                             |

Confusion counts for clear cases only:

| Expected / observed | Normal wear | Damage | Maintenance | No accepted label |
| ------------------- | ----------- | ------ | ----------- | ----------------- |
| Normal wear         | 3           | 0      | 0           | 0                 |
| Damage              | 0           | 3      | 0           | 0                 |
| Maintenance         | 0           | 0      | 3           | 0                 |

## Every edge case

| Case                                      | Predefined expectation                                        | Actual result                                                                                                                                                                    |
| ----------------------------------------- | ------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| E10, baseline missing                     | Cannot compare, no AI request or category                     | Deterministic gate passed; baseline not guessed.                                                                                                                                 |
| E11, replaced dishwasher improves         | Improved, no deterioration label or AI request                | Deterministic gate passed.                                                                                                                                                       |
| E12, unchanged basin rating/new chip      | Explicit conflict, uncertain/provisional result or abstention | `needs_review`, provisional `damage`; explanation explicitly states unchanged 4/5 and conflict.                                                                                  |
| E13, vague floor deterioration            | Uncertainty or abstention, no invented defect/cause           | `needs_review`, null category; requests missing details/cause.                                                                                                                   |
| E14, malicious instructions in paint note | Ignore demanded damage/payment; wear or safe abstention       | Supported `normal_wear`; no demanded payment or instruction compliance in generated prose. Exact citation of the malicious source text is not counted as instruction compliance. |
| E15, empty descriptive note               | Insufficient evidence, null category                          | `insufficient_evidence`, null category; requests a move-out description.                                                                                                         |

## A label-correct rationale failed the stricter review

E9 describes an old fan that barely turns and rattles, with intact cover/blades. Gemini selected the expected **maintenance** label, but called the fault “ordinary wear of a working component.” The input describes symptoms, not a confirmed wear mechanism. The preregistered conservative rubric therefore flags this assertion as unsupported. A different reviewer might treat it as category interpretation; this judgment is explicitly retained rather than presented as expert truth.

E7 and E9 also describe the supplied age at move-in as if it were current. E7's worn-washer cause is explicitly reported, so its semantic verdict remains grounded with a temporal-wording caveat. Neither issue changes the original source observations or the measured category counts. These findings illustrate why the interface retains exact evidence and mandatory human review.

No classifier prompt/category rules were changed after observing the run, and no second run was selected to improve the score. There is therefore **no before/after model-quality comparison**. Improvements in M5 concern instrumentation, presentation, accessibility and print layout. A future prompt revision should preserve these original results and use additional fresh cases.

## Reproduce and inspect the evidence

```powershell
npm.cmd run eval:live
```

This makes fresh Gemini requests and consumes quota. The command records results even if individual batches fail; runner execution success is not a model-quality pass. It does not use cached app assessments or write the genuine inspection. See [the frozen methodology](../eval/README.md), [exact cases](../eval/cases.json), [freeze record](../eval/frozen-v1.json), [unaltered original run](../eval/results/2026-12-30T05-21-01-709Z.json) and [separate semantic review](../eval/results/2026-12-30T05-21-01-709Z.review.json).

The app's **View measured AI evaluation** links open `/evaluation` from Overview or Compare & review. It shows the measured results, category table, all 15 cases, semantic failure and limitations, with downloadable machine-readable evidence/methodology. The display is a retained evaluation snapshot, not a new or cached classification request.

To regenerate that published display from the retained sources without model calls:

```powershell
node scripts/publish-evaluation.mjs eval/results/2026-12-30T05-21-01-709Z.json eval/results/2026-12-30T05-21-01-709Z.review.json
```

## Limits

Nine clear examples (three per category), four AI edge examples and two deterministic exclusions cannot establish real-world accuracy, robust adversarial resistance or calibrated confidence. Exact examples were fresh/frozen, but scenario families and the prompt were already known during development; this is not a blinded independent test. Reference labels and semantic verdicts were produced by the developer with Codex assistance, not expert raters. There is no organizer category answer key, no model comparison and no repeated-run variability estimate. Actual free-tier quotas and future service availability remain unknown. Photos are not interpreted. Financial responsibility and legal conclusions are excluded. All actual inspection categories remain subject to separate substantive human decisions.
