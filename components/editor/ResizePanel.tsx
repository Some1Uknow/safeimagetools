"use client";
import { formatFileSize } from "../../lib/i18n/format";
import { useI18n } from "../i18n/I18nProvider";


import { canEncodeWebp } from "@/lib/browser-capabilities";

import {
  calculateAspectLockedDimensions,
  MAX_RESIZE_DIMENSION,
  MIN_RESIZE_DIMENSION,
  RESIZE_PRESETS,
} from "@/lib/resize";
import type { ResizeSettings } from "@/lib/types";
import { PanelShell, fieldClass } from "./PanelShell";

interface ResizePanelProps {
  sourceFile: File;
  settings: ResizeSettings;
  onSettingsChange: (settings: Partial<ResizeSettings>) => void;
  onResize: () => void;
  isResizing: boolean;
  errorMessage: string | null;
  imageWidth: number;
  imageHeight: number;
  lockedDimensions?: { width: number; height: number };
  squareOnly?: boolean;
  lockedFormat?: ResizeSettings["format"];
  allowedResizeModes?: ResizeSettings["mode"][];
  lockedResizeMode?: ResizeSettings["mode"];
  hideStretch?: boolean;
}

const FORMATS: Array<{
  value: ResizeSettings["format"];
  label: string;
  description: string;
}> = [
  { value: "png", label: "PNG", description: "Lossless, keeps transparency" },
  { value: "jpeg", label: "JPEG", description: "Smaller for photos" },
  { value: "webp", label: "WebP", description: "Modern, compact output" },
];

const RESIZE_MODES: Array<{
  value: ResizeSettings["mode"];
  label: string;
  description: string;
}> = [
  { value: "crop", label: "Crop to fill", description: "Fills the output and cuts off edges." },
  { value: "fit", label: "Fit without cropping", description: "Keeps the whole image and adds padding." },
  { value: "stretch", label: "Stretch image", description: "Changes the image proportions to fill." },
];



function inputValue(value: number) {
  return Number.isFinite(value) ? value : "";
}

export function ResizePanel({
  sourceFile,
  settings,
  onSettingsChange,
  onResize,
  isResizing,
  errorMessage,
  imageWidth,
  imageHeight,
  lockedDimensions,
  squareOnly = false,
  lockedFormat,
  allowedResizeModes,
  lockedResizeMode,
  hideStretch = false,
}: ResizePanelProps) {
  const { t, tx, locale } = useI18n();
  const formatBytes = (bytes: number) => formatFileSize(bytes, locale);

  const exactTarget = Boolean(lockedDimensions);
  const visibleModes = RESIZE_MODES.filter(
    (mode) =>
      (!allowedResizeModes || allowedResizeModes.includes(mode.value)) &&
      (!hideStretch || mode.value !== "stretch"),
  );
  const showModeSelector = visibleModes.length > 1 && !lockedResizeMode;

  const updateDimension = (changed: "width" | "height", rawValue: string) => {
    if (exactTarget) return;
    if (rawValue === "") {
      onSettingsChange(
        squareOnly
          ? { width: Number.NaN, height: Number.NaN }
          : { [changed]: Number.NaN },
      );
      return;
    }

    const value = Number(rawValue);
    if (squareOnly) {
      onSettingsChange({ width: value, height: value, lockAspectRatio: false });
      return;
    }
    if (!settings.lockAspectRatio || !Number.isFinite(value)) {
      onSettingsChange({ [changed]: value });
      return;
    }

    try {
      onSettingsChange(
        calculateAspectLockedDimensions(imageWidth, imageHeight, changed, value),
      );
    } catch {
      onSettingsChange({ [changed]: value });
    }
  };

  const toggleAspectLock = () => {
    if (exactTarget) return;
    const nextLocked = !settings.lockAspectRatio;
    if (!nextLocked) {
      onSettingsChange({ lockAspectRatio: false });
      return;
    }

    if (Number.isFinite(settings.width)) {
      try {
        onSettingsChange({
          ...calculateAspectLockedDimensions(
            imageWidth,
            imageHeight,
            "width",
            settings.width,
          ),
          lockAspectRatio: true,
        });
        return;
      } catch {
        // Keep the current dimensions and let validation explain an invalid value.
      }
    }
    onSettingsChange({ lockAspectRatio: true });
  };

  return (
    <PanelShell onAction={onResize} busy={isResizing} error={errorMessage} action={isResizing ? "Resizing…" : exactTarget ? `Resize to ${lockedDimensions?.width} × ${lockedDimensions?.height}` : "Resize image"}>
      <div className="space-y-2">
        <div className={`grid items-end gap-2 ${squareOnly ? "grid-cols-1" : "grid-cols-2"}`}>
          <label className="text-xs text-[#555a54]">
            {tx(squareOnly ? "Square size (px)" : "Width (px)")}
            <input id={squareOnly ? "resize-square-size" : "resize-width"} className={fieldClass} type="number" inputMode="numeric" min={MIN_RESIZE_DIMENSION} max={MAX_RESIZE_DIMENSION} step="1" value={inputValue(settings.width)} disabled={exactTarget} onChange={event => updateDimension("width", event.currentTarget.value)} />
          </label>
          {!squareOnly && <label className="text-xs text-[#555a54]">{t("m_a8af39afa89df046")}<input id="resize-height" className={fieldClass} type="number" inputMode="numeric" min={MIN_RESIZE_DIMENSION} max={MAX_RESIZE_DIMENSION} step="1" value={inputValue(settings.height)} disabled={exactTarget} onChange={event => updateDimension("height", event.currentTarget.value)} />
          </label>}
        </div>
        {!exactTarget && !squareOnly && <label className="flex min-h-9 items-center gap-2 text-xs text-[#555a54]"><input type="checkbox" checked={settings.lockAspectRatio} onChange={toggleAspectLock} />{t("m_7e8913018537c262")}</label>}
        {showModeSelector && <label className="block text-xs text-[#555a54]">{t("m_08e74b64d3c49add")}<select aria-label={t("m_08e74b64d3c49add")} className={fieldClass} value={settings.mode} onChange={event => onSettingsChange({ mode: event.target.value as ResizeSettings["mode"] })}>
            {visibleModes.map(mode => <option key={mode.value} value={mode.value}>{tx(mode.label)}</option>)}
          </select>
        </label>}
        <details className="text-xs text-[#555a54]">
          <summary className="min-h-9 cursor-pointer py-2">{t("m_bc79cdffbaa8df09")}</summary>
          <div className="space-y-2 pb-1">
            {!exactTarget && <label className="block">{t("m_7252e7ce008587e1")}<select aria-label={t("m_4bfe355c32f1f188")} className={fieldClass} value={`${settings.width}x${settings.height}`} onChange={event => { const preset = RESIZE_PRESETS.find(item => `${item.width}x${item.height}` === event.target.value); if (preset) onSettingsChange({ width: preset.width, height: preset.height, lockAspectRatio: false }); }}>
                <option value={`${settings.width}x${settings.height}`}>{t("m_19b894195ce979a4")}</option>
                {RESIZE_PRESETS.filter(preset => !squareOnly || preset.width === preset.height).map(preset => <option key={preset.label} value={`${preset.width}x${preset.height}`}>{tx(preset.label)}</option>)}
              </select>
            </label>}
            {!lockedFormat && <label className="block">{t("m_2f343666aaa88c44")}<select aria-label={t("m_93c53d3745136c4e")} className={fieldClass} value={settings.format} onChange={event => { const format = event.target.value as ResizeSettings["format"]; onSettingsChange({format, ...(format === "jpeg" ? {background: "white"} : {})}); }}>
                {FORMATS.map(format => <option key={format.value} value={format.value} disabled={format.value === "webp" && !canEncodeWebp()}>{tx(format.label)}</option>)}
              </select>
            </label>}
            {settings.mode === "fit" && <label className="block">{t("m_ee0d7af0bffd995b")}<select aria-label={t("m_ef500c23d0220ddf")} className={fieldClass} value={settings.background} onChange={event => onSettingsChange({background: event.target.value as ResizeSettings["background"]})}>
                <option value="white">{t("m_3495e757855a5c67")}</option><option value="transparent" disabled={settings.format === "jpeg"}>{t("m_49b190d70ad5c2c4")}</option>
              </select>
            </label>}
            <p className="truncate">{sourceFile.name} · {tx(formatBytes(sourceFile.size))} · {tx(imageWidth)} × {tx(imageHeight)}px</p>
          </div>
        </details>
      </div>
    </PanelShell>
  );
}
