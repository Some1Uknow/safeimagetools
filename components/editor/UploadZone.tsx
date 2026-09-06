"use client";

import React, { useCallback, useState } from "react";

interface UploadZoneProps {
  onFileSelect: (file: File) => void;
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
  taskDescription,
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
      if (file) onFileSelect(file);
    },
    [onFileSelect],
  );

  return (
    <div className="flex h-full w-full items-center justify-center bg-[#f5f5f2] p-4 sm:p-8">
      <div
        className={`w-full max-w-[560px] border border-dashed bg-white px-5 py-9 text-center transition-colors sm:px-10 sm:py-12 ${
          isDragging ? "border-[#1e211e] bg-[#fafaf7]" : "border-[#bfc1ba]"
        }`}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
      >
        {isLoading ? (
          <div className="py-4">
            <div className="mx-auto h-5 w-5 animate-spin rounded-full border-2 border-[#d4d5cf] border-t-[#1e211e]" />
            <p className="mt-4 text-sm font-medium text-[#343934]">Opening image...</p>
          </div>
        ) : (
          <>
            <h2 data-upload-heading className="text-lg font-semibold tracking-[-0.025em] text-[#252925] sm:text-xl">
              {taskTitle ?? "Select an image"}
            </h2>
            <p className="mt-2 text-sm leading-6 text-[#555a54]">
              {taskDescription ?? "Drop an image here, or choose one from your device."}
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={onOpenFile}
                disabled={isLoading}
                className="inline-flex items-center gap-2 rounded-md bg-[#1e211e] px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#343832] active:translate-y-px disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8] focus-visible:ring-offset-2"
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
            <p className="mt-5 text-xs leading-5 text-[#555a54]">
              Supports PNG, JPG, JPEG, WebP, GIF, SVG, BMP, and AVIF when your browser can read them.
              <br />
              Runs in your browser. Your image is not uploaded to a server.
            </p>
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
