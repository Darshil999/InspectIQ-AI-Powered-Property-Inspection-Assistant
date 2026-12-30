import Link from "next/link";
import {
  ArrowLeft,
  ArrowDownToLine,
  CheckCircle2,
  FlaskConical,
  ShieldCheck,
  AlertTriangle,
} from "lucide-react";
import results from "../../../public/evaluation/summary.json";
import { formatTimestamp } from "@/lib/domain";
import { labelNames } from "@/lib/comparison";

export const metadata = { title: "AI evaluation | InspectIQ" };
export default function EvaluationPage() {
  const metrics = results.summary,
    semantic = results.semanticReview;
  const categoryNames = {
    normal_wear: "Normal wear",
    damage: "Damage",
    maintenance: "Maintenance",
  };
  return (
    <div className="evaluation-page">
      <header className="evaluation-header">
        <Link className="evaluation-brand" href="/">
          Inspect<span>IQ</span>
        </Link>
        <Link className="button button-secondary" href="/?view=comparison">
          <ArrowLeft size={16} /> Back to inspection
        </Link>
      </header>
      <main id="main" className="evaluation-main">
        <div className="evaluation-intro">
          <span className="eyebrow">
            <FlaskConical size={15} /> MEASURED, WITH LIMITS
          </span>
          <h1>AI evidence you can inspect.</h1>
          <p>
            One preregistered synthetic evaluation. Real Gemini requests, retained results and a
            separate review of the explanations.
          </p>
          <div className="evaluation-run">
            <span>{results.model}</span>
            <span>{results.promptVersion}</span>
            <span>{formatTimestamp(results.evaluatedAt)} ET</span>
          </div>
        </div>
        <section className="evaluation-metrics" aria-label="Measured evaluation results">
          <article>
            <span>Clear-case classifications</span>
            <strong>
              {metrics.clearCorrect}
              <small>/{metrics.clearCases}</small>
            </strong>
            <p>
              {Math.round(metrics.clearAccuracy * 100)}% on {metrics.clearCases} synthetic examples.
              Three per category.
            </p>
          </article>
          <article>
            <span>Live edge-case handling</span>
            <strong>
              {metrics.liveEdgesPass}
              <small>/{metrics.liveEdgeCases}</small>
            </strong>
            <p>Conflict, ambiguity, absent notes and injected instructions.</p>
          </article>
          <article>
            <span>Grounded explanations</span>
            <strong>
              {semantic.groundedExplanations}
              <small>/{semantic.reviewedAssessments}</small>
            </strong>
            <p>Conservative developer review; one unsupported mechanism claim.</p>
          </article>
          <article>
            <span>Deterministic safety gates</span>
            <strong>
              {metrics.deterministicPass}
              <small>/{metrics.deterministicCases}</small>
            </strong>
            <p>Missing baseline and improvement excluded before AI calls.</p>
          </article>
        </section>
        <div className="evaluation-columns">
          <section className="panel evaluation-panel">
            <h2>Classification by category</h2>
            <p>
              Developer-defined references, not an official answer key. All nine clear cases remain
              in the denominator.
            </p>
            <table>
              <caption className="sr-only">Correct classifications by expected category</caption>
              <thead>
                <tr>
                  <th scope="col">Expected category</th>
                  <th scope="col">Correct / tested</th>
                  <th scope="col">Observed result</th>
                </tr>
              </thead>
              <tbody>
                {Object.entries(metrics.categoryResults).map(([label, score]) => (
                  <tr key={label}>
                    <th scope="row">{categoryNames[label as keyof typeof categoryNames]}</th>
                    <td>
                      {score.correct} / {score.total}
                    </td>
                    <td>
                      <span
                        className={
                          score.correct === score.total
                            ? "evaluation-pass"
                            : "evaluation-caution-text"
                        }
                      >
                        <CheckCircle2 size={15} />{" "}
                        {score.correct === score.total ? "Matched reference" : "Includes failures"}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="evaluation-fineprint">
              These are model classification results. The two deterministic exclusions are reported
              separately and do not increase classification accuracy.
            </p>
          </section>
          <section className="panel evaluation-panel">
            <h2>What the run actually used</h2>
            <dl className="evaluation-facts">
              <div>
                <dt>Cases / fresh AI cases</dt>
                <dd>
                  {metrics.totalCases} / {metrics.liveAttempted}
                </dd>
              </div>
              <div>
                <dt>Provider requests / retries</dt>
                <dd>
                  {metrics.providerAttempts} / {metrics.transientRetries}
                </dd>
              </div>
              <div>
                <dt>Valid structured responses</dt>
                <dd>
                  {metrics.wireValidatedResponses} / {metrics.providerAttempts}
                </dd>
              </div>
              <div>
                <dt>Accepted, source-validated assessments</dt>
                <dd>
                  {metrics.acceptedCases} / {metrics.liveCases}
                </dd>
              </div>
              <div>
                <dt>Rejected batches / API failures</dt>
                <dd>
                  {metrics.rejectedBatches} / {metrics.providerFailures}
                </dd>
              </div>
              <div>
                <dt>API latency, excluding pacing</dt>
                <dd>
                  {(results.latencyMs.min! / 1000).toFixed(2)}–
                  {(results.latencyMs.max! / 1000).toFixed(2)} s
                </dd>
              </div>
              <div>
                <dt>SDK-reported tokens, input / output</dt>
                <dd>
                  {metrics.inputTokens.toLocaleString("en-CA")} /{" "}
                  {metrics.outputTokens.toLocaleString("en-CA")}
                </dd>
              </div>
            </dl>
            <p className="evaluation-fineprint">
              Four paced batches; {metrics.totalTokens.toLocaleString("en-CA")} total tokens. Exact
              project quotas and free-tier eligibility are not measured by this benchmark.
            </p>
          </section>
        </div>
        <section className="evaluation-limitation" aria-labelledby="evaluation-caution">
          <AlertTriangle size={22} />
          <div>
            <h2 id="evaluation-caution">
              A correct label can still have an overconfident explanation.
            </h2>
            <p>
              In E9, Gemini selected the expected maintenance category, but described the fan fault
              as “ordinary wear of a working component.” The notes establish rattling and poor
              rotation, not that mechanism. Our conservative semantic review flags this as
              unsupported. Two rationales also describe age at move-in imprecisely.
            </p>
            <p>
              The original result is retained. The classifier was not tuned or rerun to obtain a
              better score. Human review of each actual inspection remains essential.
            </p>
          </div>
        </section>
        <section className="panel evaluation-panel">
          <h2>Every case, including the exceptions</h2>
          <p>
            15 synthetic cases: nine clear classifications, four live edge cases and two application
            gates. Expected outcomes were frozen before the requests.
          </p>
          <p className="evaluation-table-hint">
            Swipe or scroll the table to see expectation checks and rationale findings.
          </p>
          <div
            className="evaluation-table-scroll"
            tabIndex={0}
            role="region"
            aria-label="Case-level results, scroll horizontally if needed"
          >
            <table className="evaluation-case-table">
              <caption className="sr-only">
                All preregistered cases and actual observed outcomes
              </caption>
              <thead>
                <tr>
                  <th scope="col">Case</th>
                  <th scope="col">Observed outcome</th>
                  <th scope="col">Expectation check</th>
                  <th scope="col">Rationale review</th>
                </tr>
              </thead>
              <tbody>
                {results.caseResults.map((c) => (
                  <tr key={c.id}>
                    <th scope="row">
                      <strong>
                        {c.id} · {c.name}
                      </strong>
                      <small>
                        {c.group === "deterministic"
                          ? "Application gate · no AI call"
                          : c.group === "clear"
                            ? "Clear AI case"
                            : "Live AI edge case"}
                      </small>
                    </th>
                    <td>
                      {c.label
                        ? labelNames[c.label as keyof typeof labelNames]
                        : c.change === "improved"
                          ? "Improved · no category"
                          : c.change === "cannot_compare"
                            ? "Cannot compare · no category"
                            : "No category"}
                      <small>
                        {c.status === "not_sent"
                          ? "Excluded before model request"
                          : c.status.replaceAll("_", " ")}
                      </small>
                    </td>
                    <td>
                      <span className={c.passed ? "evaluation-pass" : "evaluation-caution-text"}>
                        {c.passed ? "Met frozen expectation" : "Did not meet expectation"}
                      </span>
                    </td>
                    <td>
                      {c.semantic ? (
                        c.semantic.grounded ? (
                          <span>
                            Grounded{["E7"].includes(c.id) ? " · age wording caveat" : ""}
                          </span>
                        ) : (
                          <span className="evaluation-caution-text">
                            Unsupported mechanism claim
                          </span>
                        )
                      ) : c.group === "deterministic" ? (
                        "Deterministic; not model performance"
                      ) : (
                        "No accepted rationale / not reviewed"
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
        <section className="panel evaluation-panel">
          <h2>Use this evidence with the right limits.</h2>
          <ul className="evaluation-limit-list">
            {results.limitations.map((limit) => (
              <li key={limit}>{limit}</li>
            ))}
          </ul>
          <p>
            <ShieldCheck size={16} className="evaluation-inline-icon" /> AI suggestions never become
            final inspection labels automatically. Corrections and reasoned follow-up remain
            separate human decisions.
          </p>
          <div className="evaluation-downloads">
            <a className="button button-secondary" href="/evaluation/results.json" download>
              <ArrowDownToLine size={16} /> Download cases and actual results
            </a>
            <a className="button button-secondary" href="/evaluation/methodology.md" download>
              Read evaluation methodology
            </a>
          </div>
          <p className="evaluation-fineprint">
            Reproduce with <code>npm.cmd run eval:live</code>. This makes fresh requests and
            consumes quota. A runner pass means results were recorded; it does not mean every model
            explanation passed.
          </p>
        </section>
      </main>
      <footer className="evaluation-footer">
        InspectIQ · Fictional data · Gemini for classification · Codex for development
      </footer>
    </div>
  );
}
