"use client";

import React from "react";
import type { AspectRatio } from "@/lib/types";

interface CropPanelProps {
  aspectRatio: AspectRatio;
  onAspectRatioChange: (ratio: AspectRatio) => void;
  onApplyCrop: () => void;
  onCancelCrop: () => void;
  isCropActive: boolean;
  hasCropRect: boolean;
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
  allowedAspectRatios,
  lockedAspectRatio,
  isExporting = false,
}: CropPanelProps) {
  const visibleAspectRatios = ASPECT_RATIOS.filter(
    (ratio) => !allowedAspectRatios || allowedAspectRatios.includes(ratio.value),
  );

  return (
    <div className="flex h-auto w-full flex-col border-t border-[#d9dad4] bg-white md:h-full md:w-full md:border-l md:border-t-0">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-[#e4e5df] px-4 py-3">
        <h2 className="text-sm font-semibold text-[#252925]">Crop</h2>
        {lockedAspectRatio && <span className="text-xs font-medium text-[#737770]">{lockedAspectRatio}</span>}
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-3 md:p-4">
        {/* Aspect ratio */}
        <div className="mb-5">
          {!lockedAspectRatio && <h3 className="mb-3 text-xs font-medium text-[#737770]">Aspect ratio</h3>}
          <div className="grid grid-cols-4 gap-2 md:grid-cols-2">
            {visibleAspectRatios.map((ratio) => (
              <button
                key={ratio.value}
                onClick={() => onAspectRatioChange(ratio.value)}
                disabled={Boolean(lockedAspectRatio)}
                className={`
                  flex items-center justify-center md:justify-start gap-1 md:gap-2 rounded-lg px-2 md:px-3 py-2 md:py-2.5 transition-all
                  ${
                    aspectRatio === ratio.value
                      ? "bg-[#1e211e] text-white"
                      : "bg-[#f0f1ed] text-[#626760] hover:bg-[#e5e6e0] hover:text-[#252925]"
                  }
                  disabled:cursor-default
                `}
              >
                <span className="hidden md:block">{ratio.icon}</span>
                <span className="text-xs md:text-sm font-medium">{ratio.label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Action buttons */}
        <div className="flex md:flex-col gap-2 md:space-y-2">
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

      <div className="border-t border-[#e4e5df] px-4 py-3">
        <div className="flex items-center gap-2">
          <div
            className={`h-2 w-2 rounded-full ${
              isCropActive && hasCropRect ? "bg-[#4f7b56]" : "bg-[#c9ccc5]"
            }`}
          />
          <span className="text-xs text-[#737770]">
            {isCropActive && hasCropRect
              ? "Crop area selected"
              : "Select an area on the image"}
          </span>
        </div>
      </div>
    </div>
  );
}
