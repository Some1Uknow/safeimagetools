"use client";
import { useI18n } from "../i18n/I18nProvider";


import { canEncodeWebp } from "@/lib/browser-capabilities";

import type { ExportSettings, ExportFormat } from "@/lib/types";
import { PanelShell, fieldClass } from "./PanelShell";

interface ExportPanelProps {
  settings: ExportSettings;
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
  onSettingsChange,
  onExport,
  isExporting,
  errorMessage,
  imageWidth,
  imageHeight,
}: ExportPanelProps) {
  const { t, tx } = useI18n();

  const outputWidth = Math.round(imageWidth * settings.scale);
  const outputHeight = Math.round(imageHeight * settings.scale);

  return (
    <PanelShell action={isExporting ? "Preparing result…" : "Create result"} onAction={onExport} busy={isExporting} error={errorMessage}>
      <div className="grid grid-cols-2 gap-2">
        <label className="text-xs text-[#555a54]">{t("m_2f343666aaa88c44")}<select aria-label={t("m_93c53d3745136c4e")} className={fieldClass} value={settings.format} onChange={event => onSettingsChange({format: event.target.value as ExportFormat})}>{FORMATS.map(format => <option key={format.value} value={format.value} disabled={format.value === "webp" && !canEncodeWebp()}>{tx(format.label)}</option>)}</select>
        </label>
        <label className="text-xs text-[#555a54]">{t("m_f102986b39effb31")}<select aria-label={t("m_d0826031335c7160")} className={fieldClass} value={settings.scale} onChange={event => onSettingsChange({scale: Number(event.target.value)})}>{SCALES.map(scale => <option key={scale.value} value={scale.value}>{tx(scale.label)}</option>)}</select>
        </label>
      </div>
      {(settings.format === "jpeg" || settings.format === "webp") && <label className="mt-2 flex min-h-11 items-center gap-2 text-xs text-[#555a54]">{t("m_1b2c08a8733d7ff1")}<input aria-label={t("m_72a285f2821c3da7")} type="range" min={10} max={100} value={settings.quality} onChange={event => onSettingsChange({quality: Number(event.target.value)})} className="min-h-11 min-w-0 flex-1" />{tx(settings.quality)}%
      </label>}
      <p className="mt-2 text-xs text-[#555a54]">{tx(outputWidth)} × {tx(outputHeight)}px</p>
    </PanelShell>
  );
}
