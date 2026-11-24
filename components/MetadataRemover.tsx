import { useEffect, useMemo, useRef, useState } from "react";
import type { ToolDefinition } from "@/lib/tools";
import type { MetadataInspection } from "@/lib/image-metadata";
import type { MetadataDetails } from "@/lib/metadata-details";
import { METADATA_MAX_BYTES, metadataFilename } from "@/lib/image-metadata";
import { captureAnalyticsEvent, createAnalyticsId, getToolAnalyticsContext } from "@/lib/analytics";
import { editorText } from "@/lib/i18n/french-editor";

type Stage = "empty" | "reading" | "ready" | "cleaning" | "done";
type DetailedInspection = MetadataInspection & { details: MetadataDetails };
type WorkerReply = { type: "inspected"; inspection: DetailedInspection } | { type: "cleaned"; buffer: ArrayBuffer } | { type: "error"; message: string };

async function verifyPreview(url: string, tx: (text: string) => string) {
  const image = new Image();
  image.src = url;
  try { await image.decode(); } catch { throw new Error(tx("Your browser could not open this photo. Choose another JPG, PNG or WebP image.")); }
  if (!image.naturalWidth || !image.naturalHeight) throw new Error(tx("This photo could not be previewed. Choose another image."));
}

export function MetadataRemover({ task, locale = "en" }: { task: ToolDefinition; locale?: string }) {
  const tx = (text: string) => editorText(locale, text);
  const [stage, setStage] = useState<Stage>("empty");
  const [inspection, setInspection] = useState<DetailedInspection | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [download, setDownload] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [removeColorProfile, setRemoveColorProfile] = useState(false);
  const [dragging, setDragging] = useState(false);
  const workerRef = useRef<Worker | null>(null);
  const urls = useRef(new Set<string>());
  const input = useRef<HTMLInputElement>(null);
  const select = useRef<HTMLButtonElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const identifiers = useRef({ attempt: "", exported: "" });
  const exporting = useRef(false);
  const context = useMemo(() => getToolAnalyticsContext(task), [task]);
  const busy = stage === "reading" || stage === "cleaning";

  useEffect(() => { if (context) captureAnalyticsEvent("tool_viewed", context); }, [context]);
  useEffect(() => {
    const activeUrls = urls.current;
    return () => { workerRef.current?.terminate(); workerRef.current = null; activeUrls.forEach(url => URL.revokeObjectURL(url)); activeUrls.clear(); };
  }, []);
  useEffect(() => { if (stage === "ready" || stage === "done") heading.current?.focus(); }, [stage]);

  function clear() {
    workerRef.current?.terminate(); workerRef.current = null;
    urls.current.forEach(url => URL.revokeObjectURL(url)); urls.current.clear();
    setRemoveColorProfile(false);
    setStage("empty"); setInspection(null); setPreview(null); setDownload(null); setError(null); setDragging(false);
    exporting.current = false;
  }
  function urlFor(blob: Blob) { const url = URL.createObjectURL(blob); urls.current.add(url); return url; }
  function fail(message: string) { clear(); setError(message); }
  function choose(files: FileList | File[]) {
    clear();
    if (files.length !== 1) { setError(tx("Choose one photo at a time.")); return; }
    const file = files[0];
    if (!file.size) { setError(tx("This file is empty. Choose another photo.")); return; }
    if (file.size > METADATA_MAX_BYTES) { setError(tx("Choose a photo smaller than 25 MB.")); return; }
    identifiers.current = { attempt: createAnalyticsId(), exported: createAnalyticsId() };
    const ids = { task_attempt_id: identifiers.current.attempt, export_id: identifiers.current.exported };
    setStage("reading");
    captureAnalyticsEvent("upload_started", { ...context, ...ids });
    captureAnalyticsEvent("file_uploaded", { ...context, ...ids, input_format: file.type || "unknown", result: "success" });
    let worker: Worker;
    try { worker = new Worker(new URL("../lib/image-metadata.worker.ts", import.meta.url), { type: "module" }); }
    catch { fail(tx("This browser could not start the photo reader. Reload the page or try another browser.")); return; }
    workerRef.current = worker;
    let currentInspection: DetailedInspection | null = null;
    worker.onerror = event => {
      event.preventDefault();
      if (workerRef.current === worker) fail(tx("The photo reader stopped. Choose your photo again."));
    };
    worker.onmessage = async (event: MessageEvent<WorkerReply>) => {
      if (workerRef.current !== worker) return;
      try {
        if (event.data.type === "error") throw new Error(event.data.message);
        if (event.data.type === "inspected") {
          const originalUrl = urlFor(file);
          await verifyPreview(originalUrl, tx);
          if (workerRef.current !== worker) return;
          currentInspection = event.data.inspection;
          setInspection(currentInspection); setPreview(originalUrl); setStage("ready");
          captureAnalyticsEvent("image_loaded", { ...context, ...ids, input_format: currentInspection.format });
        } else if (currentInspection) {
          const outputUrl = urlFor(new Blob([event.data.buffer], { type: `image/${currentInspection.format}` }));
          await verifyPreview(outputUrl, tx);
          if (workerRef.current !== worker) return;
          setPreview(outputUrl); setDownload(outputUrl); setStage("done");
          captureAnalyticsEvent("export_completed", { ...context, ...ids, output_format: currentInspection.format, output_width: currentInspection.width, output_height: currentInspection.height, output_bytes: event.data.buffer.byteLength, result: "success" });
          worker.terminate(); workerRef.current = null;
        }
      } catch (failure) {
        if (workerRef.current !== worker) return;
        captureAnalyticsEvent(exporting.current ? "export_failed" : "upload_failed", { ...context, ...ids, failure_category: "image_decode_error", result: "failure" });
        fail(failure instanceof Error ? failure.message : tx("This photo could not be read. Choose another image."));
      }
    };
    worker.postMessage({ type: "inspect", file });
    // Export is a separate message so the user can inspect the summary first.
    workerRef.current.onmessageerror = () => { if (workerRef.current === worker) fail(tx("The photo reader stopped. Choose your photo again.")); };
  }
  function clean() {
    if (!workerRef.current || !inspection || stage !== "ready") return;
    setStage("cleaning");
    exporting.current = true;
    captureAnalyticsEvent("export_started", { ...context, task_attempt_id: identifiers.current.attempt, export_id: identifiers.current.exported, input_format: inspection.format, output_format: inspection.format });
    workerRef.current.postMessage({ type: "clean", removeColorProfile });
  }
  const hasRemovable = Boolean(inspection?.removable.length || removeColorProfile);
  const retained = inspection?.retained.filter(label => !removeColorProfile || label !== "Colour profile") ?? [];
  const ready = inspection && preview && (stage === "ready" || stage === "done" || stage === "cleaning");
  return <section aria-label={tx("Photo metadata remover")} className="bg-white" onDragOver={event => { event.preventDefault(); if (!busy) setDragging(true); }} onDragLeave={() => setDragging(false)} onDrop={event => { event.preventDefault(); setDragging(false); if (!busy) choose(event.dataTransfer.files); }}>
    <input ref={input} type="file" accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp" aria-label={tx("Choose a photo")} data-clarity-mask="true" className="sr-only" onChange={event => { const files = event.currentTarget.files; if (files?.length) choose(files); event.currentTarget.value = ""; }} />
    {ready ? <div className="grid gap-6 p-5 sm:p-8 md:grid-cols-2 md:items-center">
      <div className="flex min-w-0 items-center justify-center bg-[var(--sit-paper)] p-3"><img src={preview} alt={tx("Your photo preview")} data-clarity-mask="true" className="max-h-44 max-w-full object-contain sm:max-h-80" /></div>
      <div className="min-w-0">
        <h2 ref={heading} tabIndex={-1} className="text-xl font-semibold outline-none">{stage === "done" ? tx("Your cleaned photo is ready") : hasRemovable ? tx("Photo details found") : tx("No removable metadata found")}</h2>
        {stage === "done" ? <p role="status" className="mt-3 text-sm leading-6 text-[var(--sit-muted)]">{hasRemovable ? tx("The supported embedded information has been removed.") : tx("No supported removable metadata was found.")} {tx("Download this copy to share it. Your original file has not changed.")}</p> : <>
          <p className="mt-3 text-sm leading-6 text-[var(--sit-muted)]">{inspection.removable.includes("Location data (GPS)") ? tx("This photo contains a GPS location tag.") : hasRemovable ? tx("Remove these details before sharing a copy of your photo.") : tx("You can still download a copy with a neutral filename.")}</p>
          {inspection.removable.length > 0 && <details open className="mt-2 text-sm text-[var(--sit-muted)]">
            <summary className="min-h-11 cursor-pointer py-3 font-medium">{tx("What will be removed?")}</summary>
            {inspection.details.fields.length > 4 && <p className="mb-3 text-xs leading-5 text-[var(--sit-muted)]">{tx(`${inspection.details.fields.length} details found. Scroll to see more.`)}</p>}
            <div data-clarity-mask="true" className="max-h-80 overflow-y-auto overscroll-contain pr-2" tabIndex={0} role="region" aria-label={tx("Details found in your photo")}>
              {[...new Set(inspection.details.fields.map(field => field.group))].map(group => <div key={group} className="mb-4 last:mb-0">
                <h3 className="mb-1 text-xs font-semibold text-[var(--sit-muted)]">{group}</h3>
                <dl className="divide-y divide-[#e5e6e0]">{inspection.details.fields.filter(field => field.group === group).map((field, index) => <div key={index} className="py-2 first:pt-0">
                  <dt className="break-words font-medium text-[var(--sit-ink)] [overflow-wrap:anywhere]">{field.label}</dt>
                  <dd className="mt-1 whitespace-pre-wrap break-words [overflow-wrap:anywhere]">{field.value}</dd>
                </div>)}</dl>
              </div>)}
              <ul className="mt-3 space-y-1 text-xs leading-5 text-[var(--sit-muted)]">{inspection.removable.map(label => <li key={label}>{label}</li>)}</ul>
              {inspection.details.summarized && <p className="mt-2 text-xs leading-5 text-[var(--sit-muted)]">{tx("Large, binary or unreadable metadata is summarized. It will still be removed.")}</p>}
            </div>
            {retained.length > 0 && <p className="mt-3 text-xs leading-5 text-[var(--sit-muted)]">{tx(`Kept in this image: ${retained.join(" · ")}.`)}</p>}
          </details>}
        </>}
        {stage !== "done" && inspection.retained.includes("Colour profile") && <label className="mt-3 flex min-h-11 cursor-pointer items-start gap-3 py-2 text-sm text-[var(--sit-muted)]">
          <input type="checkbox" checked={removeColorProfile} disabled={busy} onChange={event => setRemoveColorProfile(event.currentTarget.checked)} className="mt-1 h-4 w-4 shrink-0 accent-[#1e211e]" />
          <span>{tx("Also remove colour profiles")}<span className="block text-xs leading-5 text-[var(--sit-muted)]">{tx("May change colours.")}</span></span>
        </label>}
        {stage === "done" && download ? <a href={download} download={metadataFilename(inspection.format)} onClick={() => captureAnalyticsEvent("download_clicked", { ...context, task_attempt_id: identifiers.current.attempt, export_id: identifiers.current.exported, output_format: inspection.format, result: "success" })} className="mt-5 inline-flex min-h-11 items-center justify-center bg-[var(--sit-accent)] px-6 py-3 text-sm font-semibold text-white hover:bg-[var(--sit-accent-hover)] focus-visible:ring-2 focus-visible:ring-[#4264d8] focus-visible:ring-offset-2">{tx("Download clean photo")}</a> : <button type="button" disabled={busy} onClick={clean} className="mt-5 inline-flex min-h-11 items-center justify-center bg-[var(--sit-accent)] px-6 py-3 text-sm font-semibold text-white hover:bg-[var(--sit-accent-hover)] disabled:opacity-60 focus-visible:ring-2 focus-visible:ring-[#4264d8] focus-visible:ring-offset-2">{stage === "cleaning" ? tx("Removing metadata…") : hasRemovable ? tx("Remove metadata") : tx("Prepare a clean copy")}</button>}
        <p className="mt-3 text-xs leading-5 text-[var(--sit-muted)]">{removeColorProfile ? tx("Picture data is not recompressed. Format and display orientation stay the same; removing the colour profile may change colours.") : tx("Photo quality, format and display orientation stay the same. Colour profiles are kept.")}</p>
        <button type="button" onClick={() => { clear(); requestAnimationFrame(() => select.current?.focus()); }} className="mt-3 inline-flex min-h-11 items-center text-sm text-[var(--sit-muted)] underline underline-offset-4 focus-visible:ring-2 focus-visible:ring-[#4264d8]">{busy ? tx("Cancel") : tx("Choose another photo")}</button>
      </div>
    </div> : <div className="flex min-h-[320px] flex-col items-center justify-center p-5 text-center sm:min-h-[400px] sm:p-8">
      <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="mb-4 h-10 w-10 text-[#0f766e]"><path d="M12 3 4 6v6c0 5 8 9 8 9s8-4 8-9V6l-8-3Z"/><path d="m8 12 3 3 5-6"/></svg>
      <h2 data-upload-heading className="text-xl font-semibold sm:text-2xl">{stage === "reading" ? tx("Reading your photo…") : dragging ? tx("Drop your photo here") : tx(task.uploadHeading ?? "")}</h2>
      <p className="mt-3 text-sm text-[var(--sit-muted)]">{tx("One JPG, PNG or WebP photo, up to 25 MB.")}</p>
      <button ref={select} type="button" disabled={busy} onClick={() => input.current?.click()} className="mt-6 inline-flex min-h-11 items-center justify-center bg-[var(--sit-accent)] px-6 py-3 text-sm font-semibold text-white hover:bg-[var(--sit-accent-hover)] disabled:opacity-60 focus-visible:ring-2 focus-visible:ring-[#4264d8] focus-visible:ring-offset-2">{stage === "reading" ? tx("Reading…") : tx("Select photo")}</button>
      {stage === "reading" && <button type="button" onClick={clear} className="mt-2 min-h-11 text-sm underline underline-offset-4">{tx("Cancel")}</button>}
      <p className="mt-4 text-xs text-[var(--sit-muted)]">{tx("Free. No account needed. Your photo stays on this device.")}</p>
      {error && <p role="alert" className="mt-4 max-w-md text-sm leading-6 text-[#a33b33]">{error}</p>}
    </div>}
    <span role="status" aria-live="polite" className="sr-only">{stage === "reading" ? tx("Reading photo metadata") : stage === "cleaning" ? tx("Removing photo metadata") : ""}</span>
    <noscript><p className="p-5 text-sm">{tx("Enable JavaScript to remove photo metadata in your browser.")}</p></noscript>
  </section>;
}
