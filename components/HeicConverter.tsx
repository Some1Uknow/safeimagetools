import { useEffect, useMemo, useRef, useState } from "react";
import type { ToolDefinition } from "@/lib/tools";
import { categorizeHeicFailure, convertHeicToJpg } from "@/lib/heic";
import { HeicDiagnosticError, inspectHeicFile, type HeicFileInspection } from "@/lib/heic-validation";
import { HeicAnalyticsFlow } from "@/lib/heic-analytics";
import { getConversionFilename } from "@/lib/conversion";
import { captureAnalyticsEvent, createAnalyticsId, getToolAnalyticsContext } from "@/lib/analytics";
import { editorText } from "@/lib/i18n/french-editor";

interface Result { url: string; filename: string; width: number; height: number; imageCount: number; bytes: number; attemptId: string; exportId: string }

export function HeicConverter({ task, locale = "en" }: { task: ToolDefinition; locale?: string }) {
  const tx = (text: string) => editorText(locale, text);
  const [result, setResult] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const chooseRef = useRef<HTMLButtonElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const controllerRef = useRef<AbortController | null>(null);
  const analyticsFlowRef = useRef<HeicAnalyticsFlow | null>(null);
  const context = useMemo(() => getToolAnalyticsContext(task), [task]);

  useEffect(() => { if (context) captureAnalyticsEvent("tool_viewed", context); }, [context]);
  useEffect(() => () => { controllerRef.current?.abort(); controllerRef.current = null; }, []);
  useEffect(() => () => { if (result) URL.revokeObjectURL(result.url); }, [result]);
  useEffect(() => { if (result) titleRef.current?.focus(); }, [result]);

  const choose = async (file: File) => {
    if (controllerRef.current) return;
    const controller = new AbortController();
    controllerRef.current = controller;
    setError(null);
    setBusy(true);
    const taskAttemptId = createAnalyticsId();
    const exportId = createAnalyticsId();
    let inspection: HeicFileInspection | undefined;
    let analyticsFlow: HeicAnalyticsFlow | undefined;
    try {
      inspection = await inspectHeicFile(file);
      analyticsFlow = new HeicAnalyticsFlow({
        context,
        taskAttemptId,
        exportId,
        diagnostics: inspection.diagnostics,
        track: captureAnalyticsEvent,
      });
      analyticsFlowRef.current = analyticsFlow;
      analyticsFlow.start();
      if (!inspection.valid) {
        throw new HeicDiagnosticError(inspection.error_message ?? tx("Choose a HEIC or HEIF photo."), inspection.diagnostics);
      }
      analyticsFlow.uploaded();

      const converted = await convertHeicToJpg(file, controller.signal, {
        inspection,
        onImageDecoded: (decoderPath) => analyticsFlow?.imageDecoded(decoderPath),
        onJpegEncodingStarted: (decoderPath) => analyticsFlow?.jpegEncodingStarted(decoderPath),
      });
      if (controller.signal.aborted) return;
      setResult({ url: URL.createObjectURL(converted.blob), filename: getConversionFilename(file.name, "jpeg"), width: converted.width, height: converted.height, imageCount: converted.imageCount, bytes: converted.blob.size, attemptId: taskAttemptId, exportId });
      analyticsFlow.succeed({ decoderPath: converted.decoderPath, outputBytes: converted.blob.size, outputWidth: converted.width, outputHeight: converted.height });
    } catch (failure) {
      if (controller.signal.aborted) return;
      setError(failure instanceof Error ? failure.message : tx("This HEIC photo could not be converted. Try another photo."));
      const failureCategory = categorizeHeicFailure(failure);
      const diagnostics = failure instanceof HeicDiagnosticError
        ? failure.diagnostics
        : inspection?.diagnostics ?? {
            browser_reported_mime_type: "empty" as const,
            normalized_extension: "none" as const,
            heif_container_brand: "unreadable" as const,
            validation_stage: "decode" as const,
            normalized_error_code: "unknown" as const,
            decoder_path: "unavailable" as const,
          };
      analyticsFlow?.fail(failureCategory === "encoding_failure" ? "export_failed" : "upload_failed", failureCategory, diagnostics);
    } finally {
      if (controllerRef.current === controller) {
        controllerRef.current = null;
        setBusy(false);
      }
    }
  };

  const reset = () => { analyticsFlowRef.current = null; setResult(null); setError(null); requestAnimationFrame(() => chooseRef.current?.focus()); };

  if (result) return <section className="fixed inset-0 z-[70] flex h-[100dvh] flex-col items-center justify-center gap-3 overflow-y-auto bg-white p-4 lg:static lg:h-auto lg:min-h-[520px] lg:gap-5 lg:p-8" data-tool-active="true" aria-labelledby="heic-result-title">
    <h2 ref={titleRef} tabIndex={-1} id="heic-result-title" className="text-xl font-semibold">{tx("Your JPG is ready")}</h2>
    <img src={result.url} alt={tx("Converted JPG preview")} width={result.width} height={result.height} data-clarity-mask="true" className="min-h-0 max-h-[42dvh] max-w-full shrink object-contain lg:max-h-[50dvh]" />
    <p className="text-sm text-[var(--sit-muted)]">{result.width} × {result.height}px · {(result.bytes / 1024).toFixed(0)} KB</p>
    {result.imageCount > 1 && <p className="text-sm text-[var(--sit-muted)]">{tx("This file contains several images. Only the main photo was converted.")}</p>}
    <a href={result.url} download={result.filename} data-clarity-mask="true" onClick={() => analyticsFlowRef.current?.download()} className="inline-flex min-h-11 items-center justify-center bg-[var(--sit-accent)] px-6 py-3 text-sm font-semibold text-white focus-visible:ring-2 focus-visible:ring-[#4264d8]">{tx("Download JPG")}</a>
    <button type="button" onClick={reset} className="min-h-11 text-sm underline focus-visible:ring-2 focus-visible:ring-[#4264d8]">{tx("Choose another photo")}</button>
  </section>;

  return <section className="flex min-h-[min(340px,80dvh)] flex-col items-center justify-center border border-[var(--sit-line)] bg-white p-5 text-center sm:min-h-[min(400px,80dvh)] sm:p-8" aria-labelledby="heic-upload-title"
    onDragOver={event => { event.preventDefault(); if (!busy) setDragging(true); }}
    onDragLeave={() => setDragging(false)}
    onDrop={event => { event.preventDefault(); setDragging(false); const file = event.dataTransfer.files[0]; if (file && !busy) void choose(file); }}>
    <h2 id="heic-upload-title" data-upload-heading className="text-xl font-semibold sm:text-2xl">{busy ? tx("Converting your photo…") : dragging ? tx("Drop your HEIC photo here") : tx("Choose a HEIC photo")}</h2>
    <p className="mt-3 text-sm text-[var(--sit-muted)]">{tx("One photo at a time, up to 20 MB.")}</p>
    <input ref={inputRef} aria-label={tx("Choose a HEIC photo")} type="file" accept=".heic,.heif,image/heic,image/heif" className="sr-only" onChange={event => { const file = event.currentTarget.files?.[0]; event.currentTarget.value = ""; if (file) void choose(file); }} />
    <button ref={chooseRef} type="button" disabled={busy} onClick={() => inputRef.current?.click()} className="mt-6 inline-flex min-h-11 items-center justify-center bg-[var(--sit-accent)] px-6 py-3 text-sm font-semibold text-white disabled:opacity-60 focus-visible:ring-2 focus-visible:ring-[#4264d8]">{busy ? tx("Converting…") : tx("Select photo")}</button>
    {busy && <button type="button" onClick={() => { analyticsFlowRef.current?.cancel(); controllerRef.current?.abort(); controllerRef.current = null; setBusy(false); }} className="mt-3 min-h-11 text-sm underline">{tx("Cancel")}</button>}
    <details className="mt-3 text-xs text-[var(--sit-muted)]"><summary className="min-h-11 cursor-pointer py-3">{tx("Privacy")}</summary><p>{tx("Your photo stays on your device.")}</p><p className="mt-2">{tx("Safari uses the system HEIC decoder when available. Other browsers use")} <a href="https://github.com/hoppergee/heic-to" className="underline">heic-to / libheif</a> · <a href="/licenses/heic-to.txt" className="underline">{tx("License")}</a></p></details>
    {error && <p role="alert" className="mt-3 max-w-md text-sm text-[#a33b33]">{error}</p>}
  </section>;
}
