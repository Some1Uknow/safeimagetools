"use client";

import { GesturePreview } from "./GesturePreview";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ToolDefinition } from "@/lib/tools";
import { editorText } from "@/lib/i18n/french-editor";
import { captureAnalyticsEvent, createAnalyticsId, getToolAnalyticsContext } from "@/lib/analytics";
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
  locale?: string;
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
  taskAttemptId: string;
  exportId: string;
}

function isImage(file: File) {
  return file.type.startsWith("image/") || /\.(?:avif|bmp|gif|jpe?g|png|svg|webp)$/i.test(file.name);
}

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(bytes < 10 * 1024 ? 1 : 0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(bytes < 10 * 1024 * 1024 ? 1 : 0)} MB`;
}

function getInputSizeBucket(bytes: number) {
  if (bytes < 1024 * 1024) return "under_1mb";
  if (bytes < 5 * 1024 * 1024) return "1_to_5mb";
  if (bytes < 20 * 1024 * 1024) return "5_to_20mb";
  return "20mb_plus";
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

export function TransformTool({ task, locale = "en" }: TransformToolProps) {
  const tx = (text: string) => editorText(locale, text);
  const toolContext = useMemo(() => getToolAnalyticsContext(task), [task]);
  const transformMode: TransformMode = task?.focus?.transformMode ?? "rotate";
  const isFlipMode = transformMode === "flip";
  const [source, setSource] = useState<SourceImage | null>(null);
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
  const attemptNumberRef = useRef(0);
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

  const selectFile = useCallback(async (file: File, uploadMethod: "file_picker" | "drag_drop") => {
    setError(null);
    setResult(null);
    const taskAttemptId = createAnalyticsId();
    const attemptNumber = ++attemptNumberRef.current;
    taskAttemptIdRef.current = taskAttemptId;
    const uploadStartedAt = performance.now();
    const uploadProperties = {
      ...toolContext,
      task_attempt_id: taskAttemptId,
      attempt_number: attemptNumber,
      upload_method: uploadMethod,
      input_format: file.type || "unknown",
      input_size_bucket: getInputSizeBucket(file.size),
    };
    if (toolContext) captureAnalyticsEvent("upload_started", uploadProperties);
    if (!isImage(file)) {
      setStage("upload");
      setError(tx("Choose a browser-readable image such as JPG, PNG, or WebP."));
      if (toolContext) captureAnalyticsEvent("upload_failed", {
        ...uploadProperties,
        stage: "file_selection",
        result: "failure",
        failure_category: "unsupported_format",
        upload_duration_ms: Math.round(performance.now() - uploadStartedAt),
      });
      return;
    }

    if (toolContext) captureAnalyticsEvent("file_uploaded", {
      ...uploadProperties,
      input_format: file.type || "unknown",
      stage: "file_selection",
      result: "success",
    });

    const url = URL.createObjectURL(file);
    setIsLoading(true);
    try {
      const image = await loadImage(url);
      const width = image.naturalWidth || image.width;
      const height = image.naturalHeight || image.height;
      if (!width || !height) throw new Error(tx("The image has no usable dimensions."));
      setSource({ file, url, width, height });
      setFormat(getDefaultOutputFormat(file));
      setRotation(0);
      setFlipX(false);
      setFlipY(false);
      setStage("edit");
      if (toolContext) captureAnalyticsEvent("image_loaded", {
        ...uploadProperties,
        input_pixel_bucket: width * height < 1_000_000 ? "under_1mp" : width * height < 5_000_000 ? "1_to_5mp" : width * height < 12_000_000 ? "5_to_12mp" : "12mp_plus",
        upload_duration_ms: Math.round(performance.now() - uploadStartedAt),
      });
    } catch {
      URL.revokeObjectURL(url);
      setStage("upload");
      setError(tx("This image could not be read by your browser. Try another file."));
      if (toolContext) captureAnalyticsEvent("upload_failed", {
        ...uploadProperties,
        stage: "image_decode",
        result: "failure",
        failure_category: "image_decode_error",
        upload_duration_ms: Math.round(performance.now() - uploadStartedAt),
      });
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
        setError(tx("The preview could not be updated. Try choosing the image again."));
      });
    return () => {
      cancelled = true;
    };
  }, [flipX, flipY, rotation, source]);

  const handleFileChange = useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) => {
      const file = event.currentTarget.files?.[0];
      event.currentTarget.value = "";
      if (file) void selectFile(file, "file_picker");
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
    const taskAttemptId = taskAttemptIdRef.current ?? createAnalyticsId();
    taskAttemptIdRef.current = taskAttemptId;
    const exportId = createAnalyticsId();
    const exportStartedAt = performance.now();
    const exportProperties = {
      ...toolContext,
      task_attempt_id: taskAttemptId,
      export_id: exportId,
      attempt_number: attemptNumberRef.current,
      input_format: source.file.type || "unknown",
      input_size_bucket: getInputSizeBucket(source.file.size),
      output_format: format,
    };
    setError(null);
    setIsExporting(true);
    if (toolContext) captureAnalyticsEvent("export_started", exportProperties);
    try {
      const image = await loadImage(source.url);
      const { width, height } = getTransformedDimensions(source.width, source.height, rotation);
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext("2d");
      if (!context) throw new Error(tx("Canvas is unavailable."));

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
      setResult({ blob, url: URL.createObjectURL(blob), filename, width, height, format, taskAttemptId, exportId });
      setStage("result");
      if (toolContext) {
        captureAnalyticsEvent("export_completed", { ...exportProperties, output_bytes: blob.size, output_width: width, output_height: height, duration_ms: Math.round(performance.now() - exportStartedAt), result: "success" });
        captureAnalyticsEvent("result_viewed", { ...exportProperties, result: "success" });
      }
    } catch {
      setError(tx("The transformed image could not be created. Try another format or image."));
      if (toolContext) captureAnalyticsEvent("export_failed", { ...exportProperties, duration_ms: Math.round(performance.now() - exportStartedAt), result: "failure", failure_category: "canvas_error" });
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

  const uploadHeading = task?.uploadHeading ? tx(task.uploadHeading) : (isFlipMode ? tx("Choose an image to flip") : tx("Choose an image to rotate"));
  const transformedDimensions = source ? getTransformedDimensions(source.width, source.height, rotation) : null;
  const transformState = { rotation, flipX, flipY } satisfies TransformState;
  const transformSelected = hasTransform(transformState);
  const statusText = isFlipMode
    ? flipX && flipY
      ? tx("Horizontal and vertical flip selected")
      : flipX
        ? tx("Horizontal flip selected")
        : flipY
          ? tx("Vertical flip selected")
          : tx("No flip selected")
    : rotation === 0
      ? tx("No rotation selected")
      : tx(`${rotation}° rotation selected`);

  if (stage === "upload") {
    return (
      <section className="flex min-h-[500px] items-center justify-center bg-[var(--sit-surface)] p-6 sm:p-10" aria-labelledby="transform-upload-title" data-transform-mode={transformMode}>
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
            if (file) void selectFile(file, "drag_drop");
          }}
        >
          <h2 id="transform-upload-title" data-upload-heading className="text-xl font-bold tracking-[-0.03em] text-[var(--sit-ink)] sm:text-2xl"><FormatText>{isLoading ? tx("Opening image…") : uploadHeading}</FormatText></h2>
          <p className="mt-3 text-base leading-7 text-[var(--sit-muted)]"><FormatText>{tx("Drop an image here, or choose one from your device.")}</FormatText></p>
          <input ref={fileInputRef} type="file" aria-label={tx("Choose an image")} accept="image/*" className="sr-only" onChange={handleFileChange} />
          <button type="button" onClick={() => fileInputRef.current?.click()} disabled={isLoading} className="mt-8 inline-flex items-center gap-2 rounded-lg bg-[var(--sit-accent)] px-6 py-3.5 text-base font-bold text-white transition-colors hover:bg-[var(--sit-accent-hover)] disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8] focus-visible:ring-offset-2"><FormatText>{isLoading ? tx("Opening…") : tx("Select image")}</FormatText></button>
          <p className="mt-6 text-sm leading-6 text-[var(--sit-muted)]"><FormatText>{tx("JPG, PNG, WebP")}</FormatText></p>
          <details className="mt-2 text-xs leading-5 text-[var(--sit-muted)]"><summary className="min-h-11 cursor-pointer py-3">{tx("Other formats & privacy")}</summary><p>{tx("Also opens SVG, BMP, AVIF and static GIF when supported. SVG becomes a flat image; animated GIFs use the first frame. Images stay on your device.")}</p></details>
          {error && <p role="alert" className="mt-4 text-sm font-medium text-[#a33b33]"><FormatText>{tx(error)}</FormatText></p>}
        </div>
      </section>
    );
  }

  if (stage === "result" && result) {
    return (
      <section className="fixed inset-0 z-[70] flex h-[100dvh] flex-col overflow-y-auto bg-[var(--sit-surface)] lg:static lg:h-auto lg:min-h-[520px]" data-tool-active="true" aria-labelledby="transform-result-title" data-transform-mode={transformMode}>
        <header className="flex items-center justify-between border-b border-[var(--sit-line)] bg-white px-4 py-4 sm:px-6">
          <div><h2 id="transform-result-title" className="mt-0.5 text-sm font-semibold text-[var(--sit-ink)]">{tx("Image ready")}</h2></div>
          <button type="button" onClick={startOver} className="border border-[var(--sit-line)] px-3 py-2 text-xs font-medium text-[var(--sit-muted)] hover:bg-[#f0f1ed] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8]">{tx("Choose another image")}</button>
        </header>
        <div className="flex flex-1 flex-col items-center justify-center gap-3 px-4 py-3 lg:gap-5 lg:py-8 lg:px-8">
          <img src={result.url} alt={isFlipMode ? tx("Flipped image preview") : tx("Rotated image preview")} width={result.width} height={result.height} decoding="async" data-clarity-mask="true" className="max-h-[min(32dvh,260px)] lg:max-h-[min(52dvh,520px)] max-w-full object-contain shadow-[0_18px_42px_rgba(28,31,27,0.18)]" />
          <div className="text-center text-xs tabular-nums text-[var(--sit-muted)]"><p className="text-base font-semibold text-[var(--sit-ink)]">{result.width} × {result.height}px</p><p className="mt-1">{result.format.toUpperCase()} <span aria-hidden="true" className="px-1 text-[#a5a8a1]">•</span> {formatBytes(result.blob.size)}</p></div>
          <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2">
            <a href={result.url} download={result.filename} data-clarity-mask="true" onClick={() => toolContext && captureAnalyticsEvent("download_clicked", { ...toolContext, task_attempt_id: result.taskAttemptId, export_id: result.exportId, attempt_number: attemptNumberRef.current, output_format: result.format, result: "success" })} className="inline-flex items-center justify-center bg-[var(--sit-accent)] px-5 py-3 text-sm font-semibold text-white hover:bg-[var(--sit-accent-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8]">{tx("Download image")}</a>
            <button type="button" onClick={editAgain} className="text-sm font-medium text-[#4d514c] underline decoration-[#b9bcb5] underline-offset-4 hover:text-[var(--sit-ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8]">{tx("Edit again")}</button>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="fixed inset-0 z-[70] flex h-[100dvh] flex-col overflow-y-auto bg-[var(--sit-surface)] lg:static lg:h-auto" data-tool-active="true" aria-labelledby="transform-editor-title" data-transform-mode={transformMode}>
      <div className="flex min-h-0 flex-1 flex-col gap-0 lg:grid lg:grid-cols-[minmax(0,1.35fr)_minmax(280px,0.65fr)]">
        <div className="flex min-h-[120px] flex-1 lg:min-h-[420px] items-center justify-center border-b border-[var(--sit-line)] bg-[#e9eae5] p-3 lg:p-8 lg:border-b-0 lg:border-r">
          <GesturePreview className="flex h-[min(32dvh,260px)] lg:h-auto lg:max-h-[min(62dvh,620px)] lg:min-h-52 w-full items-center justify-center overflow-hidden bg-[#d7d9d3] p-4">
            {source && (
              <canvas
                ref={previewCanvasRef}
                data-transform-preview
                data-clarity-mask="true"
                width={transformedDimensions?.width}
                height={transformedDimensions?.height}
                role="img"
                aria-label={isFlipMode ? tx("Flipped image preview") : tx("Rotated image preview")}
                className="max-h-[min(28dvh,230px)] lg:max-h-[min(56dvh,560px)] max-w-full object-contain shadow-[0_18px_42px_rgba(28,31,27,0.16)]"
              >
                {isFlipMode ? tx("Flipped image preview") : tx("Rotated image preview")}
              </canvas>
            )}
          </GesturePreview>
        </div>
        <div className="bg-white p-3 lg:p-7">
          <h2 id="transform-editor-title" className="hidden lg:block text-xl font-semibold tracking-[-0.03em] text-[var(--sit-ink)]">{isFlipMode ? tx("Flip image") : tx("Rotate image")}</h2>
          <p className="hidden lg:block mt-2 text-sm leading-6 text-[var(--sit-muted)]">{isFlipMode ? tx("Mirror the image horizontally or vertically before downloading.") : tx("Correct the image orientation before downloading.")}</p>
          {source && <p data-clarity-mask="true" className="hidden lg:block mt-4 truncate text-xs text-[var(--sit-muted)]" title={source.file.name}>{source.file.name} <span aria-hidden="true" className="px-1 text-[#a5a8a1]">•</span> {source.width} × {source.height}px{transformedDimensions && (transformedDimensions.width !== source.width || transformedDimensions.height !== source.height) && <><span aria-hidden="true" className="px-1 text-[#a5a8a1]">→</span>{transformedDimensions.width} × {transformedDimensions.height}px</>}</p>}
          {isFlipMode ? (
            <div className="mt-2 lg:mt-6 grid grid-cols-2 gap-2">
              <button type="button" data-transform-action="flip-horizontal" onClick={() => setFlipX((value) => !value)} aria-pressed={flipX} className="border border-[var(--sit-line)] px-2 py-2.5 text-xs font-medium text-[var(--sit-ink)] aria-pressed:border-[var(--sit-accent)] aria-pressed:bg-[#f0f1ed] hover:bg-[#f0f1ed] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8]">↔ {tx("Flip horizontal")}</button>
              <button type="button" data-transform-action="flip-vertical" onClick={() => setFlipY((value) => !value)} aria-pressed={flipY} className="border border-[var(--sit-line)] px-2 py-2.5 text-xs font-medium text-[var(--sit-ink)] aria-pressed:border-[var(--sit-accent)] aria-pressed:bg-[#f0f1ed] hover:bg-[#f0f1ed] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8]">↕ {tx("Flip vertical")}</button>
            </div>
          ) : (
            <div className="mt-2 lg:mt-6 grid grid-cols-3 gap-2">
              <button type="button" data-transform-action="rotate-left" onClick={() => setRotation((value) => (value + 270) % 360)} className="border border-[var(--sit-line)] px-2 py-2.5 text-xs font-medium text-[var(--sit-ink)] hover:bg-[#f0f1ed] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8]" aria-label={tx("Rotate left 90 degrees")}>↶ {tx("Rotate left")}</button>
              <button type="button" data-transform-action="rotate-right" onClick={() => setRotation((value) => (value + 90) % 360)} className="border border-[var(--sit-line)] px-2 py-2.5 text-xs font-medium text-[var(--sit-ink)] hover:bg-[#f0f1ed] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8]" aria-label={tx("Rotate right 90 degrees")}>↷ {tx("Rotate right")}</button>
              <button type="button" data-transform-action="rotate-180" onClick={() => setRotation((value) => (value + 180) % 360)} className="border border-[var(--sit-line)] px-2 py-2.5 text-xs font-medium text-[var(--sit-ink)] hover:bg-[#f0f1ed] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8]" aria-label={tx("Rotate 180 degrees")}>180°</button>
            </div>
          )}
          <div className="mt-3 flex items-center justify-between gap-3">
            <p className="text-xs text-[var(--sit-muted)]" aria-live="polite" data-transform-status>{statusText}</p>
            <button type="button" onClick={resetTransforms} className="text-xs font-medium text-[var(--sit-muted)] underline decoration-[#b9bcb5] underline-offset-4 hover:text-[var(--sit-ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8]">{tx("Reset")}</button>
          </div>
          <details className="mt-2 text-xs text-[var(--sit-muted)]"><summary className="min-h-9 cursor-pointer py-2">{tx("More options")}</summary><div className="space-y-2 pb-2">
            <label htmlFor="transform-format" className="block text-sm font-medium text-[var(--sit-ink)]">{tx("Download format")}</label>
            <select id="transform-format" disabled value={format} onChange={(event) => setFormat(event.target.value as OutputFormat)} className="mt-2 w-full border border-[var(--sit-line)] bg-white px-3 py-2.5 text-base text-[var(--sit-ink)] focus:border-[#4264d8] focus:outline-none focus:ring-1 focus:ring-[#4264d8]">
              <option value="png">{tx("PNG (lossless)")}</option>
              <option value="jpeg">{tx("JPG (smaller photos)")}</option>
              <option value="webp">WebP</option>
            </select>
            {format !== "png" && <label className="mt-5 block text-sm font-medium text-[var(--sit-ink)]" htmlFor="transform-quality">{tx("Quality")} <span className="float-right font-mono text-xs font-normal text-[var(--sit-muted)]">{quality}%</span><input id="transform-quality" type="range" min="50" max="100" step="1" value={quality} onChange={(event) => setQuality(Number(event.target.value))} className="mt-3 w-full accent-[#4264d8]" /></label>}
          </div>
          </details>
          {error && <p role="alert" className="mt-5 text-xs font-medium text-[#a33b33]">{error}</p>}
          <button type="button" onClick={() => void exportImage()} disabled={!source || isExporting || !transformSelected} className="mt-3 lg:mt-7 inline-flex w-full items-center justify-center gap-2 bg-[var(--sit-accent)] px-5 py-3 text-sm font-semibold text-white hover:bg-[var(--sit-accent-hover)] disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8]">{isExporting ? tx("Preparing download…") : isFlipMode ? tx("Flip image") : tx("Rotate image")}</button>
          <button type="button" onClick={startOver} className="mt-3 w-full py-2 text-sm font-medium text-[var(--sit-muted)] underline decoration-[#b9bcb5] underline-offset-4 hover:text-[var(--sit-ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8]">{tx("Choose another image")}</button>

        </div>
      </div>
    </section>
  );
}
