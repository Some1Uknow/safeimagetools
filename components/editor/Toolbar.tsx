"use client";

import React from "react";
import { createPortal } from "react-dom";
import type { Tool } from "@/lib/types";

interface ToolbarProps {
  activeTool: Tool;
  onToolChange: (tool: Tool) => void;
  onUndo: () => void;
  onRedo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  zoom: number;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onZoomReset: () => void;
  fileInputRef: React.RefObject<HTMLInputElement | null>;
  visibleTools?: Tool[];
}

interface ToolButtonProps {
  active: boolean;
  onClick: () => void;
  label: string;
  shortcut: string;
  children: React.ReactNode;
}

function ToolButton({ active, onClick, label, shortcut, children }: ToolButtonProps) {
  const [tooltipPosition, setTooltipPosition] = React.useState<{ left: number; top: number } | null>(null);
  const [tooltipContainer, setTooltipContainer] = React.useState<HTMLElement | null>(null);
  const tooltipId = React.useId();

  React.useEffect(() => {
    setTooltipContainer(document.body);
  }, []);

  const setClampedTooltipPosition = (left: number, top: number) => {
    const tooltipWidth = label.length * 7 + 16;
    setTooltipPosition({
      left: Math.max(8, Math.min(left, window.innerWidth - tooltipWidth - 8)),
      top: Math.max(8, Math.min(top, window.innerHeight - 28)),
    });
  };

  const showTooltipAtPointer = (event: React.MouseEvent<HTMLButtonElement>) => {
    setClampedTooltipPosition(event.clientX + 12, event.clientY + 14);
  };

  const showTooltipForFocus = (button: HTMLButtonElement) => {
    const bounds = button.getBoundingClientRect();
    setClampedTooltipPosition(bounds.left + bounds.width / 2 - 24, bounds.bottom + 6);
  };

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`${label} (${shortcut})`}
      aria-pressed={active}
      aria-describedby={tooltipPosition ? tooltipId : undefined}
      onMouseEnter={showTooltipAtPointer}
      onMouseLeave={() => setTooltipPosition(null)}
      onFocus={(event) => showTooltipForFocus(event.currentTarget)}
      onBlur={() => setTooltipPosition(null)}
      className={`
        relative flex h-11 w-11 shrink-0 items-center justify-center rounded-md transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8] focus-visible:ring-offset-2 sm:h-10 sm:w-10
        ${
          active
            ? "bg-[#1e211e] text-white"
            : "text-[#626760] hover:bg-[#f0f1ed] hover:text-[#1e211e]"
        }
      `}
    >
      <span className="[&>svg]:h-4 [&>svg]:w-4 sm:[&>svg]:h-5 sm:[&>svg]:w-5">{children}</span>
      {tooltipPosition && tooltipContainer && createPortal(
        <span
          id={tooltipId}
          role="tooltip"
          className="pointer-events-none fixed z-[100] hidden whitespace-nowrap rounded bg-[#1e211e] px-2 py-1 text-[11px] font-medium leading-none text-white shadow-md sm:block"
          style={{ left: tooltipPosition.left, top: tooltipPosition.top }}
        >
          {label}
        </span>,
        tooltipContainer,
      )}
    </button>
  );
}

function Divider() {
  return <div className="mx-0.5 h-6 w-px shrink-0 bg-[#e0e1db] sm:mx-1" />;
}

export function Toolbar({
  activeTool,
  onToolChange,
  onUndo,
  onRedo,
  canUndo,
  canRedo,
  zoom,
  onZoomIn,
  onZoomOut,
  onZoomReset,
  fileInputRef,
  visibleTools,
}: ToolbarProps) {
  const tools: { id: Tool; icon: React.ReactNode; label: string; shortcut: string }[] = [
    {
      id: "select",
      label: "Select",
      shortcut: "V",
      icon: (
        <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M5 3l12.5 8-5.6 1.4L15 19l-2.8 1.3-3.1-6.6L5 17V3z" />
        </svg>
      ),
    },
    {
      id: "crop",
      label: "Crop",
      shortcut: "C",
      icon: (
        <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M6 2v14a2 2 0 002 2h14M2 6h14a2 2 0 012 2v14" />
        </svg>
      ),
    },
    {
      id: "adjustments",
      label: "Adjust",
      shortcut: "A",
      icon: (
        <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M10.5 6h9.75M10.5 6a1.5 1.5 0 11-3 0m3 0a1.5 1.5 0 10-3 0M3.75 6H7.5m3 12h9.75m-9.75 0a1.5 1.5 0 01-3 0m3 0a1.5 1.5 0 00-3 0m-3.75 0H7.5m9-6h3.75m-3.75 0a1.5 1.5 0 01-3 0m3 0a1.5 1.5 0 00-3 0m-9.75 0h9.75" />
        </svg>
      ),
    },
    {
      id: "filters",
      label: "Filters",
      shortcut: "F",
      icon: (
        <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <circle cx="8" cy="8" r="4" />
          <circle cx="16" cy="8" r="4" />
          <circle cx="12" cy="15" r="4" />
        </svg>
      ),
    },
    {
      id: "draw",
      label: "Draw",
      shortcut: "D",
      icon: (
        <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L6.832 19.82a4.5 4.5 0 01-1.897 1.13l-2.685.8.8-2.685a4.5 4.5 0 011.13-1.897L16.863 4.487zm0 0L19.5 7.125" />
        </svg>
      ),
    },
    {
      id: "text",
      label: "Text",
      shortcut: "T",
      icon: (
        <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M5 5h14M12 5v14M8.5 19h7" />
        </svg>
      ),
    },
    {
      id: "shapes",
      label: "Shapes",
      shortcut: "S",
      icon: (
        <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <circle cx="7" cy="7" r="3" />
          <rect x="13" y="4" width="6" height="6" rx="1" />
          <path strokeLinecap="round" strokeLinejoin="round" d="M5 20l4-7 4 7H5z" />
        </svg>
      ),
    },
    {
      id: "export",
      label: "Export",
      shortcut: "E",
      icon: (
        <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5M16.5 12L12 16.5m0 0L7.5 12m4.5 4.5V3" />
        </svg>
      ),
    },
  ];

  return (
    <div className="flex w-[calc(100vw-2rem)] max-w-[calc(100vw-2rem)] flex-wrap justify-center items-center gap-0.5 md:w-auto md:flex-nowrap border border-[#d7d8d2] bg-white px-1.5 py-1.5 shadow-[0_8px_20px_rgba(25,28,24,0.08)] scrollbar-hide sm:gap-1 sm:px-2">
      {/* Navigation and file controls */}
      <div className="flex items-center gap-1.5 sm:gap-2 pr-1 shrink-0">
        <a
          href="/"
          aria-label="Go back to home"
          title="Home"
          className="flex h-11 shrink-0 items-center gap-1.5 border border-[#d4d5cf] px-2 text-[10px] font-medium text-[#4d514c] transition-colors hover:bg-[#f0f1ed] hover:text-[#1e211e] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8] focus-visible:ring-offset-2 sm:h-10 sm:px-3 sm:text-xs"
        >
          <svg
            className="h-3.5 w-3.5 sm:h-4 sm:w-4"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M3 11.5L12 4l9 7.5M5.5 10v9.5h13V10M9.5 19.5v-6h5v6"
            />
          </svg>
          <span className="hidden xs:inline">Home</span>
        </a>
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          title="Open another image"
          className="flex h-11 shrink-0 items-center gap-1.5 border border-[#d4d5cf] px-2 text-[10px] font-medium text-[#4d514c] transition-colors hover:bg-[#f0f1ed] hover:text-[#1e211e] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8] focus-visible:ring-offset-2 sm:h-10 sm:px-3 sm:text-xs"
        >
          <svg
            className="h-3.5 w-3.5 sm:h-4 sm:w-4"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5m-13.5-9L12 3m0 0l4.5 4.5M12 3v13.5"
            />
          </svg>
          <span className="hidden xs:inline">Open</span>
        </button>
      </div>

      <Divider />

      {/* Undo/Redo */}
      <button
        onClick={onUndo}
        disabled={!canUndo}
        title="Undo (Ctrl+Z)"
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-[#626760] transition-colors hover:bg-[#f0f1ed] hover:text-[#1e211e] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-30 sm:h-10 sm:w-10"
      >
        <svg className="h-4 w-4 sm:h-5 sm:w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M9 15L3 9m0 0l6-6M3 9h12a6 6 0 010 12h-3" />
        </svg>
      </button>
      <button
        onClick={onRedo}
        disabled={!canRedo}
        title="Redo (Ctrl+Shift+Z)"
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-[#626760] transition-colors hover:bg-[#f0f1ed] hover:text-[#1e211e] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-30 sm:h-10 sm:w-10"
      >
        <svg className="h-4 w-4 sm:h-5 sm:w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M15 15l6-6m0 0l-6-6m6 6H9a6 6 0 000 12h3" />
        </svg>
      </button>

      <Divider />

      {/* Tools */}
      {tools.filter((tool) => !visibleTools || visibleTools.includes(tool.id)).map((tool) => (
        <ToolButton
          key={tool.id}
          active={activeTool === tool.id}
          onClick={() => onToolChange(tool.id)}
          label={tool.label}
          shortcut={tool.shortcut}
        >
          {tool.icon}
        </ToolButton>
      ))}

      <Divider />

      <div className="hidden md:contents">
      {/* Zoom controls */}
      <button
        onClick={onZoomOut}
        title="Zoom Out (-)"
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-[#626760] transition-colors hover:bg-[#f0f1ed] hover:text-[#1e211e] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8] focus-visible:ring-offset-2 sm:h-10 sm:w-10"
      >
        <svg className="h-4 w-4 sm:h-5 sm:w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607zM13.5 10.5h-6" />
        </svg>
      </button>
      <button
        onClick={onZoomReset}
        title="Reset Zoom (0)"
        className="flex h-8 min-w-[50px] shrink-0 items-center justify-center rounded-md text-xs font-medium text-[#626760] transition-colors hover:bg-[#f0f1ed] hover:text-[#1e211e] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8] focus-visible:ring-offset-2 sm:h-10 sm:min-w-[60px] sm:text-sm"
      >
        {Math.round(zoom * 100)}%
      </button>
      <button
        onClick={onZoomIn}
        title="Zoom In (+)"
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-[#626760] transition-colors hover:bg-[#f0f1ed] hover:text-[#1e211e] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8] focus-visible:ring-offset-2 sm:h-10 sm:w-10"
      >
        <svg className="h-4 w-4 sm:h-5 sm:w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607zM10.5 7.5v6m3-3h-6" />
        </svg>
      </button>
      </div>
    </div>
  );
}
