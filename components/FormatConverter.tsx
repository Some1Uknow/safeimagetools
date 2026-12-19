"use client";

import { supportedCanvasFormat, canEncodeWebp } from "@/lib/browser-capabilities";
import { GesturePreview } from "./GesturePreview";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ToolDefinition } from "@/lib/tools";
import { captureAnalyticsEvent, createAnalyticsId, getToolAnalyticsContext } from "@/lib/analytics";
import { editorText } from "@/lib/i18n/french-editor";
import { localizeHref } from "@/lib/i18n/routes";
import {
  CONVERSION_FORMATS,
  getConversionAccept,
  getConversionFormat,
  getConversionLabel,
  getDefaultOutputFormat,
  isLossyConversionFormat,
  needsConversionBackground,
  type ConversionFormat,
} from "@/lib/conversion";
import { convertImage } from "@/lib/convert-image";
import { FormatText } from "./FormatText";
import { normalizeBrowserReportedMimeType, normalizeImageExtension } from "@/lib/heic-validation";

interface FormatConverterProps {
  task?: ToolDefinition;
  embedded?: boolean;
  locale?: string;
}
interface SourceImage {
  file: File;
  format: ConversionFormat;
  url: string;
  width: number;
  height: number;
}

interface ConversionResult {
  taskAttemptId: string;
  exportId: string;
  blob: Blob;
  format: ConversionFormat;
  url: string;
  filename: string;
  width: number;
  height: number;
}

function formatBytes(bytes: number, locale: string) {
  const fr = locale === "fr";
  const index = bytes < 1024 ? 0 : bytes < 1024 ** 2 ? 1 : 2;
  const value = (bytes / 1024 ** index).toLocaleString(fr ? "fr-FR" : "en-US", {maximumFractionDigits: 1});
  return value + " " + (fr ? ["o", "Ko", "Mo"] : ["B", "KB", "MB"])[index];
}

function loadImage(url: string, format: ConversionFormat) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.decoding = "async";
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(`The ${getConversionLabel(format)} could not be decoded.`));
    image.src = url;
  });
}

export function FormatConverter({ task, locale = "en" }: FormatConverterProps) {
  const tx = (text: string) => editorText(locale, text);
  const toolContext = useMemo(() => getToolAnalyticsContext(task), [task]);
  const lockedInputFormat = task?.conversion?.inputFormat === "heic" ? undefined : task?.conversion?.inputFormat;
  const lockedOutputFormat = task?.conversion?.outputFormat;
  const isFlexibleConverter = !lockedInputFormat || !lockedOutputFormat;
  const inputLabel = lockedInputFormat
    ? getConversionLabel(lockedInputFormat)
    : "JPG, PNG, or WebP";
  const idPrefix = task?.slug ?? "conversion";
  const [source, setSource] = useState<SourceImage | null>(null);
  const [result, setResult] = useState<ConversionResult | null>(null);
  const [stage, setStage] = useState<"upload" | "settings" | "result">("upload");
  const [outputFormat, setOutputFormat] = useState<ConversionFormat>(lockedOutputFormat ?? "webp");
  const [original, setOriginal] = useState(false);
  const [quality, setQuality] = useState(90);
  const [background, setBackground] = useState("#ffffff");
  const [isLoading, setIsLoading] = useState(false);
  const [isConverting, setIsConverting] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const taskAttemptIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (toolContext) captureAnalyticsEvent("tool_viewed", toolContext);
  }, [toolContext]);

  useEffect(() => {
    return () => {
      if (source?.url) URL.revokeObjectURL(source.url);
    };
  }, [source?.url]);

  useEffect(() => {
    return () => {
      if (result?.url) URL.revokeObjectURL(result.url);
    };
  }, [result?.url]);

  const selectFile = useCallback(async (file: File) => {
    setError(null);
    setOriginal(false);
    setResult(null);
    const taskAttemptId = createAnalyticsId();
    taskAttemptIdRef.current = taskAttemptId;
    const uploadProperties = {
      ...toolContext,
      task_attempt_id: taskAttemptId,
      input_format: getConversionFormat(file) ?? "unknown",
      browser_reported_mime_type: normalizeBrowserReportedMimeType(file.type),
      normalized_extension: normalizeImageExtension(file.name),
      validation_stage: "file_selected" as const,
      normalized_error_code: "none" as const,
      conversion_outcome: "in_progress" as const,
    };
    if (toolContext) captureAnalyticsEvent("upload_started", uploadProperties, true);
    const detectedFormat = getConversionFormat(file);
    if (!detectedFormat || (lockedInputFormat && detectedFormat !== lockedInputFormat)) {
      setStage("upload");
      setError(
        lockedInputFormat
          ? tx(`Choose a ${getConversionLabel(lockedInputFormat)} file. This page converts ${getConversionLabel(lockedInputFormat)} images to ${getConversionLabel(lockedOutputFormat ?? "webp")}.`)
          : tx("Choose a JPG, PNG, or WebP image."),
      );
      if (toolContext) captureAnalyticsEvent("upload_failed", {
        ...uploadProperties,
        validation_stage: "file_selected",
        normalized_error_code: "unsupported_format",
        conversion_outcome: "failure",
        failure_category: "unsupported_format",
        result: "failure",
      }, true);
      return;
    }

    if (toolContext) captureAnalyticsEvent("file_uploaded", {
      ...uploadProperties,
      input_format: detectedFormat,
      validation_stage: "file_selected",
      normalized_error_code: "none",
      conversion_outcome: "in_progress",
    }, true);

    const url = URL.createObjectURL(file);
    setIsLoading(true);
    try {
      const image = await loadImage(url, detectedFormat);
      const width = image.naturalWidth || image.width;
      const height = image.naturalHeight || image.height;
      if (!width || !height) throw new Error(`The ${getConversionLabel(detectedFormat)} has no usable dimensions.`);
      setSource({ file, format: detectedFormat, url, width, height });
      setOutputFormat(lockedOutputFormat ?? supportedCanvasFormat(getDefaultOutputFormat(detectedFormat), "jpeg"));
      setStage("settings");
      if (toolContext) captureAnalyticsEvent("image_loaded", {
        ...uploadProperties,
        input_format: detectedFormat,
        validation_stage: "decode_complete",
        normalized_error_code: "none",
      }, true);
    } catch {
      URL.revokeObjectURL(url);
      setStage("upload");
      setError(locale === "fr"
        ? `Votre navigateur n’a pas pu lire ce fichier ${getConversionLabel(detectedFormat)}. Essayez un autre fichier.`
        : `This ${getConversionLabel(detectedFormat)} could not be read by your browser. Try another file.`);
      if (toolContext) captureAnalyticsEvent("upload_failed", {
        ...uploadProperties,
        input_format: detectedFormat,
        validation_stage: "decode",
        normalized_error_code: "browser_decode_failed",
        conversion_outcome: "failure",
        failure_category: "image_decode_error",
        result: "failure",
      }, true);
    } finally {
      setIsLoading(false);
    }
  }, [lockedInputFormat, lockedOutputFormat, toolContext]);

  const handleFileChange = useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) => {
      const file = event.currentTarget.files?.[0];
      event.currentTarget.value = "";
      if (file) void selectFile(file);
    },
    [selectFile],
  );

  const targetFormat = lockedOutputFormat ?? outputFormat;
  const outputOptions = source
    ? CONVERSION_FORMATS.filter((format) => format !== source.format)
    : CONVERSION_FORMATS;
  const showBackground = source ? needsConversionBackground(source.format, targetFormat) : false;
  const showQuality = isLossyConversionFormat(targetFormat);
  const targetLabel = getConversionLabel(targetFormat);

  const convert = useCallback(async () => {
    if (!source) return;
    const nextOutputFormat = lockedOutputFormat ?? outputFormat;
    if (source.format === nextOutputFormat) {
      setError(tx("Choose a different output format before converting."));
      return;
    }

    setError(null);
    setIsConverting(true);
    const analyticsProperties = {
      ...toolContext,
      task_attempt_id: taskAttemptIdRef.current ?? createAnalyticsId(),
      export_id: createAnalyticsId(),
      input_format: source.format,
      output_format: nextOutputFormat,
      browser_reported_mime_type: normalizeBrowserReportedMimeType(source.file.type),
      normalized_extension: normalizeImageExtension(source.file.name),
      validation_stage: "jpeg_encode" as const,
      normalized_error_code: "none" as const,
      conversion_outcome: "in_progress" as const,
    };
    if (toolContext) captureAnalyticsEvent("export_started", analyticsProperties, true);
    try {
      const image = await loadImage(source.url, source.format);
      const converted = await convertImage({
        file: source.file,
        image,
        inputFormat: source.format,
        outputFormat: nextOutputFormat,
        quality,
        background,
      });
      setResult({
        taskAttemptId: analyticsProperties.task_attempt_id,
        exportId: analyticsProperties.export_id,
        blob: converted.blob,
        format: nextOutputFormat,
        url: URL.createObjectURL(converted.blob),
        filename: converted.filename,
        width: converted.width,
        height: converted.height,
      });
      setStage("result");
      if (toolContext) {
        captureAnalyticsEvent("export_completed", { ...analyticsProperties, validation_stage: "complete", conversion_outcome: "success", output_bytes: converted.blob.size, output_width: converted.width, output_height: converted.height, result: "success" }, true);
        captureAnalyticsEvent("result_viewed", { ...analyticsProperties, validation_stage: "complete", conversion_outcome: "success", result: "success" }, true);
      }
    } catch {
      setError(`The ${getConversionLabel(nextOutputFormat)} could not be created. Try a smaller image or another browser-readable file.`);
      if (toolContext) {
        captureAnalyticsEvent("export_failed", {
          ...analyticsProperties,
          validation_stage: "jpeg_encode",
          normalized_error_code: "output_encode_failed",
          conversion_outcome: "failure",
          result: "failure",
          failure_category: "canvas_error",
        }, true);
      }
    } finally {
      setIsConverting(false);
    }
  }, [background, lockedOutputFormat, outputFormat, quality, source, toolContext]);

  const startOver = useCallback(() => {
    setSource(null);
    setOriginal(false);
    setResult(null);
    setStage("upload");
    setError(null);
    setOutputFormat(lockedOutputFormat ?? "webp");
    setQuality(90);
    setBackground("#ffffff");
  }, [lockedOutputFormat]);

  const editAgain = useCallback(() => {
    setOriginal(false);
    setResult(null);
    setStage("settings");
    setError(null);
  }, []);

  if (stage === "upload") {
    return (
      <section className="flex min-h-[500px] items-center justify-center bg-[var(--sit-surface)] p-6 sm:p-10" aria-labelledby={`${idPrefix}-upload-title`}>
        <div
          className={`w-full max-w-[640px] rounded-xl border-2 border-dashed bg-white px-6 py-12 text-center transition-colors sm:px-12 sm:py-16 ${isDragging ? "border-[var(--sit-accent)] bg-[var(--sit-wash)]" : "border-[var(--sit-control-line)]"}`}
          onDragOver={(event) => {
            event.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(event) => {
            event.preventDefault();
            setIsDragging(false);
            const file = event.dataTransfer.files[0];
            if (file) void selectFile(file);
          }}
        >
          <h2 id={`${idPrefix}-upload-title`} data-upload-heading className="text-xl font-bold tracking-[-0.03em] text-[var(--sit-ink)] sm:text-2xl">
            <FormatText>{isLoading ? tx(`Opening ${inputLabel}…`) : (task?.uploadHeading ? tx(task.uploadHeading) : tx(`Choose a ${inputLabel} to convert`))}</FormatText>
          </h2>
          <p className="mt-3 text-base leading-7 text-[var(--sit-muted)]">
            <FormatText>{isFlexibleConverter ? tx("Drop a JPG, PNG, or WebP image here, or choose one from your device.") : tx(`Drop a ${inputLabel} here, or choose one from your device.`)}</FormatText>
          </p>
          <input ref={fileInputRef} type="file" tabIndex={-1} aria-label={tx("Choose an image")} accept={getConversionAccept(lockedInputFormat)} className="sr-only" onChange={handleFileChange} />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={isLoading}
            className="mt-8 inline-flex items-center gap-2 rounded-lg bg-[var(--sit-accent)] px-6 py-3.5 text-base font-bold text-white transition-colors hover:bg-[var(--sit-accent-hover)] disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8] focus-visible:ring-offset-2"
          >
            <FormatText>{isLoading ? tx("Opening…") : isFlexibleConverter ? tx("Select image") : tx(`Select ${inputLabel}`)}</FormatText>
          </button>
          <details className="mt-3 text-xs leading-5 text-[var(--sit-muted)]"><summary className="min-h-11 cursor-pointer py-3">{tx("Privacy")}</summary><p>{tx("Your image stays on your device.")}</p></details>
          {error && <p role="alert" className="mt-4 text-sm font-medium text-[#a33b33]"><FormatText>{tx(error)}</FormatText></p>}
        </div>
      </section>
    );
  }

  if (stage === "result" && result) {
    const resultLabel = getConversionLabel(result.format);
    return (
      <section className="fixed inset-0 z-[70] flex h-[100dvh] flex-col overflow-y-auto bg-[var(--sit-surface)] lg:static lg:h-auto lg:min-h-[520px]" data-tool-active="true" aria-labelledby={`${idPrefix}-result-title`}>
        <header className="flex items-center justify-between border-b border-[var(--sit-line)] bg-white px-4 py-4 sm:px-6">
          <div>

            <h2 id={`${idPrefix}-result-title`} className="mt-0.5 text-sm font-semibold text-[var(--sit-ink)]">{tx(`Your ${resultLabel} is ready`)}</h2>
          </div>
          <button type="button" onClick={startOver} className="border border-[var(--sit-line)] px-3 py-2 text-xs font-medium text-[var(--sit-muted)] hover:bg-[#f0f1ed] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8]">{tx("Choose another image")}</button>
        </header>
        <div className="flex flex-1 flex-col items-center justify-center gap-3 px-4 py-3 lg:gap-5 lg:py-8 lg:px-8">
          <img src={original && source ? source.url : result.url} alt={original && source ? tx(`${getConversionLabel(source.format)} preview`) : tx(`Converted ${resultLabel} preview`)} width={result.width} height={result.height} decoding="async" data-clarity-mask="true" className="max-h-[min(32dvh,260px)] lg:max-h-[min(52dvh,520px)] max-w-full object-contain shadow-[0_18px_42px_rgba(28,31,27,0.18)]" />
          <div className="text-center text-xs tabular-nums text-[var(--sit-muted)]">
            <p className="text-base font-semibold text-[var(--sit-ink)]">{result.width} × {result.height}px</p>
            <p className="mt-1">{resultLabel} <span aria-hidden="true" className="px-1 text-[#a5a8a1]">•</span> {formatBytes(result.blob.size, locale)}</p>
            {source && <div className="mt-2">
              <p>{locale === "fr" ? "Fichier d’origine" : "Original file"} · {getConversionLabel(source.format)} · {formatBytes(source.file.size, locale)}</p>
              <button type="button" aria-pressed={original} className="min-h-11 px-3 underline underline-offset-4 text-[var(--sit-ink)]" onClick={() => setOriginal(!original)}>
                {locale === "fr" ? "Afficher l’original" : "Show original"}
              </button>
              <p aria-live="polite">{locale === "fr" ? "Aperçu" : "Preview"} · {original ? getConversionLabel(source.format) : resultLabel}</p>
            </div>}
          </div>
          <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2">
            <a href={result.url} download={result.filename} data-clarity-mask="true" onClick={() => toolContext && captureAnalyticsEvent("download_clicked", { ...toolContext, task_attempt_id: result.taskAttemptId, export_id: result.exportId, input_format: source?.format, output_format: result.format, browser_reported_mime_type: normalizeBrowserReportedMimeType(source?.file.type ?? ""), normalized_extension: normalizeImageExtension(source?.file.name ?? ""), validation_stage: "download", conversion_outcome: "success", result: "success" }, true)} className="inline-flex items-center justify-center bg-[var(--sit-accent)] px-5 py-3 text-sm font-semibold text-white hover:bg-[var(--sit-accent-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8]">{tx(`Download ${resultLabel}`)}</a>
            <button type="button" onClick={editAgain} className="text-sm font-medium text-[#4d514c] underline decoration-[#b9bcb5] underline-offset-4 hover:text-[var(--sit-ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8]">{tx("Change settings")}</button>
          </div>
        </div>
      </section>
    );
  }

  if (!source) return null;

  return (
    <section className="fixed inset-0 z-[70] flex h-[100dvh] flex-col overflow-y-auto bg-[var(--sit-surface)] lg:static lg:h-auto" data-tool-active="true" aria-labelledby={`${idPrefix}-settings-title`}>
      <div className="flex min-h-0 flex-1 flex-col gap-0 lg:grid lg:grid-cols-[minmax(0,1.35fr)_minmax(280px,0.65fr)]">
        <div className="flex min-h-[120px] flex-1 lg:min-h-[420px] items-center justify-center border-b border-[var(--sit-line)] bg-[#e9eae5] p-3 lg:p-8 lg:border-b-0 lg:border-r">
          <GesturePreview className="flex h-[min(32dvh,260px)] lg:h-auto lg:max-h-[min(62dvh,620px)] lg:min-h-52 w-full items-center justify-center overflow-hidden bg-[#d7d9d3] p-4" style={{ backgroundImage: "linear-gradient(45deg, #c9cbc5 25%, transparent 25%), linear-gradient(-45deg, #c9cbc5 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #c9cbc5 75%), linear-gradient(-45deg, transparent 75%, #c9cbc5 75%)", backgroundSize: "24px 24px", backgroundPosition: "0 0, 0 12px, 12px -12px, -12px 0" }}>
            <img style={showBackground ? {backgroundColor: background} : undefined} src={source.url} alt={tx(`${getConversionLabel(source.format)} preview`)} width={source.width} height={source.height} decoding="async" data-clarity-mask="true" className="max-h-[min(28dvh,230px)] lg:max-h-[min(56dvh,560px)] max-w-full object-contain shadow-[0_18px_42px_rgba(28,31,27,0.16)]" />
          </GesturePreview>
        </div>
        <div className="bg-white p-3 lg:p-7">
          <h2 id={`${idPrefix}-settings-title`} className="hidden lg:block text-xl font-semibold tracking-[-0.03em] text-[var(--sit-ink)]">{tx(`${getConversionLabel(source.format)} to ${targetLabel} settings`)}</h2>
          <p className="hidden lg:block mt-2 text-sm leading-6 text-[var(--sit-muted)]">{showBackground ? tx("Choose what should replace transparent pixels and how much compression to use.") : showQuality ? tx(`Choose the ${targetLabel} quality before downloading the converted image.`) : tx(`Convert this image to ${targetLabel} without changing its pixel dimensions.`)}</p>
          <p data-clarity-mask="true" className="hidden lg:block mt-4 truncate text-xs text-[var(--sit-muted)]" title={source.file.name}>{source.file.name} <span aria-hidden="true" className="px-1 text-[#a5a8a1]">•</span> {source.width} × {source.height}px</p>

          {isFlexibleConverter && (
            <label className="mt-2 lg:mt-6 block text-sm font-medium text-[var(--sit-ink)]" htmlFor={`${idPrefix}-output-format`}>
              {tx("Output format")}
              <select id={`${idPrefix}-output-format`} value={targetFormat} onChange={(event) => setOutputFormat(event.target.value as ConversionFormat)} className="mt-2 block w-full rounded border border-[var(--sit-line)] bg-white px-3 py-2.5 text-base text-[var(--sit-ink)] focus:border-[#4264d8] focus:outline-none focus:ring-2 focus:ring-[#4264d8]">
                {outputOptions.map((format) => <option key={format} value={format} disabled={format === "webp" && !canEncodeWebp()}>{getConversionLabel(format)}</option>)}
              </select>
            </label>
          )}

          {showBackground && <p className="mt-2 text-sm leading-5 text-[var(--sit-ink)]">
            {locale === "fr" ? "Le JPG remplace les zones transparentes par la couleur affichée. Pour la changer, ouvrez « " : "JPG fills transparent areas with the preview color. To change it, open “"}{tx("More options")}{locale === "fr" ? " »." : "”."}
          </p>}
          <details className="mt-2 text-xs text-[var(--sit-muted)]"><summary className="min-h-9 cursor-pointer py-2">{tx("More options")}</summary><div className="space-y-3 pb-2">
            {showBackground && (
              <label className="block text-sm font-medium text-[var(--sit-ink)]" htmlFor={`${idPrefix}-background`}>{tx("Background for transparent pixels")}
                <span className="mt-2 flex items-center gap-3"><input id={`${idPrefix}-background`} type="color" value={background} onChange={(event) => setBackground(event.target.value)} className="h-10 w-14 cursor-pointer rounded border border-[var(--sit-line)] bg-white p-1" /><span className="font-mono text-xs text-[var(--sit-muted)]">{background.toUpperCase()}</span></span>
              </label>
            )}
            {showQuality && (
              <label className="block text-sm font-medium text-[var(--sit-ink)]" htmlFor={`${idPrefix}-quality`}>{tx(`${targetLabel} quality`)} <span className="float-right font-mono text-xs font-normal text-[var(--sit-muted)]">{quality}%</span>
                <input id={`${idPrefix}-quality`} type="range" min="50" max="100" step="1" value={quality} onChange={(event) => setQuality(Number(event.target.value))} className="mt-3 w-full accent-[#4264d8]" />
                <span className="mt-1 flex justify-between text-xs font-normal text-[#62665f]"><span>{tx("Smaller file")}</span><span>{tx("More detail")}</span></span>
              </label>
            )}
          </div>
          </details>
          {targetFormat === "webp" && !canEncodeWebp() && <p role="alert" className="mt-2 text-xs text-[#a33b33]">{tx("This browser cannot create WebP files.")} <a href={localizeHref("/convert-image", locale)} className="underline">{tx("Choose PNG or JPG")}</a>.</p>}
          {error && <p role="alert" className="mt-5 text-xs font-medium text-[#a33b33]"><FormatText>{error}</FormatText></p>}
          <button type="button" onClick={() => void convert()} disabled={isConverting || (targetFormat === "webp" && !canEncodeWebp())} className="mt-3 lg:mt-8 inline-flex w-full items-center justify-center gap-2 bg-[var(--sit-accent)] px-5 py-3 text-sm font-semibold text-white hover:bg-[var(--sit-accent-hover)] disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8]">{isConverting ? tx("Converting…") : tx(`Convert to ${targetLabel}`)}</button>
          <button type="button" onClick={startOver} className="mt-3 w-full py-2 text-sm font-medium text-[var(--sit-muted)] underline decoration-[#b9bcb5] underline-offset-4 hover:text-[var(--sit-ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8]">{tx(`Choose another ${inputLabel}`)}</button>

        </div>
      </div>
    </section>
  );
}
