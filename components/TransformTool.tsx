"use client";
import { formatFileSize } from "../lib/i18n/format";
import type { MessageBundle } from "../lib/i18n/messages";
import { I18nProvider, useI18n } from "./i18n/I18nProvider";


import { canEncodeWebp } from "@/lib/browser-capabilities";
import { GesturePreview } from "./GesturePreview";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ToolDefinition } from "@/lib/tools";
import { captureAnalyticsEvent, getToolAnalyticsContext } from "@/lib/analytics";
import {
  getDefaultOutputFormat,
  getOutputFilename,
  getTransformedDimensions,
  hasTransform,
  normalizeRotation,
  type OutputFormat,
  type TransformMode,
  type TransformState,
} from "@/lib/transform";
import { FormatText } from "./FormatText";

interface TransformToolProps {
  task?: ToolDefinition;
  embedded?: boolean;
}

interface SourceImage {
  file: File;
  url: string;
  width: number;
  height: number;
}

interface TransformResult {
  blob: Blob;
  url: string;
  filename: string;
  width: number;
  height: number;
  format: OutputFormat;
}

function isImage(file: File) {
  return file.type.startsWith("image/") || /\.(?:avif|bmp|gif|jpe?g|png|svg|webp)$/i.test(file.name);
}



function drawTransformToCanvas(
  canvas: HTMLCanvasElement,
  image: HTMLImageElement,
  source: Pick<SourceImage, "width" | "height">,
  state: TransformState,
) {
  const dimensions = getTransformedDimensions(source.width, source.height, state.rotation);
  canvas.width = dimensions.width;
  canvas.height = dimensions.height;
  const context = canvas.getContext("2d");
  if (!context) return;

  context.clearRect(0, 0, dimensions.width, dimensions.height);
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = "high";
  context.save();
  context.translate(dimensions.width / 2, dimensions.height / 2);
  context.rotate((normalizeRotation(state.rotation) * Math.PI) / 180);
  context.scale(state.flipX ? -1 : 1, state.flipY ? -1 : 1);
  context.drawImage(image, -source.width / 2, -source.height / 2, source.width, source.height);
  context.restore();
}

function loadImage(url: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.decoding = "async";
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("The image could not be decoded."));
    image.src = url;
  });
}

function mimeTypeFor(format: OutputFormat) {
  return format === "jpeg" ? "image/jpeg" : `image/${format}`;
}

function canvasToBlob(canvas: HTMLCanvasElement, format: OutputFormat, quality: number) {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob && blob.size > 0 && blob.type.toLowerCase() === mimeTypeFor(format)) resolve(blob);
        else reject(new Error("The browser could not create that image format."));
      },
      mimeTypeFor(format),
      format === "png" ? 1 : quality / 100,
    );
  });
}

function TransformToolContent({ task }: TransformToolProps) {
  const { t, tx, link, locale } = useI18n();
  const formatBytes = (bytes: number) => formatFileSize(bytes, locale);

  const toolContext = useMemo(() => getToolAnalyticsContext(task), [task]);
  const transformMode: TransformMode = task?.focus?.transformMode ?? "rotate";
  const isFlipMode = transformMode === "flip";
  const [source, setSource] = useState<SourceImage | null>(null);
  useEffect(() => {
    document.documentElement.dataset.imageSessionDirty = source ? "true" : "false";
    return () => { delete document.documentElement.dataset.imageSessionDirty; };
  }, [source]);
  const [result, setResult] = useState<TransformResult | null>(null);
  const [stage, setStage] = useState<"upload" | "edit" | "result">("upload");
  const [rotation, setRotation] = useState(0);
  const [flipX, setFlipX] = useState(false);
  const [flipY, setFlipY] = useState(false);
  const [format, setFormat] = useState<OutputFormat>("jpeg");
  const [quality, setQuality] = useState(90);
  const [isLoading, setIsLoading] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement>(null);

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
    if (!isImage(file)) {
      setStage("upload");
      setError("Choose a browser-readable image such as JPG, PNG, or WebP.");
      return;
    }

    const url = URL.createObjectURL(file);
    setIsLoading(true);
    if (toolContext) captureAnalyticsEvent("upload_started", toolContext);
    try {
      const image = await loadImage(url);
      const width = image.naturalWidth || image.width;
      const height = image.naturalHeight || image.height;
      if (!width || !height) throw new Error("The image has no usable dimensions.");
      setSource({ file, url, width, height });
      setFormat(getDefaultOutputFormat(file));
      setRotation(0);
      setFlipX(false);
      setFlipY(false);
      setStage("edit");
      if (toolContext) captureAnalyticsEvent("image_loaded", toolContext);
    } catch {
      URL.revokeObjectURL(url);
      setStage("upload");
      setError("This image could not be read by your browser. Try another file.");
    } finally {
      setIsLoading(false);
    }
  }, [toolContext]);

  useEffect(() => {
    if (!source || !previewCanvasRef.current) return;
    let cancelled = false;
    void loadImage(source.url)
      .then((image) => {
        if (cancelled || !previewCanvasRef.current) return;
        drawTransformToCanvas(previewCanvasRef.current, image, source, { rotation, flipX, flipY });
        setError(null);
      })
      .catch(() => {
        if (cancelled || !previewCanvasRef.current) return;
        const context = previewCanvasRef.current.getContext("2d");
        context?.clearRect(0, 0, previewCanvasRef.current.width, previewCanvasRef.current.height);
        setError("The preview could not be updated. Try choosing the image again.");
      });
    return () => {
      cancelled = true;
    };
  }, [flipX, flipY, rotation, source]);

  const handleFileChange = useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) => {
      const file = event.currentTarget.files?.[0];
      event.currentTarget.value = "";
      if (file) void selectFile(file);
    },
    [selectFile],
  );

  const resetTransforms = useCallback(() => {
    setRotation(0);
    setFlipX(false);
    setFlipY(false);
  }, []);

  const exportImage = useCallback(async () => {
    if (!source || !hasTransform({ rotation, flipX, flipY })) return;
    setError(null);
    setIsExporting(true);
    if (toolContext) captureAnalyticsEvent("export_started", { ...toolContext, output_format: format });
    try {
      const image = await loadImage(source.url);
      const { width, height } = getTransformedDimensions(source.width, source.height, rotation);
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Canvas is unavailable.");

      if (format === "jpeg") {
        context.fillStyle = "#ffffff";
        context.fillRect(0, 0, width, height);
      }
      context.translate(width / 2, height / 2);
      context.rotate((normalizeRotation(rotation) * Math.PI) / 180);
      context.scale(flipX ? -1 : 1, flipY ? -1 : 1);
      context.drawImage(image, -source.width / 2, -source.height / 2, source.width, source.height);

      const blob = await canvasToBlob(canvas, format, quality);
      const filename = getOutputFilename(source.file.name, transformMode, format);
      setResult({ blob, url: URL.createObjectURL(blob), filename, width, height, format });
      setStage("result");
      if (toolContext) {
        captureAnalyticsEvent("export_completed", { ...toolContext, output_format: format, result: "success" });
        captureAnalyticsEvent("result_viewed", { ...toolContext, output_format: format });
      }
    } catch {
      setError("The transformed image could not be created. Try another format or image.");
      if (toolContext) captureAnalyticsEvent("export_failed", { ...toolContext, output_format: format, result: "failure", failure_category: "canvas_error" });
    } finally {
      setIsExporting(false);
    }
  }, [flipX, flipY, format, quality, rotation, source, toolContext, transformMode]);

  const startOver = useCallback(() => {
    setSource(null);
    setResult(null);
    setStage("upload");
    setError(null);
    resetTransforms();
  }, [resetTransforms]);

  const editAgain = useCallback(() => {
    setResult(null);
    setStage("edit");
    setError(null);
  }, []);

  const uploadHeading = task?.uploadHeading ?? (isFlipMode ? "Choose an image to flip" : "Choose an image to rotate");
  const transformedDimensions = source ? getTransformedDimensions(source.width, source.height, rotation) : null;
  const transformState = { rotation, flipX, flipY } satisfies TransformState;
  const transformSelected = hasTransform(transformState);
  const statusText = isFlipMode
    ? flipX && flipY
      ? "Horizontal and vertical flip selected"
      : flipX
        ? "Horizontal flip selected"
        : flipY
          ? "Vertical flip selected"
          : "No flip selected"
    : rotation === 0
      ? "No rotation selected"
      : t("transform.rotationSelected", { degrees: rotation });

  if (stage === "upload") {
    return (
      <section className="flex min-h-[500px] items-center justify-center bg-[#f5f5f2] p-6 sm:p-10" aria-labelledby="transform-upload-title" data-transform-mode={transformMode}>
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
          <h2 id="transform-upload-title" data-upload-heading className="text-xl font-bold tracking-[-0.03em] text-[#252925] sm:text-2xl"><FormatText>{tx(isLoading ? "Opening image…" : uploadHeading)}</FormatText></h2>
          <p className="mt-3 text-base leading-7 text-[#555a54]"><FormatText>{t("m_b40dc5042e8807c3")}</FormatText></p>
          <input ref={fileInputRef} type="file" accept="image/*" className="sr-only" onChange={handleFileChange} />
          <button type="button" onClick={() => fileInputRef.current?.click()} disabled={isLoading} className="mt-8 inline-flex items-center gap-2 rounded-lg bg-[#1e211e] px-6 py-3.5 text-base font-bold text-white transition-colors hover:bg-[#343832] disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8] focus-visible:ring-offset-2"><FormatText>{tx(isLoading ? "Opening…" : "Select image")}</FormatText></button>
          <p className="mt-6 text-sm leading-6 text-[#555a54]"><FormatText>{t("m_832ce2cf8b214c92")}</FormatText></p>
          {error && <p role="alert" className="mt-4 text-sm font-medium text-[#a33b33]"><FormatText>{tx(error)}</FormatText></p>}
        </div>
      </section>
    );
  }

  if (stage === "result" && result) {
    return (
      <section className="fixed inset-0 z-[70] flex h-[100dvh] flex-col overflow-y-auto bg-[#f5f5f2] lg:static lg:h-auto lg:min-h-[520px]" aria-labelledby="transform-result-title" data-transform-mode={transformMode}>
        <header className="flex items-center justify-between border-b border-[#d9dad4] bg-white px-4 py-4 sm:px-6">
          <div><p className="text-[11px] font-medium uppercase tracking-[0.12em] text-[#555a54]">{t("m_6cf0130193e2de3b")}</p><h2 id="transform-result-title" className="mt-0.5 text-sm font-semibold text-[#252925]">{t("m_1d56a7d1bde8cb61")}</h2></div>
          <button type="button" onClick={startOver} className="border border-[#d4d5cf] px-3 py-2 text-xs font-medium text-[#626760] hover:bg-[#f0f1ed] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8]">{t("m_5eed7e9fc8f3cd68")}</button>
        </header>
        <div className="flex flex-1 flex-col items-center justify-center gap-3 px-4 py-3 lg:gap-5 lg:py-8 lg:px-8">
          <img src={result.url} alt={tx(isFlipMode ? "Flipped image preview" : "Rotated image preview")} width={result.width} height={result.height} decoding="async" className="max-h-[min(32dvh,260px)] lg:max-h-[min(52dvh,520px)] max-w-full object-contain shadow-[0_18px_42px_rgba(28,31,27,0.18)]" />
          <div className="text-center text-xs tabular-nums text-[#555a54]"><p className="text-base font-semibold text-[#252925]">{tx(result.width)} × {tx(result.height)}px</p><p className="mt-1">{tx(result.format.toUpperCase())} <span aria-hidden="true" className="px-1 text-[#a5a8a1]">•</span> {tx(formatBytes(result.blob.size))}</p></div>
          <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2">
            <a href={link(result.url)} download={result.filename} onClick={() => toolContext && captureAnalyticsEvent("download_clicked", { ...toolContext, output_format: result.format, result: "success" })} className="inline-flex items-center justify-center bg-[#1e211e] px-5 py-3 text-sm font-semibold text-white hover:bg-[#343832] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8]">{t("m_3ac575dcce244f93")}</a>
            <button type="button" onClick={editAgain} className="text-sm font-medium text-[#4d514c] underline decoration-[#b9bcb5] underline-offset-4 hover:text-[#1e211e] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8]">{t("m_faa168c0dbfc9c9a")}</button>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="fixed inset-0 z-[70] flex h-[100dvh] flex-col overflow-y-auto bg-[#f5f5f2] lg:static lg:h-auto" aria-labelledby="transform-editor-title" data-transform-mode={transformMode}>
      <div className="flex min-h-0 flex-1 flex-col gap-0 lg:grid lg:grid-cols-[minmax(0,1.35fr)_minmax(280px,0.65fr)]">
        <div className="flex min-h-[120px] flex-1 lg:min-h-[420px] items-center justify-center border-b border-[#d9dad4] bg-[#e9eae5] p-3 lg:p-8 lg:border-b-0 lg:border-r">
          <GesturePreview className="flex h-[min(32dvh,260px)] lg:h-auto lg:max-h-[min(62dvh,620px)] lg:min-h-52 w-full items-center justify-center overflow-hidden bg-[#d7d9d3] p-4">
            {source && (
              <canvas
                ref={previewCanvasRef}
                data-transform-preview
                width={transformedDimensions?.width}
                height={transformedDimensions?.height}
                role="img"
                aria-label={tx(isFlipMode ? "Flipped image preview" : "Rotated image preview")}
                className="max-h-[min(28dvh,230px)] lg:max-h-[min(56dvh,560px)] max-w-full object-contain shadow-[0_18px_42px_rgba(28,31,27,0.16)]"
              >
                {tx(isFlipMode ? "Flipped image preview" : "Rotated image preview")}
              </canvas>
            )}
          </GesturePreview>
        </div>
        <div className="bg-white p-3 lg:p-7">
          <h2 id="transform-editor-title" className="hidden lg:block text-xl font-semibold tracking-[-0.03em] text-[#1e211e]">{tx(isFlipMode ? "Flip image" : "Rotate image")}</h2>
          <p className="hidden lg:block mt-2 text-sm leading-6 text-[#626760]">{tx(isFlipMode ? "Mirror the image horizontally or vertically before downloading." : "Correct the image orientation before downloading.")}</p>
          {source && <p className="hidden lg:block mt-4 truncate text-xs text-[#555a54]" title={source.file.name}>{source.file.name} <span aria-hidden="true" className="px-1 text-[#a5a8a1]">•</span> {tx(source.width)} × {tx(source.height)}px{transformedDimensions && (transformedDimensions.width !== source.width || transformedDimensions.height !== source.height) && <><span aria-hidden="true" className="px-1 text-[#a5a8a1]">→</span>{tx(transformedDimensions.width)} × {tx(transformedDimensions.height)}px</>}</p>}
          {isFlipMode ? (
            <div className="mt-2 lg:mt-6 grid grid-cols-2 gap-2">
              <button type="button" data-transform-action="flip-horizontal" onClick={() => setFlipX((value) => !value)} aria-pressed={flipX} className="border border-[#d4d5cf] px-2 py-2.5 text-xs font-medium text-[#343934] aria-pressed:border-[#1e211e] aria-pressed:bg-[#f0f1ed] hover:bg-[#f0f1ed] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8]">{t("m_8298f3f0ad1e55df")}</button>
              <button type="button" data-transform-action="flip-vertical" onClick={() => setFlipY((value) => !value)} aria-pressed={flipY} className="border border-[#d4d5cf] px-2 py-2.5 text-xs font-medium text-[#343934] aria-pressed:border-[#1e211e] aria-pressed:bg-[#f0f1ed] hover:bg-[#f0f1ed] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8]">{t("m_1c5d33ccaa54824e")}</button>
            </div>
          ) : (
            <div className="mt-2 lg:mt-6 grid grid-cols-3 gap-2">
              <button type="button" data-transform-action="rotate-left" onClick={() => setRotation((value) => (value + 270) % 360)} className="border border-[#d4d5cf] px-2 py-2.5 text-xs font-medium text-[#343934] hover:bg-[#f0f1ed] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8]" aria-label={t("m_eea85c54955d250b")}>{t("m_1b25abbccb1c897c")}</button>
              <button type="button" data-transform-action="rotate-right" onClick={() => setRotation((value) => (value + 90) % 360)} className="border border-[#d4d5cf] px-2 py-2.5 text-xs font-medium text-[#343934] hover:bg-[#f0f1ed] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8]" aria-label={t("m_be2f6a0a6b6c1eca")}>{t("m_2729c3b503733d9b")}</button>
              <button type="button" data-transform-action="rotate-180" onClick={() => setRotation((value) => (value + 180) % 360)} className="border border-[#d4d5cf] px-2 py-2.5 text-xs font-medium text-[#343934] hover:bg-[#f0f1ed] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8]" aria-label={t("m_4fd527c223a4aef9")}>180°</button>
            </div>
          )}
          <div className="mt-3 flex items-center justify-between gap-3">
            <p className="text-xs text-[#626760]" aria-live="polite" data-transform-status>{tx(statusText)}</p>
            <button type="button" onClick={resetTransforms} className="text-xs font-medium text-[#555a54] underline decoration-[#b9bcb5] underline-offset-4 hover:text-[#1e211e] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8]">{t("m_daee7606b339f3c3")}</button>
          </div>
          <details className="mt-2 text-xs text-[#555a54]"><summary className="min-h-9 cursor-pointer py-2">{t("m_bc79cdffbaa8df09")}</summary><div className="space-y-2 pb-2">
            <label htmlFor="transform-format" className="block text-sm font-medium text-[#343934]">{t("m_a4902f0f2a62789a")}</label>
            <select id="transform-format" value={format} onChange={(event) => setFormat(event.target.value as OutputFormat)} className="mt-2 w-full border border-[#d4d5cf] bg-white px-3 py-2.5 text-base text-[#343934] focus:border-[#4264d8] focus:outline-none focus:ring-1 focus:ring-[#4264d8]">
              <option value="png">{t("m_2c3ad4dd078fc353")}</option>
              <option value="jpeg">{t("m_aee3b4bed70163ee")}</option>
              <option value="webp" disabled={!canEncodeWebp()}>{t("m_98a439e3b19af61f")}</option>
            </select>
            {format !== "png" && <label className="mt-5 block text-sm font-medium text-[#343934]" htmlFor="transform-quality">{t("m_1b2c08a8733d7ff1") + " "}<span className="float-right font-mono text-xs font-normal text-[#626760]">{tx(quality)}%</span><input id="transform-quality" type="range" min="50" max="100" step="1" value={quality} onChange={(event) => setQuality(Number(event.target.value))} className="mt-3 w-full accent-[#4264d8]" /></label>}
          </div>
          </details>
          {error && <p role="alert" className="mt-5 text-xs font-medium text-[#a33b33]">{tx(error)}</p>}
          <button type="button" onClick={() => void exportImage()} disabled={!source || isExporting || !transformSelected} className="mt-3 lg:mt-7 inline-flex w-full items-center justify-center gap-2 bg-[#1e211e] px-5 py-3 text-sm font-semibold text-white hover:bg-[#343832] disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8]">{tx(isExporting ? "Preparing download…" : isFlipMode ? "Flip image" : "Rotate image")}</button>
          <button type="button" onClick={startOver} className="mt-3 w-full py-2 text-sm font-medium text-[#555a54] underline decoration-[#b9bcb5] underline-offset-4 hover:text-[#1e211e] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8]">{t("m_f0763ccb558be5df")}</button>
          <p className="hidden lg:block mt-6 border-t border-[#e4e5df] pt-4 text-xs leading-5 text-[#777b74]" role="status">{t("m_da1dadf96136ea8c")}</p>
        </div>
      </div>
    </section>
  );
}

export function TransformTool({ bundle, paths, ...props }: TransformToolProps & { bundle: MessageBundle; paths: string[] }) {
  return <I18nProvider bundle={bundle} paths={paths}><TransformToolContent {...props} /></I18nProvider>;
}
