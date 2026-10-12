"use client";
import { formatFileSize } from "../../lib/i18n/format";
import { useI18n } from "../i18n/I18nProvider";


import { canEncodeWebp } from "@/lib/browser-capabilities";

import {
  COMPRESSION_PRESETS_KB,
  MIN_COMPRESSION_TARGET_KB,
} from "@/lib/compress";
import type { CompressionSettings } from "@/lib/types";
import { PanelShell, fieldClass } from "./PanelShell";

interface CompressionPanelProps {
  sourceFile: File;
  settings: CompressionSettings;
  onSettingsChange: (settings: Partial<CompressionSettings>) => void;
  onCompress: () => void;
  isCompressing: boolean;
  errorMessage: string | null;
  imageWidth: number;
  imageHeight: number;
  fixedTargetKb?: number;
}

const FORMATS: Array<{
  value: CompressionSettings["format"];
  label: string;
  description: string;
}> = [
  { value: "jpeg", label: "JPEG", description: "Small, widely supported" },
  { value: "webp", label: "WebP", description: "Modern format, often smaller" },
];



function formatTargetLabel(targetKb: number) {
  return targetKb >= 1024 && targetKb % 1024 === 0
    ? `${targetKb / 1024} MB`
    : `${targetKb} KB`;
}

export function CompressionPanel({
  sourceFile,
  settings,
  onSettingsChange,
  onCompress,
  isCompressing,
  errorMessage,
  imageWidth,
  imageHeight,
  fixedTargetKb,
}: CompressionPanelProps) {
  const { t, tx, locale } = useI18n();
  const formatBytes = (bytes: number) => formatFileSize(bytes, locale);

  const targetInputValue = Number.isFinite(settings.targetKb) ? settings.targetKb : "";

  return (
    <PanelShell onAction={onCompress} busy={isCompressing} error={errorMessage} action={isCompressing ? "Compressing…" : "Compress image"}>
      <div className="space-y-2">
        {fixedTargetKb !== undefined ? <p className="text-sm font-medium">{tx(fixedTargetKb)}{" " + t("m_24845bd00f2027e6")}</p> :
          <label className="block text-xs text-[#555a54]">{t("m_257acc7744a4d3f7")}<input id="compression-target-kb" className={fieldClass} type="number" inputMode="numeric" min={MIN_COMPRESSION_TARGET_KB} step="1" value={targetInputValue} onChange={event => onSettingsChange({targetKb: event.currentTarget.value === "" ? Number.NaN : Number(event.currentTarget.value)})} />
          </label>}
        <details className="text-xs text-[#555a54]">
          <summary className="min-h-9 cursor-pointer py-2">{t("m_bc79cdffbaa8df09")}</summary>
          <div className="space-y-2">
            {fixedTargetKb === undefined && <label className="block">{t("m_7252e7ce008587e1")}<select aria-label={t("m_669edaaa20fc3e7b")} className={fieldClass} value={settings.targetKb} onChange={event => onSettingsChange({targetKb: Number(event.target.value)})}>
                <option value={settings.targetKb}>{t("m_d7978718d1c99b22")}</option>
                {COMPRESSION_PRESETS_KB.map(target => <option key={target} value={target}>{tx(formatTargetLabel(target))}</option>)}
              </select>
            </label>}
            <label className="block">{t("m_2f343666aaa88c44")}<select aria-label={t("m_93c53d3745136c4e")} className={fieldClass} value={settings.format} onChange={event => onSettingsChange({format: event.target.value as CompressionSettings["format"]})}>
                {FORMATS.map(format => <option key={format.value} value={format.value} disabled={format.value === "webp" && !canEncodeWebp()}>{tx(format.label)}</option>)}
              </select>
            </label>
            <p className="truncate">{sourceFile.name} · {tx(formatBytes(sourceFile.size))} · {tx(imageWidth)} × {tx(imageHeight)}px</p>
          </div>
        </details>
      </div>
    </PanelShell>
  );
}
