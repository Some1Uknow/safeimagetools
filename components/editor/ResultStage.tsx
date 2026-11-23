"use client";

import { editorText } from "@/lib/i18n/french-editor";

import { useEffect, useState } from "react";
import type { ExportResult } from "@/lib/export";
import type { CompressionResult } from "@/lib/compress";
import type { ResizeResult } from "@/lib/resize";

interface ResultStageProps {
  locale?: string;
  result: ExportResult | CompressionResult | ResizeResult;
  onDownload: () => void;
  onEditAgain: () => void;
  onStartOver: () => void;
  relatedHref?: string;
  relatedLabel?: string;
  onCompressResized?: () => void;
  startOverLabel?: string;
}

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(bytes < 10 * 1024 ? 1 : 0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(bytes < 10 * 1024 * 1024 ? 1 : 0)} MB`;
}

export function ResultStage({
  result,
  locale = "en",
  onDownload,
  onEditAgain,
  onStartOver,
  relatedHref,
  relatedLabel,
  onCompressResized,
  startOverLabel = "Choose another image",
}: ResultStageProps) {
  const tx = (text: string) => editorText(locale, text);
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
    <section className="flex min-h-0 flex-1 flex-col bg-[var(--sit-surface)]" aria-labelledby="result-title">
      <header className="flex h-16 shrink-0 items-center justify-between border-b border-[var(--sit-line)] bg-white px-4 sm:px-6">
        <div>

          <h1 id="result-title" className="mt-0.5 text-sm font-semibold text-[var(--sit-ink)]">{tx("Image ready")}</h1>
        </div>
        <button
          type="button"
          onClick={onStartOver}
          className="border border-[var(--sit-line)] px-3 py-2 text-xs font-medium text-[var(--sit-muted)] transition-colors hover:bg-[var(--sit-wash)] hover:text-[var(--sit-ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8] focus-visible:ring-offset-2"
        >
          {tx(startOverLabel)}
        </button>
      </header>

      <div className="flex min-h-0 flex-1 flex-col items-center gap-3 overflow-auto px-4 py-3 md:gap-6 md:py-8 md:px-8">
        <div className="flex min-h-[120px] w-full max-w-[min(82vw,980px)] flex-1 items-center justify-center overflow-hidden" data-clarity-mask="true">
          {previewUrl ? (
            <img
              src={previewUrl}
              alt={tx("Processed image preview")}
              className="max-h-full max-w-full object-contain shadow-[0_18px_42px_rgba(28,31,27,0.18)]"
            />
          ) : (
            <div className="h-48 w-72 animate-pulse bg-[#dedfd9]" aria-label={tx("Preparing preview")} />
          )}
        </div>

        <div className="flex w-full max-w-[420px] shrink-0 flex-col gap-3">
          {compression ? (
            <div className="space-y-2 text-center text-xs text-[var(--sit-muted)]">
              <p className="text-base font-semibold tabular-nums text-[var(--sit-ink)]">
                {formatBytes(compression.originalBytes)} <span className="px-1 text-[#a5a8a1]">→</span> {formatBytes(compression.outputBytes)}
              </p>
              <p className="tabular-nums">{tx(`${compression.outputBytes.toLocaleString("en-US")} bytes · Limit: ${compression.targetBytes.toLocaleString("en-US")} bytes · ${result.format.toUpperCase()}`)}</p>
              <p className="tabular-nums">
                {compression.originalWidth} × {compression.originalHeight}px
                {compression.resized && <> <span className="px-1 text-[#a5a8a1]">→</span> {compression.outputWidth} × {compression.outputHeight}px</>}
              </p>
              <p className="text-[var(--sit-muted)]">
                {compression.alreadyUnderTarget
                  ? `This image was already below ${formatBytes(compression.targetBytes)}, so it wasn't recompressed.`
                  : compression.resized
                    ? "Dimensions reduced to meet the target."
                    : "Original dimensions preserved."}
              </p>
            </div>
          ) : resize ? (
            <div className="space-y-2 text-center text-xs text-[var(--sit-muted)]">
              <p className="text-base font-semibold tabular-nums text-[var(--sit-ink)]">
                {resize.originalWidth} × {resize.originalHeight}px
                <span className="px-1 text-[#a5a8a1]">→</span>
                {resize.outputWidth} × {resize.outputHeight}px
              </p>
              <p className="tabular-nums">{result.format.toUpperCase()} <span aria-hidden="true" className="px-1 text-[#a5a8a1]">•</span> {tx("Exact output dimensions")}</p>
            </div>
          ) : (
            <div className="flex items-center justify-center gap-3 text-xs tabular-nums text-[var(--sit-muted)]">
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
            className="inline-flex items-center justify-center gap-2 bg-[var(--sit-accent)] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[var(--sit-accent-hover)] active:translate-y-px focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8] focus-visible:ring-offset-2"
          >
            <svg aria-hidden="true" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 3v12m0 0 4.5-4.5M12 15 7.5 10.5M5 20.5h14" />
            </svg>
            {tx("Download image")}
          </button>
          <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-sm">
            {onCompressResized && <button type="button" data-compress-resized onClick={onCompressResized} className="min-h-11 font-medium text-[var(--sit-muted)] underline underline-offset-4 focus-visible:ring-2 focus-visible:ring-[#4264d8]">{tx("Make the file smaller")}</button>}
            {relatedHref && relatedLabel && (
              <a
                href={relatedHref}
                className="basis-full text-center font-medium text-[var(--sit-link)] underline decoration-[#b9bcb5] underline-offset-4 transition-colors hover:text-[#1e3b9b] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8]"
              >
                {tx(relatedLabel ?? "")}
              </a>
            )}
            <button
              type="button"
              onClick={onEditAgain}
              className="font-medium text-[var(--sit-muted)] underline decoration-[#b9bcb5] underline-offset-4 transition-colors hover:text-[var(--sit-ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8]"
            >
              {tx("Edit again")}
            </button>

          </div>
      </div>
    </section>
  );
}
