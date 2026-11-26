import { useEffect, useMemo, useRef, useState } from "react";
import type { ToolDefinition } from "@/lib/tools";
import type { MetadataInspection } from "@/lib/image-metadata";
import type { MetadataDetails } from "@/lib/metadata-details";
import { METADATA_MAX_BYTES } from "@/lib/image-metadata";
import { editorText } from "@/lib/i18n/french-editor";
import { captureAnalyticsEvent, createAnalyticsId, getToolAnalyticsContext } from "@/lib/analytics";

type Stage = "empty" | "reading" | "ready";
type DetailedInspection = MetadataInspection & { details: MetadataDetails };
type WorkerReply = { type: "inspected"; inspection: DetailedInspection } | { type: "error"; message: string };
const formatLabels: Record<MetadataInspection["format"], string> = { jpeg: "JPG", png: "PNG", webp: "WebP" };

async function verifyPreview(url: string) {
  const image = new Image();
  image.src = url;
  try { await image.decode(); } catch { throw new Error("Your browser could not open this photo. Choose another JPG, PNG or WebP image."); }
  if (!image.naturalWidth || !image.naturalHeight) throw new Error("This photo could not be previewed. Choose another image.");
}

export function ExifViewer({ task, removeHref = "/remove-image-metadata", locale = "en" }: { task: ToolDefinition; removeHref?: string; locale?: string }) {
  const tx = (text: string) => editorText(locale, text);
  const [stage, setStage] = useState<Stage>("empty");
  const [inspection, setInspection] = useState<DetailedInspection | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const workerRef = useRef<Worker | null>(null);
  const urls = useRef(new Set<string>());
  const input = useRef<HTMLInputElement>(null);
  const select = useRef<HTMLButtonElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const attempt = useRef("");
  const context = useMemo(() => getToolAnalyticsContext(task), [task]);
  const busy = stage === "reading";

  useEffect(() => { if (context) captureAnalyticsEvent("tool_viewed", context); }, [context]);
  useEffect(() => {
    const activeUrls = urls.current;
    return () => { workerRef.current?.terminate(); workerRef.current = null; activeUrls.forEach(url => URL.revokeObjectURL(url)); activeUrls.clear(); };
  }, []);
  useEffect(() => { if (stage === "ready") heading.current?.focus(); }, [stage]);

  function clear() {
    workerRef.current?.terminate(); workerRef.current = null;
    urls.current.forEach(url => URL.revokeObjectURL(url)); urls.current.clear();
    setStage("empty"); setInspection(null); setPreview(null); setError(null); setDragging(false);
  }
  function urlFor(blob: Blob) { const url = URL.createObjectURL(blob); urls.current.add(url); return url; }
  function fail(message: string) { clear(); setError(message); }
  function choose(files: FileList | File[]) {
    clear();
    if (files.length !== 1) { setError(tx("Choose one photo at a time.")); return; }
    const file = files[0];
    if (!file.size) { setError(tx("This file is empty. Choose another photo.")); return; }
    if (file.size > METADATA_MAX_BYTES) { setError(tx("Choose a photo smaller than 25 MB.")); return; }
    attempt.current = createAnalyticsId();
    const ids = { task_attempt_id: attempt.current };
    setStage("reading");
    captureAnalyticsEvent("upload_started", { ...context, ...ids });
    captureAnalyticsEvent("file_uploaded", { ...context, ...ids, input_format: file.type || "unknown", result: "success" });
    let worker: Worker;
    try { worker = new Worker(new URL("../lib/image-metadata.worker.ts", import.meta.url), { type: "module" }); }
    catch { fail(tx("This browser could not start the photo reader. Reload the page or try another browser.")); return; }
    workerRef.current = worker;
    worker.onerror = event => {
      event.preventDefault();
      if (workerRef.current === worker) fail(tx("The photo reader stopped. Choose your photo again."));
    };
    worker.onmessageerror = () => { if (workerRef.current === worker) fail(tx("The photo reader stopped. Choose your photo again.")); };
    worker.onmessage = async (event: MessageEvent<WorkerReply>) => {
      if (workerRef.current !== worker) return;
      try {
        if (event.data.type === "error") throw new Error(event.data.message);
        const originalUrl = urlFor(file);
        await verifyPreview(originalUrl);
        if (workerRef.current !== worker) return;
        setInspection(event.data.inspection); setPreview(originalUrl); setStage("ready");
        captureAnalyticsEvent("image_loaded", { ...context, ...ids, input_format: event.data.inspection.format });
      } catch (failure) {
        if (workerRef.current !== worker) return;
        captureAnalyticsEvent("upload_failed", { ...context, ...ids, failure_category: "image_decode_error", result: "failure" });
        fail(failure instanceof Error ? tx(failure.message) : tx("This photo could not be read. Choose another image."));
      }
    };
    worker.postMessage({ type: "inspect", file });
  }

  const fields = inspection?.details.fields ?? [];
  const groups = [...new Set(fields.map(field => field.group))];
  const hasDetails = fields.length > 0;
  const gps = Boolean(inspection?.removable.includes("Location data (GPS)"));
  const ready = inspection && preview && stage === "ready";
  return <section aria-label={tx("Photo metadata viewer")} className="bg-white" onDragOver={event => { event.preventDefault(); if (!busy) setDragging(true); }} onDragLeave={() => setDragging(false)} onDrop={event => { event.preventDefault(); setDragging(false); if (!busy) choose(event.dataTransfer.files); }}>
    <input ref={input} type="file" accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp" aria-label={tx("Choose a photo")} data-clarity-mask="true" className="sr-only" onChange={event => { const files = event.currentTarget.files; if (files?.length) choose(files); event.currentTarget.value = ""; }} />
    {ready ? <div className="grid gap-6 p-5 sm:p-8 md:grid-cols-2 md:items-start">
      <div className="flex min-w-0 items-center justify-center bg-[var(--sit-paper)] p-3"><img src={preview} alt={tx("Your photo preview")} data-clarity-mask="true" className="max-h-44 max-w-full object-contain sm:max-h-80" /></div>
      <div className="min-w-0">
        <h2 ref={heading} tabIndex={-1} className="text-xl font-semibold outline-none">{hasDetails ? tx("Photo details found") : tx("No metadata found in this photo")}</h2>
        <p className="mt-3 text-sm leading-6 text-[var(--sit-muted)]">{gps ? tx("This photo contains a GPS location tag.") : hasDetails ? tx("These details are stored inside the file. Review them before you share the photo.") : tx("This photo has no readable EXIF, GPS, XMP or IPTC details.")}</p>
        <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2 border-t border-[var(--sit-line)] pt-4 text-sm">
          <div><dt className="text-xs font-semibold text-[var(--sit-muted)]">{tx("Format")}</dt><dd>{formatLabels[inspection.format]}</dd></div>
          <div><dt className="text-xs font-semibold text-[var(--sit-muted)]">{tx("Dimensions")}</dt><dd>{inspection.width} × {inspection.height} px</dd></div>
          {inspection.orientation !== 1 && <div><dt className="text-xs font-semibold text-[var(--sit-muted)]">{tx("Display orientation")}</dt><dd>{tx(`Tag ${inspection.orientation}`)}</dd></div>}
        </dl>
        {hasDetails ? <div data-clarity-mask="true" className="mt-4 max-h-80 overflow-y-auto overscroll-contain pr-2" tabIndex={0} role="region" aria-label={tx("Details found in your photo")}>
          {fields.length > 12 && <p className="mb-3 text-xs leading-5 text-[var(--sit-muted)]">{tx(`${fields.length} details found. Scroll to see more.`)}</p>}
          {groups.map(group => <div key={group} className="mb-4 last:mb-0">
            <h3 className="mb-1 text-xs font-semibold text-[var(--sit-muted)]">{tx(group)}</h3>
            <dl className="divide-y divide-[#e5e6e0]">{fields.filter(field => field.group === group).map((field, index) => <div key={index} className="py-2 first:pt-0">
              <dt className="break-words font-medium text-[var(--sit-ink)] [overflow-wrap:anywhere]">{tx(field.label)}</dt>
              <dd className="mt-1 whitespace-pre-wrap break-words [overflow-wrap:anywhere]">{field.value}</dd>
            </div>)}</dl>
          </div>)}
          {inspection.details.summarized && <p className="mt-2 text-xs leading-5 text-[var(--sit-muted)]">{tx("Large, binary or unreadable metadata is summarized rather than listed field by field.")}</p>}
        </div> : <p className="mt-4 text-sm leading-6 text-[var(--sit-muted)]">{tx("Many apps remove metadata when you share, screenshot or export a photo, and messaging services often strip it automatically. A photo can also be saved without any embedded details. This page only reports what is stored inside the file you chose.")}</p>}
        <p className="mt-4 text-sm leading-6 text-[var(--sit-muted)]">{tx("This viewer is read-only and never changes your photo. To share a copy without these details, use the")} <a href={removeHref} className="font-medium text-[var(--sit-link)] underline underline-offset-4">{tx("photo metadata remover")}</a>.</p>
        <button type="button" onClick={() => { clear(); requestAnimationFrame(() => select.current?.focus()); }} className="mt-3 inline-flex min-h-11 items-center text-sm text-[var(--sit-muted)] underline underline-offset-4 focus-visible:ring-2 focus-visible:ring-[#4264d8]">{busy ? tx("Cancel") : tx("Choose another photo")}</button>
      </div>
    </div> : <div className="flex min-h-[320px] flex-col items-center justify-center p-5 text-center sm:min-h-[400px] sm:p-8">
      <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="mb-4 h-10 w-10 text-[#0f766e]"><circle cx="12" cy="12" r="9"/><path d="M12 16v-4"/><path d="M12 8h.01"/></svg>
      <h2 data-upload-heading className="text-xl font-semibold sm:text-2xl">{stage === "reading" ? tx("Reading your photo…") : dragging ? tx("Drop your photo here") : tx(task.uploadHeading ?? "")}</h2>
      <p className="mt-3 text-sm text-[var(--sit-muted)]">{tx("One JPG, PNG or WebP photo, up to 25 MB.")}</p>
      <button ref={select} type="button" disabled={busy} onClick={() => input.current?.click()} className="mt-6 inline-flex min-h-11 items-center justify-center bg-[var(--sit-accent)] px-6 py-3 text-sm font-semibold text-white hover:bg-[var(--sit-accent-hover)] disabled:opacity-60 focus-visible:ring-2 focus-visible:ring-[#4264d8] focus-visible:ring-offset-2">{stage === "reading" ? tx("Reading…") : tx("Select photo")}</button>
      {stage === "reading" && <button type="button" onClick={clear} className="mt-2 min-h-11 text-sm underline underline-offset-4">{tx("Cancel")}</button>}
      <p className="mt-4 text-xs text-[var(--sit-muted)]">{tx("Free. No account needed. Your photo stays on this device.")}</p>
      {error && <p role="alert" className="mt-4 max-w-md text-sm leading-6 text-[#a33b33]">{error}</p>}
    </div>}
    <span role="status" aria-live="polite" className="sr-only">{stage === "reading" ? tx("Reading photo metadata") : ""}</span>
    <noscript><p className="p-5 text-sm">{tx("Enable JavaScript to read photo metadata in your browser.")}</p></noscript>
  </section>;
}
