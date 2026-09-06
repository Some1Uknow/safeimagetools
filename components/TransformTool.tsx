"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ToolDefinition } from "@/lib/tools";
import { captureAnalyticsEvent, getToolAnalyticsContext } from "@/lib/analytics";
import { FormatText } from "./FormatText";

interface TransformToolProps {
  task?: ToolDefinition;
  embedded?: boolean;
}

type OutputFormat = "png" | "jpeg" | "webp";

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

function getDefaultFormat(file: File): OutputFormat {
  if (file.type === "image/png" || /\.png$/i.test(file.name)) return "png";
  if (file.type === "image/webp" || /\.webp$/i.test(file.name)) return "webp";
  return "jpeg";
}

function getBaseName(filename: string) {
  const base = filename.replace(/\.[^.]+$/, "").trim();
  return base || "image";
}

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(bytes < 10 * 1024 ? 1 : 0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(bytes < 10 * 1024 * 1024 ? 1 : 0)} MB`;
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

function extensionFor(format: OutputFormat) {
  return format === "jpeg" ? "jpg" : format;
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

export function TransformTool({ task }: TransformToolProps) {
  const toolContext = useMemo(() => getToolAnalyticsContext(task), [task]);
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
      setFormat(getDefaultFormat(file));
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
    if (!source) return;
    setError(null);
    setIsExporting(true);
    if (toolContext) captureAnalyticsEvent("export_started", { ...toolContext, output_format: format });
    try {
      const image = await loadImage(source.url);
      const quarterTurn = rotation % 180 !== 0;
      const width = quarterTurn ? source.height : source.width;
      const height = quarterTurn ? source.width : source.height;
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
      context.rotate((rotation * Math.PI) / 180);
      context.scale(flipX ? -1 : 1, flipY ? -1 : 1);
      context.drawImage(image, -source.width / 2, -source.height / 2, source.width, source.height);

      const blob = await canvasToBlob(canvas, format, quality);
      const filename = `${getBaseName(source.file.name)}-rotated.${extensionFor(format)}`;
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
  }, [flipX, flipY, format, quality, rotation, source, toolContext]);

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

  const uploadHeading = task?.uploadHeading ?? "Choose an image to rotate";
  const previewTransform = `rotate(${rotation}deg) scaleX(${flipX ? -1 : 1}) scaleY(${flipY ? -1 : 1})`;

  if (stage === "upload") {
    return (
      <section className="flex min-h-[500px] items-center justify-center bg-[#f5f5f2] p-6 sm:p-10" aria-labelledby="transform-upload-title">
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
          <h2 id="transform-upload-title" data-upload-heading className="text-xl font-bold tracking-[-0.03em] text-[#252925] sm:text-2xl"><FormatText>{isLoading ? "Opening image…" : uploadHeading}</FormatText></h2>
          <p className="mt-3 text-base leading-7 text-[#555a54]"><FormatText>Drop an image here, or choose one from your device.</FormatText></p>
          <input ref={fileInputRef} type="file" accept="image/*" className="sr-only" onChange={handleFileChange} />
          <button type="button" onClick={() => fileInputRef.current?.click()} disabled={isLoading} className="mt-8 inline-flex items-center gap-2 rounded-lg bg-[#1e211e] px-6 py-3.5 text-base font-bold text-white transition-colors hover:bg-[#343832] disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8] focus-visible:ring-offset-2"><FormatText>{isLoading ? "Opening…" : "Select image"}</FormatText></button>
          <p className="mt-6 text-sm leading-6 text-[#555a54]"><FormatText>Supports JPG, PNG, WebP, GIF, SVG, BMP, and AVIF when your browser can read them. Runs in your browser; your image is not uploaded.</FormatText></p>
          {error && <p role="alert" className="mt-4 text-sm font-medium text-[#a33b33]"><FormatText>{error}</FormatText></p>}
        </div>
      </section>
    );
  }

  if (stage === "result" && result) {
    return (
      <section className="flex min-h-[520px] flex-col bg-[#f5f5f2]" aria-labelledby="transform-result-title">
        <header className="flex items-center justify-between border-b border-[#d9dad4] bg-white px-4 py-4 sm:px-6">
          <div><p className="text-[11px] font-medium uppercase tracking-[0.12em] text-[#555a54]">Ready to download</p><h2 id="transform-result-title" className="mt-0.5 text-sm font-semibold text-[#252925]">Your image is ready</h2></div>
          <button type="button" onClick={startOver} className="border border-[#d4d5cf] px-3 py-2 text-xs font-medium text-[#626760] hover:bg-[#f0f1ed] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8]">Start over</button>
        </header>
        <div className="flex flex-1 flex-col items-center justify-center gap-5 px-4 py-8 sm:px-8">
          <img src={result.url} alt="Rotated image preview" width={result.width} height={result.height} decoding="async" className="max-h-[min(52dvh,520px)] max-w-full object-contain shadow-[0_18px_42px_rgba(28,31,27,0.18)]" />
          <div className="text-center text-xs tabular-nums text-[#555a54]"><p className="text-base font-semibold text-[#252925]">{result.width} × {result.height}px</p><p className="mt-1">{result.format.toUpperCase()} <span aria-hidden="true" className="px-1 text-[#a5a8a1]">•</span> {formatBytes(result.blob.size)}</p></div>
          <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2">
            <a href={result.url} download={result.filename} onClick={() => toolContext && captureAnalyticsEvent("download_clicked", { ...toolContext, output_format: result.format, result: "success" })} className="inline-flex items-center justify-center bg-[#1e211e] px-5 py-3 text-sm font-semibold text-white hover:bg-[#343832] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8]">Download image</a>
            <button type="button" onClick={editAgain} className="text-sm font-medium text-[#4d514c] underline decoration-[#b9bcb5] underline-offset-4 hover:text-[#1e211e] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8]">Edit again</button>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="bg-[#f5f5f2]" aria-labelledby="transform-editor-title">
      <div className="grid gap-0 lg:grid-cols-[minmax(0,1.35fr)_minmax(280px,0.65fr)]">
        <div className="flex min-h-[420px] items-center justify-center border-b border-[#d9dad4] bg-[#e9eae5] p-5 sm:p-8 lg:border-b-0 lg:border-r">
          <div className="flex max-h-[min(62dvh,620px)] min-h-52 w-full items-center justify-center overflow-hidden bg-[#d7d9d3] p-4">
            {source && <img src={source.url} alt="Image preview" width={source.width} height={source.height} decoding="async" style={{ transform: previewTransform }} className="max-h-[min(56dvh,560px)] max-w-full object-contain shadow-[0_18px_42px_rgba(28,31,27,0.16)] transition-transform duration-200" />}
          </div>
        </div>
        <div className="bg-white p-5 sm:p-7">
          <h2 id="transform-editor-title" className="text-xl font-semibold tracking-[-0.03em] text-[#1e211e]">Rotate and flip</h2>
          <p className="mt-2 text-sm leading-6 text-[#626760]">Correct orientation or mirror the image before downloading.</p>
          {source && <p className="mt-4 truncate text-xs text-[#555a54]" title={source.file.name}>{source.file.name} <span aria-hidden="true" className="px-1 text-[#a5a8a1]">•</span> {source.width} × {source.height}px</p>}
          <div className="mt-6 grid grid-cols-3 gap-2">
            <button type="button" onClick={() => setRotation((value) => (value + 270) % 360)} className="border border-[#d4d5cf] px-2 py-2.5 text-xs font-medium text-[#343934] hover:bg-[#f0f1ed] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8]" aria-label="Rotate left 90 degrees">↶ Rotate left</button>
            <button type="button" onClick={() => setRotation((value) => (value + 90) % 360)} className="border border-[#d4d5cf] px-2 py-2.5 text-xs font-medium text-[#343934] hover:bg-[#f0f1ed] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8]" aria-label="Rotate right 90 degrees">↷ Rotate right</button>
            <button type="button" onClick={() => setRotation((value) => (value + 180) % 360)} className="border border-[#d4d5cf] px-2 py-2.5 text-xs font-medium text-[#343934] hover:bg-[#f0f1ed] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8]">180°</button>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button type="button" onClick={() => setFlipX((value) => !value)} aria-pressed={flipX} className="border border-[#d4d5cf] px-2 py-2.5 text-xs font-medium text-[#343934] aria-pressed:border-[#1e211e] aria-pressed:bg-[#f0f1ed] hover:bg-[#f0f1ed] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8]">↔ Flip horizontal</button>
            <button type="button" onClick={() => setFlipY((value) => !value)} aria-pressed={flipY} className="border border-[#d4d5cf] px-2 py-2.5 text-xs font-medium text-[#343934] aria-pressed:border-[#1e211e] aria-pressed:bg-[#f0f1ed] hover:bg-[#f0f1ed] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8]">↕ Flip vertical</button>
          </div>
          <div className="mt-3 flex items-center justify-between gap-3">
            <p className="text-xs text-[#626760]" aria-live="polite">Rotation: {rotation}°</p>
            <button type="button" onClick={resetTransforms} className="text-xs font-medium text-[#555a54] underline decoration-[#b9bcb5] underline-offset-4 hover:text-[#1e211e] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8]">Reset</button>
          </div>
          <div className="mt-7 border-t border-[#e4e5df] pt-5">
            <label htmlFor="transform-format" className="block text-sm font-medium text-[#343934]">Download format</label>
            <select id="transform-format" value={format} onChange={(event) => setFormat(event.target.value as OutputFormat)} className="mt-2 w-full border border-[#d4d5cf] bg-white px-3 py-2.5 text-sm text-[#343934] focus:border-[#4264d8] focus:outline-none focus:ring-1 focus:ring-[#4264d8]">
              <option value="png">PNG (lossless)</option>
              <option value="jpeg">JPG (smaller photos)</option>
              <option value="webp">WebP</option>
            </select>
            {format !== "png" && <label className="mt-5 block text-sm font-medium text-[#343934]" htmlFor="transform-quality">Quality <span className="float-right font-mono text-xs font-normal text-[#626760]">{quality}%</span><input id="transform-quality" type="range" min="50" max="100" step="1" value={quality} onChange={(event) => setQuality(Number(event.target.value))} className="mt-3 w-full accent-[#4264d8]" /></label>}
          </div>
          {error && <p role="alert" className="mt-5 text-xs font-medium text-[#a33b33]">{error}</p>}
          <button type="button" onClick={() => void exportImage()} disabled={!source || isExporting} className="mt-7 inline-flex w-full items-center justify-center gap-2 bg-[#1e211e] px-5 py-3 text-sm font-semibold text-white hover:bg-[#343832] disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8]">{isExporting ? "Preparing download…" : "Export image"}</button>
          <button type="button" onClick={startOver} className="mt-3 w-full py-2 text-sm font-medium text-[#555a54] underline decoration-[#b9bcb5] underline-offset-4 hover:text-[#1e211e] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8]">Choose another image</button>
          <p className="mt-6 border-t border-[#e4e5df] pt-4 text-xs leading-5 text-[#777b74]" role="status">Nothing leaves your device. Transformations happen locally in this browser.</p>
        </div>
      </div>
    </section>
  );
}
