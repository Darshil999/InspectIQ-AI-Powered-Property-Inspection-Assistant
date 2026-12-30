"use client";

import { useRef, useState, type ChangeEvent } from "react";
import {
  AlertCircle,
  ArrowDownToLine,
  ArrowRight,
  Building2,
  CalendarDays,
  Camera,
  ClipboardList,
  Check,
  CheckCircle2,
  ChevronRight,
  CircleHelp,
  ClipboardCheck,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  GitCompareArrows,
  House,
  LayoutDashboard,
  LoaderCircle,
  LockKeyhole,
  Search,
  ShieldCheck,
  Sparkles,
  Upload,
  X,
} from "lucide-react";
import clsx from "clsx";
import Link from "next/link";
import {
  formatDate,
  groupByRoom,
  ratingNames,
  type BaselineItem,
  type Inspection,
} from "@/lib/domain";
import type { AccessResult } from "@/lib/server/gemini";
import { InspectionWorkspace } from "./inspection-workspace";
import { PhotoGallery } from "./photo-manager";
import { ComparisonWorkspace } from "./comparison-workspace";
import { ReportWorkspace } from "./report-workspace";
import { inspectionProgress } from "@/lib/inspection-workflow";

export type WorkspaceSection =
  "overview" | "records" | "inspection" | "photos" | "comparison" | "report";
const pageTitles = {
  overview: "Every detail, accounted for.",
  records: "The starting point, documented.",
  inspection: "Walk through. Leave a clear record.",
  photos: "Both views. One clear record.",
  comparison: "See the change. Make the call.",
  report: "A complete record. Ready to share.",
};
const pageDescriptions = {
  overview: "A clearer picture of your property, from the first inspection to the last.",
  records: "Original move-in conditions, organized by room. Nothing assumed. Nothing overwritten.",
  inspection: "Capture the move-out condition room by room. Your original baseline stays intact.",
  photos: "Keep paired photographs, source credits and missing evidence visible.",
  comparison:
    "Compare the original evidence, review Gemini’s assessment and record your final decision.",
  report: "Preview the evidence, finish your reviews and export a report that stands on its own.",
};
const sectionLabels = {
  overview: "Overview",
  records: "Move-in records",
  inspection: "Move-out inspection",
  photos: "Photo evidence",
  comparison: "Compare & review",
  report: "Inspection report",
};

type Props = {
  initialInspection: Inspection | null;
  initialError: string | null;
  aiConfiguration: { configured: boolean; model: string };
  initialSection?: WorkspaceSection;
  initialItemId?: number;
  initialPendingReview?: boolean;
};
type Issue = { sheet?: string; cell?: string; message: string };

function Rating({ value }: { value: number | null }) {
  if (value === null)
    return (
      <span className="badge badge-amber">
        <AlertCircle size={13} /> Not checked
      </span>
    );
  return (
    <span
      className={clsx(
        "rating",
        value >= 4 ? "rating-good" : value === 3 ? "rating-fair" : "rating-poor",
      )}
    >
      <span>{value}</span> {ratingNames[value]}
    </span>
  );
}

function ItemRow({ item }: { item: BaselineItem }) {
  return (
    <div className="item-row" role="row">
      <div className="item-name" role="cell">
        <span className="item-id">{String(item.id).padStart(2, "0")}</span>
        <div>
          <strong>{item.name}</strong>
          <span className="mobile-room">{item.room}</span>
        </div>
      </div>
      <div className="item-age" role="cell">
        {item.ageAtMoveIn || <span className="muted">Not recorded</span>}
      </div>
      <div role="cell">
        <Rating value={item.rating} />
      </div>
      <div className="item-note" role="cell">
        {item.note || <span className="muted">No note recorded</span>}
      </div>
    </div>
  );
}

export function Workspace({
  initialInspection,
  initialError,
  aiConfiguration,
  initialSection = "overview",
  initialItemId,
  initialPendingReview = false,
}: Props) {
  const [inspection, setInspection] = useState(initialInspection);
  const [section, setSection] = useState<WorkspaceSection>(initialSection);
  const [unsaved, setUnsaved] = useState(false);
  const [lastItemId, setLastItemId] = useState(initialItemId);
  const [reviewEntry, setReviewEntry] = useState({
    itemId: initialSection === "comparison" ? initialItemId : undefined,
    pendingOnly: initialPendingReview,
    token: 0,
  });
  const progress = inspection ? inspectionProgress(inspection) : null;
  const [room, setRoom] = useState("All rooms");
  const [search, setSearch] = useState("");
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState<string | null>(initialError);
  const [issues, setIssues] = useState<Issue[]>([]);
  const [success, setSuccess] = useState(false);
  const [checkingAI, setCheckingAI] = useState(false);
  const [access, setAccess] = useState<AccessResult | null>(null);
  const [accessError, setAccessError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const importRef = useRef<HTMLElement>(null);
  const rooms = groupByRoom(inspection?.baseline ?? []);
  const missing = inspection?.baseline.filter((item) => item.rating === null) ?? [];
  const filtered = rooms
    .filter((entry) => room === "All rooms" || room === entry.name)
    .map((entry) => ({
      ...entry,
      items: entry.items.filter((item) =>
        `${item.name} ${item.room} ${item.note} ${item.id}`
          .toLowerCase()
          .includes(search.toLowerCase()),
      ),
    }))
    .filter((entry) => entry.items.length);

  async function runImport(file?: File) {
    if (
      inspection &&
      !window.confirm(
        "Replace the current inspection? This clears its move-out observations, photos, AI suggestions, and human reviews. Your source workbook is not changed.",
      )
    ) {
      if (fileRef.current) fileRef.current.value = "";
      return;
    }
    setImporting(true);
    setImportError(null);
    setIssues([]);
    setSuccess(false);
    try {
      const form = new FormData();
      form.set("expectedRevision", inspection ? String(inspection.revision) : "none");
      if (file) form.set("file", file);
      else form.set("source", "organizer_sample");
      const response = await fetch("/api/import", { method: "POST", body: form });
      const result = await response.json();
      if (!response.ok) {
        setImportError(result.error ?? "The workbook could not be imported.");
        setIssues(result.issues ?? []);
        return;
      }
      setInspection(result.inspection);
      window.scrollTo({ top: 0, behavior: "instant" });
      setSuccess(true);
      setRoom("All rooms");
      setSearch("");
    } catch {
      setImportError(
        "The application could not be reached. Check the connection and retry; no successful import has been recorded.",
      );
    } finally {
      setImporting(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  function onFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (file) void runImport(file);
  }

  async function checkAI() {
    setCheckingAI(true);
    setAccessError(null);
    try {
      const response = await fetch("/api/ai/access", { method: "POST" });
      const result = await response.json();
      if (result.status) setAccess(result);
      else setAccessError(result.error ?? "The connection check could not be completed.");
    } catch {
      setAccessError(
        "The connection check could not reach InspectIQ. Retry when the application is available.",
      );
    } finally {
      setCheckingAI(false);
    }
  }

  function navigateSection(next: WorkspaceSection, itemId?: number, pendingOnly = false) {
    if (next === section && (!itemId || itemId === lastItemId)) return true;
    if (
      unsaved &&
      !window.confirm(
        "Discard unsaved inspection or review changes before leaving? Saved records and photos will remain.",
      )
    )
      return false;
    setUnsaved(false);
    setSection(next);
    if (itemId) setLastItemId(itemId);
    if (next === "comparison")
      setReviewEntry((value) => ({ itemId, pendingOnly, token: value.token + 1 }));
    const params = new URLSearchParams();
    if (next !== "overview") params.set("view", next);
    if (next === "inspection" && (itemId ?? lastItemId))
      params.set("item", String(itemId ?? lastItemId));
    if (next === "comparison" && itemId) params.set("item", String(itemId));
    if (next === "comparison" && pendingOnly) params.set("review", "pending");
    window.history.replaceState(null, "", params.size ? `/?${params}` : "/");
    window.scrollTo({ top: 0, behavior: "instant" });
    return true;
  }
  function selectedItem(id: number) {
    setLastItemId(id);
    window.history.replaceState(null, "", `/?view=inspection&item=${id}`);
  }
  function showRoom(name: string) {
    if (!navigateSection("records")) return;
    setRoom(name);
    setSearch("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  function showImport() {
    if (!navigateSection("overview")) return;
    setTimeout(() => importRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }), 0);
  }

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <aside className="sidebar" aria-label="Workspace navigation">
        <Link
          className="brand"
          href="/"
          aria-label="InspectIQ home"
          onClick={(event) => {
            event.preventDefault();
            navigateSection("overview");
          }}
        >
          <span className="brand-mark">
            <House size={22} />
            <Check size={12} className="brand-check" />
          </span>
          <span>
            Inspect<span className="brand-iq">IQ</span>
            <small>PROPERTY INTELLIGENCE</small>
          </span>
        </Link>
        <div className="workspace-label">
          <span className="workspace-avatar">
            <Building2 size={17} />
          </span>
          <div>
            Inspection workspace<small>Local workspace</small>
          </div>
          <ChevronRight size={15} />
        </div>
        <p className="nav-label">WORKSPACE</p>
        <nav className="main-nav">
          <button
            className={clsx(section === "overview" && "active")}
            onClick={() => navigateSection("overview")}
            aria-current={section === "overview" ? "page" : undefined}
          >
            <LayoutDashboard size={19} /> Overview
          </button>
          <button
            className={clsx(section === "records" && "active")}
            onClick={() => navigateSection("records")}
            aria-current={section === "records" ? "page" : undefined}
          >
            <FolderOpen size={19} /> Move-in records
            {inspection && <span className="nav-count">{inspection.baseline.length}</span>}
          </button>
          <button
            className={clsx(section === "inspection" && "active")}
            onClick={() => navigateSection("inspection")}
            aria-current={section === "inspection" ? "page" : undefined}
          >
            <ClipboardList size={19} /> Move-out inspection
          </button>
          <button
            className={clsx(section === "photos" && "active")}
            onClick={() => navigateSection("photos")}
            aria-current={section === "photos" ? "page" : undefined}
          >
            <Camera size={19} /> Photo evidence
          </button>
          <button
            className={clsx(section === "comparison" && "active")}
            onClick={() => navigateSection("comparison")}
            aria-current={section === "comparison" ? "page" : undefined}
          >
            <GitCompareArrows size={19} /> Compare &amp; review
          </button>
          <button
            className={clsx(section === "report" && "active")}
            onClick={() => navigateSection("report")}
            aria-current={section === "report" ? "page" : undefined}
          >
            <FileText size={19} /> Inspection report
          </button>
        </nav>
        {inspection && (
          <div className="sidebar-property">
            <p className="nav-label">CURRENT PROPERTY</p>
            <span>
              <span className="small-dot" /> {inspection.property.name}
            </span>
            <small>
              Apartment {inspection.property.unit} · {rooms.length} rooms
            </small>
          </div>
        )}
        <div className="sidebar-bottom">
          <div className="privacy-icon">
            <ShieldCheck size={20} />
          </div>
          <strong>A clear record. A fair review.</strong>
          <p>Evidence first. Your judgment always comes last.</p>
          <div className="local-note">
            <span className="small-dot" /> Stored locally
          </div>
        </div>
      </aside>

      <div className="main-shell">
        <header className="topbar">
          <div className="breadcrumb">
            <span>Workspace</span>
            <ChevronRight size={14} />
            <strong>{sectionLabels[section]}</strong>
          </div>
          <div className="topbar-right">
            <span className="fictional-badge">Fictional sample data</span>
            <span className="avatar" aria-label="Property manager workspace">
              PM
            </span>
          </div>
        </header>
        <main id="main" className="main-content">
          <div className="page-heading">
            <div>
              <p className="eyebrow">YOUR INSPECTION WORKSPACE</p>
              <h1>{pageTitles[section]}</h1>
              <p>{pageDescriptions[section]}</p>
            </div>
            <button className="button button-primary heading-action" onClick={showImport}>
              <Upload size={16} /> Import workbook
            </button>
          </div>

          {success && (
            <div className="notice notice-success" role="status">
              <CheckCircle2 size={19} />
              <div>
                <strong>Move-in records imported successfully.</strong>{" "}
                {inspection?.baseline.length} items across {rooms.length} rooms are saved. Move-out
                observations remain empty.
              </div>
              <button aria-label="Dismiss import confirmation" onClick={() => setSuccess(false)}>
                <X size={17} />
              </button>
            </div>
          )}
          {initialError && !importError && (
            <div className="notice notice-warning" role="alert">
              <AlertCircle size={18} />
              {initialError}
            </div>
          )}

          {inspection?.verificationOnly && section !== "report" && (
            <div className="report-verification-notice" role="status">
              <AlertCircle size={19} />
              <strong>
                Verification-only workspace. Decisions are automated test fixtures, not genuine
                human approvals or a submission record.
              </strong>
            </div>
          )}
          {section === "overview" ? (
            <>
              {inspection ? (
                <section className="property-hero" aria-label="Current inspection">
                  <div className="hero-main">
                    <div className="hero-badge">
                      <span className="small-dot" /> BASELINE LOADED
                    </div>
                    <h2>
                      {inspection.property.name}
                      <span>Apartment {inspection.property.unit}</span>
                    </h2>
                    <p>One apartment. A complete, evidence-led record.</p>
                    <button className="button button-light" onClick={() => showRoom("All rooms")}>
                      View move-in records <ArrowRight size={16} />
                    </button>
                  </div>
                  <div className="hero-building" aria-hidden="true">
                    <Building2 strokeWidth={0.8} />
                  </div>
                  <div className="hero-dates">
                    <div>
                      <CalendarDays size={17} />
                      <span>
                        MOVE-IN<strong>{formatDate(inspection.moveInDate)}</strong>
                      </span>
                    </div>
                    <div>
                      <CalendarDays size={17} />
                      <span>
                        MOVE-OUT<strong>{formatDate(inspection.moveOutDate)}</strong>
                      </span>
                    </div>
                  </div>
                </section>
              ) : (
                <section className="empty-hero">
                  <div className="empty-hero-icon">
                    <ClipboardCheck size={34} strokeWidth={1.6} />
                  </div>
                  <div>
                    <span className="badge badge-green">A BETTER WAY TO INSPECT</span>
                    <h2>Start with a reliable baseline.</h2>
                    <p>
                      Bring your move-in workbook into one organized workspace.
                      <br className="desktop-break" /> Keep every room, rating, and observation
                      together.
                    </p>
                    <button
                      className="button button-primary"
                      onClick={() => void runImport()}
                      disabled={importing}
                    >
                      <FileSpreadsheet size={16} />{" "}
                      {importing ? "Importing workbook…" : "Load organizer sample"}
                      <ArrowRight size={15} />
                    </button>
                  </div>
                  <div className="empty-hero-pattern" aria-hidden="true">
                    <Building2 size={160} strokeWidth={0.65} />
                  </div>
                </section>
              )}

              <div className="stats-grid">
                <div className="stat-card">
                  <span className="stat-icon">
                    <ClipboardCheck size={19} />
                  </span>
                  <span className="stat-label">Inspection items</span>
                  <strong>{inspection ? inspection.baseline.length : "—"}</strong>
                  <small>
                    {inspection ? "Original records preserved" : "Import a workbook to begin"}
                  </small>
                </div>
                <div className="stat-card">
                  <span className="stat-icon">
                    <House size={19} />
                  </span>
                  <span className="stat-label">Rooms covered</span>
                  <strong>{inspection ? rooms.length : "—"}</strong>
                  <small>
                    {inspection ? "Organized for your walkthrough" : "Room-by-room organization"}
                  </small>
                </div>
                <div className="stat-card">
                  <span className="stat-icon stat-icon-amber">
                    <CircleHelp size={19} />
                  </span>
                  <span className="stat-label">Missing baseline ratings</span>
                  <strong>{inspection ? missing.length : "—"}</strong>
                  <small>
                    {inspection
                      ? "Flagged for a careful review"
                      : "Missing information stays visible"}
                  </small>
                </div>
              </div>

              {inspection && progress && (
                <section className="overview-walkthrough">
                  <div className="overview-progress-icon">
                    <ClipboardList size={24} />
                  </div>
                  <div>
                    <span className="eyebrow">MOVE-OUT WALKTHROUGH</span>
                    <h2>
                      {progress.recorded} of {progress.total} items recorded
                    </h2>
                    <p>
                      {progress.rated} rated · {progress.notChecked} not checked ·{" "}
                      {progress.pending} not yet inspected · {progress.photoPairs} complete photo
                      pairs
                    </p>
                    <progress
                      value={progress.recorded}
                      max={progress.total}
                      aria-label="Overview walkthrough progress"
                    />
                  </div>
                  <button
                    className="button button-primary"
                    onClick={() =>
                      navigateSection(
                        progress.recorded === progress.total ? "comparison" : "inspection",
                      )
                    }
                  >
                    {progress.recorded === progress.total
                      ? "Compare & review"
                      : progress.recorded
                        ? "Continue inspection"
                        : "Start move-out"}
                    <ArrowRight size={16} />
                  </button>
                </section>
              )}
              <div className="content-columns">
                <div className="primary-column">
                  <section className="panel room-panel">
                    <div className="panel-heading">
                      <div>
                        <h2>Room by room</h2>
                        <p>
                          {inspection
                            ? "Your move-in baseline, ready to reference."
                            : "Your property takes shape here."}
                        </p>
                      </div>
                      {inspection && (
                        <button className="text-button" onClick={() => showRoom("All rooms")}>
                          View all <ArrowRight size={15} />
                        </button>
                      )}
                    </div>
                    {inspection ? (
                      <div className="room-grid">
                        {rooms.map((entry, index) => (
                          <button
                            className="room-card"
                            key={entry.name}
                            onClick={() => showRoom(entry.name)}
                          >
                            <span className="room-number">
                              {String(index + 1).padStart(2, "0")}
                            </span>
                            <strong>{entry.name}</strong>
                            <span>
                              {entry.items.length} inspection item
                              {entry.items.length === 1 ? "" : "s"}
                            </span>
                            <span className="room-card-footer">
                              {entry.items.some((item) => item.rating === null) ? (
                                <span className="room-warning">
                                  <AlertCircle size={13} /> Missing baseline rating
                                </span>
                              ) : (
                                <span>
                                  <CheckCircle2 size={13} /> Baseline recorded
                                </span>
                              )}
                              <ArrowRight size={15} />
                            </span>
                          </button>
                        ))}
                      </div>
                    ) : (
                      <div className="panel-empty">
                        <FolderOpen size={31} strokeWidth={1.4} />
                        <strong>No rooms loaded yet</strong>
                        <p>
                          Import your workbook to see the original
                          <br />
                          condition of every room.
                        </p>
                      </div>
                    )}
                  </section>
                  <section className="workflow-panel">
                    <span className="eyebrow">A CLEAR PATH FROM START TO FINISH</span>
                    <div className="workflow-steps">
                      <div className="workflow-step">
                        <span className={clsx("step-number", inspection && "step-complete")}>
                          {inspection ? <Check size={16} /> : "01"}
                        </span>
                        <strong>Establish a baseline</strong>
                        <p>Load the original move-in record.</p>
                      </div>
                      <div className="workflow-step">
                        <span className="step-number">02</span>
                        <strong>Record the move-out</strong>
                        <p>Capture conditions and photographs.</p>
                      </div>
                      <div className="workflow-step">
                        <span className="step-number">03</span>
                        <strong>Review with confidence</strong>
                        <p>Check changes. Make the final call.</p>
                      </div>
                    </div>
                  </section>
                </div>
                <div className="secondary-column">
                  <section
                    className="panel import-panel"
                    ref={importRef}
                    aria-labelledby="import-title"
                  >
                    <div className="panel-heading">
                      <div>
                        <span className="section-icon">
                          <FileSpreadsheet size={18} />
                        </span>
                        <h2 id="import-title">Bring in your baseline</h2>
                        <p>Start with the supplied inspection workbook.</p>
                      </div>
                    </div>
                    <input
                      className="visually-hidden"
                      type="file"
                      accept=".xlsx"
                      ref={fileRef}
                      onChange={onFile}
                      id="workbook-file"
                      aria-label="Choose an Excel inspection workbook"
                      disabled={importing || Boolean(initialError)}
                    />
                    <button
                      className="upload-zone"
                      onClick={() => fileRef.current?.click()}
                      disabled={importing || Boolean(initialError)}
                    >
                      <span>
                        <Upload size={21} />
                      </span>
                      <strong>
                        {importing ? "Validating your workbook…" : "Choose an Excel workbook"}
                      </strong>
                      <small>.xlsx format · up to 2 MB</small>
                    </button>
                    <div className="or-divider">
                      <span />
                      or use the supplied data
                      <span />
                    </div>
                    <button
                      className="button button-secondary full-width"
                      onClick={() => void runImport()}
                      disabled={importing || Boolean(initialError)}
                    >
                      {importing ? (
                        <LoaderCircle className="spin" size={17} />
                      ) : (
                        <FileSpreadsheet size={17} />
                      )}
                      Load organizer sample
                    </button>
                    <a className="download-link" href="/samples/project-2-inspection.xlsx" download>
                      <ArrowDownToLine size={14} /> Download original workbook
                    </a>
                    <p className="import-fineprint">
                      Only the move-in records are imported. Move-out observations are entered
                      separately.
                    </p>
                    {importError && (
                      <div className="inline-error" role="alert">
                        <strong>{importError}</strong>
                        {issues.map((issue, index) => (
                          <p key={index}>
                            {issue.sheet && (
                              <b>
                                {issue.sheet}
                                {issue.cell ? ` · ${issue.cell}` : ""}:{" "}
                              </b>
                            )}
                            {issue.message}
                          </p>
                        ))}
                      </div>
                    )}
                    {inspection && (
                      <div className="import-source">
                        <CheckCircle2 size={14} />
                        <span>
                          Saved from <strong>{inspection.sourceFilename}</strong>
                        </span>
                      </div>
                    )}
                  </section>
                  <section className="panel ai-panel">
                    <div className="ai-heading">
                      <span className="ai-icon">
                        <Sparkles size={18} />
                      </span>
                      <h2>AI, with a human in charge.</h2>
                    </div>
                    <p>
                      Suggestions grounded in your observations. Every final classification remains
                      your decision.
                    </p>
                    <div className="ai-status">
                      <span
                        className={clsx(
                          "small-dot",
                          access?.status === "verified" ? "dot-green" : "dot-amber",
                        )}
                      />
                      {access?.status === "verified"
                        ? "API access verified"
                        : aiConfiguration.configured
                          ? "API key configured · not yet verified"
                          : "API key not configured"}
                    </div>
                    <button
                      className="button button-secondary full-width"
                      onClick={() => void checkAI()}
                      disabled={checkingAI}
                    >
                      {checkingAI ? (
                        <LoaderCircle className="spin" size={16} />
                      ) : (
                        <ShieldCheck size={16} />
                      )}
                      {checkingAI ? "Checking Google Gemini…" : "Check Google Gemini connection"}
                    </button>
                    <div aria-live="polite">
                      {access && (
                        <p
                          className={clsx(
                            "access-message",
                            access.status !== "verified" && "access-error",
                          )}
                        >
                          {access.message}
                        </p>
                      )}
                      {accessError && <p className="access-message access-error">{accessError}</p>}
                    </div>
                    <small className="ai-model">Model: {aiConfiguration.model}</small>
                    <Link className="evaluation-entry" href="/evaluation">
                      <ShieldCheck size={16} /> View measured AI evaluation <ArrowRight size={14} />
                    </Link>
                  </section>
                </div>
              </div>
            </>
          ) : section === "records" ? (
            <>
              {!inspection ? (
                <section className="panel records-empty">
                  <FolderOpen size={40} strokeWidth={1.3} />
                  <h2>No baseline records yet</h2>
                  <p>Import the supplied workbook to browse the move-in inspection by room.</p>
                  <button className="button button-primary" onClick={showImport}>
                    Import move-in records <ArrowRight size={16} />
                  </button>
                </section>
              ) : (
                <>
                  <div className="records-summary">
                    <div className="records-property">
                      <span className="records-property-icon">
                        <Building2 size={23} />
                      </span>
                      <div>
                        <strong>
                          {inspection.property.name} · Apartment {inspection.property.unit}
                        </strong>
                        <span>
                          Move-in {formatDate(inspection.moveInDate)} · {inspection.baseline.length}{" "}
                          items · {rooms.length} rooms
                        </span>
                      </div>
                    </div>
                    <span className="badge badge-green">
                      <LockKeyhole size={13} /> Original baseline
                    </span>
                  </div>
                  {missing.length > 0 && (
                    <div className="notice notice-warning">
                      <AlertCircle size={19} />
                      <div>
                        <strong>
                          {missing.length} baseline rating{missing.length > 1 ? "s are" : " is"}{" "}
                          missing.
                        </strong>{" "}
                        These items will remain non-comparable. We never guess a starting condition.
                      </div>
                    </div>
                  )}
                  <div className="records-toolbar">
                    <div className="room-filters" role="group" aria-label="Filter by room">
                      {["All rooms", ...rooms.map((entry) => entry.name)].map((name) => (
                        <button
                          key={name}
                          className={clsx("filter-chip", room === name && "selected")}
                          aria-pressed={room === name}
                          onClick={() => setRoom(name)}
                        >
                          {name}
                        </button>
                      ))}
                    </div>
                    <label className="search-field">
                      <Search size={16} />
                      <span className="visually-hidden">Search move-in records</span>
                      <input
                        placeholder="Search records…"
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                      />
                    </label>
                  </div>
                  {filtered.length ? (
                    filtered.map((entry) => (
                      <section
                        className="panel records-panel"
                        key={entry.name}
                        aria-label={`${entry.name} move-in records`}
                      >
                        <div className="panel-heading">
                          <div className="room-table-heading">
                            <span className="room-table-icon">
                              <House size={17} />
                            </span>
                            <h2>{entry.name}</h2>
                            <span className="table-count">
                              {entry.items.length} item{entry.items.length === 1 ? "" : "s"}
                            </span>
                          </div>
                          <span className="source-label">MOVE-IN BASELINE</span>
                        </div>
                        <div
                          className="items-table"
                          role="table"
                          aria-label={`${entry.name} inspection items`}
                        >
                          <div className="item-row table-header" role="row">
                            <span role="columnheader">ITEM TO CHECK</span>
                            <span role="columnheader">AGE AT MOVE-IN</span>
                            <span role="columnheader">CONDITION</span>
                            <span role="columnheader">INSPECTION NOTE</span>
                          </div>
                          {entry.items.map((item) => (
                            <ItemRow key={item.id} item={item} />
                          ))}
                        </div>
                        <div className="table-footer">
                          <ShieldCheck size={13} /> Original values retained from the supplied
                          workbook.
                        </div>
                      </section>
                    ))
                  ) : (
                    <div className="panel panel-empty">
                      <Search size={29} />
                      <strong>No matching records</strong>
                      <p>Try a different item name or choose another room.</p>
                      <button
                        className="text-button"
                        onClick={() => {
                          setSearch("");
                          setRoom("All rooms");
                        }}
                      >
                        Clear filters
                      </button>
                    </div>
                  )}
                </>
              )}
            </>
          ) : !inspection ? (
            <section className="panel records-empty">
              <ClipboardCheck size={40} />
              <h2>Load the move-in baseline first</h2>
              <p>
                Import the supplied workbook before starting your inspection or adding photographs.
              </p>
              <button className="button button-primary" onClick={showImport}>
                Import workbook <ArrowRight size={16} />
              </button>
            </section>
          ) : section === "inspection" ? (
            <InspectionWorkspace
              inspection={inspection}
              onUpdate={setInspection}
              onDirtyChange={setUnsaved}
              onItemSelected={selectedItem}
              initialItemId={lastItemId}
            />
          ) : section === "comparison" ? (
            <ComparisonWorkspace
              key={reviewEntry.token}
              inspection={inspection}
              model={aiConfiguration.model}
              configured={aiConfiguration.configured}
              onUpdate={setInspection}
              onDirtyChange={setUnsaved}
              onOpenItem={(id) => navigateSection("inspection", id)}
              initialItemId={reviewEntry.itemId}
              initialPendingOnly={reviewEntry.pendingOnly}
              onOpenReport={() => navigateSection("report")}
            />
          ) : section === "report" ? (
            <ReportWorkspace
              key={`${inspection.id}-${inspection.revision}`}
              inspection={inspection}
              onUpdate={setInspection}
              onOpenReviews={(id, pending) => navigateSection("comparison", id, pending)}
              onOpenItem={(id) => navigateSection("inspection", id)}
              onOpenPhotos={() => navigateSection("photos")}
            />
          ) : (
            <PhotoGallery
              inspection={inspection}
              onUpdate={setInspection}
              onOpenItem={(id) => navigateSection("inspection", id)}
            />
          )}
          <footer className="page-footer">
            <span>
              <ShieldCheck size={14} /> Evidence-led inspections. Human-led decisions.
            </span>
            <span>Independent hackathon prototype · Fictional property data</span>
          </footer>
        </main>
      </div>
    </div>
  );
}
