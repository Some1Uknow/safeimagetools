"use client";

import { useEffect, useState } from "react";
import type { ExportResult } from "@/lib/export";

interface ResultStageProps {
  result: ExportResult;
  onDownload: () => void;
  onEditAgain: () => void;
  onStartOver: () => void;
}

export function ResultStage({
  result,
  onDownload,
  onEditAgain,
  onStartOver,
}: ResultStageProps) {
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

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
          <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-[#7a7e77]">Ready to download</p>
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

      <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-6 overflow-auto px-4 py-8 sm:px-8">
        <div className="flex min-h-0 max-w-[min(82vw,980px)] flex-1 items-center justify-center">
          {previewUrl ? (
            <img
              src={previewUrl}
              alt="Processed image preview"
              className="max-h-[min(68dvh,720px)] max-w-full object-contain shadow-[0_18px_42px_rgba(28,31,27,0.18)]"
            />
          ) : (
            <div className="h-48 w-72 animate-pulse bg-[#dedfd9]" aria-label="Preparing preview" />
          )}
        </div>

        <div className="flex w-full max-w-[420px] flex-col gap-3">
          <div className="flex items-center justify-center gap-3 text-xs tabular-nums text-[#737770]">
            <span>{result.width} × {result.height}px</span>
            <span aria-hidden="true" className="h-1 w-1 rounded-full bg-[#a5a8a1]" />
            <span>{result.format.toUpperCase()}</span>
          </div>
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
          <div className="flex items-center justify-center gap-4 text-sm">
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
      </div>
    </section>
  );
}
