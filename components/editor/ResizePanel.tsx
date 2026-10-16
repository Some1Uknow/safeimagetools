"use client";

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

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(bytes < 10 * 1024 ? 1 : 0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(bytes < 10 * 1024 * 1024 ? 1 : 0)} MB`;
}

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
  const exactTarget = Boolean(lockedDimensions);
  const visibleModes = RESIZE_MODES.filter(
    (mode) =>
      (!allowedResizeModes || allowedResizeModes.includes(mode.value)) &&
      (!hideStretch || mode.value !== "stretch"),
  );
  const showModeSelector = visibleModes.length > 1 && !lockedResizeMode;
  const showSquareOptions = squareOnly && !exactTarget;
  const formatControl = !lockedFormat && <label className="block text-xs text-[#555a54]">Format
    <select aria-label="Output format" className={fieldClass} value={settings.format} onChange={event => { const format = event.target.value as ResizeSettings["format"]; onSettingsChange({format, ...(format === "jpeg" && settings.background === "transparent" ? {background: "white"} : {})}); }}>
      {FORMATS.map(format => <option key={format.value} value={format.value} disabled={format.value === "webp" && !canEncodeWebp()}>{format.label}</option>)}
    </select>
  </label>;
  const paddingControl = settings.mode === "fit" && <label className="block text-xs text-[#555a54]">Padding
    <select aria-label="Padding background" className={fieldClass} value={settings.background} onChange={event => onSettingsChange({background: event.target.value as ResizeSettings["background"]})}>
      <option value="white">White</option><option value="black">Black</option><option value="transparent" disabled={settings.format === "jpeg"}>Transparent (PNG/WebP)</option>
    </select>
  </label>;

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
    <PanelShell onAction={onResize} busy={isResizing} error={errorMessage} action={isResizing ? (squareOnly && !exactTarget ? "Making square…" : "Resizing…") : exactTarget ? `Resize to ${lockedDimensions?.width} × ${lockedDimensions?.height}` : squareOnly ? "Make image square" : "Resize image"}>
      <div className="space-y-2">
        {squareOnly && !exactTarget && <p className="text-xs leading-5 text-[#555a54]">The entire image stays visible. Padding fills any empty space around it.</p>}
        <div className={`grid items-end gap-2 ${squareOnly ? "grid-cols-1" : "grid-cols-2"}`}>
          <label className="text-xs text-[#555a54]">
            {squareOnly ? "Square size (px)" : "Width (px)"}
            <input id={squareOnly ? "resize-square-size" : "resize-width"} className={fieldClass} type="number" inputMode="numeric" min={MIN_RESIZE_DIMENSION} max={MAX_RESIZE_DIMENSION} step="1" value={inputValue(settings.width)} disabled={exactTarget} onChange={event => updateDimension("width", event.currentTarget.value)} />
          </label>
          {!squareOnly && <label className="text-xs text-[#555a54]">Height (px)
            <input id="resize-height" className={fieldClass} type="number" inputMode="numeric" min={MIN_RESIZE_DIMENSION} max={MAX_RESIZE_DIMENSION} step="1" value={inputValue(settings.height)} disabled={exactTarget} onChange={event => updateDimension("height", event.currentTarget.value)} />
          </label>}
        </div>
        {!exactTarget && !squareOnly && <label className="flex min-h-9 items-center gap-2 text-xs text-[#555a54]"><input type="checkbox" checked={settings.lockAspectRatio} onChange={toggleAspectLock} />Keep aspect ratio</label>}
        {showModeSelector && <label className="block text-xs text-[#555a54]">Image fit
          <select aria-label="Image fit" className={fieldClass} value={settings.mode} onChange={event => onSettingsChange({ mode: event.target.value as ResizeSettings["mode"] })}>
            {visibleModes.map(mode => <option key={mode.value} value={mode.value}>{mode.label}</option>)}
          </select>
        </label>}
        {showSquareOptions && <div className="grid grid-cols-2 gap-2">{formatControl}{paddingControl}</div>}
        <details className="text-xs text-[#555a54]">
          <summary className="min-h-9 cursor-pointer py-2">More options</summary>
          <div className="space-y-2 pb-1">
            {!exactTarget && <label className="block">Preset
              <select aria-label="Resize preset" className={fieldClass} value={`${settings.width}x${settings.height}`} onChange={event => { const preset = RESIZE_PRESETS.find(item => `${item.width}x${item.height}` === event.target.value); if (preset) onSettingsChange({ width: preset.width, height: preset.height, lockAspectRatio: false }); }}>
                <option value={`${settings.width}x${settings.height}`}>Current size</option>
                {RESIZE_PRESETS.filter(preset => !squareOnly || preset.width === preset.height).map(preset => <option key={preset.label} value={`${preset.width}x${preset.height}`}>{preset.label}</option>)}
              </select>
            </label>}
            {!showSquareOptions && <>{formatControl}{paddingControl}</>}
            <p className="truncate" data-clarity-mask="true">{sourceFile.name} · {formatBytes(sourceFile.size)} · {imageWidth} × {imageHeight}px</p>
          </div>
        </details>
      </div>
    </PanelShell>
  );
}
