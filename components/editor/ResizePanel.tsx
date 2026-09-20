"use client";

import {
  calculateAspectLockedDimensions,
  MAX_RESIZE_DIMENSION,
  MIN_RESIZE_DIMENSION,
  RESIZE_PRESETS,
} from "@/lib/resize";
import type { ResizeSettings } from "@/lib/types";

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
    <div className="flex h-auto w-full flex-col border-t border-[#d9dad4] bg-white md:h-full md:w-full md:border-l md:border-t-0">
      <div className="flex items-center justify-between border-b border-[#e4e5df] px-4 py-3">
        <h2 className="text-sm font-semibold text-[#252925]">Resize image</h2>
        {exactTarget && (
          <span className="rounded-full bg-[#eef0eb] px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.1em] text-[#555a54]">
            Exact size
          </span>
        )}
      </div>

      <div className="flex-1 overflow-y-auto p-3 md:p-4">
        <section className="mb-5 border border-[#d9dad4] bg-[#f7f7f4] px-3 py-3" aria-labelledby="resize-original">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h3 id="resize-original" className="text-xs font-medium text-[#626760]">Original image</h3>
              <p className="mt-1 truncate text-sm font-medium text-[#252925]" title={sourceFile.name}>
                {sourceFile.name || "Selected image"}
              </p>
            </div>
            <span className="shrink-0 text-xs tabular-nums text-[#555a54]">{formatBytes(sourceFile.size)}</span>
          </div>
          <p className="mt-2 text-xs tabular-nums text-[#555a54]">{imageWidth} × {imageHeight}px</p>
        </section>

        <section className="mb-5" aria-labelledby="resize-dimensions">
          <div className="mb-3 flex items-center justify-between gap-3">
            <h3 id="resize-dimensions" className="text-xs font-medium text-[#555a54]">Output dimensions</h3>
            <span className="text-[11px] text-[#858a82]">Pixels</span>
          </div>

          {squareOnly ? (
            <label className="block text-[11px] font-medium text-[#626760]" htmlFor="resize-square-size">
              Square size
              <div className="relative mt-1.5">
                <input
                  id="resize-square-size"
                  type="number"
                  min={MIN_RESIZE_DIMENSION}
                  max={MAX_RESIZE_DIMENSION}
                  step="1"
                  inputMode="numeric"
                  value={inputValue(settings.width)}
                  disabled={exactTarget}
                  onChange={(event) => updateDimension("width", event.currentTarget.value)}
                  aria-describedby={errorMessage ? "resize-error" : "resize-dimension-help"}
                  className="w-full rounded-md border border-[#cfd1ca] bg-white px-3 py-2.5 pr-12 text-right text-base font-semibold tabular-nums text-[#252925] outline-none transition-colors focus:border-[#4264d8] focus:ring-2 focus:ring-[#4264d8]/20 disabled:cursor-default disabled:bg-[#f3f4f0] disabled:text-[#4d514c]"
                />
                <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-[#626760]">px</span>
              </div>
            </label>
          ) : (
            <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-2">
              <label className="block text-[11px] font-medium text-[#626760]" htmlFor="resize-width">
                Width
                <input
                  id="resize-width"
                  type="number"
                  min={MIN_RESIZE_DIMENSION}
                  max={MAX_RESIZE_DIMENSION}
                  step="1"
                  inputMode="numeric"
                  value={inputValue(settings.width)}
                  disabled={exactTarget}
                  onChange={(event) => updateDimension("width", event.currentTarget.value)}
                  aria-describedby={errorMessage ? "resize-error" : "resize-dimension-help"}
                  className="mt-1.5 w-full rounded-md border border-[#cfd1ca] bg-white px-3 py-2.5 text-right text-base font-semibold tabular-nums text-[#252925] outline-none transition-colors focus:border-[#4264d8] focus:ring-2 focus:ring-[#4264d8]/20 disabled:cursor-default disabled:bg-[#f3f4f0] disabled:text-[#4d514c]"
                />
              </label>
              <span className="pb-3 text-sm text-[#858a82]">×</span>
              <label className="block text-[11px] font-medium text-[#626760]" htmlFor="resize-height">
                Height
                <input
                  id="resize-height"
                  type="number"
                  min={MIN_RESIZE_DIMENSION}
                  max={MAX_RESIZE_DIMENSION}
                  step="1"
                  inputMode="numeric"
                  value={inputValue(settings.height)}
                  disabled={exactTarget}
                  onChange={(event) => updateDimension("height", event.currentTarget.value)}
                  aria-describedby={errorMessage ? "resize-error" : "resize-dimension-help"}
                  className="mt-1.5 w-full rounded-md border border-[#cfd1ca] bg-white px-3 py-2.5 text-right text-base font-semibold tabular-nums text-[#252925] outline-none transition-colors focus:border-[#4264d8] focus:ring-2 focus:ring-[#4264d8]/20 disabled:cursor-default disabled:bg-[#f3f4f0] disabled:text-[#4d514c]"
                />
              </label>
            </div>
          )}

          <p id="resize-dimension-help" className="mt-2 text-xs leading-5 text-[#6c706a]">
            {exactTarget
              ? `This page always creates a ${lockedDimensions?.width} × ${lockedDimensions?.height}px image.`
              : squareOnly
                ? `Choose a square output from ${MIN_RESIZE_DIMENSION} to ${MAX_RESIZE_DIMENSION}px.`
                : `Choose any size from ${MIN_RESIZE_DIMENSION} to ${MAX_RESIZE_DIMENSION}px per side.`}
          </p>

          {!exactTarget && !squareOnly && (
            <button
              type="button"
              onClick={toggleAspectLock}
              aria-pressed={settings.lockAspectRatio}
              className="mt-3 flex w-full items-center justify-between rounded-md bg-[#f7f7f4] px-3 py-2.5 text-left transition-colors hover:bg-[#eef0eb] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8] focus-visible:ring-offset-2"
            >
              <span>
                <span className="block text-xs font-medium text-[#252925]">Keep aspect ratio</span>
                <span className="mt-0.5 block text-[11px] leading-4 text-[#6c706a]">
                  {settings.lockAspectRatio
                    ? "Changing one side updates the other automatically."
                    : "Width and height can change the image proportions."}
                </span>
              </span>
              <span
                className={`relative h-5 w-9 shrink-0 rounded-full transition-colors ${settings.lockAspectRatio ? "bg-[#1e211e]" : "bg-[#c8cbc4]"}`}
                aria-hidden="true"
              >
                <span
                  className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow-sm transition-transform ${settings.lockAspectRatio ? "translate-x-[18px]" : "translate-x-0.5"}`}
                />
              </span>
            </button>
          )}
        </section>

        {!exactTarget && (
          <section className="mb-5" aria-labelledby="resize-presets">
            <h3 id="resize-presets" className="mb-3 text-xs font-medium text-[#555a54]">Common sizes</h3>
            <div className="grid grid-cols-2 gap-2">
              {RESIZE_PRESETS.filter((preset) => !squareOnly || preset.width === preset.height).map((preset) => {
                const selected = settings.width === preset.width && settings.height === preset.height;
                return (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() =>
                      onSettingsChange({
                        width: preset.width,
                        height: preset.height,
                        lockAspectRatio: false,
                      })
                    }
                    aria-pressed={selected}
                    className={`rounded-md px-3 py-2.5 text-left text-xs font-medium tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8] focus-visible:ring-offset-2 ${
                      selected
                        ? "bg-[#1e211e] text-white"
                        : "bg-[#f0f1ed] text-[#626760] hover:bg-[#e5e6e0] hover:text-[#252925]"
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {showModeSelector && (
          <section className="mb-5" aria-labelledby="resize-mode">
            <h3 id="resize-mode" className="mb-3 text-xs font-medium text-[#555a54]">How should the image fit?</h3>
            <div className="space-y-2">
              {visibleModes.map((mode) => (
                <button
                  key={mode.value}
                  type="button"
                  onClick={() => onSettingsChange({ mode: mode.value })}
                  aria-pressed={settings.mode === mode.value}
                  className={`flex w-full items-start justify-between gap-3 rounded-lg p-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8] focus-visible:ring-offset-2 ${
                    settings.mode === mode.value
                      ? "bg-[#eef0eb] ring-1 ring-[#1e211e]"
                      : "bg-[#f7f7f4] hover:bg-[#eef0eb]"
                  }`}
                >
                  <span>
                    <span className="block text-sm font-medium text-[#252925]">{mode.label}</span>
                    <span className="mt-0.5 block text-[11px] leading-4 text-[#6c706a]">{mode.description}</span>
                  </span>
                  <span className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border-2 ${settings.mode === mode.value ? "border-[#1e211e] bg-[#1e211e]" : "border-[#b9bcb5]"}`}>
                    {settings.mode === mode.value && <span className="h-1.5 w-1.5 rounded-full bg-white" />}
                  </span>
                </button>
              ))}
            </div>
          </section>
        )}

        {settings.mode === "fit" && (
          <section className="mb-5" aria-labelledby="resize-background">
            <h3 id="resize-background" className="mb-3 text-xs font-medium text-[#555a54]">Padding background</h3>
            <div className="grid grid-cols-2 gap-2">
              {([
                ["white", "White", "Works with every output format."],
                ["transparent", "Transparent", "PNG or WebP only."],
              ] as const).map(([background, label, description]) => {
                const disabled = background === "transparent" && settings.format === "jpeg";
                return (
                  <button
                    key={background}
                    type="button"
                    disabled={disabled}
                    onClick={() => onSettingsChange({ background })}
                    aria-pressed={settings.background === background}
                    className={`rounded-lg p-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-45 ${
                      settings.background === background
                        ? "bg-[#eef0eb] ring-1 ring-[#1e211e]"
                        : "bg-[#f7f7f4] hover:bg-[#eef0eb]"
                    }`}
                  >
                    <span className="block text-sm font-medium text-[#252925]">{label}</span>
                    <span className="mt-1 block text-[11px] leading-4 text-[#6c706a]">{description}</span>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        <section className="mb-5" aria-labelledby="resize-format">
          <h3 id="resize-format" className="mb-3 text-xs font-medium text-[#555a54]">Output format</h3>
          <div className="space-y-2">
            {FORMATS.filter((format) => !lockedFormat || format.value === lockedFormat).map((format) => (
              <button
                key={format.value}
                type="button"
                onClick={() => onSettingsChange({ format: format.value, ...(format.value === "jpeg" ? { background: "white" } : {}) })}
                aria-pressed={settings.format === format.value}
                className={`flex w-full items-center justify-between gap-3 rounded-lg p-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8] focus-visible:ring-offset-2 ${
                  settings.format === format.value
                    ? "bg-[#eef0eb] ring-1 ring-[#1e211e]"
                    : "bg-[#f7f7f4] hover:bg-[#eef0eb]"
                }`}
              >
                <span>
                  <span className="block text-sm font-medium text-[#252925]">{format.label}</span>
                  <span className="mt-0.5 block text-[11px] leading-4 text-[#6c706a]">{format.description}</span>
                </span>
                <span className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border-2 ${settings.format === format.value ? "border-[#1e211e] bg-[#1e211e]" : "border-[#b9bcb5]"}`}>
                  {settings.format === format.value && <span className="h-1.5 w-1.5 rounded-full bg-white" />}
                </span>
              </button>
            ))}
          </div>
        </section>

        {errorMessage && (
          <p id="resize-error" role="alert" className="mb-4 border border-[#e7c7c2] bg-[#fff6f4] px-3 py-2.5 text-xs leading-5 text-[#8f3b32]">
            {errorMessage}
          </p>
        )}

        <button
          type="button"
          onClick={onResize}
          disabled={isResizing}
          className="flex w-full items-center justify-center gap-2 rounded-md bg-[#1e211e] py-3 text-sm font-semibold text-white transition-colors hover:bg-[#343832] active:translate-y-px disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8] focus-visible:ring-offset-2"
        >
          {isResizing ? (
            <>
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
              Resizing...
            </>
          ) : exactTarget ? (
            `Resize to ${lockedDimensions?.width} × ${lockedDimensions?.height}`
          ) : (
            "Resize image"
          )}
        </button>
      </div>
    </div>
  );
}
