"use client";
import { formatFileSize } from "../lib/i18n/format";
import type { MessageBundle } from "../lib/i18n/messages";
import { I18nProvider, useI18n } from "./i18n/I18nProvider";


import { supportedCanvasFormat, canEncodeWebp } from "@/lib/browser-capabilities";
import { GesturePreview } from "./GesturePreview";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ToolDefinition } from "@/lib/tools";
import { captureAnalyticsEvent, getToolAnalyticsContext } from "@/lib/analytics";
import {
  CONVERSION_FORMATS,
  getConversionAccept,
  getConversionFilename,
  getConversionFormat,
  getConversionLabel,
  getConversionMimeType,
  getDefaultOutputFormat,
  isLossyConversionFormat,
  needsConversionBackground,
  type ConversionFormat,
} from "@/lib/conversion";
import { FormatText } from "./FormatText";

interface FormatConverterProps {
  task?: ToolDefinition;
  embedded?: boolean;
}
interface SourceImage {
  file: File;
  format: ConversionFormat;
  url: string;
  width: number;
  height: number;
}

interface ConversionResult {
  blob: Blob;
  format: ConversionFormat;
  url: string;
  filename: string;
  width: number;
  height: number;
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

function canvasToBlob(
  canvas: HTMLCanvasElement,
  format: ConversionFormat,
  quality?: number,
) {
  const mimeType = getConversionMimeType(format);

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob && blob.size > 0 && blob.type.toLowerCase() === mimeType) resolve(blob);
        else reject(new Error(`The browser could not create a ${getConversionLabel(format)}.`));
      },
      mimeType,
      quality,
    );
  });
}

function FormatConverterContent({ task }: FormatConverterProps) {
  const { t, tx, link, locale } = useI18n();
  const formatBytes = (bytes: number) => formatFileSize(bytes, locale);

  const toolContext = useMemo(() => getToolAnalyticsContext(task), [task]);
  const lockedInputFormat = task?.conversion?.inputFormat;
  const lockedOutputFormat = task?.conversion?.outputFormat;
  const isFlexibleConverter = !lockedInputFormat || !lockedOutputFormat;
  const inputLabel = lockedInputFormat
    ? getConversionLabel(lockedInputFormat)
    : "JPG, PNG, or WebP";
  const idPrefix = task?.slug ?? "conversion";
  const [source, setSource] = useState<SourceImage | null>(null);
  useEffect(() => {
    document.documentElement.dataset.imageSessionDirty = source ? "true" : "false";
    return () => { delete document.documentElement.dataset.imageSessionDirty; };
  }, [source]);
  const [result, setResult] = useState<ConversionResult | null>(null);
  const [stage, setStage] = useState<"upload" | "settings" | "result">("upload");
  const [outputFormat, setOutputFormat] = useState<ConversionFormat>(lockedOutputFormat ?? "webp");
  const [quality, setQuality] = useState(90);
  const [background, setBackground] = useState("#ffffff");
  const [isLoading, setIsLoading] = useState(false);
  const [isConverting, setIsConverting] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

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
    setResult(null);
    const detectedFormat = getConversionFormat(file);
    if (!detectedFormat || (lockedInputFormat && detectedFormat !== lockedInputFormat)) {
      setStage("upload");
      setError(
        lockedInputFormat
          ? t("converter.invalidInput", { input: getConversionLabel(lockedInputFormat), output: getConversionLabel(lockedOutputFormat ?? "webp") })
          : "Choose a JPG, PNG, or WebP image.",
      );
      return;
    }

    const url = URL.createObjectURL(file);
    setIsLoading(true);
    if (toolContext) captureAnalyticsEvent("upload_started", { ...toolContext, input_format: detectedFormat });
    try {
      const image = await loadImage(url, detectedFormat);
      const width = image.naturalWidth || image.width;
      const height = image.naturalHeight || image.height;
      if (!width || !height) throw new Error(`The ${getConversionLabel(detectedFormat)} has no usable dimensions.`);
      setSource({ file, format: detectedFormat, url, width, height });
      setOutputFormat(lockedOutputFormat ?? supportedCanvasFormat(getDefaultOutputFormat(detectedFormat), "jpeg"));
      setStage("settings");
      if (toolContext) captureAnalyticsEvent("image_loaded", { ...toolContext, input_format: detectedFormat });
    } catch {
      URL.revokeObjectURL(url);
      setStage("upload");
      setError(t("converter.readError", { format: getConversionLabel(detectedFormat) }));
    } finally {
      setIsLoading(false);
    }
  }, [lockedInputFormat, lockedOutputFormat, toolContext, t]);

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
      setError("Choose a different output format before converting.");
      return;
    }

    setError(null);
    setIsConverting(true);
    const analyticsProperties = {
      ...toolContext,
      input_format: source.format,
      output_format: nextOutputFormat,
    };
    if (toolContext) captureAnalyticsEvent("export_started", analyticsProperties);
    try {
      const image = await loadImage(source.url, source.format);
      const canvas = document.createElement("canvas");
      canvas.width = source.width;
      canvas.height = source.height;
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Canvas is unavailable.");

      if (needsConversionBackground(source.format, nextOutputFormat)) {
        context.fillStyle = background;
        context.fillRect(0, 0, canvas.width, canvas.height);
      } else {
        context.clearRect(0, 0, canvas.width, canvas.height);
      }
      context.drawImage(image, 0, 0, canvas.width, canvas.height);

      const blob = await canvasToBlob(
        canvas,
        nextOutputFormat,
        isLossyConversionFormat(nextOutputFormat) ? quality / 100 : undefined,
      );
      const filename = getConversionFilename(source.file.name, nextOutputFormat);
      setResult({
        blob,
        format: nextOutputFormat,
        url: URL.createObjectURL(blob),
        filename,
        width: source.width,
        height: source.height,
      });
      setStage("result");
      if (toolContext) {
        captureAnalyticsEvent("export_completed", { ...analyticsProperties, result: "success" });
        captureAnalyticsEvent("result_viewed", { ...analyticsProperties });
      }
    } catch {
      setError(t("converter.createError", { format: getConversionLabel(nextOutputFormat) }));
      if (toolContext) {
        captureAnalyticsEvent("export_failed", {
          ...analyticsProperties,
          result: "failure",
          failure_category: "canvas_error",
        });
      }
    } finally {
      setIsConverting(false);
    }
  }, [background, lockedOutputFormat, outputFormat, quality, source, toolContext, t]);

  const startOver = useCallback(() => {
    setSource(null);
    setResult(null);
    setStage("upload");
    setError(null);
    setOutputFormat(lockedOutputFormat ?? "webp");
    setQuality(90);
    setBackground("#ffffff");
  }, [lockedOutputFormat]);

  const editAgain = useCallback(() => {
    setResult(null);
    setStage("settings");
    setError(null);
  }, []);

  if (stage === "upload") {
    return (
      <section className="flex min-h-[500px] items-center justify-center bg-[#f5f5f2] p-6 sm:p-10" aria-labelledby={`${idPrefix}-upload-title`}>
        <div
          className={`w-full max-w-[640px] rounded-xl border-2 border-dashed bg-white px-6 py-12 text-center shadow-[0_14px_36px_rgba(28,31,27,0.08)] transition-colors sm:px-12 sm:py-16 ${isDragging ? "border-[#1e211e] bg-[#fafaf7]" : "border-[#bfc1ba]"}`}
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
          <h2 id={`${idPrefix}-upload-title`} data-upload-heading className="text-xl font-bold tracking-[-0.03em] text-[#252925] sm:text-2xl">
            <FormatText>{tx(isLoading ? t("m_2ae34162ff69bf0c", { v0: inputLabel }) : (task?.uploadHeading ?? t("m_82d5fbfff9e17899", { v0: inputLabel })))}</FormatText>
          </h2>
          <p className="mt-3 text-base leading-7 text-[#555a54]">
            <FormatText>{tx(isFlexibleConverter ? "Drop a JPG, PNG, or WebP image here, or choose one from your device." : t("m_e6de87ed05683c9a", { v0: inputLabel }))}</FormatText>
          </p>
          <input ref={fileInputRef} type="file" accept={getConversionAccept(lockedInputFormat)} className="sr-only" onChange={handleFileChange} />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={isLoading}
            className="mt-8 inline-flex items-center gap-2 rounded-lg bg-[#1e211e] px-6 py-3.5 text-base font-bold text-white transition-colors hover:bg-[#343832] disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8] focus-visible:ring-offset-2"
          >
            <FormatText>{tx(isLoading ? "Opening…" : isFlexibleConverter ? "Select image" : t("m_84805b3f51e7c615", { v0: inputLabel }))}</FormatText>
          </button>
          <p className="mt-6 text-sm leading-6 text-[#555a54]">{t("m_c8783764b0b193f2")}</p>
          {error && <p role="alert" className="mt-4 text-sm font-medium text-[#a33b33]"><FormatText>{tx(error)}</FormatText></p>}
        </div>
      </section>
    );
  }

  if (stage === "result" && result) {
    const resultLabel = getConversionLabel(result.format);
    return (
      <section className="fixed inset-0 z-[70] flex h-[100dvh] flex-col overflow-y-auto bg-[#f5f5f2] lg:static lg:h-auto lg:min-h-[520px]" aria-labelledby={`${idPrefix}-result-title`}>
        <header className="flex items-center justify-between border-b border-[#d9dad4] bg-white px-4 py-4 sm:px-6">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-[#555a54]">{t("m_6cf0130193e2de3b")}</p>
            <h2 id={`${idPrefix}-result-title`} className="mt-0.5 text-sm font-semibold text-[#252925]">{t("converter.resultReady", { format: resultLabel })}</h2>
          </div>
          <button type="button" onClick={startOver} className="border border-[#d4d5cf] px-3 py-2 text-xs font-medium text-[#626760] hover:bg-[#f0f1ed] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8]">{t("m_5eed7e9fc8f3cd68")}</button>
        </header>
        <div className="flex flex-1 flex-col items-center justify-center gap-3 px-4 py-3 lg:gap-5 lg:py-8 lg:px-8">
          <img src={result.url} alt={t("m_93ac42ba2db0d205", { v0: resultLabel })} width={result.width} height={result.height} decoding="async" className="max-h-[min(32dvh,260px)] lg:max-h-[min(52dvh,520px)] max-w-full object-contain shadow-[0_18px_42px_rgba(28,31,27,0.18)]" />
          <div className="text-center text-xs tabular-nums text-[#555a54]">
            <p className="text-base font-semibold text-[#252925]">{tx(result.width)} × {tx(result.height)}px</p>
            <p className="mt-1">{tx(resultLabel)} <span aria-hidden="true" className="px-1 text-[#a5a8a1]">•</span> {tx(formatBytes(result.blob.size))}</p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2">
            <a href={link(result.url)} download={result.filename} onClick={() => toolContext && captureAnalyticsEvent("download_clicked", { ...toolContext, input_format: source?.format, output_format: result.format, result: "success" })} className="inline-flex items-center justify-center bg-[#1e211e] px-5 py-3 text-sm font-semibold text-white hover:bg-[#343832] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8]">{t("converter.download", { format: resultLabel })}</a>
            <button type="button" onClick={editAgain} className="text-sm font-medium text-[#4d514c] underline decoration-[#b9bcb5] underline-offset-4 hover:text-[#1e211e] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8]">{t("m_873512a948bc6945")}</button>
          </div>
        </div>
      </section>
    );
  }

  if (!source) return null;

  return (
    <section className="fixed inset-0 z-[70] flex h-[100dvh] flex-col overflow-y-auto bg-[#f5f5f2] lg:static lg:h-auto" aria-labelledby={`${idPrefix}-settings-title`}>
      <div className="flex min-h-0 flex-1 flex-col gap-0 lg:grid lg:grid-cols-[minmax(0,1.35fr)_minmax(280px,0.65fr)]">
        <div className="flex min-h-[120px] flex-1 lg:min-h-[420px] items-center justify-center border-b border-[#d9dad4] bg-[#e9eae5] p-3 lg:p-8 lg:border-b-0 lg:border-r">
          <GesturePreview className="flex h-[min(32dvh,260px)] lg:h-auto lg:max-h-[min(62dvh,620px)] lg:min-h-52 w-full items-center justify-center overflow-hidden bg-[#d7d9d3] p-4" style={{ backgroundImage: "linear-gradient(45deg, #c9cbc5 25%, transparent 25%), linear-gradient(-45deg, #c9cbc5 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #c9cbc5 75%), linear-gradient(-45deg, transparent 75%, #c9cbc5 75%)", backgroundSize: "24px 24px", backgroundPosition: "0 0, 0 12px, 12px -12px, -12px 0" }}>
            <img src={source.url} alt={t("m_7844d8fc9afc61af", { v0: getConversionLabel(source.format) })} width={source.width} height={source.height} decoding="async" className="max-h-[min(28dvh,230px)] lg:max-h-[min(56dvh,560px)] max-w-full object-contain shadow-[0_18px_42px_rgba(28,31,27,0.16)]" />
          </GesturePreview>
        </div>
        <div className="bg-white p-3 lg:p-7">
          <h2 id={`${idPrefix}-settings-title`} className="hidden lg:block text-xl font-semibold tracking-[-0.03em] text-[#1e211e]">{t("converter.settings", { input: getConversionLabel(source.format), output: targetLabel })}</h2>
          <p className="hidden lg:block mt-2 text-sm leading-6 text-[#626760]">{tx(showBackground ? "Choose what should replace transparent pixels and how much compression to use." : showQuality ? t("m_fe054e72edd8831d", { v0: targetLabel }) : t("m_8b37b80d173b040d", { v0: targetLabel }))}</p>
          <p className="hidden lg:block mt-4 truncate text-xs text-[#555a54]" title={source.file.name}>{source.file.name} <span aria-hidden="true" className="px-1 text-[#a5a8a1]">•</span> {tx(source.width)} × {tx(source.height)}px</p>

          {isFlexibleConverter && (
            <label className="mt-2 lg:mt-6 block text-sm font-medium text-[#343934]" htmlFor={`${idPrefix}-output-format`}>{t("m_93c53d3745136c4e")}<select id={`${idPrefix}-output-format`} value={targetFormat} onChange={(event) => setOutputFormat(event.target.value as ConversionFormat)} className="mt-2 block w-full rounded border border-[#d4d5cf] bg-white px-3 py-2.5 text-base text-[#252925] focus:border-[#4264d8] focus:outline-none focus:ring-2 focus:ring-[#4264d8]">
                {outputOptions.map((format) => <option key={format} value={format} disabled={format === "webp" && !canEncodeWebp()}>{tx(getConversionLabel(format))}</option>)}
              </select>
            </label>
          )}

          <details className="mt-2 text-xs text-[#555a54]"><summary className="min-h-9 cursor-pointer py-2">{t("m_bc79cdffbaa8df09")}</summary><div className="space-y-3 pb-2">
            {showBackground && (
              <label className="block text-sm font-medium text-[#343934]" htmlFor={`${idPrefix}-background`}>{t("m_d69f0622e7cdf330")}<span className="mt-2 flex items-center gap-3"><input id={`${idPrefix}-background`} type="color" value={background} onChange={(event) => setBackground(event.target.value)} className="h-10 w-14 cursor-pointer rounded border border-[#d4d5cf] bg-white p-1" /><span className="font-mono text-xs text-[#626760]">{tx(background.toUpperCase())}</span></span>
              </label>
            )}
            {showQuality && (
              <label className="block text-sm font-medium text-[#343934]" htmlFor={`${idPrefix}-quality`}>{t("converter.quality", { format: targetLabel })} <span className="float-right font-mono text-xs font-normal text-[#626760]">{tx(quality)}%</span>
                <input id={`${idPrefix}-quality`} type="range" min="50" max="100" step="1" value={quality} onChange={(event) => setQuality(Number(event.target.value))} className="mt-3 w-full accent-[#4264d8]" />
                <span className="mt-1 flex justify-between text-xs font-normal text-[#777b74]"><span>{t("m_bdf976f4efa0c724")}</span><span>{t("m_18e34b4d1889a236")}</span></span>
              </label>
            )}
          </div>
          </details>
          {targetFormat === "webp" && !canEncodeWebp() && <p role="alert" className="mt-2 text-xs text-[#a33b33]">{t("m_3d881ad23688036e") + " "}<a href={link("/convert-image")} className="underline">{t("m_ff011686532a78f2")}</a>.</p>}
          {error && <p role="alert" className="mt-5 text-xs font-medium text-[#a33b33]"><FormatText>{tx(error)}</FormatText></p>}
          <button type="button" onClick={() => void convert()} disabled={isConverting || (targetFormat === "webp" && !canEncodeWebp())} className="mt-3 lg:mt-8 inline-flex w-full items-center justify-center gap-2 bg-[#1e211e] px-5 py-3 text-sm font-semibold text-white hover:bg-[#343832] disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8]">{tx(isConverting ? "Converting…" : t("m_a179f4eb35e8179f", { v0: targetLabel }))}</button>
          <button type="button" onClick={startOver} className="mt-3 w-full py-2 text-sm font-medium text-[#555a54] underline decoration-[#b9bcb5] underline-offset-4 hover:text-[#1e211e] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8]">{t("converter.choose", { format: inputLabel })}</button>
          <p className="hidden lg:block mt-6 border-t border-[#e4e5df] pt-4 text-xs leading-5 text-[#777b74]" role="status">{t("m_6e00a5aeff7a6bc1")}</p>
        </div>
      </div>
    </section>
  );
}

export function FormatConverter({ bundle, paths, ...props }: FormatConverterProps & { bundle: MessageBundle; paths: string[] }) {
  return <I18nProvider bundle={bundle} paths={paths}><FormatConverterContent {...props} /></I18nProvider>;
}
