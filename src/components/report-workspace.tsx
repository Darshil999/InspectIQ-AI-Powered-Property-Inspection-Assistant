"use client";

import { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  Download,
  ExternalLink,
  FileText,
  LoaderCircle,
  Printer,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import type { Inspection } from "@/lib/domain";
import { formatTimestamp } from "@/lib/domain";
import type { ReportMode, ReportReadiness } from "@/lib/server/report";

type ReportResponse = {
  html: string;
  filename: string;
  readiness: ReportReadiness;
  snapshot: {
    inspectionId: string;
    revision: number;
    mode: ReportMode;
    generatedAt: string;
    reportId: string;
  };
};
type Props = {
  inspection: Inspection;
  onUpdate: (inspection: Inspection) => void;
  onOpenReviews: (itemId?: number, pendingOnly?: boolean) => void;
  onOpenItem: (itemId: number) => void;
  onOpenPhotos: () => void;
};
function saveHtml(result: ReportResponse) {
  const url = URL.createObjectURL(new Blob([result.html], { type: "text/html;charset=utf-8" }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = result.filename;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

export function ReportWorkspace({
  inspection,
  onUpdate,
  onOpenReviews,
  onOpenItem,
  onOpenPhotos,
}: Props) {
  const [result, setResult] = useState<ReportResponse | null>(null),
    [status, setStatus] = useState<ReportReadiness | null>(null);
  const [busy, setBusy] = useState(true),
    [error, setError] = useState<string | null>(null),
    [notice, setNotice] = useState<string | null>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  useEffect(() => {
    const controller = new AbortController();
    async function initial() {
      try {
        const response = await fetch("/api/report", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            inspectionId: inspection.id,
            expectedRevision: inspection.revision,
            mode: "draft",
          }),
          signal: controller.signal,
        });
        const data = await response.json();
        if (!response.ok) {
          setError(data.error ?? "The draft could not be prepared.");
          return;
        }
        setResult(data);
        setStatus(data.readiness);
      } catch {
        if (!controller.signal.aborted)
          setError("The report could not reach the application. Reload saved data and retry.");
      } finally {
        if (!controller.signal.aborted) setBusy(false);
      }
    }
    void initial();
    return () => controller.abort();
  }, [inspection.id, inspection.revision]);
  async function generate(mode: ReportMode, download = false) {
    if (busy) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const response = await fetch("/api/report", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          inspectionId: inspection.id,
          expectedRevision: inspection.revision,
          mode,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        if (data.readiness) setStatus(data.readiness);
        setError(data.error ?? "The report could not be generated.");
        return;
      }
      setResult(data);
      setStatus(data.readiness);
      if (download) saveHtml(data);
      setNotice(
        mode === "final"
          ? inspection.verificationOnly
            ? "Final verification HTML downloaded. It is prominently marked as automated test data, not genuine human review."
            : "Final HTML downloaded from the current validated inspection and saved human decisions."
          : download
            ? "Draft HTML downloaded. It remains clearly marked as not final."
            : "Draft refreshed from the current saved evidence. No reviews were approved.",
      );
    } catch {
      setError(
        "The report could not reach the application. Your saved inspection and reviews remain unchanged.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function reload() {
    if (busy) return;
    setError(null);
    try {
      const response = await fetch("/api/inspection", { cache: "no-store" });
      const data = await response.json();
      if (!response.ok || !data.inspection) throw Error();
      if (data.inspection.revision === inspection.revision) await generate("draft");
      else onUpdate(data.inspection);
    } catch {
      setError(
        "The latest saved inspection could not be reloaded. Check the connection and retry.",
      );
    }
  }
  async function reopenInvalid(itemId: number) {
    if (
      !window.confirm(
        "Reopen this outdated decision? Original observations stay unchanged; invalid AI artifacts will be discarded.",
      )
    )
      return;
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/reviews", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          inspectionId: inspection.id,
          expectedRevision: inspection.revision,
          itemId,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        setError(data.error ?? "The outdated review could not be reopened.");
        return;
      }
      onUpdate(data.inspection);
    } catch {
      setError("The review could not reach the application. Reload and retry.");
    } finally {
      setBusy(false);
    }
  }
  function print() {
    try {
      frame.current?.contentWindow?.focus();
      frame.current?.contentWindow?.print();
    } catch {
      setError(
        "Open the standalone preview or download the HTML, then use the browser's Print command.",
      );
    }
  }
  function open() {
    if (!result) return;
    const url = URL.createObjectURL(new Blob([result.html], { type: "text/html;charset=utf-8" }));
    window.open(url, "_blank", "noopener,noreferrer");
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }
  const remaining = status?.pendingReviewIds.length ?? 0;
  return (
    <div className="report-workspace">
      {inspection.verificationOnly && (
        <div className="report-verification-notice" role="status">
          <AlertCircle size={20} />
          <strong>
            Verification workspace: decisions are automated test fixtures, not genuine human
            reviews. All exports are marked VERIFICATION ONLY.
          </strong>
        </div>
      )}
      <div className="report-workspace-grid">
        <aside className="report-controls">
          <section className="panel report-readiness" aria-label="Report readiness">
            <div className="report-readiness-heading">
              <span className="report-icon">
                <FileText size={22} />
              </span>
              <div>
                <span className="eyebrow">YOUR REPORT</span>
                <h2>{status?.ready ? "Ready to export" : "Complete the record"}</h2>
              </div>
            </div>
            <p className="report-readiness-intro">
              Every original item stays in the report. Final categories come from your saved
              decisions.
            </p>
            {status ? (
              <>
                <ul className="readiness-checks">
                  <li className={status.recorded === status.total ? "complete" : "incomplete"}>
                    <CheckCircle2 size={17} />
                    <div>
                      <strong>
                        {status.recorded}/{status.total} items recorded
                      </strong>
                      <small>
                        {status.uninspectedIds.length
                          ? "Save a rating or explicit not-checked reason."
                          : "Missing ratings stay explicit; none are inferred."}
                      </small>
                    </div>
                  </li>
                  <li
                    className={
                      status.reviewed === status.reviewRequired ? "complete" : "incomplete"
                    }
                  >
                    <ClipboardCheck size={17} />
                    <div>
                      <strong>
                        {status.reviewed}/{status.reviewRequired} reviews recorded
                      </strong>
                      <small>
                        {remaining
                          ? `${remaining} decisions still need your review.`
                          : "Categories or reasoned follow-up are recorded."}
                      </small>
                    </div>
                  </li>
                  <li
                    className={
                      status.photoPairs >= 3 && !status.missingPhotoIds.length
                        ? "complete"
                        : "incomplete"
                    }
                  >
                    <CheckCircle2 size={17} />
                    <div>
                      <strong>{status.photoPairs}/3 required photo pairs</strong>
                      <small>
                        {status.missingPhotoIds.length
                          ? `${status.missingPhotoIds.length} referenced image(s) unavailable.`
                          : "Readable images will be embedded in the HTML."}
                      </small>
                    </div>
                  </li>
                </ul>
                <progress
                  value={status.recorded + status.reviewed + Math.min(3, status.photoPairs)}
                  max={status.total + status.reviewRequired + 3}
                  aria-label="Report completion"
                />
                {remaining > 0 && (
                  <button
                    className="button button-primary review-pending-button"
                    disabled={busy}
                    onClick={() => onOpenReviews(status.pendingReviewIds[0], true)}
                  >
                    Review pending items ({remaining}) <ArrowRight size={15} />
                  </button>
                )}
                <div className="report-export-actions">
                  <button
                    className="button button-primary"
                    disabled={busy || !status.ready}
                    onClick={() => void generate("final", true)}
                  >
                    {busy ? <LoaderCircle size={15} className="spin" /> : <Download size={15} />}{" "}
                    {inspection.verificationOnly
                      ? "Download final verification HTML"
                      : "Generate final HTML"}
                  </button>
                  <button
                    className="button button-secondary"
                    disabled={busy}
                    onClick={() => void generate("draft", true)}
                  >
                    <Download size={15} /> Download draft HTML
                  </button>
                </div>
                {!status.ready && (
                  <p className="report-gate-message">
                    Final export stays locked until required observations, reviews and photo pairs
                    are complete. Nothing is approved automatically.
                  </p>
                )}
              </>
            ) : (
              <div className="report-loading">
                <LoaderCircle size={20} className="spin" />
                <span>Validating saved evidence and photographs...</span>
              </div>
            )}
            <p className="report-export-help">
              <ShieldCheck size={14} /> Standalone HTML with embedded images. No app, internet or
              live Gemini connection needed to read it.
            </p>
          </section>
          {status && (
            <section className="panel report-attention" aria-label="Report exceptions">
              <h3>Keep exceptions visible</h3>
              <div className="report-exception-stats">
                <span>
                  <b>{status.missingRatingIds.length}</b> cannot compare
                </span>
                <span>
                  <b>{status.followUpIds.length}</b> follow-up
                </span>
                <span>
                  <b>{status.unsafeIds.length}</b> unsafe ratings
                </span>
              </div>
              <p>
                Recorded missing ratings and reasoned follow-up remain disclosed in a final report.
                They do not become guessed categories.
              </p>
              {status.blockers.length > 0 && (
                <details open>
                  <summary>{status.blockers.length} blocking requirement(s)</summary>
                  <ul>
                    {status.blockers.map((issue, index) => (
                      <li key={index}>
                        {issue.itemId ? (
                          <button
                            className="report-issue-link"
                            disabled={busy}
                            onClick={() =>
                              issue.code === "uninspected"
                                ? onOpenItem(issue.itemId!)
                                : onOpenReviews(issue.itemId, false)
                            }
                          >
                            Item {issue.itemId}
                          </button>
                        ) : null}
                        <span>{issue.message}</span>
                        {issue.itemId &&
                          ["invalid_review", "ineligible_review"].includes(issue.code) && (
                            <button
                              className="report-issue-link"
                              disabled={busy}
                              onClick={() => void reopenInvalid(issue.itemId!)}
                            >
                              Reopen outdated review
                            </button>
                          )}
                      </li>
                    ))}
                  </ul>
                </details>
              )}
              {(status.photoPairs < 3 || status.missingPhotoIds.length > 0) && (
                <button className="text-button" onClick={onOpenPhotos}>
                  Manage photo evidence <ArrowRight size={14} />
                </button>
              )}
              {status.unsafeIds.length > 0 && (
                <p className="report-unsafe-note">
                  Unsafe move-out ratings are called out in the report for prompt on-site human
                  attention. No cause or diagnosis is inferred.
                </p>
              )}
              {status.staleAIIds.length > 0 && (
                <p>
                  {status.staleAIIds.length} outdated/invalid AI assessment(s) excluded from report
                  evidence.
                </p>
              )}
            </section>
          )}
        </aside>
        <section className="report-preview-panel panel" aria-label="Inspection report preview">
          <div className="report-preview-toolbar">
            <div>
              <span className="eyebrow">DOCUMENT PREVIEW</span>
              <h2>
                {result?.snapshot.mode === "final"
                  ? "Final report snapshot"
                  : "Draft report preview"}
              </h2>
            </div>
            <div>
              <button
                className="icon-button"
                disabled={busy}
                aria-label="Refresh draft preview"
                title="Refresh draft preview"
                onClick={() => void generate("draft")}
              >
                <RefreshCw size={17} />
              </button>
              <button
                className="button button-secondary"
                disabled={busy || !result}
                onClick={print}
              >
                <Printer size={15} /> Print / Save as PDF
              </button>
              <button
                className="icon-button"
                disabled={busy || !result}
                aria-label="Open standalone report preview"
                title="Open standalone report preview"
                onClick={open}
              >
                <ExternalLink size={17} />
              </button>
            </div>
          </div>
          {error && (
            <div className="report-inline-error inline-error" role="alert">
              {error}
              <button className="text-button" disabled={busy} onClick={() => void reload()}>
                Reload saved data
              </button>
            </div>
          )}
          {notice && (
            <div className="report-inline-notice" role="status">
              {notice}
            </div>
          )}
          {busy && (
            <div className="report-preview-loading" role="status">
              <LoaderCircle size={19} className="spin" /> Preparing an evidence snapshot. Saved
              decisions are unchanged.
            </div>
          )}
          {result ? (
            <>
              <div className="report-snapshot-label">
                <span>
                  {result.snapshot.reportId} / revision {result.snapshot.revision}
                </span>
                <span>{formatTimestamp(result.snapshot.generatedAt)} ET</span>
              </div>
              <iframe
                ref={frame}
                title="Inspection report document"
                sandbox="allow-same-origin allow-modals"
                srcDoc={result.html}
              />
            </>
          ) : !busy ? (
            <div className="report-preview-empty">
              <FileText size={36} />
              <h3>Preview unavailable</h3>
              <p>Resolve the error and refresh the draft. Saved evidence has not been altered.</p>
            </div>
          ) : null}
          <div className="report-print-guidance">
            For PDF: choose Save as PDF, enable background graphics, and turn off browser
            headers/footers to avoid including a local file path.
          </div>
        </section>
      </div>
    </div>
  );
}
