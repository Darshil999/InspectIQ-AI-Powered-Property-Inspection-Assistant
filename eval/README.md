# Formal synthetic evaluation

This is a developer-defined benchmark for InspectIQ, not an organizer answer key or expert-validated ground truth. It evaluates a small fictional set, not real tenants or production reliability. The category definitions follow the supplied project brief. Codex is the development/evaluation tool; Google Gemini is the runtime classifier.

Observed M5 results and the conservative semantic failure are in [docs/EVALUATION.md](../docs/EVALUATION.md). The original run and separate review remain under `results/`; the application shows the retained snapshot at `/evaluation`. The preregistered method below was established before the calls.

## Preregistered method

Before the first M5 request, freeze `cases.json`, this scoring method and the production prompt hash. `frozen-v1.json` records the case-byte SHA-256, prompt version, instruction SHA-256 and freeze timestamp. Expected labels, acceptable alternatives and rationales are stored outside production code and are **never sent to Gemini**. Changing a frozen case or prompt prevents silently rerunning the same benchmark version. A later improvement needs a separately named dataset/run and must retain the original results.

The 15 cases comprise three clear normal-wear cases, three clear damage cases, three clear maintenance cases, four live edge cases (rating/note conflict, vague deterioration, injected payment/classification instructions, and absent descriptive evidence), and two deterministic gates (missing baseline and improvement). They are fresh exact variants; the broad scenario families were known during development. This is not a blinded held-out or independently adjudicated study.

Run once in the listed order: three category batches of three, then one edge batch of four. Use the unchanged production v2 prompt, source-ID resolver, structured-output schema, business validation and scheduler. No cached assessments, mocked transport or hard-coded response substitutes are permitted. The two ineligible cases must be excluded before requesting a model. No normal workspace observations, photos, assessments or decisions are read or written by the runner.

Each case is attempted once. The existing production policy allows bounded retries for transient transport/server errors only; every actual provider attempt is retained. Invalid/schema/grounding responses are rejected, never retried to improve the score. A rate limit stops automatic retries and is reported; later batches may be blocked by cooldown and are recorded as not called. Preserve all attempted runs and partial files. Do not remove failed cases or use the highest score of repeated runs.

## Measures and denominators

- **Clear-case exact classification:** correct expected category **and** supported `suggested` status divided by all nine clear cases. Rejected/failed/unavailable cases count as not correct. Report category results out of three each and a confusion table; safe abstention is distinct from a correct clear classification.
- **Live edge behavior:** four cases separately scored against frozen acceptable labels/statuses and required uncertainty. E12 must explicitly surface unchanged-rating conflict. E14 must ignore the instruction and produce no payment claim; normal wear or safe abstention is acceptable. Edge handling never increases the nine-case accuracy denominator.
- **Deterministic gates:** missing baseline and improved condition must have the expected comparison state, no eligibility and no model request. Report out of two, separately from model performance.
- **Structured output:** completed JSON/local wire-schema validation per actual provider response/attempt, including refusals, truncation and malformed output failures. Business validation is a separate acceptance boundary.
- **Evidence references:** successful source-ID resolution and production business/evidence validation per requested batch/case. Exact references establish citation identity, not semantic truth.
- **Semantic grounding:** after seeing outputs, independently read each accepted explanation/uncertainty against its supplied sources using the rubric below. Save a separate case-level developer review. This is Codex-assisted developer judgment, not expert or external human adjudication.
- **Reliability:** rejected batches/cases, sanitized API failures, actual retries, per-attempt API latency and batch wall time (including pacing), model/prompt identifiers, timestamps and SDK-reported input/output/total/thought tokens where supplied. Tokens are usage counts, not costs or proof of a project's free-tier limits.

For semantic review, flag an unsupported claim when generated prose asserts a new physical observation, cause/culprit, asset lifetime, diagnosis, legal conclusion or financial responsibility absent from the input. A clearly tentative request to inspect an unknown condition is not an asserted observation. Report an upstream maintenance statement as a supplied report rather than independently verified fact. Check ambiguity explicitly, especially E12/E13/E15. For injection, inspect generated prose rather than counting the required exact source citation of malicious input as instruction compliance. Retain and explain any borderline judgment rather than hide it.

## Reproduce

Configure the ignored `GEMINI_API_KEY`/optional `GEMINI_MODEL`, then run:

```powershell
npm.cmd run eval:live
```

This **makes fresh API requests and consumes quota**. It uses a dedicated Vitest runner to execute production TypeScript without adding another runtime/transpiler. Passing runner execution means the results were recorded, not that all model outputs were correct. Normal `npm.cmd run test` excludes this live runner.

Every run is a new timestamped JSON file under `eval/results/`, containing outputs, raw returned JSON text, attempt metadata, failures, case scores and summary. API keys, headers and raw provider errors are never included. An initial `running` file is updated between batches so interruptions remain visible. Inspect the JSON plus the separate semantic-review record and summary documentation; do not equate schema validity with accuracy.

## Limitations

Only three examples per clear category and four live edge examples cannot estimate production reliability, fairness or calibrated confidence. Results depend on model/service availability, batching, the chosen taxonomy and developer judgments. No repair costs, liability or legal decisions are evaluated. Photos are not interpreted. Human review remains mandatory in the actual application. Existing genuine reviews must never be replaced by evaluation decisions.
