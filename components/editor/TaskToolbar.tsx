"use client";
import { useI18n } from "../i18n/I18nProvider";


import React from "react";
import type { Tool } from "@/lib/types";

interface TaskToolbarProps {
  title: string;
  fileInputRef: React.RefObject<HTMLInputElement | null>;
  returnHref: string;
  onComplete?: () => void;
  completeLabel?: string;
  activeTool?: Tool;
  allowedTools?: Tool[];
  onToolChange?: (tool: Tool) => void;
  toolLabels?: Partial<Record<"crop" | "resize", string>>;
}

export function TaskToolbar({
  title,
  fileInputRef,
  returnHref,
  onComplete,
  completeLabel = "Create result",
  activeTool,
  allowedTools,
  onToolChange,
  toolLabels,
}: TaskToolbarProps) {
  const { t, tx, link } = useI18n();

  const workflowTools = (allowedTools ?? []).filter(
    (tool): tool is "crop" | "resize" => tool === "crop" || tool === "resize",
  );

  return (
    <div className="absolute inset-x-3 top-3 z-10 flex items-center gap-2 border border-[#d7d8d2] bg-white/95 px-2 py-2 shadow-[0_8px_20px_rgba(25,28,24,0.08)] backdrop-blur-sm sm:inset-x-4 sm:gap-3 sm:px-3">
      <div className="flex min-w-0 shrink-0 items-center gap-1.5">
        <a
          href={link(returnHref)}
          className="border border-[#d4d5cf] px-2.5 py-1.5 text-xs font-medium text-[#626760] transition-colors hover:bg-[#f0f1ed] hover:text-[#1e211e] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8] focus-visible:ring-offset-2"
        >{t("m_6aadac2f2b7a6b8e")}</a>
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="border border-[#d4d5cf] px-2.5 py-1.5 text-xs font-medium text-[#4d514c] transition-colors hover:bg-[#f0f1ed] hover:text-[#1e211e] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8] focus-visible:ring-offset-2"
        >{t("m_548dacc29e3f26ff")}</button>
      </div>

      {workflowTools.length > 1 && onToolChange && (
        <div className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto" role="group" aria-label={t("m_40d082a8336c796d")}>
          {workflowTools.map((tool) => (
            <button
              key={tool}
              type="button"
              onClick={() => onToolChange(tool)}
              aria-pressed={activeTool === tool}
              className={`shrink-0 rounded-md px-2 py-1.5 text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8] focus-visible:ring-offset-2 sm:px-2.5 ${
                activeTool === tool
                  ? "bg-[#1e211e] text-white"
                  : "bg-[#f0f1ed] text-[#626760] hover:bg-[#e5e6e0] hover:text-[#252925]"
              }`}
            >
              {tx(toolLabels?.[tool] ?? (tool === "crop" ? "Crop" : "Resize"))}
            </button>
          ))}
        </div>
      )}

      <span className="hidden min-w-0 max-w-[22vw] truncate text-xs font-medium text-[#555a54] lg:block">{tx(title)}</span>
      {onComplete ? (
        <button
          type="button"
          onClick={onComplete}
          className="shrink-0 bg-[#1e211e] px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[#343832] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8] focus-visible:ring-offset-2"
        >
          {tx(completeLabel)}
        </button>
      ) : (
        <span aria-hidden="true" className="w-[74px]" />
      )}
    </div>
  );
}
