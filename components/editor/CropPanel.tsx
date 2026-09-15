"use client";

import React from "react";
import type { AspectRatio, CropRect } from "@/lib/types";

interface CropPanelProps {
  aspectRatio: AspectRatio;
  onAspectRatioChange: (ratio: AspectRatio) => void;
  onApplyCrop: () => void;
  onCancelCrop: () => void;
  isCropActive: boolean;
  hasCropRect: boolean;
  cropRect: CropRect | null;
  allowedAspectRatios?: AspectRatio[];
  lockedAspectRatio?: AspectRatio;
  isExporting?: boolean;
}

const ASPECT_RATIOS: { value: AspectRatio; label: string; icon: React.ReactNode }[] = [
  {
    value: "free",
    label: "Free",
    icon: (
      <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <rect x="4" y="4" width="16" height="16" rx="1" strokeDasharray="4 2" />
      </svg>
    ),
  },
  {
    value: "1:1",
    label: "1:1",
    icon: (
      <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <rect x="5" y="5" width="14" height="14" rx="1" />
      </svg>
    ),
  },
  {
    value: "4:5",
    label: "4:5",
    icon: (
      <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <rect x="6" y="4.5" width="12" height="15" rx="1" />
      </svg>
    ),
  },
  {
    value: "3:4",
    label: "3:4",
    icon: (
      <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <rect x="6" y="3" width="12" height="18" rx="1" />
      </svg>
    ),
  },
  {
    value: "4:3",
    label: "4:3",
    icon: (
      <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <rect x="3" y="6" width="18" height="12" rx="1" />
      </svg>
    ),
  },
  {
    value: "16:9",
    label: "16:9",
    icon: (
      <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <rect x="2" y="7" width="20" height="10" rx="1" />
      </svg>
    ),
  },
  {
    value: "3:2",
    label: "3:2",
    icon: (
      <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <rect x="3" y="6" width="18" height="12" rx="1" />
      </svg>
    ),
  },
  {
    value: "2:3",
    label: "2:3",
    icon: (
      <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <rect x="6" y="3" width="12" height="18" rx="1" />
      </svg>
    ),
  },
  {
    value: "9:16",
    label: "9:16",
    icon: (
      <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <rect x="7" y="2" width="10" height="20" rx="1" />
      </svg>
    ),
  },
];

export function CropPanel({
  aspectRatio,
  onAspectRatioChange,
  onApplyCrop,
  onCancelCrop,
  isCropActive,
  hasCropRect,
  cropRect,
  allowedAspectRatios,
  lockedAspectRatio,
  isExporting = false,
}: CropPanelProps) {
  const visibleAspectRatios = ASPECT_RATIOS.filter(
    (ratio) => !allowedAspectRatios || allowedAspectRatios.includes(ratio.value),
  );
  const cropDimensions = cropRect
    ? `${Math.max(1, Math.round(cropRect.width))} × ${Math.max(1, Math.round(cropRect.height))} px`
    : "No crop selected";

  return (
    <div className="flex h-auto w-full flex-col border-t border-[#d9dad4] bg-white md:h-full md:w-full md:border-l md:border-t-0">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-[#e4e5df] px-4 py-3">
        <h2 className="text-sm font-semibold text-[#252925]">Crop</h2>
      {lockedAspectRatio && <span className="text-xs font-medium text-[#555a54]">{lockedAspectRatio} locked</span>}
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-3 md:p-4">
        {lockedAspectRatio ? (
          <div className="mb-4 border border-[#d9dad4] bg-[#f7f7f4] px-3 py-3">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-[#626760]">Resulting image</p>
                <p className="mt-1 font-mono text-sm font-medium tabular-nums text-[#252925]">{cropDimensions}</p>
              </div>
              <span className="text-[11px] text-[#555a54]">Live</span>
            </div>
            <p className="mt-2 text-xs leading-5 text-[#555a54]">Move or resize the locked frame on the image.</p>
          </div>
        ) : (
          <div className="mb-5">
            <h3 className="mb-3 text-xs font-medium text-[#555a54]">Aspect ratio</h3>
            <div className="grid grid-cols-4 gap-2 md:grid-cols-2">
              {visibleAspectRatios.map((ratio) => (
                <button
                  key={ratio.value}
                  onClick={() => onAspectRatioChange(ratio.value)}
                  className={`
                    flex items-center justify-center gap-1 rounded-lg px-2 py-2 transition-all md:justify-start md:gap-2 md:px-3 md:py-2.5
                    ${
                      aspectRatio === ratio.value
                        ? "bg-[#1e211e] text-white"
                        : "bg-[#f0f1ed] text-[#626760] hover:bg-[#e5e6e0] hover:text-[#252925]"
                    }
                  `}
                >
                  <span className="hidden md:block">{ratio.icon}</span>
                  <span className="text-xs font-medium md:text-sm">{ratio.label}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Action buttons */}
        <div className="flex flex-col gap-2">
          <button
            onClick={onApplyCrop}
            disabled={!hasCropRect || isExporting}
            className="flex flex-1 items-center justify-center gap-2 rounded-md bg-[#1e211e] py-2.5 text-xs font-medium text-white transition-colors hover:bg-[#343832] active:translate-y-px disabled:cursor-not-allowed disabled:opacity-50 md:w-full"
          >
            <svg
              className="h-4 w-4"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M4.5 12.75l6 6 9-13.5"
              />
            </svg>
            {isExporting ? "Preparing result" : "Apply"}
          </button>
          <button
            onClick={onCancelCrop}
            className="flex flex-1 items-center justify-center gap-2 rounded-md border border-[#d4d5cf] bg-white py-2.5 text-xs font-medium text-[#626760] transition-colors hover:bg-[#f0f1ed] hover:text-[#252925] md:w-full"
          >
            <svg
              className="h-4 w-4"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M6 18L18 6M6 6l12 12"
              />
            </svg>
            Cancel
          </button>
        </div>
      </div>

      {!lockedAspectRatio && (
        <div className="border-t border-[#e4e5df] px-4 py-3">
          <div className="flex items-center gap-2">
            <div
              className={`h-2 w-2 rounded-full ${
                isCropActive && hasCropRect ? "bg-[#4f7b56]" : "bg-[#c9ccc5]"
              }`}
            />
            <span className="text-xs text-[#555a54]">
              {isCropActive && hasCropRect
                ? "Crop area selected"
                : "Select an area on the image"}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
