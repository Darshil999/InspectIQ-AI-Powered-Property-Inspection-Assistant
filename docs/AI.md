# InspectIQ AI behavior and evidence

Runtime provider: **Google Gemini**, official `@google/genai` SDK. Configurable model: `GEMINI_MODEL`; verified current default `gemini-3.5-flash-lite`. Development tool: **Codex**. No OpenAI runtime SDK or substitute classifier is used. No API key reaches browser code. The app sends only fictional text evidence; photos are illustrative and are not analyzed.

## Deterministic work and model work

`comparison.ts` matches by stable item ID and compares the original ratings without modifying them. A lower rating is deteriorated, equal is the same rating, higher is improved, a recorded missing rating means cannot compare, and an absent observation means uninspected. The completed supplied sample yields 18/5/1/2 respectively, with zero uninspected. This arithmetic is not AI classification accuracy.

Normalized note differences are a separate signal. Casing, punctuation and whitespace differences are ignored. New text on an equal-rating item flags a potential conflict; a shorter note already contained in the baseline does not independently establish a new issue. This catches the sink chip while preserving its equal rating and avoids flagging the countertop's repeated light scratches as a new defect. It is a conservative text heuristic, not a semantic determination that a defect occurred.

Only deteriorated items and comparable equal-rating note conflicts are eligible for assessment/review. Improved, missing-rating and uninspected items are rejected before a model call and cannot receive a final deterioration label through the review API. The sample has 19 review candidates. An explicit follow-up counts as a recorded review, but has no final category.

Gemini interprets descriptive evidence and context to propose normal wear, damage or maintenance. It can return a provisional assessment requiring review or abstain for insufficient evidence. A rating decline alone cannot select a category. The explanation must avoid inventing observations, causes, payment responsibility or legal conclusions. No numerical confidence percentage is displayed.

## Request and validation boundary

The system instruction defines the task/category criteria and treats inspection text as untrusted data. Item names, age descriptions and notes are JSON data, never instructions. No tools, browsing, image analysis, financial actions or legal decision features are enabled for the model.

The current contract/prompt version is `inspectiq-classification-v2`. Each request includes the item ID, room/name, deterministic change state, note-conflict flag and a catalog of nonempty source fields:

- Original age at move-in.
- Move-in note, when nonempty.
- Saved move-out note, when nonempty.
- Both original numeric ratings.
- Both dates and the calendar tenancy duration (835 days for the supplied sample).

The schema constrains item IDs/status/categories and an array of source IDs. Gemini selects those IDs. The server resolves them to the exact supplied text; it does not ask the model to recreate a quote or invent missing content. The persisted assessment includes label, status, model-generated explanation/uncertainty, resolved evidence, model, run ID, prompt version, timestamp and evidence fingerprint/revision. A reviewer can see the actual input text supporting a suggestion.

Validation checks JSON/schema completion, exact expected item coverage, duplicate/unknown IDs, allowed statuses/categories, source ownership/nonemptiness, unique references, quoted-text identity and business eligibility. A supported suggestion needs one category. A category needs a move-out observation and at least one age/rating/date source. An equal-rating note conflict must remain uncertain or insufficient; absent descriptive notes cannot produce a category. Common payment/responsibility statements are rejected from explanations. Invalid/incomplete/refused outputs are not cached as successful classifications.

Gemini rejected the initial deeply constrained schema during development. The provider schema therefore retains shape, required fields, enums/nullability and small nonempty-string constraints while the full local Zod schema enforces ranges, lengths and collection bounds. The source-ID contract replaced generated quotes after actual empty-quote failures. Strict local validation was retained; no invalid response was accepted to make a test pass. See VERIFICATION.md for the failures and subsequent results. [Google's structured-output documentation](https://aistudio.google.com/docs/structured-output) describes the supported JSON-schema interface; schema conformity still needs application-level validation.

Exact citations establish a reference to supplied text, **not** the truth of every interpretation or explanation. Human review and the separate M5 semantic evaluation address that limit. Do not treat a schema-valid response as an automated final finding.

## Quota, caching and concurrency

Generation uses the shared Gemini scheduler: default 15-second spacing, batches of up to six in the UI, at most two transient retries, 25-second SDK request timeout per attempt and no automatic quota retries. A 429 starts a cooldown; attempts during the active cooldown fail promptly with a retry interval. Missing credentials/authentication/model/invalid-output failures never become synthetic successful responses. Exact project RPM/TPM/RPD are not known from the API-key check; application pacing is not a statement of Google's active quotas or free-tier billing status.

Validated results persist in the local inspection record. Cache keys bind to the current evidence values/revision, item ID, dates, age, relevant photo metadata, model and prompt version. Cache hits are revalidated and return without calling Gemini. The UI distinguishes newly generated, saved and explicitly reused cached assessments. A local inspection-level lock prevents duplicate simultaneous generation requests. The app does not silently switch providers/models or enable paid billing.

After a response, the server rereads the latest record. It merges only results whose evidence and human-decision state are unchanged; unrelated edits are retained. Changed/replaced inspections or newly recorded human decisions cause late results to be discarded. Atomic revision-checked writes retry only the local merge when a different browser wins a write race; this does not repeat model generation. A failed local save is reported as storage failure, not model success or invalid output.

## Human authority and M4 data

The workbook associates damage with tenant use beyond ordinary wear and maintenance with a repair need. The app describes the observed condition category; it does not establish who caused it, legal responsibility or who pays. When evidence cannot support a category/cause, retain uncertainty or reasoned follow-up. A damage suggestion is not proof of tenant causation. This distinction preserves the brief's prohibition on financial/legal determinations and the human's final judgment.

A supported current suggestion can be accepted. A correction changes its category and requires a reason. An uncertain same-category confirmation or a decision without an AI suggestion is explicitly manual and requires a reason. Follow-up requires a reason and no category. A reviewer can edit or reopen a saved decision.

Human decisions are stored separately from AI suggestions. `originalSuggestion` retains the exact suggestion snapshot associated with the decision, including its model/run/evidence. The M4 report uses the **human decision label/outcome**, not the AI label as an automatic final category. A follow-up remains a visible exception, with no category. Items outside the deterioration/conflict review set must not be labeled. Evidence edits remove that item's stale suggestion, failed-attempt state and human decision; other items are preserved.

Report generation independently revalidates source grounding, evidence fingerprints, decision eligibility and correction/manual/follow-up reasons. The original AI snapshot linked to a genuine decision may keep its recorded prompt version when its unchanged evidence and fingerprint still validate. Outdated or invalid suggestions/decisions are excluded, and invalid decisions block final export until explicitly reopened and reviewed. Reports make no Gemini request and remain usable with existing valid evidence or reasoned manual decisions during provider unavailability. The report's pending-review queue advances only after an explicit per-item human action. Isolated final-export tests are prominently marked verification-only; no test decisions are inserted into the genuine inspection.

## Verification versus evaluation

M3 ran genuine classifications of the supplied inspection, and development guard inputs for absent descriptions, vague evidence and an instruction-like note. These are integration/development checks, not an accuracy study. Some development requests failed validation and were correctly rejected; those failures are recorded. M3 does not establish a classification-accuracy percentage.

Offline unit tests use explicitly marked transport/result doubles for failure and concurrency behavior. Offline browser tests use two genuine recorded output fixtures, verified against identical evidence/model/prompt fingerprints, with an empty live API key. These fixtures are never imported by production code. The opt-in live test uses the actual provider and isolated temporary storage.

M5 froze 15 exact synthetic inputs/expectations and the production prompt hash before its single live pass. Nine clear cases matched their developer-defined labels (3/3 per category); four live edge cases met expected ambiguity/injection/missing-evidence behavior. Two deterministic exclusions were checked separately. Four fresh requests produced 13 accepted source-validated assessments, with no retries, rejected responses or API failures in this formal run. These results do not erase the earlier M3 development failures.

Conservative developer semantic review judged 12/13 explanations grounded. E9's maintenance label matched the reference, but its explanation asserted a component-wear mechanism not established by the fan symptoms. E7/E9 also used supplied age-at-move-in wording imprecisely. Exact source citations therefore do not guarantee that prose is fully entailed. The prompt/classification rules were retained, the original run was preserved, and no favorable rerun or before/after accuracy claim was made. Human review remains mandatory.

See [EVALUATION.md](EVALUATION.md) for case-level results, the confusion table, token/latency counts, limitations and reproduction command. Developer-defined expectations and Codex-assisted semantic review are not organizer answers or expert ground truth. The fresh exact cases share known scenario families with development; this is not a blinded held-out study. A small fictional set cannot establish production reliability.
