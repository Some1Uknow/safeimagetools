import { preservedOutputFormat, outputExtension, outputMime, encodeCanvas } from "@/lib/output-format";
import { useEffect, useMemo, useRef, useState } from "react";
import type { ToolDefinition } from "@/lib/tools";
import { inspectImageMetadata, removeImageMetadata, METADATA_MAX_BYTES } from "@/lib/image-metadata";
import { MAX_REDACTION_BOXES, REDACTION_MAX_PIXELS, paintRedactions, redactionBox } from "@/lib/redaction";
import type { RedactionBox, RedactionPoint } from "@/lib/redaction";
import { captureAnalyticsEvent, createAnalyticsId, getToolAnalyticsContext } from "@/lib/analytics";
import { editorText } from "@/lib/i18n/french-editor";

const action = "inline-flex min-h-11 items-center justify-center px-4 py-3 text-sm font-semibold focus-visible:ring-2 focus-visible:ring-[#4264d8] focus-visible:ring-offset-2 disabled:opacity-50";
const secondary = `${action} border border-[var(--sit-line)] text-[var(--sit-ink)] hover:bg-[var(--sit-paper)]`;
const primary = `${action} bg-[var(--sit-accent)] text-white hover:bg-[var(--sit-accent-hover)]`;
type Selection = { start: RedactionPoint; end: RedactionPoint };

export function ImageRedactor({ task, locale = "en" }: { task: ToolDefinition; locale?: string }) {
  const tx = (text: string) => editorText(locale, text);
  const [sourceFile, setSourceFile] = useState<File | null>(null);
  const format = preservedOutputFormat(sourceFile);
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const [boxes, setBoxes] = useState<RedactionBox[]>([]);
  const [draft, setDraft] = useState<Selection | null>(null);
  const [cursor, setCursor] = useState<RedactionPoint | null>(null);
  const [busy, setBusy] = useState<"reading" | "exporting" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [download, setDownload] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const select = useRef<HTMLButtonElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const generation = useRef(0);
  const urls = useRef(new Set<string>());
  const pointer = useRef<number | null>(null);
  const gesture = useRef<Selection | null>(null);
  const identifiers = useRef({ task_attempt_id: "", export_id: "" });
  const context = useMemo(() => getToolAnalyticsContext(task), [task]);

  useEffect(() => { captureAnalyticsEvent("tool_viewed", context); }, [context]);
  useEffect(() => {
    const active = urls.current;
    return () => { generation.current++; active.forEach(url => URL.revokeObjectURL(url)); active.clear(); };
  }, []);
  function release(url: string) { URL.revokeObjectURL(url); urls.current.delete(url); }
  function makeUrl(blob: Blob) { const url = URL.createObjectURL(blob); urls.current.add(url); return url; }
  function invalidateDownload() { if (download) release(download); setDownload(null); }
  function reset() {
    generation.current++;
    urls.current.forEach(url => URL.revokeObjectURL(url)); urls.current.clear();
    setImage(null); setBoxes([]); setDraft(null); setCursor(null); setBusy(null); setError(null); setDownload(null);
    gesture.current = null; pointer.current = null;
  }
  async function choose(files: FileList | File[]) {
    reset();
    if (files.length !== 1) { setError(tx("Choose one image at a time.")); return; }
    const file = files[0];
    setSourceFile(file);
    if (!file.size) { setError(tx("This file is empty. Choose another image.")); return; }
    if (file.size > METADATA_MAX_BYTES) { setError(tx("Choose an image smaller than 25 MB.")); return; }
    const current = generation.current;
    setBusy("reading");
    identifiers.current = { task_attempt_id: createAnalyticsId(), export_id: createAnalyticsId() };
    captureAnalyticsEvent("upload_started", { ...context, ...identifiers.current });
    captureAnalyticsEvent("file_uploaded", { ...context, ...identifiers.current, input_format: file.type || "unknown", result: "success" });
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      if (current !== generation.current) return;
      const inspected = inspectImageMetadata(bytes);
      setSourceFile(new File([file], file.name, { type: `image/${inspected.format}` }));
      if (inspected.width * inspected.height > REDACTION_MAX_PIXELS) throw new Error(tx("Choose an image up to 12 megapixels. Resize a larger image first."));
      const loaded = new Image();
      loaded.src = makeUrl(file);
      await loaded.decode();
      if (current !== generation.current) return;
      if (!loaded.naturalWidth || !loaded.naturalHeight || loaded.naturalWidth * loaded.naturalHeight > REDACTION_MAX_PIXELS) throw new Error(tx("This image is too large to edit here. Choose an image up to 12 megapixels."));
      if (!document.createElement("canvas").getContext("2d")) throw new Error(tx("Your browser could not open the image workspace. Try another browser."));
      setImage(loaded); setBusy(null);
      captureAnalyticsEvent("image_loaded", { ...context, ...identifiers.current, input_format: inspected.format });
      requestAnimationFrame(() => canvas.current?.focus());
    } catch (failure) {
      if (current !== generation.current) return;
      reset(); setError(failure instanceof Error && failure.name !== "EncodingError" ? failure.message : tx("Your browser could not open this image. Choose another JPG, PNG or WebP."));
      captureAnalyticsEvent("upload_failed", { ...context, ...identifiers.current, failure_category: "image_decode_error", result: "failure" });
    }
  }

  useEffect(() => {
    const target = canvas.current;
    if (!target || !image) return;
    const scale = Math.min(1, 1400 / Math.max(image.naturalWidth, image.naturalHeight));
    target.width = Math.max(1, Math.round(image.naturalWidth * scale));
    target.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const paint = target.getContext("2d");
    if (!paint) return;
    paint.drawImage(image, 0, 0, target.width, target.height);
    // Keep source coordinates independent of the responsive preview size.
    paint.fillStyle = "#000000";
    for (const box of boxes) paint.fillRect(box.x * target.width / image.naturalWidth, box.y * target.height / image.naturalHeight, box.width * target.width / image.naturalWidth, box.height * target.height / image.naturalHeight);
    if (draft) {
      const box = redactionBox(draft.start, draft.end, image.naturalWidth, image.naturalHeight);
      if (box) {
        paint.fillStyle = "#000000";
        paint.fillRect(box.x * scale, box.y * scale, box.width * scale, box.height * scale);
        paint.strokeStyle = "#ffffff"; paint.lineWidth = 2; paint.setLineDash([5, 3]);
        paint.strokeRect(box.x * scale, box.y * scale, box.width * scale, box.height * scale);
      }
    }
    if (cursor) {
      const x = cursor.x * target.width / image.naturalWidth, y = cursor.y * target.height / image.naturalHeight;
      paint.setLineDash([]); paint.lineWidth = 3; paint.strokeStyle = "white";
      paint.beginPath(); paint.moveTo(x - 10, y); paint.lineTo(x + 10, y); paint.moveTo(x, y - 10); paint.lineTo(x, y + 10); paint.stroke();
      paint.lineWidth = 1; paint.strokeStyle = "#111111"; paint.stroke();
    }
  }, [image, boxes, draft, cursor]);

  function point(event: React.PointerEvent<HTMLCanvasElement>) {
    const bounds = event.currentTarget.getBoundingClientRect();
    return { x: Math.max(0, Math.min(image!.naturalWidth, (event.clientX - bounds.left) / bounds.width * image!.naturalWidth)), y: Math.max(0, Math.min(image!.naturalHeight, (event.clientY - bounds.top) / bounds.height * image!.naturalHeight)) };
  }
  function commit(selection: Selection) {
    if (!image) return;
    const box = redactionBox(selection.start, selection.end, image.naturalWidth, image.naturalHeight);
    setDraft(null); gesture.current = null;
    if (!box) return;
    if (boxes.length >= MAX_REDACTION_BOXES) { setError(tx("You can add up to 100 boxes. Undo a box to add another.")); return; }
    invalidateDownload(); setError(null); setBoxes(previous => [...previous, box]);
  }
  async function exportImage() {
    if (!image || !boxes.length || busy || draft) return;
    const current = generation.current;
    setBusy("exporting"); setError(null);
    captureAnalyticsEvent("export_started", { ...context, ...identifiers.current, output_format: format });
    const output = document.createElement("canvas");
    try {
      output.width = image.naturalWidth; output.height = image.naturalHeight;
      const paint = output.getContext("2d");
      if (!paint) throw new Error(tx("Your browser could not create the download. Try another browser."));
      paint.drawImage(image, 0, 0); paintRedactions(paint, boxes);
      const rendered = await encodeCanvas(output, format);
      const cleaned = removeImageMetadata(new Uint8Array(await rendered.arrayBuffer()));
      const blob = new Blob([new Uint8Array(cleaned.bytes)], { type: outputMime(format) });
      if (current !== generation.current) return;
      invalidateDownload(); setDownload(makeUrl(blob)); setBusy(null);
      captureAnalyticsEvent("export_completed", { ...context, ...identifiers.current, output_format: format, output_width: output.width, output_height: output.height, output_bytes: blob.size, result: "success" });
    } catch (failure) {
      if (current !== generation.current) return;
      setBusy(null); setError(failure instanceof Error ? failure.message : tx("The download could not be created. Try again."));
      captureAnalyticsEvent("export_failed", { ...context, ...identifiers.current, failure_category: "encoding_failure", result: "failure" });
    } finally { output.width = output.height = 0; }
  }

  return <section aria-label={tx("Image redactor")} className="bg-white" onDragOver={event => { event.preventDefault(); if (!busy) setDragging(true); }} onDragLeave={() => setDragging(false)} onDrop={event => { event.preventDefault(); setDragging(false); if (!busy) void choose(event.dataTransfer.files); }}>
    <input ref={input} type="file" accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp" aria-label={tx("Choose an image")} data-clarity-mask="true" className="sr-only" onChange={event => { if (event.currentTarget.files?.length) void choose(event.currentTarget.files); event.currentTarget.value = ""; }} />
    {image ? <div className="p-4 sm:p-6">
      <p id="redaction-help" className="mb-4 text-sm leading-6 text-[var(--sit-muted)]">{tx("Drag over anything you want to hide. Cover the whole detail, including its edges.")}</p>
      <div className="flex max-h-[65vh] justify-center overflow-auto bg-[var(--sit-paper)]">
        <canvas ref={canvas} tabIndex={0} aria-label={tx("Image to redact")} aria-describedby="redaction-help redaction-keyboard" data-clarity-mask="true" className="max-h-[65vh] max-w-full touch-none object-contain outline-offset-2 focus-visible:outline-2 focus-visible:outline-[#4264d8]" style={{ cursor: "crosshair", width: "auto", height: "auto" }}
          onPointerDown={event => { if (busy || pointer.current !== null || !event.isPrimary || event.button !== 0) return; event.preventDefault(); invalidateDownload(); event.currentTarget.focus(); setCursor(null); const start = point(event); gesture.current = { start, end: start }; setDraft(gesture.current); pointer.current = event.pointerId; event.currentTarget.setPointerCapture(event.pointerId); }}
          onPointerMove={event => { if (pointer.current !== event.pointerId || !gesture.current) return; gesture.current = { ...gesture.current, end: point(event) }; setDraft(gesture.current); }}
          onPointerUp={event => { if (pointer.current !== event.pointerId || !gesture.current) return; const selection = { ...gesture.current, end: point(event) }; pointer.current = null; commit(selection); if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId); }}
          onPointerCancel={() => { pointer.current = null; gesture.current = null; setDraft(null); }}
          onLostPointerCapture={() => { if (pointer.current !== null) { pointer.current = null; gesture.current = null; setDraft(null); } }}
          onKeyDown={event => {
            if (busy || pointer.current !== null) return;
            if (event.key === "Escape") { event.preventDefault(); gesture.current = null; setDraft(null); setCursor(null); return; }
            if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Enter", " "].includes(event.key)) return;
            event.preventDefault();
            const position = cursor ?? { x: Math.round(image.naturalWidth / 2), y: Math.round(image.naturalHeight / 2) };
            if (event.key === "Enter" || event.key === " ") {
              if (draft) commit({ start: draft.start, end: position });
              else { invalidateDownload(); setDraft({ start: position, end: position }); }
              setCursor(position); return;
            }
            const step = event.shiftKey ? 1 : Math.max(1, Math.round(Math.max(image.naturalWidth, image.naturalHeight) / 50));
            const next = { x: Math.max(0, Math.min(image.naturalWidth, position.x + (event.key === "ArrowRight" ? step : event.key === "ArrowLeft" ? -step : 0))), y: Math.max(0, Math.min(image.naturalHeight, position.y + (event.key === "ArrowDown" ? step : event.key === "ArrowUp" ? -step : 0))) };
            setCursor(next); if (draft) setDraft({ ...draft, end: next });
          }} />
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button type="button" className={secondary} disabled={!boxes.length || !!busy || !!draft} onClick={() => { invalidateDownload(); setBoxes(previous => previous.slice(0, -1)); setError(null); }}>{tx("Undo last box")}</button>
        <button type="button" className={secondary} disabled={!boxes.length || !!busy || !!draft} onClick={() => { invalidateDownload(); setBoxes([]); setError(null); }}>{tx("Clear boxes")}</button>
        {download ? <a className={primary} href={download} download={`redacted-image.${outputExtension(format)}`} onClick={() => captureAnalyticsEvent("download_clicked", { ...context, ...identifiers.current, output_format: format, result: "success" })}>{tx("Download redacted image")}</a> : <button type="button" className={primary} disabled={!boxes.length || !!busy || !!draft} onClick={() => void exportImage()}>{busy === "exporting" ? tx("Preparing PNG…") : tx("Prepare download")}</button>}
      </div>
      <p role="status" className="mt-3 text-sm leading-6 text-[var(--sit-muted)]">{download ? tx("Your PNG is ready. The covered pixels are replaced in this download.") : tx(`${boxes.length} ${boxes.length === 1 ? "box" : "boxes"} added. Review every area before downloading.`)}</p>
      <p className="mt-2 text-xs leading-5 text-[var(--sit-muted)]">{tx("Downloads as a flat PNG at the image's original dimensions. Your original file stays unchanged.")}</p>
      <details className="mt-2 text-sm text-[var(--sit-muted)]"><summary className="min-h-11 cursor-pointer py-3">{tx("Keyboard controls")}</summary><p id="redaction-keyboard" className="max-w-xl leading-6">{tx("Focus the image and use arrow keys to move the crosshair. Press Enter to start a box, move to the opposite corner, then press Enter again. Hold Shift for smaller steps. Escape cancels an unfinished box.")}</p></details>
      <button type="button" className="mt-2 inline-flex min-h-11 items-center text-sm text-[var(--sit-muted)] underline underline-offset-4 focus-visible:ring-2 focus-visible:ring-[#4264d8]" onClick={() => { reset(); requestAnimationFrame(() => select.current?.focus()); }}>{tx("Choose another image")}</button>
    </div> : <div className="flex min-h-[320px] flex-col items-center justify-center p-5 text-center sm:min-h-[400px] sm:p-8">
      <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="mb-4 h-10 w-10 text-[#0f766e]"><path d="M4 4h16v16H4z"/><path d="M7 9h10M7 12h10M7 15h6"/></svg>
      <h2 data-upload-heading className="text-xl font-semibold sm:text-2xl">{busy ? tx("Opening your image…") : dragging ? tx("Drop your image here") : tx(task.uploadHeading ?? "")}</h2>
      <p className="mt-3 text-sm text-[var(--sit-muted)]">{tx("One JPG, PNG or WebP, up to 25 MB and 12 megapixels.")}</p>
      <button ref={select} type="button" className={`mt-6 ${primary}`} disabled={!!busy} onClick={() => input.current?.click()}>{tx("Select image")}</button>
      {busy && <button type="button" className="mt-2 min-h-11 text-sm underline underline-offset-4" onClick={reset}>{tx("Cancel")}</button>}
      <p className="mt-4 text-xs text-[var(--sit-muted)]">{tx("Free. No account needed. Your image stays on this device.")}</p>
    </div>}
    {error && <p role="alert" className="px-5 pb-5 text-sm leading-6 text-[#a33b33]">{error}</p>}
    <noscript><p className="p-5 text-sm">{tx("Enable JavaScript to redact images in your browser.")}</p></noscript>
  </section>;
}
