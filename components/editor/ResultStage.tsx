"use client";

import { useEffect, useState } from "react";
import type { ExportResult } from "@/lib/export";
import type { CompressionResult } from "@/lib/compress";
import type { ResizeResult } from "@/lib/resize";

interface ResultStageProps {
  result: ExportResult | CompressionResult | ResizeResult;
  onDownload: () => void;
  onEditAgain: () => void;
  onStartOver: () => void;
  relatedHref?: string;
  relatedLabel?: string;
}

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(bytes < 10 * 1024 ? 1 : 0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(bytes < 10 * 1024 * 1024 ? 1 : 0)} MB`;
}

export function ResultStage({
  result,
  onDownload,
  onEditAgain,
  onStartOver,
  relatedHref,
  relatedLabel,
}: ResultStageProps) {
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const compression = "compression" in result ? result.compression : null;
  const resize = "resize" in result ? result.resize : null;

  useEffect(() => {
    const url = URL.createObjectURL(result.blob);
    setPreviewUrl(url);
    return () => {
      URL.revokeObjectURL(url);
      setPreviewUrl(null);
    };
  }, [result]);

  const handleDownload = () => {
    onDownload();
  };

  return (
    <section className="flex min-h-0 flex-1 flex-col bg-[#f5f5f2]" aria-labelledby="result-title">
      <header className="flex h-16 shrink-0 items-center justify-between border-b border-[#d9dad4] bg-white px-4 sm:px-6">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-[#555a54]">Ready to download</p>
          <h1 id="result-title" className="mt-0.5 text-sm font-semibold text-[#252925]">Your image is ready</h1>
        </div>
        <button
          type="button"
          onClick={onStartOver}
          className="border border-[#d4d5cf] px-3 py-2 text-xs font-medium text-[#626760] transition-colors hover:bg-[#f0f1ed] hover:text-[#252925] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8] focus-visible:ring-offset-2"
        >
          Start over
        </button>
      </header>

      <div className="flex min-h-0 flex-1 flex-col items-center gap-3 overflow-auto px-4 py-3 md:gap-6 md:py-8 md:px-8">
        <div className="flex min-h-[120px] w-full max-w-[min(82vw,980px)] flex-1 items-center justify-center overflow-hidden" data-clarity-mask="true">
          {previewUrl ? (
            <img
              src={previewUrl}
              alt="Processed image preview"
              className="max-h-full max-w-full object-contain shadow-[0_18px_42px_rgba(28,31,27,0.18)]"
            />
          ) : (
            <div className="h-48 w-72 animate-pulse bg-[#dedfd9]" aria-label="Preparing preview" />
          )}
        </div>

        <div className="flex w-full max-w-[420px] shrink-0 flex-col gap-3">
          {compression ? (
            <div className="space-y-2 text-center text-xs text-[#555a54]">
              <p className="text-base font-semibold tabular-nums text-[#252925]">
                {formatBytes(compression.originalBytes)} <span className="px-1 text-[#a5a8a1]">→</span> {formatBytes(compression.outputBytes)}
              </p>
              <p className="tabular-nums">{compression.outputBytes.toLocaleString("en-US")} bytes · Limit: {compression.targetBytes.toLocaleString("en-US")} bytes · {result.format.toUpperCase()}</p>
              <p className="tabular-nums">
                {compression.originalWidth} × {compression.originalHeight}px
                {compression.resized && <> <span className="px-1 text-[#a5a8a1]">→</span> {compression.outputWidth} × {compression.outputHeight}px</>}
              </p>
              <p className="text-[#626760]">
                {compression.alreadyUnderTarget
                  ? `This image was already below ${formatBytes(compression.targetBytes)}, so it wasn't recompressed.`
                  : compression.resized
                    ? "Dimensions reduced to meet the target."
                    : "Original dimensions preserved."}
              </p>
            </div>
          ) : resize ? (
            <div className="space-y-2 text-center text-xs text-[#555a54]">
              <p className="text-base font-semibold tabular-nums text-[#252925]">
                {resize.originalWidth} × {resize.originalHeight}px
                <span className="px-1 text-[#a5a8a1]">→</span>
                {resize.outputWidth} × {resize.outputHeight}px
              </p>
              <p className="tabular-nums">{result.format.toUpperCase()} <span aria-hidden="true" className="px-1 text-[#a5a8a1]">•</span> Exact output dimensions</p>
            </div>
          ) : (
            <div className="flex items-center justify-center gap-3 text-xs tabular-nums text-[#555a54]">
              <span>{result.width} × {result.height}px</span>
              <span aria-hidden="true" className="h-1 w-1 rounded-full bg-[#a5a8a1]" />
              <span>{result.format.toUpperCase()}</span>
            </div>
          )}
        </div>
      </div>
      <div className="mx-auto flex w-full max-w-[452px] shrink-0 flex-col gap-3 px-4 pb-3">
          <button
            type="button"
            onClick={handleDownload}
            className="inline-flex items-center justify-center gap-2 bg-[#1e211e] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#343832] active:translate-y-px focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8] focus-visible:ring-offset-2"
          >
            <svg aria-hidden="true" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 3v12m0 0 4.5-4.5M12 15 7.5 10.5M5 20.5h14" />
            </svg>
            Download image
          </button>
          <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-sm">
            {relatedHref && relatedLabel && (
              <a
                href={relatedHref}
                className="basis-full text-center font-medium text-[#3154c8] underline decoration-[#b9bcb5] underline-offset-4 transition-colors hover:text-[#1e3b9b] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8]"
              >
                {relatedLabel}
              </a>
            )}
            <a
              href="/"
              className="font-medium text-[#4d514c] underline decoration-[#b9bcb5] underline-offset-4 transition-colors hover:text-[#1e211e] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8]"
            >
              Back to home
            </a>
            <button
              type="button"
              onClick={onEditAgain}
              className="font-medium text-[#4d514c] underline decoration-[#b9bcb5] underline-offset-4 transition-colors hover:text-[#1e211e] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8]"
            >
              Edit again
            </button>
            <button
              type="button"
              onClick={onStartOver}
              className="font-medium text-[#4d514c] underline decoration-[#b9bcb5] underline-offset-4 transition-colors hover:text-[#1e211e] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8]"
            >
              Use another image
            </button>
          </div>
      </div>
    </section>
  );
}
