"use client";

import { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Circle,
  ClipboardCheck,
  Clock3,
  LoaderCircle,
  RefreshCw,
  Save,
  ShieldCheck,
} from "lucide-react";
import clsx from "clsx";
import {
  formatDate,
  groupByRoom,
  ratingNames,
  type BaselineItem,
  type Inspection,
} from "@/lib/domain";
import { inspectionProgress } from "@/lib/inspection-workflow";
import { PhotoManager, SamplePhotoKit } from "./photo-manager";

type Props = {
  inspection: Inspection;
  onUpdate: (inspection: Inspection) => void;
  onDirtyChange: (dirty: boolean) => void;
  onItemSelected: (id: number) => void;
  initialItemId?: number;
};

export function InspectionWorkspace({
  inspection,
  onUpdate,
  onDirtyChange,
  onItemSelected,
  initialItemId,
}: Props) {
  const [activeId, setActiveId] = useState(
    initialItemId && inspection.baseline.some((item) => item.id === initialItemId)
      ? initialItemId
      : (inspection.baseline.find(
          (item) => !inspection.observations.some((entry) => entry.itemId === item.id),
        )?.id ?? inspection.baseline[0].id),
  );
  const [dirty, setDirty] = useState(false);
  const [reloadToken, setReloadToken] = useState(0);
  const [reloadError, setReloadError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const roomHeading = useRef<HTMLDivElement>(null);
  const rooms = groupByRoom(inspection.baseline);
  const active = inspection.baseline.find((item) => item.id === activeId) ?? inspection.baseline[0];
  const activeIndex = inspection.baseline.findIndex((item) => item.id === active.id);
  const roomItems = rooms.find((room) => room.name === active.room)?.items ?? [];
  const progress = inspectionProgress(inspection);

  function changeDirty(value: boolean) {
    setDirty(value);
    onDirtyChange(value);
  }
  function select(id: number, skipConfirmation = false) {
    if ((busy && !skipConfirmation) || id === active.id) return;
    if (
      dirty &&
      !skipConfirmation &&
      !window.confirm(
        "Discard unsaved rating and note changes for this item? Photographs already saved will remain.",
      )
    )
      return;
    setActiveId(id);
    changeDirty(false);
    onItemSelected(id);
    requestAnimationFrame(() =>
      roomHeading.current?.scrollIntoView({ block: "start", behavior: "instant" }),
    );
  }
  function next() {
    const item = inspection.baseline[activeIndex + 1];
    if (item) select(item.id, true);
  }
  async function reload() {
    if (
      dirty &&
      !window.confirm("Reload the saved inspection and discard your unsaved rating and notes?")
    )
      return;
    try {
      const response = await fetch("/api/inspection", { cache: "no-store" });
      const result = await response.json();
      if (!response.ok || !result.inspection) {
        setReloadError(result.error ?? "The saved inspection is unavailable.");
        return;
      }
      onUpdate(result.inspection);
      changeDirty(false);
      setReloadToken((value) => value + 1);
      setReloadError(null);
    } catch {
      setReloadError("Saved data could not be reloaded. Check the connection and retry.");
    }
  }

  return (
    <div className="walkthrough">
      <section className="walkthrough-progress" aria-label="Inspection progress">
        <div className="progress-heading">
          <div>
            <span className="eyebrow">MOVE-OUT WALKTHROUGH</span>
            <strong>
              {progress.recorded} <span>of {progress.total} items recorded</span>
            </strong>
          </div>
          <span
            className={clsx(
              "progress-percent",
              progress.recorded === progress.total && "progress-complete",
            )}
          >
            {progress.percent}%
          </span>
        </div>
        <progress
          value={progress.recorded}
          max={progress.total}
          aria-label="Recorded inspection items"
        />
        <div className="progress-legend">
          <span>
            <CheckCircle2 size={13} /> {progress.rated} rated
          </span>
          <span>
            <AlertCircle size={13} /> {progress.notChecked} not checked
          </span>
          <span>
            <Circle size={12} /> {progress.pending} not yet inspected
          </span>
          <span className="pairs-count">{progress.photoPairs}/3 required photo pairs</span>
        </div>
      </section>
      <div className="walkthrough-layout">
        <aside className="walkthrough-rooms" aria-label="Choose inspection room">
          <div className="walkthrough-room-label">
            ROOMS <span>{rooms.length}</span>
          </div>
          {rooms.map((room) => {
            const count = room.items.filter((item) =>
              inspection.observations.some((entry) => entry.itemId === item.id),
            ).length;
            return (
              <button
                key={room.name}
                disabled={busy}
                className={clsx("walkthrough-room", room.name === active.room && "selected")}
                onClick={() => select(room.items[0].id)}
                aria-current={room.name === active.room ? "step" : undefined}
              >
                <span>
                  {count === room.items.length ? <CheckCircle2 size={15} /> : <Circle size={14} />}
                  {room.name}
                </span>
                <small>
                  {count}/{room.items.length}
                </small>
              </button>
            );
          })}
          <div className="room-legend">
            <ShieldCheck size={15} />
            <p>Original move-in records stay unchanged. Missing information stays explicit.</p>
          </div>
        </aside>
        <div className="walkthrough-main">
          <div className="room-walkthrough-heading" ref={roomHeading}>
            <div>
              <span className="eyebrow">
                {inspection.property.name.toUpperCase()} · APARTMENT {inspection.property.unit}
              </span>
              <h2>{active.room}</h2>
            </div>
            <button className="text-button" disabled={busy} onClick={() => void reload()}>
              <RefreshCw size={14} /> Reload saved data
            </button>
          </div>
          {reloadError && (
            <div className="inline-error" role="alert">
              {reloadError}
            </div>
          )}
          <div
            className="walkthrough-item-tabs"
            role="group"
            aria-label={`${active.room} inspection items`}
          >
            {roomItems.map((item) => {
              const observation = inspection.observations.find((entry) => entry.itemId === item.id);
              return (
                <button
                  disabled={busy}
                  aria-pressed={item.id === active.id}
                  key={item.id}
                  className={clsx("walkthrough-item-tab", item.id === active.id && "selected")}
                  onClick={() => select(item.id)}
                >
                  {observation?.state === "inspected" ? (
                    <CheckCircle2 size={14} />
                  ) : observation ? (
                    <AlertCircle size={14} />
                  ) : (
                    <Circle size={13} />
                  )}
                  <span>{item.name}</span>
                </button>
              );
            })}
          </div>
          <ObservationEditor
            key={`${inspection.id}-${active.id}-${reloadToken}`}
            inspection={inspection}
            item={active}
            onUpdate={onUpdate}
            onDirtyChange={changeDirty}
            onBusyChange={setBusy}
            onNext={activeIndex < inspection.baseline.length - 1 ? next : undefined}
          />
          <div className="walkthrough-pagination">
            <button
              className="text-button"
              disabled={busy || activeIndex === 0}
              onClick={() => select(inspection.baseline[activeIndex - 1].id)}
            >
              <ArrowLeft size={15} /> Previous item
            </button>
            <span>
              Item {activeIndex + 1} of {inspection.baseline.length}
            </span>
            <button
              className="text-button"
              disabled={busy || activeIndex === inspection.baseline.length - 1}
              onClick={() => select(inspection.baseline[activeIndex + 1].id)}
            >
              Next item <ArrowRight size={15} />
            </button>
          </div>
          {progress.recorded === progress.total && (
            <div className="notice notice-success">
              <CheckCircle2 size={19} />
              <div>
                <strong>Every item is accounted for.</strong>{" "}
                {progress.notChecked
                  ? `${progress.notChecked} item(s) could not be checked and remain explicitly non-comparable.`
                  : "All items have a saved move-out rating."}{" "}
                Comparison and human review are separate steps; this does not approve any
                classification.
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function ObservationEditor({
  inspection,
  item,
  onUpdate,
  onDirtyChange,
  onBusyChange,
  onNext,
}: {
  inspection: Inspection;
  item: BaselineItem;
  onUpdate: (inspection: Inspection) => void;
  onDirtyChange: (dirty: boolean) => void;
  onBusyChange: (busy: boolean) => void;
  onNext?: () => void;
}) {
  const existing = inspection.observations.find((entry) => entry.itemId === item.id);
  const [rating, setRating] = useState<number | null>(existing?.rating ?? null);
  const [notChecked, setNotChecked] = useState(existing?.state === "not_checked");
  const [note, setNote] = useState(existing?.note ?? "");
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedMessage, setSavedMessage] = useState<string | null>(null);
  const blocked = saving || photoBusy;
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
    setSavedMessage(null);
    setError(null);
  }
  function photoBusyChanged(value: boolean) {
    setPhotoBusy(value);
    onBusyChange(value);
  }
  async function save(advance: boolean) {
    if (blocked) return;
    if (rating === null && !notChecked) {
      setError("Choose a condition rating, or select Not checked and explain why.");
      return;
    }
    if (notChecked && !note.trim()) {
      setError("Explain why this item could not be checked. A missing rating will not be guessed.");
      return;
    }
    setSaving(true);
    onBusyChange(true);
    setError(null);
    try {
      const response = await fetch("/api/observations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          inspectionId: inspection.id,
          expectedRevision: inspection.revision,
          itemId: item.id,
          rating: notChecked ? null : rating,
          note,
          state: notChecked ? "not_checked" : "inspected",
        }),
      });
      const result = await response.json();
      if (!response.ok) {
        setError(result.error ?? "This observation could not be saved.");
        return;
      }
      onUpdate(result.inspection);
      setDirty(false);
      onDirtyChange(false);
      setSavedMessage("Observation saved to local storage.");
      if (advance) onNext?.();
    } catch {
      setError(
        "The observation could not reach the application. Your form is still here; retry when the connection is available.",
      );
    } finally {
      setSaving(false);
      onBusyChange(false);
    }
  }
  async function clear() {
    if (
      !window.confirm(
        "Clear this saved rating and note, and mark the item not yet inspected? Saved photographs will remain.",
      )
    )
      return;
    setSaving(true);
    onBusyChange(true);
    setError(null);
    try {
      const response = await fetch("/api/observations", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          inspectionId: inspection.id,
          expectedRevision: inspection.revision,
          itemId: item.id,
        }),
      });
      const result = await response.json();
      if (!response.ok) {
        setError(result.error ?? "The observation could not be cleared.");
        return;
      }
      onUpdate(result.inspection);
      setRating(null);
      setNotChecked(false);
      setNote("");
      setDirty(false);
      onDirtyChange(false);
      setSavedMessage("Saved observation cleared. This item is not yet inspected.");
    } catch {
      setError("The observation could not be cleared. Retry when the connection is available.");
    } finally {
      setSaving(false);
      onBusyChange(false);
    }
  }
  return (
    <section className="panel observation-editor" aria-label={`${item.name} move-out entry`}>
      <div className="observation-heading">
        <div>
          <span className="item-tag">ITEM {String(item.id).padStart(2, "0")}</span>
          <h3>{item.name}</h3>
        </div>
        <span
          className={clsx(
            "observation-state",
            !existing
              ? "state-pending"
              : existing.state === "not_checked"
                ? "state-unchecked"
                : "state-recorded",
          )}
        >
          {existing ? (
            existing.state === "not_checked" ? (
              <>
                <AlertCircle size={14} /> Not checked
              </>
            ) : (
              <>
                <CheckCircle2 size={14} /> Recorded
              </>
            )
          ) : (
            <>
              <Clock3 size={14} /> Not yet inspected
            </>
          )}
        </span>
      </div>
      <div className="baseline-reference">
        <span className="baseline-reference-icon">
          <ShieldCheck size={19} />
        </span>
        <div>
          <span className="eyebrow">ORIGINAL MOVE-IN · {formatDate(inspection.moveInDate)}</span>
          <strong>
            {item.rating === null
              ? "Rating missing — cannot compare"
              : `${item.rating}/5 · ${ratingNames[item.rating]}`}
            <span>{item.ageAtMoveIn || "Age not recorded"}</span>
          </strong>
          <p>{item.note || "No original note recorded."}</p>
        </div>
      </div>
      <form
        className="observation-form"
        id="observation-form"
        onSubmit={(event) => {
          event.preventDefault();
          void save(false);
        }}
        noValidate
      >
        <fieldset className="rating-fieldset" disabled={blocked}>
          <legend>
            Move-out condition <span>{formatDate(inspection.moveOutDate)}</span>
          </legend>
          <p className="form-help">
            Rate what you can inspect today. A lower number means a worse condition.
          </p>
          <div className="condition-options">
            {[5, 4, 3, 2, 1].map((value) => (
              <label
                key={value}
                className={clsx(
                  "condition-option",
                  rating === value && !notChecked && "selected",
                  value <= 2 && "condition-concern",
                )}
              >
                <input
                  type="radio"
                  name={`condition-${item.id}`}
                  aria-label={`${value} ${ratingNames[value]}`}
                  value={value}
                  checked={rating === value && !notChecked}
                  onChange={() => {
                    setRating(value);
                    setNotChecked(false);
                    edit();
                  }}
                />
                <strong>{value}</strong>
                <span>{ratingNames[value]}</span>
                {rating === value && !notChecked && <Check size={13} />}
              </label>
            ))}
          </div>
          <label className={clsx("not-checked-option", notChecked && "selected")}>
            <input
              type="radio"
              name={`condition-${item.id}`}
              aria-label="Not checked — unable to inspect"
              checked={notChecked}
              onChange={() => {
                setNotChecked(true);
                setRating(null);
                edit();
              }}
            />
            <AlertCircle size={17} />
            <span>
              <strong>Not checked</strong>
              <small>Unable to inspect. Save a reason instead of guessing a rating.</small>
            </span>
          </label>
        </fieldset>
        <label className="observation-note-label" htmlFor={`note-${item.id}`}>
          {notChecked ? "Why could this item not be checked?" : "Inspection notes"}
          <span>{notChecked ? "Required" : "Optional"}</span>
        </label>
        <textarea
          id={`note-${item.id}`}
          aria-label={notChecked ? "Reason item was not checked" : "Move-out inspection notes"}
          value={note}
          maxLength={4000}
          rows={4}
          disabled={blocked}
          onChange={(event) => {
            setNote(event.target.value);
            edit();
          }}
          placeholder={
            notChecked
              ? "For example: covered in snow, not checked."
              : "Describe the condition, location and size of anything you observed."
          }
        />
        <div className="note-footer">
          <span>Use observations, not assumptions about cause or responsibility.</span>
          <span>{note.length}/4000</span>
        </div>
        {error && (
          <div className="inline-error" role="alert">
            {error}
          </div>
        )}
        {savedMessage && (
          <div className="observation-saved" role="status">
            <CheckCircle2 size={15} />
            {savedMessage}
          </div>
        )}
      </form>
      <div className="observation-photos">
        <SamplePhotoKit
          inspection={inspection}
          onUpdate={onUpdate}
          itemId={item.id}
          onBusyChange={photoBusyChanged}
          disabled={blocked}
        />
        <PhotoManager
          inspection={inspection}
          item={item}
          onUpdate={onUpdate}
          disabled={blocked}
          onBusyChange={photoBusyChanged}
        />
      </div>
      <div className="observation-actions">
        <div className={clsx("save-state", dirty && "unsaved")} aria-live="polite">
          {saving ? (
            <LoaderCircle size={15} className="spin" />
          ) : dirty ? (
            <Circle size={11} />
          ) : existing ? (
            <CheckCircle2 size={15} />
          ) : (
            <ClipboardCheck size={15} />
          )}
          <span>
            {saving
              ? "Saving observation…"
              : dirty
                ? "Unsaved rating or note changes"
                : existing
                  ? "Saved observation"
                  : "Not yet recorded"}
            {existing && !dirty && (
              <small>
                Saved{" "}
                {new Intl.DateTimeFormat("en-CA", {
                  hour: "numeric",
                  minute: "2-digit",
                  timeZone: "America/Toronto",
                }).format(new Date(existing.savedAt))}{" "}
                ET
              </small>
            )}
          </span>
        </div>
        <div>
          {existing && (
            <button
              className="text-button clear-observation"
              disabled={blocked}
              onClick={() => void clear()}
            >
              Clear entry
            </button>
          )}
          <button className="button button-secondary" form="observation-form" disabled={blocked}>
            <Save size={15} /> Save
          </button>
          {onNext && (
            <button
              className="button button-primary"
              type="button"
              disabled={blocked}
              onClick={() => void save(true)}
            >
              Save & next <ArrowRight size={15} />
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
