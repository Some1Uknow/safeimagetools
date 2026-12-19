"use client";

import { editorText } from "@/lib/i18n/french-editor";

import React from "react";
import type { Tool } from "@/lib/types";

interface TaskToolbarProps {
  locale?: string;
  title: string;
  openingDisabled?: boolean;
  backDisabled?: boolean;
  onBack?: () => void;
  fileInputRef: React.RefObject<HTMLInputElement | null>;
  returnHref: string;
  onComplete?: () => void;
  completeLabel?: string;
  completeDisabled?: boolean;
  openLabel?: string;
  mobileOpenLabel?: string;
  extraActions?: React.ReactNode;
  activeTool?: Tool;
  allowedTools?: Tool[];
  onToolChange?: (tool: Tool) => void;
  toolLabels?: Partial<Record<"crop" | "resize", string>>;
  relatedHref?: string;
  relatedLabel?: string;
}

export function TaskToolbar({
  title,
  locale = "en",
  openingDisabled = false,
  backDisabled,
  onBack,
  fileInputRef,
  returnHref,
  onComplete,
  completeLabel = "Create result",
  completeDisabled = false,
  openLabel = "Open another",
  mobileOpenLabel = "Open",
  extraActions,
  activeTool,
  allowedTools,
  onToolChange,
  toolLabels,
  relatedHref,
  relatedLabel,
}: TaskToolbarProps) {
  const tx = (text: string) => editorText(locale, text);
  const workflowTools = (allowedTools ?? []).filter(
    (tool): tool is "crop" | "resize" => tool === "crop" || tool === "resize",
  );
  const isBackDisabled = backDisabled ?? openingDisabled;

  return (
    <div className="relative mx-3 my-3 z-10 flex shrink-0 flex-wrap items-center gap-2 border border-[#d7d8d2] bg-white/95 px-2 py-2 shadow-[0_8px_20px_rgba(25,28,24,0.08)] backdrop-blur-sm sm:mx-4 sm:gap-3 sm:px-3">
      <div className="flex min-w-0 shrink-0 items-center gap-1.5">
        <a
          href={returnHref}
          aria-disabled={isBackDisabled || undefined}
          onClick={(event) => {
            if (isBackDisabled) { event.preventDefault(); return; }
            if (onBack) { event.preventDefault(); onBack(); }
          }}
          className="border border-[var(--sit-line)] px-2.5 py-1.5 text-xs font-medium text-[var(--sit-muted)] transition-colors hover:bg-[var(--sit-wash)] hover:text-[var(--sit-ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8] focus-visible:ring-offset-2"
        >
          {tx("Go back")}
        </a>
        <button
          type="button"
          disabled={openingDisabled}
          aria-label={tx(openLabel)}
          onClick={() => fileInputRef.current?.click()}
          className="border border-[var(--sit-line)] px-2.5 py-1.5 text-xs font-medium disabled:opacity-50 text-[var(--sit-muted)] transition-colors hover:bg-[var(--sit-wash)] hover:text-[var(--sit-ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8] focus-visible:ring-offset-2"
        >
          <span className="hidden sm:inline">{tx(openLabel)}</span>
          <span aria-hidden="true" className="sm:hidden">{tx(mobileOpenLabel)}</span>
        </button>
        {extraActions}
      </div>

      {workflowTools.length > 1 && onToolChange && (
        <div className="flex min-w-0 basis-full items-center gap-1 sm:basis-auto sm:flex-1" role="group" aria-label={tx("Choose how to process the image")}>
          {workflowTools.map((tool) => (
            <button
              key={tool}
              type="button"
              onClick={() => onToolChange(tool)}
              aria-pressed={activeTool === tool}
              className={`shrink-0 rounded-md px-2 py-1.5 text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8] focus-visible:ring-offset-2 sm:px-2.5 ${
                activeTool === tool
                  ? "bg-[var(--sit-accent)] text-white"
                  : "bg-[var(--sit-wash)] text-[var(--sit-muted)] hover:bg-[#e5e6e0] hover:text-[var(--sit-ink)]"
              }`}
            >
              {toolLabels?.[tool] ?? (tool === "crop" ? "Crop" : "Resize")}
            </button>
          ))}
        </div>
      )}

      {relatedHref && relatedLabel && (
        <a
          href={relatedHref}
          className="basis-full text-xs font-medium text-[var(--sit-link)] underline underline-offset-4 hover:text-[#1e3b9b] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8] focus-visible:ring-offset-2 sm:basis-auto sm:ml-auto"
        >
          {tx(relatedLabel)}
        </a>
      )}

      <span className="hidden min-w-0 max-w-[22vw] truncate text-xs font-medium text-[var(--sit-muted)] lg:block">{title}</span>
      {onComplete ? (
        <button
          type="button"
          disabled={completeDisabled}
          aria-label={tx(completeLabel)}
          onClick={onComplete}
          className="shrink-0 bg-[var(--sit-accent)] px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[var(--sit-accent-hover)] disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8] focus-visible:ring-offset-2"
        >
          <span className="hidden sm:inline">{tx(completeLabel)}</span>
          <span aria-hidden="true" className="sm:hidden">{tx("Create")}</span>
        </button>
      ) : (
        <span aria-hidden="true" className="hidden w-[74px] lg:block" />
      )}
    </div>
  );
}
