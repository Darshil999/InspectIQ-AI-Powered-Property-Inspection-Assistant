"use client";

import { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowDownRight,
  ArrowUpRight,
  Check,
  CheckCircle2,
  ChevronRight,
  Circle,
  Clock3,
  Equal,
  GitCompareArrows,
  LoaderCircle,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import clsx from "clsx";
import Link from "next/link";
import {
  type Inspection,
  type Suggestion,
  formatDate,
  formatTimestamp,
  ratingNames,
} from "@/lib/domain";
import {
  changeNames,
  compareInspection,
  comparisonSummary,
  currentDecision,
  currentSuggestion,
  labelNames,
  type Change,
  type Comparison,
} from "@/lib/comparison";
import { getEvidenceRevision } from "@/lib/inspection-workflow";
import { PhotoManager } from "./photo-manager";

type Props = {
  inspection: Inspection;
  model: string;
  configured: boolean;
  onUpdate: (inspection: Inspection) => void;
  onDirtyChange: (dirty: boolean) => void;
  onOpenItem: (id: number) => void;
  initialItemId?: number;
  initialPendingOnly?: boolean;
  onOpenReport?: () => void;
};
type Filters = { room: string; change: string; review: string; search: string };
const emptyFilters: Filters = { room: "all", change: "all", review: "all", search: "" };
type Delivery = "new" | "cached";
const evidenceNames = {
  ageAtMoveIn: "Age at move-in",
  moveInNote: "Move-in note",
  moveOutNote: "Move-out note",
  ratings: "Ratings",
  dates: "Inspection dates / tenancy",
};

export function ComparisonWorkspace({
  inspection,
  model,
  configured,
  onUpdate,
  onDirtyChange,
  onOpenItem,
  initialItemId,
  initialPendingOnly = false,
  onOpenReport,
}: Props) {
  const rows = compareInspection(inspection),
    summary = comparisonSummary(inspection);
  const [filters, setFilters] = useState<Filters>({
    ...emptyFilters,
    review: initialPendingOnly ? "pending" : "all",
  });
  const [activeId, setActiveId] = useState(
    initialItemId && rows.some((row) => row.item.id === initialItemId)
      ? initialItemId
      : (rows.find((row) => row.requiresReview)?.item.id ?? rows[0].item.id),
  );
  const [dirty, setDirty] = useState(false),
    [busy, setBusy] = useState(false);
  const [reviewReset, setReviewReset] = useState(0);
  const [message, setMessage] = useState<string | null>(null),
    [error, setError] = useState<string | null>(null);
  const [delivery, setDelivery] = useState<Record<number, Delivery>>({});
  const [batchProgress, setBatchProgress] = useState<{ done: number; total: number } | null>(null);
  const [remainingSeconds, setRemainingSeconds] = useState(0);
  const stopAfterBatch = useRef(false),
    detailRef = useRef<HTMLElement>(null);
  const roomNames = [...new Set(rows.map((row) => row.item.room))];
  const pending = rows.filter(
    (row) =>
      row.requiresReview &&
      !currentDecision(inspection, row.item.id) &&
      !currentSuggestion(inspection, row.item.id, model),
  );
  const filtered = rows.filter(
    (row) =>
      (filters.room === "all" || row.item.room === filters.room) &&
      (filters.change === "all" || row.change === filters.change) &&
      (filters.review === "all" ||
        (filters.review === "conflicts" && row.noteConflict) ||
        (filters.review === "pending" &&
          row.requiresReview &&
          !currentDecision(inspection, row.item.id)) ||
        (filters.review === "reviewed" && !!currentDecision(inspection, row.item.id))) &&
      `${row.item.id} ${row.item.name} ${row.item.room} ${row.item.note} ${row.observation?.note ?? ""}`
        .toLowerCase()
        .includes(filters.search.toLowerCase()),
  );
  const active = filtered.find((row) => row.item.id === activeId) ?? filtered[0];
  useEffect(() => {
    if (!remainingSeconds) return;
    const timer = setInterval(() => setRemainingSeconds((value) => Math.max(0, value - 1)), 1000);
    return () => clearInterval(timer);
  }, [remainingSeconds]);
  useEffect(
    () => () => {
      stopAfterBatch.current = true;
    },
    [],
  );
  function changeDirty(value: boolean) {
    setDirty(value);
    onDirtyChange(value);
  }
  function discardAllowed() {
    if (
      dirty &&
      !window.confirm(
        "Discard unsaved human review changes? Saved inspection observations and AI suggestions remain.",
      )
    )
      return false;
    if (dirty) setReviewReset((value) => value + 1);
    changeDirty(false);
    return true;
  }
  function filter(next: Partial<Filters>) {
    if (!discardAllowed()) return;
    setFilters((value) => ({ ...value, ...next }));
  }
  function select(id: number) {
    if (id === active?.item.id || !discardAllowed()) return;
    setActiveId(id);
    if (window.innerWidth < 1000)
      requestAnimationFrame(() =>
        detailRef.current?.scrollIntoView({ block: "start", behavior: "instant" }),
      );
  }
  async function reload() {
    if (!discardAllowed()) return;
    setError(null);
    try {
      const response = await fetch("/api/inspection", { cache: "no-store" });
      const result = await response.json();
      if (!response.ok || !result.inspection) throw Error();
      onUpdate(result.inspection);
      setMessage("Loaded the latest saved inspection and human decisions.");
    } catch {
      setError("The saved inspection could not be reloaded. Check the connection and retry.");
    }
  }
  async function assess(ids: number[], all = false) {
    if (
      busy ||
      (remainingSeconds > 0 &&
        ids.some(
          (id) => !currentSuggestion(inspection, id, model) && !currentDecision(inspection, id),
        ))
    )
      return;
    if (!discardAllowed()) return;
    setBusy(true);
    setError(null);
    setMessage(null);
    stopAfterBatch.current = false;
    let latest = inspection,
      remaining = ids,
      done = 0,
      generated = 0,
      cached = 0;
    setBatchProgress({ done: 0, total: ids.length });
    try {
      while (remaining.length && !stopAfterBatch.current) {
        const requested = remaining.slice(0, 6);
        const response = await fetch("/api/assessments", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            inspectionId: latest.id,
            expectedRevision: latest.revision,
            itemIds: requested,
          }),
        });
        const result = await response.json();
        if (result.inspection) {
          latest = result.inspection;
          onUpdate(latest);
        }
        if (!response.ok) {
          const failure = result.error;
          setError(
            typeof failure === "string"
              ? failure
              : (failure?.message ??
                  "Gemini could not complete this batch. No valid assessment was accepted."),
          );
          const seconds =
            failure?.retryAfterSeconds ?? Number(response.headers.get("retry-after") ?? 0);
          if (seconds > 0) {
            setRemainingSeconds(seconds);
          }
          break;
        }
        const newIds: number[] = result.generatedItemIds ?? [],
          cachedIds: number[] = result.cachedItemIds ?? [];
        setDelivery((previous) => ({
          ...previous,
          ...Object.fromEntries(newIds.map((id) => [id, "new"])),
          ...Object.fromEntries(cachedIds.map((id) => [id, "cached"])),
        }));
        generated += newIds.length;
        cached += cachedIds.length;
        done += newIds.length + cachedIds.length + (result.skippedItemIds?.length ?? 0);
        setBatchProgress({ done, total: ids.length });
        if (result.staleItemIds?.length) {
          setError(
            "Evidence or a human decision changed while Gemini was working. Outdated results were discarded; reload before retrying.",
          );
          break;
        }
        const handled = new Set([...newIds, ...cachedIds, ...(result.skippedItemIds ?? [])]);
        remaining = remaining.filter((id) => !handled.has(id));
        if (!handled.size) break;
        setMessage(
          `${generated} newly generated · ${cached} cached (no new call for cached items). Human review is still required.`,
        );
        if (!all) break;
      }
    } catch {
      setError(
        "The application connection was interrupted. The server may still finish the current batch; reload saved data before retrying.",
      );
    } finally {
      setBusy(false);
      setBatchProgress(null);
    }
  }
  const assessed = rows.filter(
    (row) => row.requiresReview && currentSuggestion(inspection, row.item.id, model),
  ).length;
  return (
    <div className="comparison-workspace">
      <section className="comparison-summary" aria-label="Comparison summary">
        {(
          ["deteriorated", "unchanged", "improved", "cannot_compare", "uninspected"] as Change[]
        ).map((change) => (
          <button
            key={change}
            className={clsx(
              "comparison-stat",
              `change-${change}`,
              filters.change === change && "selected",
            )}
            onClick={() => filter({ change: filters.change === change ? "all" : change })}
          >
            <span className="comparison-stat-icon">
              <ChangeIcon change={change} />
            </span>
            <strong>{summary[change]}</strong>
            <span>{changeNames[change]}</span>
          </button>
        ))}
      </section>
      <section className="review-command" aria-label="AI and review progress">
        <div className="review-command-title">
          <span className="review-command-icon">
            <Sparkles size={23} />
          </span>
          <div>
            <span className="eyebrow">EVIDENCE FIRST. YOUR DECISION.</span>
            <h2>
              {summary.reviewed} of {summary.reviewRequired} reviews recorded
            </h2>
            <p>
              {assessed} saved Gemini assessments · {summary.conflicts} note/rating conflict
              {summary.conflicts === 1 ? "" : "s"} · {summary.followUp} retained for follow-up
            </p>
          </div>
        </div>
        <div className="review-command-actions">
          <button
            className="button button-primary"
            disabled={busy || !pending.length || !configured || remainingSeconds > 0}
            onClick={() =>
              void assess(
                pending.map((row) => row.item.id),
                true,
              )
            }
          >
            {busy ? <LoaderCircle size={16} className="spin" /> : <Sparkles size={16} />}{" "}
            {busy
              ? `Assessing ${batchProgress?.done ?? 0}/${batchProgress?.total ?? 0}`
              : remainingSeconds > 0
                ? `Retry in ${remainingSeconds}s`
                : `Assess pending items (${pending.length})`}
          </button>
          {busy && (
            <button
              className="text-button"
              onClick={() => {
                stopAfterBatch.current = true;
                setMessage(
                  "Stopping after the current batch. Valid results already saved will remain.",
                );
              }}
            >
              Stop after this batch
            </button>
          )}
        </div>
        <progress
          value={summary.reviewed}
          max={Math.max(1, summary.reviewRequired)}
          aria-label="Human reviews recorded"
        />
        <p className="ai-policy-line">
          {filters.review === "pending" && (
            <>
              Each saved decision advances to the next pending item. Every category still requires
              your action.{" "}
            </>
          )}
          Google Gemini · {model} · Up to six items per batch with server pacing. Text evidence
          only; illustrative photos are not analyzed. Numeric comparisons are deterministic, not AI
          accuracy.{" "}
          <Link href="/evaluation" className="evaluation-policy-link">
            View measured evaluation and limitations
          </Link>
        </p>
      </section>
      {!configured && (
        <div className="notice notice-warning">
          <AlertCircle size={18} />
          <span>
            Gemini is not configured. Manual review remains available; no AI result will be
            fabricated.
          </span>
        </div>
      )}
      {message && (
        <div className="comparison-notice" role="status">
          <CheckCircle2 size={17} />
          {message}
        </div>
      )}
      {error && (
        <div className="inline-error" role="alert">
          {error}{" "}
          <button className="text-button" onClick={() => void reload()}>
            Reload saved data
          </button>
        </div>
      )}
      <section className="comparison-filters" aria-label="Filter comparisons">
        <label className="comparison-search">
          <Search size={16} />
          <input
            aria-label="Search comparisons"
            placeholder="Find an item or observation"
            value={filters.search}
            onChange={(event) => filter({ search: event.target.value })}
          />
        </label>
        <label>
          Room
          <select
            aria-label="Comparison room"
            value={filters.room}
            onChange={(event) => filter({ room: event.target.value })}
          >
            <option value="all">All rooms</option>
            {roomNames.map((room) => (
              <option key={room}>{room}</option>
            ))}
          </select>
        </label>
        <label>
          Condition
          <select
            aria-label="Condition change"
            value={filters.change}
            onChange={(event) => filter({ change: event.target.value })}
          >
            <option value="all">All conditions</option>
            {Object.entries(changeNames).map(([value, label]) => (
              <option value={value} key={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label>
          Review
          <select
            aria-label="Review status"
            value={filters.review}
            onChange={(event) => filter({ review: event.target.value })}
          >
            <option value="all">All reviews</option>
            <option value="pending">Pending review</option>
            <option value="reviewed">Reviewed</option>
            <option value="conflicts">Note/rating conflicts</option>
          </select>
        </label>
        <button
          className="comparison-reload icon-button"
          title="Reload saved data"
          aria-label="Reload comparison data"
          disabled={busy}
          onClick={() => void reload()}
        >
          <RefreshCw size={17} />
        </button>
      </section>
      <div className="comparison-layout">
        <aside className="comparison-item-list" aria-label="Comparison items">
          <div className="comparison-list-heading">
            <strong>Inspection items</strong>
            <span>
              {filtered.length} of {rows.length}
            </span>
          </div>
          {filtered.length ? (
            filtered.map((row) => {
              const decision = currentDecision(inspection, row.item.id),
                suggestion = currentSuggestion(inspection, row.item.id, model),
                failure = inspection.assessmentFailures.find(
                  (f) =>
                    f.itemId === row.item.id &&
                    f.evidenceRevision === getEvidenceRevision(inspection, row.item.id),
                );
              return (
                <button
                  key={row.item.id}
                  data-item-id={row.item.id}
                  disabled={busy}
                  className={clsx("comparison-item", row.item.id === active?.item.id && "selected")}
                  aria-pressed={row.item.id === active?.item.id}
                  onClick={() => select(row.item.id)}
                >
                  <span className="comparison-item-number">
                    {String(row.item.id).padStart(2, "0")}
                  </span>
                  <span className="comparison-item-copy">
                    <small>{row.item.room}</small>
                    <strong>{row.item.name}</strong>
                    <span className={clsx("comparison-item-status", `change-${row.change}`)}>
                      {row.noteConflict ? (
                        <AlertCircle size={12} />
                      ) : (
                        <ChangeIcon change={row.change} />
                      )}{" "}
                      {row.noteConflict ? "Changed note · same rating" : changeNames[row.change]}
                    </span>
                  </span>
                  <span className="comparison-item-end">
                    <strong>
                      {row.item.rating ?? "—"}
                      <ChevronRight size={12} />
                      {row.observation?.rating ?? "—"}
                    </strong>
                    {decision ? (
                      <span
                        className={clsx(
                          "mini-review",
                          decision.outcome === "corrected" && "corrected",
                        )}
                      >
                        {decision.outcome === "corrected"
                          ? "Corrected"
                          : decision.outcome === "follow_up"
                            ? "Follow-up"
                            : "Reviewed"}
                      </span>
                    ) : failure ? (
                      <span className="mini-review failed">AI error</span>
                    ) : suggestion ? (
                      <span className="mini-review pending">
                        {suggestion.status === "suggested" ? "Review AI" : "Uncertain"}
                      </span>
                    ) : row.requiresReview ? (
                      <span className="mini-review pending">Pending AI</span>
                    ) : (
                      <span className="mini-review neutral">No label</span>
                    )}
                  </span>
                </button>
              );
            })
          ) : (
            <div className="comparison-list-empty">
              <Search size={25} />
              <p>No items match these filters.</p>
              <button
                className="text-button"
                onClick={() => {
                  if (discardAllowed()) setFilters(emptyFilters);
                }}
              >
                Clear filters
              </button>
            </div>
          )}
        </aside>
        {active ? (
          <section
            className="comparison-detail"
            ref={detailRef}
            aria-label={`${active.item.name} comparison`}
            key={active.item.id}
          >
            <div className="comparison-detail-heading">
              <div>
                <span className="eyebrow">
                  {active.item.room.toUpperCase()} · ITEM {String(active.item.id).padStart(2, "0")}
                </span>
                <h2>{active.item.name}</h2>
              </div>
              <span className={clsx("change-badge", `change-${active.change}`)}>
                <ChangeIcon change={active.change} />
                {changeNames[active.change]}
                {active.delta !== null && active.delta !== 0 && (
                  <strong>
                    {active.delta > 0 ? "+" : ""}
                    {active.delta}
                  </strong>
                )}
              </span>
            </div>
            <div className="condition-evidence-grid">
              {(["before", "after"] as const).map((phase) => (
                <div
                  className={clsx("condition-evidence", phase === "after" && "move-out-evidence")}
                  key={phase}
                >
                  <div className="condition-evidence-label">
                    <strong>{phase === "before" ? "MOVE-IN" : "MOVE-OUT"}</strong>
                    <span>
                      {formatDate(
                        phase === "before" ? inspection.moveInDate : inspection.moveOutDate,
                      )}
                    </span>
                  </div>
                  <ConditionValue
                    value={
                      phase === "before" ? active.item.rating : (active.observation?.rating ?? null)
                    }
                    pending={phase === "after" && !active.observation}
                  />
                  <p className="condition-note">
                    {phase === "before"
                      ? active.item.note || "No original note recorded."
                      : active.observation?.note ||
                        (active.observation
                          ? "No move-out note recorded."
                          : "No observation saved.")}
                  </p>
                  <div className="evidence-provenance">
                    {phase === "before" ? (
                      <>
                        <ShieldCheck size={13} /> Original workbook · age:{" "}
                        {active.item.ageAtMoveIn || "not recorded"}
                      </>
                    ) : (
                      <>
                        <Clock3 size={13} />
                        {active.observation
                          ? active.observation.state === "not_checked"
                            ? "Explicitly recorded as not checked"
                            : "Saved inspection observation"
                          : "Awaiting inspection"}
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
            <div className="comparison-context">
              <span>
                <GitCompareArrows size={14} />
                {active.notesChanged
                  ? "Notes changed independently of the rating."
                  : "No new note content recorded."}
              </span>
              <button
                className="text-button"
                disabled={busy}
                onClick={() => {
                  if (discardAllowed()) onOpenItem(active.item.id);
                }}
              >
                Open inspection record <ChevronRight size={14} />
              </button>
            </div>
            {active.noteConflict && (
              <div className="evidence-conflict">
                <AlertCircle size={21} />
                <div>
                  <strong>Changed observation. Unchanged rating.</strong>
                  <p>
                    The note contains new information that the numeric rating does not reflect.
                    Review the source evidence; a text change alone does not prove deterioration.
                  </p>
                </div>
              </div>
            )}
            {active.missingReason && (
              <div className="missing-evidence">
                <AlertCircle size={19} />
                <div>
                  <strong>
                    {active.change === "uninspected"
                      ? "Inspection still pending"
                      : "Cannot compare these ratings"}
                  </strong>
                  <p>{active.missingReason} No rating or deterioration label will be guessed.</p>
                </div>
              </div>
            )}
            {active.change === "improved" && (
              <div className="improvement-evidence">
                <ArrowUpRight size={20} />
                <div>
                  <strong>Improvement recorded</strong>
                  <p>
                    This is a condition change. It does not require a deterioration category or AI
                    classification.
                  </p>
                </div>
              </div>
            )}
            <AssessmentCard
              key={`${active.item.id}-${reviewReset}-${currentSuggestion(inspection, active.item.id, model)?.runId ?? "none"}-${currentDecision(inspection, active.item.id)?.decidedAt ?? "pending"}`}
              inspection={inspection}
              row={active}
              model={model}
              delivery={delivery[active.item.id]}
              busy={busy}
              canAssess={configured && remainingSeconds === 0}
              onAssess={() => void assess([active.item.id])}
              onUpdate={onUpdate}
              onDirtyChange={changeDirty}
            />
            <details className="comparison-photos" open={active.photos.length > 0}>
              <summary>
                <span>Paired photo evidence</span>
                <small>
                  {active.photos.length
                    ? `${active.photos.length} photograph${active.photos.length === 1 ? "" : "s"} · illustrative`
                    : "No photographs · missing evidence"}
                </small>
              </summary>
              <PhotoManager
                inspection={inspection}
                item={active.item}
                onUpdate={onUpdate}
                readOnly
              />
            </details>
          </section>
        ) : (
          <section className="comparison-detail empty-comparison">
            <Search size={34} />
            <h2>
              {filters.review === "pending" && summary.remaining === 0
                ? "Review queue complete"
                : "No matching comparisons"}
            </h2>
            <p>
              {filters.review === "pending" && summary.remaining === 0
                ? "All required decisions are recorded. Open the report to check exceptions and export readiness."
                : "Adjust a filter to continue the review."}
            </p>
            {filters.review === "pending" && summary.remaining === 0 && onOpenReport && (
              <button className="button button-primary" onClick={onOpenReport}>
                Open report workspace
              </button>
            )}
          </section>
        )}
      </div>
    </div>
  );
}

function ChangeIcon({ change }: { change: Change }) {
  return change === "deteriorated" ? (
    <ArrowDownRight size={18} />
  ) : change === "improved" ? (
    <ArrowUpRight size={18} />
  ) : change === "unchanged" ? (
    <Equal size={18} />
  ) : change === "cannot_compare" ? (
    <AlertCircle size={18} />
  ) : (
    <Circle size={16} />
  );
}
function ConditionValue({ value, pending }: { value: number | null; pending?: boolean }) {
  return (
    <div className="condition-value">
      <strong>
        {value ?? "—"}
        <small>{value !== null ? "/5" : ""}</small>
      </strong>
      <span>
        {pending ? "Not yet inspected" : value === null ? "Rating missing" : ratingNames[value]}
      </span>
    </div>
  );
}

function AssessmentCard({
  inspection,
  row,
  model,
  delivery,
  busy,
  canAssess,
  onAssess,
  onUpdate,
  onDirtyChange,
}: {
  inspection: Inspection;
  row: Comparison;
  model: string;
  delivery?: Delivery;
  busy: boolean;
  canAssess: boolean;
  onAssess: () => void;
  onUpdate: (inspection: Inspection) => void;
  onDirtyChange: (dirty: boolean) => void;
}) {
  const suggestion = currentSuggestion(inspection, row.item.id, model),
    decision = currentDecision(inspection, row.item.id);
  const failure = inspection.assessmentFailures.find(
    (f) =>
      f.itemId === row.item.id &&
      f.evidenceRevision === getEvidenceRevision(inspection, row.item.id),
  );
  const [editing, setEditing] = useState(!decision),
    [choice, setChoice] = useState<string>(
      decision?.outcome === "follow_up"
        ? "follow_up"
        : (decision?.label ?? suggestion?.label ?? ""),
    );
  const [reason, setReason] = useState(decision?.reason ?? ""),
    [saving, setSaving] = useState(false),
    [error, setError] = useState<string | null>(null),
    [dirty, setDirty] = useState(false);
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  function edit() {
    setDirty(true);
    onDirtyChange(true);
    setError(null);
  }
  const accepting =
    !!suggestion && suggestion.status === "suggested" && choice === suggestion.label;
  async function save() {
    if (!choice) {
      setError("Choose a final category or retain this item for follow-up.");
      return;
    }
    if (!accepting && !reason.trim()) {
      setError("Explain this correction, manual decision or follow-up for the report.");
      return;
    }
    setSaving(true);
    setError(null);
    const outcome =
      choice === "follow_up"
        ? "follow_up"
        : accepting
          ? "accepted"
          : suggestion?.label && choice !== suggestion.label
            ? "corrected"
            : "manual";
    try {
      const response = await fetch("/api/reviews", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          inspectionId: inspection.id,
          expectedRevision: inspection.revision,
          itemId: row.item.id,
          evidenceRevision: getEvidenceRevision(inspection, row.item.id),
          suggestionRunId: suggestion?.runId ?? null,
          outcome,
          label: choice === "follow_up" ? null : choice,
          reason,
        }),
      });
      const result = await response.json();
      if (!response.ok) {
        setError(result.error ?? "The review could not be saved. Your form is still here.");
        return;
      }
      setDirty(false);
      onDirtyChange(false);
      onUpdate(result.inspection);
      setEditing(false);
    } catch {
      setError(
        "The review could not reach the application. Your form is still here; retry when connected.",
      );
    } finally {
      setSaving(false);
    }
  }
  async function reopenReview() {
    if (
      !window.confirm(
        "Remove this final decision and reopen the review? The original AI suggestion and inspection evidence will remain.",
      )
    )
      return;
    setSaving(true);
    setError(null);
    try {
      const response = await fetch("/api/reviews", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          inspectionId: inspection.id,
          expectedRevision: inspection.revision,
          itemId: row.item.id,
        }),
      });
      const result = await response.json();
      if (!response.ok) {
        setError(result.error ?? "The review could not be reopened.");
        return;
      }
      setDirty(false);
      onDirtyChange(false);
      onUpdate(result.inspection);
    } catch {
      setError("The review could not be reopened. Check the connection and retry.");
    } finally {
      setSaving(false);
    }
  }
  if (!row.requiresReview)
    return (
      <div className="classification-gate">
        <ShieldCheck size={18} />
        <span>
          {row.change === "unchanged"
            ? "No new condition issue is flagged. No deterioration category required."
            : "AI deterioration classification is not applicable to this item."}
        </span>
      </div>
    );
  return (
    <div className="assessment-and-review">
      <section
        className={clsx(
          "ai-assessment",
          suggestion?.status !== "suggested" && suggestion && "assessment-uncertain",
        )}
        aria-label="Gemini assessment"
      >
        <div className="assessment-heading">
          <div>
            <Sparkles size={18} />
            <h3>Gemini assessment</h3>
          </div>
          <span className="ai-source-badge">
            {suggestion
              ? delivery === "new"
                ? "New Gemini result"
                : delivery === "cached"
                  ? "Cached · no new API call"
                  : "Saved Gemini assessment"
              : failure
                ? "AI error"
                : "Pending assessment"}
          </span>
        </div>
        {suggestion ? (
          <>
            <div className="assessment-result">
              <strong>
                {suggestion.label ? labelNames[suggestion.label] : "Insufficient evidence"}
              </strong>
              <span
                className={clsx(
                  "assessment-status",
                  suggestion.status !== "suggested" && "uncertain",
                )}
              >
                {suggestion.status === "suggested"
                  ? "Suggested · human review required"
                  : suggestion.status === "needs_review"
                    ? "Uncertain · check evidence"
                    : "More information needed"}
              </span>
            </div>
            <p className="assessment-explanation">{suggestion.explanation}</p>
            {suggestion.uncertainty && (
              <p className="assessment-uncertainty">
                <AlertCircle size={16} />
                {suggestion.uncertainty}
              </p>
            )}
            <EvidenceList suggestion={suggestion} />
            <div className="assessment-meta">
              <span>
                {suggestion.model} · {suggestion.promptVersion} ·{" "}
                {formatTimestamp(suggestion.createdAt)} ET
              </span>
              <button className="text-button" disabled={busy || saving} onClick={onAssess}>
                Reuse saved assessment
              </button>
            </div>
          </>
        ) : (
          <div className="assessment-pending">
            <Sparkles size={26} />
            <strong>
              {failure ? "Assessment was not accepted" : "Ready for an evidence-based assessment"}
            </strong>
            <p>
              {failure?.message ??
                "Gemini will consider the saved notes, age, ratings and tenancy dates. A lower rating alone does not select a category."}
            </p>
            <button
              className="button button-primary"
              disabled={busy || saving || !canAssess}
              onClick={onAssess}
            >
              {busy ? <LoaderCircle size={15} className="spin" /> : <Sparkles size={15} />}Assess
              this item
            </button>
            <small>
              Only genuine validated results are saved. Manual review remains available.
            </small>
          </div>
        )}
      </section>
      <section className="human-review" aria-label="Human review">
        <div className="human-review-heading">
          <div>
            <ShieldCheck size={18} />
            <h3>Your final decision</h3>
          </div>
          <span
            className={clsx(
              "review-state-badge",
              decision && "reviewed",
              decision?.outcome === "corrected" && "corrected",
            )}
          >
            {decision
              ? decision.outcome === "corrected"
                ? "Human corrected"
                : decision.outcome === "follow_up"
                  ? "Follow-up recorded"
                  : "Reviewed"
              : "Awaiting review"}
          </span>
        </div>
        {error && (
          <div className="review-inline-error inline-error" role="alert">
            {error}
          </div>
        )}
        {decision && !editing ? (
          <div className="saved-human-decision">
            <div>
              <CheckCircle2 size={21} />
              <strong>
                {decision.label ? labelNames[decision.label] : "Retained for follow-up"}
              </strong>
            </div>
            <p>
              {decision.reason ||
                (decision.outcome === "accepted"
                  ? "AI suggestion accepted by the reviewer."
                  : "Human decision recorded.")}
            </p>
            <small>
              {decision.outcome === "manual"
                ? "Manual decision"
                : decision.outcome === "corrected"
                  ? "Correction of the original AI suggestion"
                  : decision.outcome === "follow_up"
                    ? "No final category assigned"
                    : "Accepted AI suggestion"}{" "}
              · saved persistently
            </small>
            <div className="saved-decision-actions">
              <button
                className="text-button"
                disabled={busy || saving}
                onClick={() => setEditing(true)}
              >
                Edit decision
              </button>
              <button
                className="text-button"
                disabled={busy || saving}
                onClick={() => void reopenReview()}
              >
                Reopen review
              </button>
            </div>
          </div>
        ) : (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void save();
            }}
            className="review-form"
          >
            <p>
              Review the evidence, then accept or choose the final category. The original AI
              suggestion is retained separately.
            </p>
            <label className="review-field">
              Final condition category
              <select
                aria-label="Final condition category"
                value={choice}
                disabled={busy || saving}
                onChange={(event) => {
                  setChoice(event.target.value);
                  edit();
                }}
              >
                <option value="">Choose a category</option>
                {Object.entries(labelNames).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
                <option value="follow_up">Needs follow-up · no final category</option>
              </select>
            </label>
            <label className="review-field">
              {accepting ? "Review note (optional)" : "Decision explanation (required)"}
              <textarea
                aria-label="Decision explanation"
                rows={3}
                maxLength={2000}
                value={reason}
                disabled={busy || saving}
                onChange={(event) => {
                  setReason(event.target.value);
                  edit();
                }}
                placeholder="Explain the evidence behind your decision or what needs checking."
              />
            </label>
            <div className="review-form-actions">
              <small>
                {dirty
                  ? "Unsaved human decision"
                  : "Only a human decision becomes the report's final label."}
              </small>
              <button className="button button-primary" disabled={busy || saving}>
                {saving ? <LoaderCircle size={15} className="spin" /> : <Check size={15} />}{" "}
                {saving
                  ? "Saving review…"
                  : choice === "follow_up"
                    ? "Record follow-up"
                    : accepting
                      ? "Accept suggestion"
                      : suggestion?.label && choice !== suggestion.label
                        ? "Save correction"
                        : "Save human decision"}
              </button>
            </div>
          </form>
        )}
      </section>
    </div>
  );
}
function EvidenceList({ suggestion }: { suggestion: Suggestion }) {
  return (
    <div className="assessment-evidence">
      <h4>Supporting evidence</h4>
      {suggestion.evidence.map((evidence, index) => (
        <blockquote key={index}>
          <span>{evidenceNames[evidence.field]}</span>
          <p>“{evidence.quote}”</p>
        </blockquote>
      ))}
    </div>
  );
}
