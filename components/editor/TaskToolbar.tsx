"use client";

import React from "react";

interface TaskToolbarProps {
  title: string;
  fileInputRef: React.RefObject<HTMLInputElement | null>;
  returnHref: string;
  onComplete?: () => void;
  completeLabel?: string;
}

export function TaskToolbar({
  title,
  fileInputRef,
  returnHref,
  onComplete,
  completeLabel = "Create result",
}: TaskToolbarProps) {
  return (
    <div className="absolute inset-x-3 top-3 z-10 flex items-center justify-between gap-3 border border-[#d7d8d2] bg-white/95 px-2 py-2 shadow-[0_8px_20px_rgba(25,28,24,0.08)] backdrop-blur-sm sm:inset-x-4 sm:px-3">
      <div className="flex shrink-0 items-center gap-1.5">
        <a
          href={returnHref}
          className="border border-[#d4d5cf] px-2.5 py-1.5 text-xs font-medium text-[#626760] transition-colors hover:bg-[#f0f1ed] hover:text-[#1e211e] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8] focus-visible:ring-offset-2"
        >
          Go back
        </a>
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="border border-[#d4d5cf] px-2.5 py-1.5 text-xs font-medium text-[#4d514c] transition-colors hover:bg-[#f0f1ed] hover:text-[#1e211e] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8] focus-visible:ring-offset-2"
        >
          Open another
        </button>
      </div>
      <span className="min-w-0 truncate text-xs font-medium text-[#70746e]">{title}</span>
      {onComplete ? (
        <button
          type="button"
          onClick={onComplete}
          className="shrink-0 bg-[#1e211e] px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[#343832] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8] focus-visible:ring-offset-2"
        >
          {completeLabel}
        </button>
      ) : (
        <span aria-hidden="true" className="w-[74px]" />
      )}
    </div>
  );
}
