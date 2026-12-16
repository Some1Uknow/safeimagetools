"use client";


import {
  compressionLimitBytes,
  COMPRESSION_PRESETS_KB,
  MIN_COMPRESSION_TARGET_KB,
  getInitialCompressionTargetKb,
  isValidCompressionTargetKb,
  parseCompressionTargetKb,
} from "@/lib/compress";
import type { CompressionSettings } from "@/lib/types";
import { PanelShell, fieldClass } from "./PanelShell";
import { editorText } from "@/lib/i18n/french-editor";

interface CompressionPanelProps {
  sourceFile: File;
  locale?: string;
  settings: CompressionSettings;
  onSettingsChange: (settings: Partial<CompressionSettings>) => void;
  onCompress: () => void;
  isCompressing: boolean;
  errorMessage: string | null;
  imageWidth: number;
  imageHeight: number;
  fixedTargetKb?: number;
  fixedTargetBytes?: number;
}

const FORMATS: Array<{
  value: CompressionSettings["format"];
  label: string;
  description: string;
}> = [
  { value: "png", label: "PNG", description: "Keeps transparency" },
  { value: "jpeg", label: "JPEG", description: "Small, widely supported" },
  { value: "webp", label: "WebP", description: "Modern format, often smaller" },
];

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(bytes < 10 * 1024 ? 1 : 0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(bytes < 10 * 1024 * 1024 ? 1 : 0)} MB`;
}

function formatTargetLabel(targetKb: number) {
  return targetKb >= 1024 && targetKb % 1024 === 0
    ? `${targetKb / 1024} MB`
    : `${targetKb} KB`;
}

export function CompressionPanel({
  sourceFile,
  locale = "en",
  settings,
  onSettingsChange,
  onCompress,
  isCompressing,
  errorMessage,
  imageWidth,
  imageHeight,
  fixedTargetKb,
  fixedTargetBytes,
}: CompressionPanelProps) {
  const tx = (text: string) => editorText(locale, text);
  const targetInputValue = Number.isFinite(settings.targetKb) ? settings.targetKb : "";
  const targetBytes = fixedTargetBytes ?? compressionLimitBytes(fixedTargetKb ?? settings.targetKb, settings.strictLimit);
  const targetValid =
    fixedTargetKb !== undefined || isValidCompressionTargetKb(settings.targetKb);
  const inlineTargetError =
    fixedTargetKb === undefined && !targetValid
      ? `Choose a target of at least ${MIN_COMPRESSION_TARGET_KB} KB.`
      : null;

  return (
    <PanelShell
      onAction={onCompress}
      busy={isCompressing}
      disabled={!targetValid}
      error={errorMessage ? tx(errorMessage) : inlineTargetError ? tx(inlineTargetError) : null}
      action={tx(isCompressing ? "Compressing…" : "Compress image")}
    >
      <div className="space-y-2">
        {fixedTargetKb !== undefined ? <p className="text-sm font-medium">{tx(`${fixedTargetKb} KB or less`)}</p> :
          <label className="block text-xs text-[var(--sit-muted)]">{tx("Target size (KB)")}
            <input
              id="compression-target-kb"
              className={fieldClass}
              type="number"
              inputMode="numeric"
              min={MIN_COMPRESSION_TARGET_KB}
              step="1"
              value={targetInputValue}
              onChange={(event) => {
                const parsed = parseCompressionTargetKb(event.currentTarget.value);
                onSettingsChange({ targetKb: parsed === null ? Number.NaN : parsed });
              }}
              onBlur={() => {
                if (isValidCompressionTargetKb(settings.targetKb)) return;
                onSettingsChange({
                  targetKb: getInitialCompressionTargetKb(sourceFile, fixedTargetKb),
                });
              }}
            />
          </label>}
        {fixedTargetKb === undefined && <label className="flex min-h-11 items-center gap-2 text-sm">
          <input type="checkbox" checked={!!settings.strictLimit}
            onChange={event => onSettingsChange({ strictLimit: event.target.checked })} />
          {locale === "fr" ? "Rester sous la limite du formulaire (1 Ko = 1 000 octets)" : "Stay below a form limit (1 KB = 1,000 bytes)"}
        </label>}
        <p className="text-xs leading-5 text-[var(--sit-muted)]">
          {Number.isFinite(targetBytes) && <>{tx(`${targetBytes.toLocaleString("en-US")} bytes maximum.`)}{" "}</>}
          {tx("Small limits may reduce dimensions.")}
        </p>
        <details className="text-xs text-[var(--sit-muted)]">
          <summary className="min-h-9 cursor-pointer py-2">{tx("More options")}</summary>
          <div className="space-y-2">
            {fixedTargetKb === undefined && <label className="block">{tx("Preset")}
              <select aria-label={tx("Compression preset")} className={fieldClass} value={Number.isFinite(settings.targetKb) ? settings.targetKb : ""} onChange={event => onSettingsChange({targetKb: Number(event.target.value)})}>
                <option value={Number.isFinite(settings.targetKb) ? settings.targetKb : ""}>{tx("Current target")}</option>
                {COMPRESSION_PRESETS_KB.map(target => <option key={target} value={target}>{formatTargetLabel(target)}</option>)}
              </select>
            </label>}
            <label className="block">{tx("Format")}
              <select aria-label={tx("Output format")} disabled className={fieldClass} value={settings.format} onChange={event => onSettingsChange({format: event.target.value as CompressionSettings["format"]})}>
                {FORMATS.filter(format => format.value === settings.format).map(format => <option key={format.value} value={format.value}>{format.label}</option>)}
              </select>
            </label>
            <p className="truncate" data-clarity-mask="true">{sourceFile.name} · {formatBytes(sourceFile.size)} · {imageWidth} × {imageHeight}px</p>
          </div>
        </details>
      </div>
    </PanelShell>
  );
}
