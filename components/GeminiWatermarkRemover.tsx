import { preservedOutputFormat, outputExtension, encodeCanvas } from "@/lib/output-format";
import { useEffect, useMemo, useRef, useState } from "react";
import type { ToolDefinition } from "@/lib/tools";
import { editorText } from "@/lib/i18n/french-editor";
import { inspectImageMetadata } from "@/lib/image-metadata";
import { captureAnalyticsEvent, createAnalyticsId, getToolAnalyticsContext } from "@/lib/analytics";

const button = "inline-flex min-h-11 items-center justify-center px-5 py-3 text-sm font-semibold focus-visible:ring-2 focus-visible:ring-[#4264d8] focus-visible:ring-offset-2 disabled:opacity-50";
const primary = `${button} bg-[var(--sit-accent)] text-white hover:bg-[var(--sit-accent-hover)]`;
const secondary = `${button} border border-[var(--sit-line)] hover:bg-[var(--sit-paper)]`;

export function GeminiWatermarkRemover({ task, locale = "en" }: { task: ToolDefinition; locale?: string }) {
  const tx = (text: string) => editorText(locale, text);
  const [sourceFile, setSourceFile] = useState<File | null>(null);
  const format = preservedOutputFormat(sourceFile);
  const [source, setSource] = useState<string | null>(null);
  const [result, setResult] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dimensions, setDimensions] = useState({ width: 0, height: 0 });
  const input = useRef<HTMLInputElement>(null);
  const select = useRef<HTMLButtonElement>(null);
  const image = useRef<HTMLImageElement | null>(null);
  const worker = useRef<Worker | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const generation = useRef(0);
  const processingCleanup = useRef<(() => void) | null>(null);
  const urls = useRef(new Set<string>());
  const ids = useRef({ task_attempt_id: "", export_id: "" });
  const context = useMemo(() => getToolAnalyticsContext(task), [task]);
  useEffect(() => { captureAnalyticsEvent("tool_viewed", context); }, [context]);
  useEffect(() => {
    const owned = urls.current;
    return () => {
      generation.current++;
      processingCleanup.current?.();
      worker.current?.terminate();
      if (timer.current) clearTimeout(timer.current);
      image.current?.removeAttribute("src");
      owned.forEach(url => URL.revokeObjectURL(url)); owned.clear();
    };
  }, []);
  function makeUrl(blob: Blob) { const url = URL.createObjectURL(blob); urls.current.add(url); return url; }
  function reset() {
    generation.current++;
    processingCleanup.current?.();
    worker.current?.terminate(); worker.current = null;
    if (timer.current) clearTimeout(timer.current);
    image.current?.removeAttribute("src"); image.current = null;
    urls.current.forEach(url => URL.revokeObjectURL(url)); urls.current.clear();
    setSource(null); setResult(null); setBusy(false); setError(null);
    if (input.current) input.current.value = "";
  }
  async function choose(files: FileList | File[]) {
    const selectedFiles = Array.from(files);
    if (selectedFiles.length === 0) return;
    reset();
    if (selectedFiles.length !== 1) { setError(tx("Choose one image at a time.")); return; }
    const file = selectedFiles[0];
    setSourceFile(file);
    if (!file.size || file.size > 20 * 1024 * 1024) { setError(tx("Choose a JPG, PNG or WebP image up to 20 MB.")); return; }
    const current = generation.current;
    ids.current = { task_attempt_id: createAnalyticsId(), export_id: createAnalyticsId() };
    captureAnalyticsEvent("upload_started", { ...context, ...ids.current });
    setBusy(true);
    try {
      const inspected = inspectImageMetadata(new Uint8Array(await file.arrayBuffer()));
      setSourceFile(new File([file], file.name, { type: `image/${inspected.format}` }));
      if (inspected.width * inspected.height > 12_000_000 || inspected.width < 80 || inspected.height < 80) throw new Error(tx("Choose an image at least 80 pixels per edge and no larger than 12 megapixels."));
      if (current !== generation.current) return;
      const url = makeUrl(file);
      const loaded = new Image(); image.current = loaded;
      loaded.src = url; await loaded.decode();
      if (current !== generation.current) return;
      if (loaded.naturalWidth * loaded.naturalHeight > 12_000_000 || loaded.naturalWidth < 80 || loaded.naturalHeight < 80) throw new Error("Choose an image at least 80 pixels per edge and no larger than 12 megapixels.");
      captureAnalyticsEvent("file_uploaded", { ...context, ...ids.current, input_format: inspected.format, result: "success" });
      setDimensions({ width: loaded.naturalWidth, height: loaded.naturalHeight }); setSource(url);
      captureAnalyticsEvent("image_loaded", { ...context, ...ids.current });
    } catch (failure) {
      if (current !== generation.current) return;
      setError(failure instanceof Error ? failure.message : tx("This image could not be opened."));
      captureAnalyticsEvent("upload_failed", { ...context, ...ids.current });
    } finally { if (current === generation.current) setBusy(false); }
  }
  async function process() {
    if (!image.current || busy) return;
    const current = generation.current;
    setBusy(true); setError(null); setResult(null);
    captureAnalyticsEvent("export_started", { ...context, ...ids.current, output_format: format });
    const canvas = document.createElement("canvas");
    let job: Worker | null = null;
    let timeout: ReturnType<typeof setTimeout> | null = null;
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      job?.terminate();
      if (timeout) clearTimeout(timeout);
      if (worker.current === job) worker.current = null;
      if (timer.current === timeout) timer.current = null;
      if (processingCleanup.current === finish) processingCleanup.current = null;
      canvas.width = 0; canvas.height = 0;
      if (current === generation.current) setBusy(false);
    };
    processingCleanup.current = finish;
    const fail = (message: string) => {
      if (settled) return;
      if (current === generation.current) {
        setError(message);
        captureAnalyticsEvent("export_failed", { ...context, ...ids.current, output_format: format });
      }
      finish();
    };
    try {
      canvas.width = image.current.naturalWidth; canvas.height = image.current.naturalHeight;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error(tx("Your browser could not prepare the image."));
      ctx.drawImage(image.current, 0, 0);
      const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      job = new Worker(new URL("../lib/gemini-watermark.worker.ts", import.meta.url), { type: "module" });
      worker.current = job;
      timeout = setTimeout(() => fail(tx("Processing took too long. Try a smaller original image.")), 30_000);
      timer.current = timeout;
      job.onerror = event => { event.preventDefault(); fail(tx("Processing failed. Try another original Gemini image.")); };
      job.onmessage = async (event: MessageEvent<{ width: number; height: number; pixels: Uint8ClampedArray<ArrayBuffer>; error?: string }>) => {
        if (current !== generation.current || settled) return;
        if (event.data.error) { fail(event.data.error); return; }
        try {
          ctx.putImageData(new ImageData(event.data.pixels, event.data.width, event.data.height), 0, 0);
          const blob = await encodeCanvas(canvas, format);
          if (current !== generation.current || settled) return;
          setResult(makeUrl(blob));
          captureAnalyticsEvent("export_completed", { ...context, ...ids.current, output_format: format, result: "success" });
          captureAnalyticsEvent("result_viewed", { ...context, ...ids.current, output_format: format, result: "success" });
          finish();
        } catch (failure) { fail(failure instanceof Error ? failure.message : tx("The result could not be saved.")); }
      };
      job.postMessage({ width: canvas.width, height: canvas.height, pixels }, [pixels.buffer]);
    } catch (failure) { fail(failure instanceof Error ? failure.message : tx("Processing failed.")); }
  }
  return <section aria-label={tx("Gemini visible-watermark remover")} className="p-5 sm:p-8" onDragOver={event => event.preventDefault()} onDrop={event => { event.preventDefault(); if (!busy) void choose(event.dataTransfer.files); }}>
    <input ref={input} type="file" accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp" aria-label={tx("Choose Gemini image")} className="sr-only" onChange={event => { if (event.target.files) void choose(event.target.files); }} disabled={busy} />
    {!source ? <div className="py-8 text-center"><h2 data-upload-heading className="text-xl font-semibold">{tx(task.uploadHeading ?? "")}</h2><p className="mx-auto mt-3 max-w-lg text-sm leading-6 text-[var(--sit-muted)]">{tx("Choose a JPG, PNG or WebP image downloaded from Gemini.")}</p><button ref={select} className={`${primary} mt-5`} disabled={busy} onClick={() => input.current?.click()}>{busy ? tx("Opening image…") : tx("Select image")}</button><p className="mt-3 text-xs text-[var(--sit-muted)]">{tx("Image processing stays in your browser.")}</p></div> : <>
      <p className="mb-4 text-sm leading-6 text-[var(--sit-muted)]">{dimensions.width} × {dimensions.height} pixels. {result ? tx("Compare the bottom-right corner and nearby detail before sharing.") : tx("Remove the visible Gemini mark from the bottom-right corner.")}</p>
      <div className={`grid gap-4 ${result ? "sm:grid-cols-2" : ""}`} data-clarity-mask="true">
        <figure><img src={source} alt={tx("Original image before visible watermark removal")} className="mx-auto max-h-[55vh] max-w-full object-contain" /><figcaption className="mt-2 text-sm">{tx("Original")}</figcaption></figure>
        {result && <figure><img src={result} alt={tx("Processed image for comparison with the original")} className="mx-auto max-h-[55vh] max-w-full object-contain" /><figcaption className="mt-2 text-sm">{tx("Processed copy")}</figcaption></figure>}
      </div>
      <div className="mt-5 flex flex-wrap gap-3">{result ? <a className={primary} href={result} download={`gemini-visible-mark-removed.${outputExtension(format)}`} onClick={() => captureAnalyticsEvent("download_clicked", { ...context, ...ids.current, output_format: format, result: "success" })}>{tx("Download image")}</a> : <button className={primary} disabled={busy} onClick={() => void process()}>{busy ? tx("Processing…") : tx("Remove visible mark")}</button>}
      <button className={secondary} onClick={() => { reset(); requestAnimationFrame(() => select.current?.focus()); }}>{busy ? tx("Cancel") : tx("Choose another image")}</button></div>
    </>}
    {error && <p role="alert" className="mt-4 max-w-2xl text-sm leading-6 text-[#9b2929]">{error}</p>}
    <span role="status" aria-live="polite" className="sr-only">{busy ? tx("Processing image") : result ? tx("Processed copy ready") : ""}</span>
    <noscript><p>{tx("Enable JavaScript to process your image in this browser.")}</p></noscript>
  </section>;
}
