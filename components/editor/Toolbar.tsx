"use client";
import React from "react";
import type { Tool } from "@/lib/types";
import { editorText } from "@/lib/i18n/french-editor";
interface ToolbarProps {
 activeTool: Tool; onToolChange: (tool: Tool) => void;
 onUndo: () => void; onRedo: () => void; canUndo: boolean; canRedo: boolean;
 fileInputRef: React.RefObject<HTMLInputElement | null>; visibleTools?: Tool[]; locale?: string;
}
export function Toolbar({activeTool,onToolChange,onUndo,onRedo,canUndo,canRedo,fileInputRef,visibleTools,locale="en"}: ToolbarProps) {
 const tx = (text: string) => editorText(locale, text);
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
    {id: "resize", label: "Resize", shortcut: "", icon: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round"><rect x="5" y="5" width="14" height="14" rx="1"/><path d="M3 8V3h5M16 3h5v5M21 16v5h-5M8 21H3v-5"/></svg>},
  ];
 const order: Tool[] = ["select","crop","resize","adjustments","filters","draw","text","shapes"];
 return <div data-editor-toolbar className="flex shrink-0 flex-col border-b border-[#dbe3f0] bg-white lg:flex-row lg:items-center lg:justify-between [@media(max-height:500px)]:flex-row [@media(max-height:500px)]:items-center">
   <div role="group" aria-label={tx("Editing tools")} className="flex min-w-0 items-center gap-1 overflow-x-auto px-3 py-2 lg:gap-2 [@media(max-height:500px)]:flex-1 [@media(max-height:500px)]:px-1 [@media(max-height:500px)]:py-1">
    {order.flatMap(id => tools.find(tool => tool.id === id) ?? []).filter(tool => !visibleTools || visibleTools.includes(tool.id)).map(tool => <button key={tool.id} type="button" aria-label={`${tx(tool.label)}${tool.shortcut ? ` (${tool.shortcut})` : ""}`} aria-pressed={activeTool === tool.id} onClick={()=>onToolChange(tool.id)} title={tool.shortcut ? `${tx(tool.label)} (${tool.shortcut})` : tx(tool.label)} className={`flex min-h-16 w-[68px] [@media(max-height:500px)]:min-h-11 [@media(max-height:500px)]:w-12 [@media(max-height:500px)]:gap-0.5 shrink-0 flex-col items-center justify-center gap-1.5 rounded-lg text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4264d8] ${activeTool===tool.id ? "bg-[var(--sit-wash)] text-[var(--sit-link)]" : "text-[var(--sit-muted)] hover:bg-[var(--sit-blue-surface)]"}`}><span className="[&>svg]:h-7 [&>svg]:w-7 [@media(max-height:500px)]:[&>svg]:h-5 [@media(max-height:500px)]:[&>svg]:w-5">{tool.icon}</span><span>{tx(tool.label)}</span></button>)}
   </div>
   <div className="flex shrink-0 items-center justify-end gap-1 border-t border-[#e7edf5] px-3 py-2 lg:border-t-0 [@media(max-height:500px)]:border-t-0 [@media(max-height:500px)]:px-1 [@media(max-height:500px)]:py-1">
    <button type="button" onClick={()=>fileInputRef.current?.click()} className="min-h-11 rounded-lg px-3 text-sm font-medium text-[var(--sit-muted)] hover:bg-[var(--sit-blue-surface)] focus-visible:outline-2 focus-visible:outline-[#4264d8]">{tx("Open image")}</button>
    <button type="button" onClick={onUndo} disabled={!canUndo} aria-label={tx("Undo")} title={tx("Undo (Ctrl+Z)")} className="flex h-11 w-11 items-center justify-center rounded-lg text-[var(--sit-muted)] hover:bg-[var(--sit-blue-surface)] disabled:opacity-30 focus-visible:outline-2 focus-visible:outline-[#4264d8]"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="m9 15-6-6 6-6M3 9h12a6 6 0 0 1 0 12h-3"/></svg></button>
    <button type="button" onClick={onRedo} disabled={!canRedo} aria-label={tx("Redo")} title={tx("Redo (Ctrl+Shift+Z)")} className="flex h-11 w-11 items-center justify-center rounded-lg text-[var(--sit-muted)] hover:bg-[var(--sit-blue-surface)] disabled:opacity-30 focus-visible:outline-2 focus-visible:outline-[#4264d8]"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="m15 15 6-6-6-6M21 9H9a6 6 0 0 0 0 12h3"/></svg></button>
    <button type="button" aria-label={tx("Download (E)")} aria-pressed={activeTool==="export"} onClick={()=>onToolChange("export")} className="flex min-h-11 items-center gap-2 rounded-lg bg-[var(--sit-accent)] px-4 text-sm font-semibold text-white hover:bg-[var(--sit-accent-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4264d8]"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3v12m-5-5 5 5 5-5M4 17v4h16v-4"/></svg>{tx("Download")}</button>
   </div>
 </div>;
}
