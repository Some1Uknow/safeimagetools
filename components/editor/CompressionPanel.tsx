"use client";

import {
  COMPRESSION_PRESETS_KB,
  MIN_COMPRESSION_TARGET_KB,
} from "@/lib/compress";
import type { CompressionSettings } from "@/lib/types";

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
  settings,
  onSettingsChange,
  onCompress,
  isCompressing,
  errorMessage,
  imageWidth,
  imageHeight,
  fixedTargetKb,
}: CompressionPanelProps) {
  const targetInputValue = Number.isFinite(settings.targetKb) ? settings.targetKb : "";

  return (
    <div className="flex h-auto w-full flex-col border-t border-[#d9dad4] bg-white md:h-full md:w-full md:border-l md:border-t-0">
      <div className="flex items-center justify-between border-b border-[#e4e5df] px-4 py-3">
        <h2 className="text-sm font-semibold text-[#252925]">Compress image</h2>
      </div>

      <div className="flex-1 overflow-y-auto p-3 md:p-4">
        <section className="mb-5 border border-[#d9dad4] bg-[#f7f7f4] px-3 py-3" aria-labelledby="compression-original">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h3 id="compression-original" className="text-xs font-medium text-[#626760]">Original file</h3>
              <p className="mt-1 truncate text-sm font-medium text-[#252925]" title={sourceFile.name}>
                {sourceFile.name || "Selected image"}
              </p>
            </div>
            <span className="shrink-0 text-xs tabular-nums text-[#555a54]">{formatBytes(sourceFile.size)}</span>
          </div>
          <p className="mt-2 text-xs tabular-nums text-[#555a54]">{imageWidth} × {imageHeight}px</p>
        </section>

        <section className="mb-5" aria-labelledby="compression-target">
          {fixedTargetKb !== undefined ? (
            <>
              <h3 id="compression-target" className="text-xs font-medium text-[#555a54]">Target file size</h3>
              <div className="mt-3 border border-[#d9dad4] bg-[#f7f7f4] px-3 py-3">
                <p className="text-base font-semibold tabular-nums text-[#252925]">{fixedTargetKb} KB or less</p>
                <p className="mt-1 text-xs leading-5 text-[#6c706a]">This task keeps the target fixed. The result shows the achieved size before download.</p>
                <a
                  href="/compress-image"
                  className="mt-2 inline-flex text-xs font-medium text-[#343934] underline decoration-[#b9bcb6] underline-offset-4 hover:text-[#1e211e] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8]"
                >
                  Choose another target size
                </a>
              </div>
            </>
          ) : (
            <>
              <div className="mb-3 flex items-center justify-between gap-3">
                <label id="compression-target" htmlFor="compression-target-kb" className="text-xs font-medium text-[#555a54]">
                  Target file size
                </label>
                <span className="text-[11px] text-[#858a82]">Maximum KB</span>
              </div>
              <div className="relative">
                <input
                  id="compression-target-kb"
                  type="number"
                  min={MIN_COMPRESSION_TARGET_KB}
                  step="1"
                  inputMode="numeric"
                  value={targetInputValue}
                  onChange={(event) => {
                    const value = event.currentTarget.value;
                    onSettingsChange({ targetKb: value === "" ? Number.NaN : Number(value) });
                  }}
                  aria-describedby={errorMessage ? "compression-error" : "compression-target-help"}
                  className="w-full rounded-md border border-[#cfd1ca] bg-white px-3 py-2.5 pr-14 text-right text-base font-semibold tabular-nums text-[#252925] outline-none transition-colors focus:border-[#4264d8] focus:ring-2 focus:ring-[#4264d8]/20"
                />
                <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-[#626760]">KB</span>
              </div>
              <p id="compression-target-help" className="mt-2 text-xs leading-5 text-[#6c706a]">Choose a preset or enter at least {MIN_COMPRESSION_TARGET_KB} KB.</p>

              <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-4" aria-label="Quick target sizes">
                {COMPRESSION_PRESETS_KB.map((targetKb) => (
                  <button
                    key={targetKb}
                    type="button"
                    onClick={() => onSettingsChange({ targetKb })}
                    aria-pressed={settings.targetKb === targetKb}
                    className={`rounded-md px-2 py-2 text-xs font-medium tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8] focus-visible:ring-offset-2 ${
                      settings.targetKb === targetKb
                        ? "bg-[#1e211e] text-white"
                        : "bg-[#f0f1ed] text-[#626760] hover:bg-[#e5e6e0] hover:text-[#252925]"
                    }`}
                  >
                    {formatTargetLabel(targetKb)}
                  </button>
                ))}
              </div>
            </>
          )}
        </section>

        <section className="mb-5" aria-labelledby="compression-format">
          <h3 id="compression-format" className="mb-3 text-xs font-medium text-[#555a54]">Output format</h3>
          <div className="grid grid-cols-2 gap-2">
            {FORMATS.map((format) => (
              <button
                key={format.value}
                type="button"
                onClick={() => onSettingsChange({ format: format.value })}
                aria-pressed={settings.format === format.value}
                className={`rounded-lg p-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8] focus-visible:ring-offset-2 ${
                  settings.format === format.value
                    ? "bg-[#eef0eb] ring-1 ring-[#1e211e]"
                    : "bg-[#f7f7f4] hover:bg-[#eef0eb]"
                }`}
              >
                <span className="flex items-center gap-2 text-sm font-medium text-[#252925]">
                  <span className={`flex h-4 w-4 items-center justify-center rounded-full border-2 ${settings.format === format.value ? "border-[#1e211e] bg-[#1e211e]" : "border-[#b9bcb5]"}`}>
                    {settings.format === format.value && <span className="h-1.5 w-1.5 rounded-full bg-white" />}
                  </span>
                  {format.label}
                </span>
                <span className="mt-1 block pl-6 text-[11px] leading-4 text-[#6c706a]">{format.description}</span>
              </button>
            ))}
          </div>
        </section>

        {errorMessage && (
          <p id="compression-error" role="alert" className="mb-4 border border-[#e7c7c2] bg-[#fff6f4] px-3 py-2.5 text-xs leading-5 text-[#8f3b32]">
            {errorMessage}
          </p>
        )}

        <button
          type="button"
          onClick={onCompress}
          disabled={isCompressing}
          className="flex w-full items-center justify-center gap-2 rounded-md bg-[#1e211e] py-3 text-sm font-semibold text-white transition-colors hover:bg-[#343832] active:translate-y-px disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8] focus-visible:ring-offset-2"
        >
          {isCompressing ? (
            <>
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
              Compressing...
            </>
          ) : (
            <>
              <svg aria-hidden="true" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
              </svg>
              Compress image
            </>
          )}
        </button>
      </div>
    </div>
  );
}
