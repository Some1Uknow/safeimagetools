"use client";

import React, { useCallback, useState } from "react";
import { FormatText } from "../FormatText";

interface UploadZoneProps {
  onFileSelect: (file: File, uploadMethod: "drag_drop") => void;
  onOpenFile: () => void;
  isLoading: boolean;
  taskTitle?: string;
  taskDescription?: string;
  errorMessage?: string | null;
}

export function UploadZone({
  onFileSelect,
  onOpenFile,
  isLoading,
  taskTitle,
  errorMessage,
}: UploadZoneProps) {
  const [isDragging, setIsDragging] = useState(false);

  const handleDragOver = useCallback((event: React.DragEvent) => {
    event.preventDefault();
    event.stopPropagation();
    setIsDragging(true);
  }, []);

  const handleDragLeave = useCallback((event: React.DragEvent) => {
    event.preventDefault();
    event.stopPropagation();
    setIsDragging(false);
  }, []);

  const handleDrop = useCallback(
    (event: React.DragEvent) => {
      event.preventDefault();
      event.stopPropagation();
      setIsDragging(false);
      const file = event.dataTransfer.files[0];
      if (file) onFileSelect(file, "drag_drop");
    },
    [onFileSelect],
  );

  return (
    <div className="flex h-full w-full items-center justify-center bg-[var(--sit-surface)] p-4 sm:p-10">
      <div
        className={`w-full max-w-[640px] rounded-xl border-2 border-dashed bg-white px-6 py-12 text-center transition-colors sm:px-12 sm:py-16 ${
          isDragging ? "border-[#1e211e] bg-[#fafaf7]" : "border-[#bfc1ba]"
        }`}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
      >
        {isLoading ? (
          <div className="py-4">
            <div className="mx-auto h-5 w-5 animate-spin rounded-full border-2 border-[var(--sit-line)] border-t-[#1e211e]" />
            <p className="mt-4 text-sm font-medium text-[var(--sit-ink)]">Opening image...</p>
          </div>
        ) : (
          <>
            <h2 data-upload-heading className="text-xl font-bold tracking-[-0.03em] text-[var(--sit-ink)] sm:text-2xl">
              <FormatText>{taskTitle ?? "Select an image"}</FormatText>
            </h2>
            <p className="mt-3 text-base leading-7 text-[var(--sit-muted)]">
              <FormatText>{"Drop an image here, or choose one from your device."}</FormatText>
            </p>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={onOpenFile}
                disabled={isLoading}
                className="inline-flex items-center gap-2 rounded-lg bg-[var(--sit-accent)] px-6 py-3.5 text-base font-bold text-white transition-colors hover:bg-[var(--sit-accent-hover)] active:translate-y-px disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8] focus-visible:ring-offset-2"
              >
                <svg
                  aria-hidden="true"
                  className="h-4 w-4"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={1.8}
                >
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 16V4m0 0L7.5 8.5M12 4l4.5 4.5" />
                  <path strokeLinecap="round" strokeLinejoin="round" d="M5 14.5v3A2.5 2.5 0 007.5 20h9a2.5 2.5 0 002.5-2.5v-3" />
                </svg>
                Select image
              </button>
            </div>
            <p className="mt-5 text-sm text-[var(--sit-muted)]"><FormatText>JPG, PNG, WebP</FormatText></p>
            <details className="mt-2 text-xs leading-5 text-[var(--sit-muted)]"><summary className="min-h-11 cursor-pointer py-3">Other formats & privacy</summary><p>Also opens GIF, SVG, BMP and AVIF when supported by your browser. Images stay on your device.</p></details>
            {errorMessage && (
              <p role="alert" className="mt-4 text-xs font-medium text-[#a33b33]">
                {errorMessage}
              </p>
            )}
          </>
        )}
      </div>
    </div>
  );
}
