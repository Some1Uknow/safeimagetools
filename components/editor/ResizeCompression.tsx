import { useEffect, useMemo, useRef, useState } from "react";
import { compressionLimitBytes, compressImageToTarget, CompressionError, getInitialCompressionTargetKb, MIN_COMPRESSION_TARGET_KB, type CompressionResult } from "@/lib/compress";
import { downloadExportResult } from "@/lib/export";
import type { ResizeResult } from "@/lib/resize";
import type { CompressionSettings } from "@/lib/types";
import { captureAnalyticsEvent, createAnalyticsId, getToolAnalyticsContext } from "@/lib/analytics";
import { getToolDefinition } from "@/lib/tools";
import { CompressionPanel } from "./CompressionPanel";
import { ResultStage } from "./ResultStage";
import { editorText } from "@/lib/i18n/french-editor";

// The resized result remains owned by ImageEditor. Nothing is stored or uploaded.
export function ResizeCompression({ source, onReturn, locale = "en" }: { source: ResizeResult; onReturn: () => void; locale?: string }) {
  const tx = (text: string) => editorText(locale, text);
  const file = useMemo(() => new File([source.blob], source.filename, { type: source.mimeType }), [source]);
  const [settings, setSettings] = useState<CompressionSettings>({ targetKb: getInitialCompressionTargetKb(file), format: source.format });
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const [result, setResult] = useState<CompressionResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const runningRef = useRef(false);
  const mountedRef = useRef(false);
  const attemptRef = useRef<string | null>(null);
  const exportRef = useRef<string | null>(null);
  const context = useMemo(() => getToolAnalyticsContext(getToolDefinition("compress-image")), []);
  useEffect(() => { if (!result) headingRef.current?.focus(); }, [result]);

  useEffect(() => {
    mountedRef.current = true;
    headingRef.current?.focus();
    const url = URL.createObjectURL(file);
    const decoded = new Image();
    decoded.onload = () => { if (mountedRef.current) setImage(decoded); };
    decoded.onerror = () => { if (mountedRef.current) setError("The resized image could not be opened. Go back to download it and try again."); };
    decoded.src = url;
    return () => { mountedRef.current = false; decoded.onload = null; decoded.onerror = null; URL.revokeObjectURL(url); };
  }, [file]);

  const compress = async () => {
    if (!image || runningRef.current) return;
    if (!Number.isFinite(settings.targetKb) || settings.targetKb < MIN_COMPRESSION_TARGET_KB) {
      setError(`Choose a target of at least ${MIN_COMPRESSION_TARGET_KB} KB.`);
      return;
    }
    runningRef.current = true;
    setBusy(true);
    setError(null);
    attemptRef.current ??= createAnalyticsId();
    exportRef.current = createAnalyticsId();
    const properties = { ...context, task_attempt_id: attemptRef.current, export_id: exportRef.current, input_format: source.format, output_format: settings.format, target_kb: settings.targetKb };
    captureAnalyticsEvent("export_started", properties);
    try {
      const output = await compressImageToTarget({ image, sourceFile: file, targetBytes: compressionLimitBytes(settings.targetKb, settings.strictLimit), format: settings.format });
      if (!mountedRef.current) return;
      setResult(output);
      captureAnalyticsEvent("export_completed", { ...properties, output_bytes: output.blob.size, output_width: output.width, output_height: output.height, target_met: true, result: "success" });
      captureAnalyticsEvent("result_viewed", properties);
    } catch (failure) {
      if (!mountedRef.current) return;
      setError(failure instanceof CompressionError && failure.code === "impossible-target"
        ? "This size is too small. Try a higher target."
        : "The image could not be compressed. Try a higher target or another output format.");
      captureAnalyticsEvent("export_failed", { ...properties, result: "failure", failure_category: failure instanceof CompressionError && failure.code === "impossible-target" ? "impossible_target" : "encoding_failure" });
    } finally {
      runningRef.current = false;
      if (mountedRef.current) setBusy(false);
    }
  };

  if (result) return <ResultStage
    result={result}
    locale={locale}
    onDownload={() => {
      downloadExportResult(result);
      captureAnalyticsEvent("download_clicked", { ...context, task_attempt_id: attemptRef.current ?? undefined, export_id: exportRef.current ?? undefined, output_format: result.format, result: "success" });
    }}
    onEditAgain={() => setResult(null)}
    onStartOver={onReturn}
    startOverLabel="Back to resized image"
  />;

  return <section className="flex min-h-0 flex-1 flex-col" aria-labelledby="resize-compression-title">
    <header className="flex shrink-0 items-center justify-between gap-3 border-b border-[var(--sit-line)] bg-white px-4 py-3">
      <h2 id="resize-compression-title" tabIndex={-1} ref={headingRef} className="text-sm font-semibold">{tx("Make the file smaller")}</h2>
      <button type="button" onClick={onReturn} className="min-h-11 text-sm underline focus-visible:ring-2 focus-visible:ring-[#4264d8]">{tx("Back to resized image")}</button>
    </header>
    <div className="flex min-h-0 flex-1 flex-col md:flex-row">
      <div className="flex min-h-0 flex-1 items-center justify-center p-4">
        {image ? <img src={image.src} alt={tx("Resized image to compress")} data-clarity-mask="true" className="max-h-[25dvh] max-w-full object-contain md:max-h-[70dvh]" /> : <p role="status">{tx("Opening resized image…")}</p>}
      </div>
      <div className="flex min-h-0 flex-1 md:max-w-sm">
        <CompressionPanel sourceFile={file} locale={locale} settings={settings} onSettingsChange={change => setSettings(previous => ({ ...previous, ...change, format: source.format }))} onCompress={() => void compress()} isCompressing={busy || !image} errorMessage={error} imageWidth={source.width} imageHeight={source.height} />
      </div>
    </div>
  </section>;
}
