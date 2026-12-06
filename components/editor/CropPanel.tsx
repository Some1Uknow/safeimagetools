"use client";

import type { AspectRatio, CropRect } from "@/lib/types";
import { editorText } from "@/lib/i18n/french-editor";

interface CropPanelProps {
  aspectRatio: AspectRatio;
  locale?: string;
  onAspectRatioChange: (ratio: AspectRatio) => void;
  onApplyCrop: () => void;
  completeLabel?: string;
  errorMessage?: string | null;
  isCropActive: boolean;
  hasCropRect: boolean;
  cropRect: CropRect | null;
  allowedAspectRatios?: AspectRatio[];
  lockedAspectRatio?: AspectRatio;
  isExporting?: boolean;
}

const RATIO_HINTS: Record<Exclude<AspectRatio, "free">, string> = {
  "1:1": "square",
  "4:5": "portrait",
  "3:4": "portrait",
  "4:3": "classic",
  "16:9": "widescreen",
  "3:2": "photo",
  "2:3": "tall photo",
  "9:16": "vertical",
};

const ASPECT_RATIOS: { value: AspectRatio; label: string }[] = [
  { value: "free", label: "Free" },
  ...(["1:1", "4:5", "3:4", "4:3", "16:9", "3:2", "2:3", "9:16"] as Exclude<AspectRatio, "free">[]).map(value => ({
      value,
      label: `${value} · ${RATIO_HINTS[value]}`,
    })),
];

export function CropPanel({
  aspectRatio,
  locale = "en",
  onAspectRatioChange,
  onApplyCrop,
  completeLabel = "Crop image",
  errorMessage,
  isCropActive,
  hasCropRect,
  cropRect,
  allowedAspectRatios,
  lockedAspectRatio,
  isExporting = false,
}: CropPanelProps) {
  const tx = (text: string) => editorText(locale, text);
  const visibleAspectRatios = ASPECT_RATIOS.filter(
    (ratio) => !allowedAspectRatios || allowedAspectRatios.includes(ratio.value),
  );
  const cropDimensions = cropRect
    ? `${Math.max(1, Math.round(cropRect.width))} × ${Math.max(1, Math.round(cropRect.height))} px`
    : tx("No crop selected");

  return (
    <div className="flex max-h-[inherit] min-h-0 w-full flex-col border-t border-[var(--sit-line)] bg-white md:h-full md:w-full md:border-l md:border-t-0">
      <div className="flex items-center gap-3 px-3 pt-2 text-xs text-[var(--sit-muted)]">
        {lockedAspectRatio ? (
          <span>{lockedAspectRatio} · {cropDimensions}</span>
        ) : (
          <label className="flex items-center gap-2">
            {tx("Ratio")}
            <select aria-label={tx("Aspect ratio")} value={aspectRatio} onChange={(event) => onAspectRatioChange(event.target.value as AspectRatio)} className="min-h-9 rounded border border-[var(--sit-line)] bg-white px-2 text-sm">
              {visibleAspectRatios.map((ratio) => <option key={ratio.value} value={ratio.value}>{tx(ratio.label)}</option>)}
            </select>
          </label>
        )}
      </div>
      <div className="shrink-0 bg-white p-3 pt-2">
        {errorMessage && <p role="alert" className="mb-3 text-sm text-red-700">{tx(errorMessage)}</p>}
        <button
          type="button"
          onClick={onApplyCrop}
          disabled={!isCropActive || !hasCropRect || isExporting}
          className="flex min-h-11 w-full items-center justify-center rounded-md bg-[var(--sit-accent)] px-4 py-3 text-sm font-semibold text-white hover:bg-[var(--sit-accent-hover)] disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8]"
        >
          {isExporting ? tx("Preparing result") : tx(completeLabel)}
        </button>
      </div>
    </div>
  );
}
