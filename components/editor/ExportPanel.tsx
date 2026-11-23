"use client";


import type { ExportSettings, ExportFormat } from "@/lib/types";
import { PanelShell, fieldClass } from "./PanelShell";
import { editorText } from "@/lib/i18n/french-editor";

interface ExportPanelProps {
  settings: ExportSettings;
  locale?: string;
  onSettingsChange: (settings: Partial<ExportSettings>) => void;
  onExport: () => void;
  isExporting: boolean;
  errorMessage?: string | null;
  imageWidth: number;
  imageHeight: number;
}

const FORMATS: { value: ExportFormat; label: string; description: string }[] = [
  { value: "png", label: "PNG", description: "Lossless, supports transparency" },
  { value: "jpeg", label: "JPEG", description: "Smaller file size, no transparency" },
  { value: "webp", label: "WebP", description: "Modern format, best compression" },
];

const SCALES = [
  { value: 0.5, label: "0.5x" },
  { value: 1, label: "1x" },
  { value: 2, label: "2x" },
  { value: 3, label: "3x" },
];

export function ExportPanel({
  settings,
  locale = "en",
  onSettingsChange,
  onExport,
  isExporting,
  errorMessage,
  imageWidth,
  imageHeight,
}: ExportPanelProps) {
  const tx = (text: string) => editorText(locale, text);
  const outputWidth = Math.round(imageWidth * settings.scale);
  const outputHeight = Math.round(imageHeight * settings.scale);

  return (
    <PanelShell action={tx(isExporting ? "Preparing result…" : "Create result")} onAction={onExport} busy={isExporting} error={errorMessage ? tx(errorMessage) : null}>
      <div className="grid grid-cols-2 gap-2">
        <label className="text-xs text-[var(--sit-muted)]">{tx("Format")}
          <select aria-label={tx("Output format")} disabled className={fieldClass} value={settings.format} onChange={event => onSettingsChange({format: event.target.value as ExportFormat})}>{FORMATS.filter(format => format.value === settings.format).map(format => <option key={format.value} value={format.value}>{format.label}</option>)}</select>
        </label>
        <label className="text-xs text-[var(--sit-muted)]">{tx("Scale")}
          <select aria-label={tx("Output scale")} className={fieldClass} value={settings.scale} onChange={event => onSettingsChange({scale: Number(event.target.value)})}>{SCALES.map(scale => <option key={scale.value} value={scale.value}>{scale.label}</option>)}</select>
        </label>
      </div>
      {(settings.format === "jpeg" || settings.format === "webp") && <label className="mt-2 flex min-h-11 items-center gap-2 text-xs text-[var(--sit-muted)]">{tx("Quality")}
        <input aria-label={tx("Export quality")} type="range" min={10} max={100} value={settings.quality} onChange={event => onSettingsChange({quality: Number(event.target.value)})} className="min-h-11 min-w-0 flex-1" />{settings.quality}%
      </label>}
      <p className="mt-2 text-xs text-[var(--sit-muted)]">{outputWidth} × {outputHeight}px</p>
    </PanelShell>
  );
}
