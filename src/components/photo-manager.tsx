"use client";

import { useEffect, useId, useRef, useState, type ChangeEvent } from "react";
import Image from "next/image";
import {
  Camera,
  CheckCircle2,
  ExternalLink,
  ImagePlus,
  LoaderCircle,
  Maximize2,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { formatDate, type BaselineItem, type Inspection, type Photo } from "@/lib/domain";

type Props = {
  inspection: Inspection;
  item: BaselineItem;
  onUpdate: (inspection: Inspection) => void;
  disabled?: boolean;
  readOnly?: boolean;
  onBusyChange?: (busy: boolean) => void;
};
type Phase = "move_in" | "move_out";

export function PhotoManager({
  inspection,
  item,
  onUpdate,
  disabled = false,
  readOnly = false,
  onBusyChange,
}: Props) {
  const dialogId = useId();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [selected, setSelected] = useState<{ file: File; phase: Phase; preview: string } | null>(
    null,
  );
  const [viewing, setViewing] = useState<Photo | null>(null);
  const [rights, setRights] = useState(false);
  const [caption, setCaption] = useState("");
  const [ownership, setOwnership] = useState("own");
  const [credit, setCredit] = useState("");
  const [source, setSource] = useState("");
  const [license, setLicense] = useState("");
  const [licenseUrl, setLicenseUrl] = useState("");
  const uploadDialog = useRef<HTMLDialogElement>(null);
  const viewDialog = useRef<HTMLDialogElement>(null);
  const inputBefore = useRef<HTMLInputElement>(null);
  const inputAfter = useRef<HTMLInputElement>(null);
  const cameraAfter = useRef<HTMLInputElement>(null);
  const blocked = busy || disabled;

  useEffect(() => {
    if (selected) uploadDialog.current?.showModal();
    else uploadDialog.current?.close();
    return () => {
      if (selected) URL.revokeObjectURL(selected.preview);
    };
  }, [selected]);
  useEffect(() => {
    if (viewing) viewDialog.current?.showModal();
    else viewDialog.current?.close();
  }, [viewing]);

  function changeBusy(value: boolean) {
    setBusy(value);
    onBusyChange?.(value);
  }
  function chooseFile(event: ChangeEvent<HTMLInputElement>, phase: Phase) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setError(null);
    setNotice(null);
    if (file.size > 10 * 1024 * 1024) {
      setError("Photographs must be 10 MB or smaller.");
      return;
    }
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setError("Choose a JPEG, PNG or WebP photograph. HEIC and SVG are not supported.");
      return;
    }
    setSelected({ file, phase, preview: URL.createObjectURL(file) });
    setRights(false);
    setCaption("");
    setOwnership("own");
    setCredit("");
    setSource("");
    setLicense("");
    setLicenseUrl("");
  }

  async function uploadPhoto(event: React.FormEvent) {
    event.preventDefault();
    if (!selected || !rights) return;
    if (
      ownership === "licensed" &&
      (!credit.trim() || !source.trim() || !license.trim() || !licenseUrl.trim())
    ) {
      setError(
        "For a licensed photo, include the source, creator credit, license name and license link.",
      );
      return;
    }
    changeBusy(true);
    setError(null);
    try {
      const form = new FormData();
      form.set("inspectionId", inspection.id);
      form.set("expectedRevision", String(inspection.revision));
      form.set("itemId", String(item.id));
      form.set("phase", selected.phase);
      form.set("file", selected.file);
      form.set("caption", caption);
      form.set("rightsConfirmed", "yes");
      form.set(
        "attribution",
        ownership === "own" ? "Inspector-provided illustrative photograph" : credit,
      );
      form.set("licenseName", ownership === "own" ? "Uploader-owned photograph" : license);
      if (ownership === "licensed") {
        form.set("sourceUrl", source);
        form.set("licenseUrl", licenseUrl);
      }
      const response = await fetch("/api/photos", { method: "POST", body: form });
      const result = await response.json();
      if (!response.ok) {
        setError(result.error ?? "The photograph could not be saved.");
        return;
      }
      onUpdate(result.inspection);
      setSelected(null);
      setNotice("Photograph saved. Identifying metadata was removed.");
    } catch {
      setError(
        "The photo could not reach the application. Retry when the connection is available.",
      );
    } finally {
      changeBusy(false);
    }
  }

  async function remove(photo: Photo) {
    if (
      !window.confirm(
        "Remove this photograph from the inspection? The original move-in ratings and notes will stay unchanged.",
      )
    )
      return;
    changeBusy(true);
    setError(null);
    setNotice(null);
    try {
      const response = await fetch(`/api/photos/${photo.id}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          inspectionId: inspection.id,
          expectedRevision: inspection.revision,
        }),
      });
      const result = await response.json();
      if (!response.ok) {
        setError(result.error ?? "The photograph could not be removed.");
        return;
      }
      onUpdate(result.inspection);
      setNotice("Photograph removed.");
    } catch {
      setError("The photograph could not be removed. Check the connection and retry.");
    } finally {
      changeBusy(false);
    }
  }

  return (
    <section className="photo-manager" aria-label={`${item.name} photo evidence`}>
      <div className="subsection-heading">
        <div>
          <h3>
            <Camera size={18} /> Photo evidence
          </h3>
          <p>Keep both views together. Photos save separately from your rating and notes.</p>
        </div>
        <span className="badge badge-neutral">Illustrative images</span>
      </div>
      {!selected && error && (
        <div className="inline-error" role="alert">
          {error}
        </div>
      )}
      {notice && (
        <div className="photo-notice" role="status">
          <CheckCircle2 size={14} />
          {notice}
        </div>
      )}
      <div className="photo-pair-grid">
        {(["move_in", "move_out"] as const).map((phase) => {
          const photos = inspection.photos.filter(
            (photo) => photo.itemId === item.id && photo.phase === phase,
          );
          const label = phase === "move_in" ? "Move-in" : "Move-out";
          return (
            <div className="photo-phase" key={phase}>
              <div className="photo-phase-heading">
                <strong>{label}</strong>
                <span>
                  {formatDate(phase === "move_in" ? inspection.moveInDate : inspection.moveOutDate)}
                </span>
              </div>
              {photos.length ? (
                <div className="photo-list">
                  {photos.map((photo) => (
                    <figure key={photo.id} className="photo-card">
                      <button
                        className="photo-preview"
                        onClick={() => setViewing(photo)}
                        aria-label={`Enlarge ${label.toLowerCase()} photograph of ${item.name}`}
                      >
                        <Image
                          unoptimized
                          loading="eager"
                          src={`/api/photos/${photo.id}`}
                          width={photo.width ?? 1200}
                          height={photo.height ?? 900}
                          alt={`${label} illustrative view of ${item.name}`}
                        />
                        <span className="photo-zoom">
                          <Maximize2 size={15} />
                        </span>
                        <span className="photo-illustrative">Illustrative</span>
                      </button>
                      <figcaption>
                        <p>
                          {photo.caption ||
                            "Illustrative photograph for this fictional inspection."}
                        </p>
                        <div className="photo-credit">
                          {photo.attribution} · {photo.licenseName}
                        </div>
                        {!readOnly && (
                          <button
                            className="photo-remove"
                            disabled={blocked}
                            onClick={() => void remove(photo)}
                            aria-label={`Remove ${label.toLowerCase()} photograph`}
                          >
                            <Trash2 size={13} /> Remove photo
                          </button>
                        )}
                      </figcaption>
                    </figure>
                  ))}
                </div>
              ) : (
                <div className="photo-empty">
                  <ImagePlus size={25} strokeWidth={1.4} />
                  <strong>No {label.toLowerCase()} photo</strong>
                  <p>
                    {phase === "move_in"
                      ? "A missing baseline photo stays visible. We do not infer what it showed."
                      : "Add a clear view of the condition you observed."}
                  </p>
                </div>
              )}
              {!readOnly && (
                <div className="photo-upload-actions">
                  <input
                    ref={phase === "move_in" ? inputBefore : inputAfter}
                    className="visually-hidden"
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    aria-label={`Upload ${label.toLowerCase()} photograph`}
                    onChange={(event) => chooseFile(event, phase)}
                  />
                  <button
                    className="button button-secondary"
                    disabled={blocked || photos.length >= 3}
                    onClick={() =>
                      (phase === "move_in" ? inputBefore : inputAfter).current?.click()
                    }
                  >
                    <Upload size={14} /> Choose photo
                  </button>
                  {phase === "move_out" && (
                    <>
                      <input
                        ref={cameraAfter}
                        className="visually-hidden"
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        capture="environment"
                        aria-label="Take move-out photograph"
                        onChange={(event) => chooseFile(event, phase)}
                      />
                      <button
                        className="button button-secondary camera-button"
                        aria-label="Take a move-out photo with the camera"
                        disabled={blocked || photos.length >= 3}
                        onClick={() => cameraAfter.current?.click()}
                      >
                        <Camera size={16} />
                      </button>
                    </>
                  )}
                  <span>{photos.length}/3</span>
                </div>
              )}
            </div>
          );
        })}
      </div>
      <p className="photo-disclosure">
        <ShieldCheck size={14} /> Sample and uploaded images illustrate a fictional inspection. They
        are not historical photographs of this apartment. Open a photo for its source and reuse
        information.
      </p>

      <dialog
        className="photo-dialog"
        ref={uploadDialog}
        onCancel={(event) => {
          event.preventDefault();
          if (!busy) setSelected(null);
        }}
        aria-labelledby={`${dialogId}-upload-title`}
      >
        <div className="dialog-heading">
          <div>
            <span className="eyebrow">PHOTO EVIDENCE</span>
            <h2 id={`${dialogId}-upload-title`}>
              Add {selected?.phase === "move_in" ? "move-in" : "move-out"} photograph
            </h2>
          </div>
          <button
            className="icon-button"
            aria-label="Cancel photo upload"
            disabled={busy}
            onClick={() => setSelected(null)}
          >
            <X size={20} />
          </button>
        </div>
        <form onSubmit={(event) => void uploadPhoto(event)} className="photo-upload-form">
          {selected && (
            <div className="upload-preview">
              <Image
                unoptimized
                loading="eager"
                src={selected.preview}
                alt="Selected photograph preview"
                width={600}
                height={400}
              />
            </div>
          )}
          <label className="field-label">
            Photo description <span>optional</span>
            <input
              maxLength={500}
              value={caption}
              onChange={(event) => setCaption(event.target.value)}
              placeholder="What should the reviewer notice?"
            />
          </label>
          <label className="field-label">
            Photo source
            <select value={ownership} onChange={(event) => setOwnership(event.target.value)}>
              <option value="own">My own staged photograph</option>
              <option value="licensed">Licensed public photograph</option>
            </select>
          </label>
          {ownership === "licensed" && (
            <div className="photo-source-fields">
              <label className="field-label">
                Creator credit
                <input
                  value={credit}
                  maxLength={300}
                  onChange={(event) => setCredit(event.target.value)}
                  required
                />
              </label>
              <label className="field-label">
                Source page
                <input
                  type="url"
                  value={source}
                  onChange={(event) => setSource(event.target.value)}
                  placeholder="https://…"
                  required
                />
              </label>
              <label className="field-label">
                License name
                <input
                  value={license}
                  maxLength={200}
                  onChange={(event) => setLicense(event.target.value)}
                  placeholder="For example, CC BY 4.0"
                  required
                />
              </label>
              <label className="field-label">
                License link
                <input
                  type="url"
                  value={licenseUrl}
                  onChange={(event) => setLicenseUrl(event.target.value)}
                  placeholder="https://…"
                  required
                />
              </label>
            </div>
          )}
          <label className="rights-confirmation">
            <input
              type="checkbox"
              checked={rights}
              onChange={(event) => setRights(event.target.checked)}
            />
            I own this photo or have reuse permission. It contains no people or identifying details.
          </label>
          <p className="form-help">
            JPEG, PNG or WebP · 10 MB maximum · 40 megapixels maximum. Metadata is removed; the
            photo is stored locally.
          </p>
          {selected && error && (
            <div className="inline-error" role="alert">
              {error}
            </div>
          )}
          <div className="dialog-actions">
            <button
              type="button"
              className="button button-secondary"
              disabled={busy}
              onClick={() => setSelected(null)}
            >
              Cancel
            </button>
            <button className="button button-primary" disabled={busy || !rights}>
              {busy ? <LoaderCircle size={16} className="spin" /> : <Upload size={16} />}
              {busy ? "Saving photo…" : "Save photograph"}
            </button>
          </div>
        </form>
      </dialog>

      <dialog
        className="photo-dialog viewer-dialog"
        ref={viewDialog}
        onCancel={() => setViewing(null)}
        aria-labelledby={`${dialogId}-view-title`}
      >
        <div className="dialog-heading">
          <div>
            <span className="eyebrow">ILLUSTRATIVE PHOTO</span>
            <h2 id={`${dialogId}-view-title`}>
              {item.room} · {item.name}
            </h2>
          </div>
          <button
            className="icon-button"
            aria-label="Close enlarged photograph"
            onClick={() => setViewing(null)}
          >
            <X size={20} />
          </button>
        </div>
        {viewing && (
          <>
            <div className="enlarged-photo">
              <Image
                unoptimized
                loading="eager"
                src={`/api/photos/${viewing.id}`}
                alt={viewing.caption || `Illustrative photograph of ${item.name}`}
                width={viewing.width ?? 1200}
                height={viewing.height ?? 900}
              />
            </div>
            <div className="viewer-credit">
              <p>{viewing.caption || "Illustrative photograph for the fictional inspection."}</p>
              <strong>{viewing.attribution}</strong>
              <span>{viewing.permission}</span>
              <span>
                Processing: orientation normalized, resized/reencoded, and identifying metadata
                removed. No scene or condition edits.
              </span>
              <div>
                {viewing.sourceUrl && (
                  <a href={viewing.sourceUrl} target="_blank" rel="noopener noreferrer">
                    Original source <ExternalLink size={13} />
                  </a>
                )}
                {viewing.licenseUrl ? (
                  <a href={viewing.licenseUrl} target="_blank" rel="noopener noreferrer">
                    {viewing.licenseName} <ExternalLink size={13} />
                  </a>
                ) : (
                  <span>{viewing.licenseName}</span>
                )}
              </div>
            </div>
          </>
        )}
      </dialog>
    </section>
  );
}

export function SamplePhotoKit({
  inspection,
  onUpdate,
  itemId,
  onBusyChange,
  disabled = false,
}: {
  inspection: Inspection;
  onUpdate: (inspection: Inspection) => void;
  itemId?: number;
  onBusyChange?: (busy: boolean) => void;
  disabled?: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  if (itemId && ![1, 9, 12].includes(itemId)) return null;
  async function add() {
    setBusy(true);
    onBusyChange?.(true);
    setError(null);
    setMessage(null);
    try {
      const response = await fetch("/api/photos/sample", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          inspectionId: inspection.id,
          expectedRevision: inspection.revision,
          ...(itemId ? { itemId } : {}),
        }),
      });
      const result = await response.json();
      if (!response.ok) {
        setError(result.error ?? "The sample photographs could not be added.");
        return;
      }
      onUpdate(result.inspection);
      setMessage(result.message);
    } catch {
      setError("The photographs could not reach the application. Retry when it is available.");
    } finally {
      setBusy(false);
      onBusyChange?.(false);
    }
  }
  return (
    <section className="sample-photo-kit">
      <div className="sample-kit-icon">
        <Camera size={21} />
      </div>
      <div>
        <h3>Licensed illustrative photo {itemId ? "pair" : "kit"}</h3>
        <p>
          {itemId
            ? "Use the included matching stock views for this item."
            : "Six real, licensed stock photographs for the entrance door, kitchen cabinets and dishwasher."}{" "}
          These illustrate the photo workflow; they do not prove the fictional observations.
          Existing photos are preserved.
        </p>
        <button className="text-button" disabled={busy || disabled} onClick={() => void add()}>
          {busy ? <LoaderCircle size={15} className="spin" /> : <ImagePlus size={15} />}
          {busy
            ? "Adding photographs…"
            : itemId
              ? "Use illustrative pair"
              : "Add three illustrative pairs"}
        </button>
        {error && (
          <p className="inline-error" role="alert">
            {error}
          </p>
        )}
        {message && (
          <p className="photo-notice" role="status">
            {message}
          </p>
        )}
      </div>
    </section>
  );
}

export function PhotoGallery({
  inspection,
  onUpdate,
  onOpenItem,
}: {
  inspection: Inspection;
  onUpdate: (inspection: Inspection) => void;
  onOpenItem: (id: number) => void;
}) {
  const items = inspection.baseline.filter((item) =>
    inspection.photos.some((photo) => photo.itemId === item.id),
  );
  return (
    <div className="photo-gallery">
      <SamplePhotoKit inspection={inspection} onUpdate={onUpdate} />
      {!items.length ? (
        <div className="panel panel-empty">
          <Camera size={34} strokeWidth={1.4} />
          <strong>No photographs yet</strong>
          <p>Add a photo during the room walkthrough, or use the licensed illustrative kit.</p>
        </div>
      ) : (
        items.map((item) => (
          <section className="panel gallery-item" key={item.id}>
            <div className="panel-heading">
              <div>
                <span className="eyebrow">{item.room.toUpperCase()}</span>
                <h2>{item.name}</h2>
              </div>
              <button className="text-button" onClick={() => onOpenItem(item.id)}>
                Manage this item
              </button>
            </div>
            <PhotoManager inspection={inspection} item={item} onUpdate={onUpdate} readOnly />
          </section>
        ))
      )}
    </div>
  );
}
