"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ToolDefinition } from "@/lib/tools";
import { captureAnalyticsEvent, getToolAnalyticsContext } from "@/lib/analytics";
import { FormatText } from "./FormatText";

interface FormatConverterProps {
  task?: ToolDefinition;
  embedded?: boolean;
}

interface SourceImage {
  file: File;
  url: string;
  width: number;
  height: number;
}

interface ConversionResult {
  blob: Blob;
  url: string;
  filename: string;
  width: number;
  height: number;
}

function isPng(file: File) {
  return file.type === "image/png" || /\.png$/i.test(file.name);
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
    image.onerror = () => reject(new Error("The PNG could not be decoded."));
    image.src = url;
  });
}

function canvasToJpeg(canvas: HTMLCanvasElement, quality: number) {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob && blob.size > 0 && blob.type.toLowerCase() === "image/jpeg") resolve(blob);
        else reject(new Error("The browser could not create a JPG."));
      },
      "image/jpeg",
      quality,
    );
  });
}

export function FormatConverter({ task }: FormatConverterProps) {
  const toolContext = useMemo(() => getToolAnalyticsContext(task), [task]);
  const [source, setSource] = useState<SourceImage | null>(null);
  const [result, setResult] = useState<ConversionResult | null>(null);
  const [stage, setStage] = useState<"upload" | "settings" | "result">("upload");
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
    if (!isPng(file)) {
      setStage("upload");
      setError("Choose a PNG file. This page converts PNG images to JPG.");
      return;
    }

    const url = URL.createObjectURL(file);
    setIsLoading(true);
    if (toolContext) captureAnalyticsEvent("upload_started", toolContext);
    try {
      const image = await loadImage(url);
      const width = image.naturalWidth || image.width;
      const height = image.naturalHeight || image.height;
      if (!width || !height) throw new Error("The PNG has no usable dimensions.");
      setSource({ file, url, width, height });
      setStage("settings");
      if (toolContext) captureAnalyticsEvent("image_loaded", toolContext);
    } catch {
      URL.revokeObjectURL(url);
      setStage("upload");
      setError("This PNG could not be read by your browser. Try another file.");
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

  const convert = useCallback(async () => {
    if (!source) return;
    setError(null);
    setIsConverting(true);
    if (toolContext) captureAnalyticsEvent("export_started", { ...toolContext, output_format: "jpeg" });
    try {
      const image = await loadImage(source.url);
      const canvas = document.createElement("canvas");
      canvas.width = source.width;
      canvas.height = source.height;
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Canvas is unavailable.");

      context.fillStyle = background;
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);

      const blob = await canvasToJpeg(canvas, quality / 100);
      const filename = `${getBaseName(source.file.name)}-converted.jpg`;
      setResult({
        blob,
        url: URL.createObjectURL(blob),
        filename,
        width: source.width,
        height: source.height,
      });
      setStage("result");
      if (toolContext) {
        captureAnalyticsEvent("export_completed", { ...toolContext, output_format: "jpeg", result: "success" });
        captureAnalyticsEvent("result_viewed", { ...toolContext, output_format: "jpeg" });
      }
    } catch {
      setError("The JPG could not be created. Try a smaller PNG or another browser-readable file.");
      if (toolContext) captureAnalyticsEvent("export_failed", { ...toolContext, output_format: "jpeg", result: "failure", failure_category: "canvas_error" });
    } finally {
      setIsConverting(false);
    }
  }, [background, quality, source, toolContext]);

  const startOver = useCallback(() => {
    setSource(null);
    setResult(null);
    setStage("upload");
    setError(null);
    setQuality(90);
    setBackground("#ffffff");
  }, []);

  const editAgain = useCallback(() => {
    setResult(null);
    setStage("settings");
    setError(null);
  }, []);

  const uploadHeading = task?.uploadHeading ?? "Choose a PNG to convert";

  if (stage === "upload") {
    return (
      <section className="flex min-h-[500px] items-center justify-center bg-[#f5f5f2] p-6 sm:p-10" aria-labelledby="png-upload-title">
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
          <h2 id="png-upload-title" data-upload-heading className="text-xl font-bold tracking-[-0.03em] text-[#252925] sm:text-2xl">
            <FormatText>{isLoading ? "Opening PNG…" : uploadHeading}</FormatText>
          </h2>
          <p className="mt-3 text-base leading-7 text-[#555a54]"><FormatText>Drop a PNG here, or choose one from your device.</FormatText></p>
          <input ref={fileInputRef} type="file" accept="image/png,.png" className="sr-only" onChange={handleFileChange} />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={isLoading}
            className="mt-8 inline-flex items-center gap-2 rounded-lg bg-[#1e211e] px-6 py-3.5 text-base font-bold text-white transition-colors hover:bg-[#343832] disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8] focus-visible:ring-offset-2"
          >
            <FormatText>{isLoading ? "Opening…" : "Select PNG"}</FormatText>
          </button>
          <p className="mt-6 text-sm leading-6 text-[#555a54]">Runs in your browser. Your image is not uploaded to a server.</p>
          {error && <p role="alert" className="mt-4 text-sm font-medium text-[#a33b33]"><FormatText>{error}</FormatText></p>}
        </div>
      </section>
    );
  }

  if (stage === "result" && result) {
    return (
      <section className="flex min-h-[520px] flex-col bg-[#f5f5f2]" aria-labelledby="png-result-title">
        <header className="flex items-center justify-between border-b border-[#d9dad4] bg-white px-4 py-4 sm:px-6">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-[#555a54]">Ready to download</p>
            <h2 id="png-result-title" className="mt-0.5 text-sm font-semibold text-[#252925]">Your JPG is ready</h2>
          </div>
          <button type="button" onClick={startOver} className="border border-[#d4d5cf] px-3 py-2 text-xs font-medium text-[#626760] hover:bg-[#f0f1ed] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8]">Start over</button>
        </header>
        <div className="flex flex-1 flex-col items-center justify-center gap-5 px-4 py-8 sm:px-8">
          <img src={result.url} alt="Converted JPG preview" width={result.width} height={result.height} decoding="async" className="max-h-[min(52dvh,520px)] max-w-full object-contain shadow-[0_18px_42px_rgba(28,31,27,0.18)]" />
          <div className="text-center text-xs tabular-nums text-[#555a54]">
            <p className="text-base font-semibold text-[#252925]">{result.width} × {result.height}px</p>
            <p className="mt-1">JPG <span aria-hidden="true" className="px-1 text-[#a5a8a1]">•</span> {formatBytes(result.blob.size)}</p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2">
            <a href={result.url} download={result.filename} onClick={() => toolContext && captureAnalyticsEvent("download_clicked", { ...toolContext, output_format: "jpeg", result: "success" })} className="inline-flex items-center justify-center bg-[#1e211e] px-5 py-3 text-sm font-semibold text-white hover:bg-[#343832] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8]">Download JPG</a>
            <button type="button" onClick={editAgain} className="text-sm font-medium text-[#4d514c] underline decoration-[#b9bcb5] underline-offset-4 hover:text-[#1e211e] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8]">Change settings</button>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="bg-[#f5f5f2]" aria-labelledby="png-settings-title">
      <div className="grid gap-0 lg:grid-cols-[minmax(0,1.35fr)_minmax(280px,0.65fr)]">
        <div className="flex min-h-[420px] items-center justify-center border-b border-[#d9dad4] bg-[#e9eae5] p-5 sm:p-8 lg:border-b-0 lg:border-r">
          <div className="flex max-h-[min(62dvh,620px)] min-h-52 w-full items-center justify-center overflow-hidden bg-[#d7d9d3] p-4" style={{ backgroundImage: "linear-gradient(45deg, #c9cbc5 25%, transparent 25%), linear-gradient(-45deg, #c9cbc5 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #c9cbc5 75%), linear-gradient(-45deg, transparent 75%, #c9cbc5 75%)", backgroundSize: "24px 24px", backgroundPosition: "0 0, 0 12px, 12px -12px, -12px 0" }}>
            {source && <img src={source.url} alt="PNG preview" width={source.width} height={source.height} decoding="async" className="max-h-[min(56dvh,560px)] max-w-full object-contain shadow-[0_18px_42px_rgba(28,31,27,0.16)]" />}
          </div>
        </div>
        <div className="bg-white p-5 sm:p-7">
          <h2 id="png-settings-title" className="text-xl font-semibold tracking-[-0.03em] text-[#1e211e]">PNG to JPG settings</h2>
          <p className="mt-2 text-sm leading-6 text-[#626760]">Choose what should replace transparent pixels and how much JPG compression to use.</p>
          {source && <p className="mt-4 truncate text-xs text-[#555a54]" title={source.file.name}>{source.file.name} <span aria-hidden="true" className="px-1 text-[#a5a8a1]">•</span> {source.width} × {source.height}px</p>}
          <div className="mt-7 space-y-6">
            <label className="block text-sm font-medium text-[#343934]" htmlFor="png-background">Transparent pixel background
              <span className="mt-2 flex items-center gap-3"><input id="png-background" type="color" value={background} onChange={(event) => setBackground(event.target.value)} className="h-10 w-14 cursor-pointer rounded border border-[#d4d5cf] bg-white p-1" /><span className="font-mono text-xs text-[#626760]">{background.toUpperCase()}</span></span>
            </label>
            <label className="block text-sm font-medium text-[#343934]" htmlFor="jpg-quality">JPG quality <span className="float-right font-mono text-xs font-normal text-[#626760]">{quality}%</span>
              <input id="jpg-quality" type="range" min="50" max="100" step="1" value={quality} onChange={(event) => setQuality(Number(event.target.value))} className="mt-3 w-full accent-[#4264d8]" />
              <span className="mt-1 flex justify-between text-xs font-normal text-[#777b74]"><span>Smaller file</span><span>More detail</span></span>
            </label>
          </div>
          {error && <p role="alert" className="mt-5 text-xs font-medium text-[#a33b33]">{error}</p>}
          <button type="button" onClick={() => void convert()} disabled={!source || isConverting} className="mt-8 inline-flex w-full items-center justify-center gap-2 bg-[#1e211e] px-5 py-3 text-sm font-semibold text-white hover:bg-[#343832] disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8]">{isConverting ? "Converting…" : "Convert to JPG"}</button>
          <button type="button" onClick={startOver} className="mt-3 w-full py-2 text-sm font-medium text-[#555a54] underline decoration-[#b9bcb5] underline-offset-4 hover:text-[#1e211e] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8]">Choose another PNG</button>
          <p className="mt-6 border-t border-[#e4e5df] pt-4 text-xs leading-5 text-[#777b74]" role="status">Nothing leaves your device. Conversion happens locally in this browser.</p>
        </div>
      </div>
    </section>
  );
}
