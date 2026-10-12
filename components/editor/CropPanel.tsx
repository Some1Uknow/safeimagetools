"use client";
import { useI18n } from "../i18n/I18nProvider";


import type { AspectRatio, CropRect } from "@/lib/types";

interface CropPanelProps {
  aspectRatio: AspectRatio;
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

const ASPECT_RATIOS: { value: AspectRatio; label: string }[] = [
  { value: "free", label: "Free" },
  ...(["1:1", "4:5", "3:4", "4:3", "16:9", "3:2", "2:3", "9:16"] as AspectRatio[]).map(value => ({ value, label: value })),
];

export function CropPanel({
  aspectRatio,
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
  const { t, tx } = useI18n();

  const visibleAspectRatios = ASPECT_RATIOS.filter(
    (ratio) => !allowedAspectRatios || allowedAspectRatios.includes(ratio.value),
  );
  const cropDimensions = cropRect
    ? `${Math.max(1, Math.round(cropRect.width))} × ${Math.max(1, Math.round(cropRect.height))} px`
    : "No crop selected";

  return (
    <div className="flex max-h-[inherit] min-h-0 w-full flex-col border-t border-[#d9dad4] bg-white md:h-full md:w-full md:border-l md:border-t-0">
      <div className="flex items-center gap-3 px-3 pt-2 text-xs text-[#555a54]">
        {lockedAspectRatio ? (
          <span>{tx(lockedAspectRatio)} · {tx(cropDimensions)}</span>
        ) : (
          <label className="flex items-center gap-2">{t("m_1348beb03ed9067b")}<select aria-label={t("m_d7ad336f35e1e685")} value={aspectRatio} onChange={(event) => onAspectRatioChange(event.target.value as AspectRatio)} className="min-h-9 rounded border border-[#d9dad4] bg-white px-2 text-sm">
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
          className="flex min-h-11 w-full items-center justify-center rounded-md bg-[#1e211e] px-4 py-3 text-sm font-semibold text-white hover:bg-[#343832] disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8]"
        >
          {tx(isExporting ? "Preparing result" : completeLabel)}
        </button>
      </div>
    </div>
  );
}
