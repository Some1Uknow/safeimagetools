"use client";
import { useI18n } from "../i18n/I18nProvider";


import React, { useRef, useCallback, useEffect, useState } from "react";
import { DEFAULT_ADJUSTMENTS } from "@/lib/types";
import type { Adjustments } from "@/lib/types";

interface AdjustmentsPanelProps {
  adjustments: Adjustments;
  onAdjustmentsChange: (adjustments: Partial<Adjustments>) => void;
  onRotate: (degrees: number) => void;
  onFlipX: () => void;
  onFlipY: () => void;
  visibleAdjustmentKeys?: Array<keyof Adjustments>;
  showTransform?: boolean;
  onComplete?: () => void;
  isExporting?: boolean;
}

interface SliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
}

function Slider({ label, value, min, max, onChange }: SliderProps) {
  const { tx } = useI18n();

  const rafRef = useRef<number | null>(null);
  const lastCommittedValue = useRef(value);

  // Keep the RAF guard aligned with external changes such as Reset All or a preset.
  useEffect(() => {
    lastCommittedValue.current = value;
  }, [value]);
  
  const handleChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const newValue = Number(e.target.value);
    
    // Cancel any pending RAF
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
    }
    
    // Use requestAnimationFrame to batch updates and sync with display refresh
    rafRef.current = requestAnimationFrame(() => {
      // Only commit if value actually changed
      if (newValue !== lastCommittedValue.current) {
        lastCommittedValue.current = newValue;
        onChange(newValue);
      }
    });
  }, [onChange]);
  
  // Cleanup RAF on unmount
  useEffect(() => {
    return () => {
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current);
      }
    };
  }, []);
  
  const percentage = ((value - min) / (max - min)) * 100;
  const isCenter = min < 0;

  return (
    <div className="group">
      <div className="mb-2 flex items-center justify-between">
        <span className="text-xs font-medium text-gray-600">{tx(label)}</span>
        <span className="text-xs tabular-nums text-gray-400">{tx(value)}</span>
      </div>
      <div className="relative h-11 w-full">
        <div className="pointer-events-none absolute top-1/2 h-1.5 w-full rounded-full bg-gray-200" />
        {/* Track fill */}
        <div
          className="absolute top-1/2 h-1.5 rounded-full bg-gray-900"
          style={{
            left: isCenter ? "50%" : "0%",
            width: isCenter
              ? `${Math.abs(percentage - 50)}%`
              : `${percentage}%`,
              transform: isCenter && value < 0 ? "translateX(-100%)" : "none",
          }}
        />
        {/* Input */}
        <input
        aria-label={tx(label)}
          type="range"
          min={min}
          max={max}
          value={value}
          onChange={handleChange}
          className="absolute inset-0 h-11 w-full cursor-pointer appearance-none bg-transparent [&::-webkit-slider-thumb]:h-3.5 [&::-webkit-slider-thumb]:w-3.5 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-gray-900 [&::-webkit-slider-thumb]:shadow-sm [&::-webkit-slider-thumb]:transition-transform [&::-webkit-slider-thumb]:hover:scale-110"
        />
      </div>

    </div>
  );
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  const { tx } = useI18n();

  return <h3 className="mb-3 text-xs font-medium text-[#555a54]">{tx(children)}</h3>;
}

function ActionButton({
  onClick,
  children,
  title,
}: {
  onClick: () => void;
  children: React.ReactNode;
  title: string;
}) {
  const { tx } = useI18n();

  return (
    <button
      onClick={onClick}
      title={tx(title)}
      className="flex h-10 w-10 items-center justify-center rounded-lg bg-gray-100 text-gray-600 transition-all hover:bg-gray-200 hover:text-gray-900"
    >
      {tx(children)}
    </button>
  );
}

export function AdjustmentsPanel({
  adjustments,
  onAdjustmentsChange,
  onRotate,
  onFlipX,
  onFlipY,
  visibleAdjustmentKeys,
  showTransform = true,
  onComplete,
  isExporting,
}: AdjustmentsPanelProps) {
  const { t, tx } = useI18n();

  const [selectedAdjustment, setSelectedAdjustment] = useState<keyof Adjustments>("brightness");
  const handleAdjustmentChange = (key: keyof Adjustments, value: number) => {
    onAdjustmentsChange({ [key]: value });
  };

  const handleResetAdjustments = () => {
    onAdjustmentsChange(DEFAULT_ADJUSTMENTS);
  };

  const adjustmentSliders: {
    key: keyof Adjustments;
    label: string;
    min: number;
    max: number;
  }[] = [
    { key: "exposure", label: "Exposure", min: -100, max: 100 },
    { key: "brightness", label: "Brightness", min: -100, max: 100 },
    { key: "contrast", label: "Contrast", min: -100, max: 100 },
    { key: "highlights", label: "Highlights", min: -100, max: 100 },
    { key: "shadows", label: "Shadows", min: -100, max: 100 },
    { key: "saturation", label: "Saturation", min: -100, max: 100 },
    { key: "vibrance", label: "Vibrance", min: -100, max: 100 },
    { key: "temperature", label: "Temperature", min: -100, max: 100 },
    { key: "tint", label: "Tint", min: -100, max: 100 },
    { key: "hue", label: "Hue", min: -180, max: 180 },
    { key: "sharpness", label: "Sharpness", min: 0, max: 100 },
    { key: "blur", label: "Blur", min: 0, max: 100 },
    { key: "vignette", label: "Vignette", min: 0, max: 100 },
    { key: "sepia", label: "Sepia", min: 0, max: 100 },
    { key: "grayscale", label: "Grayscale", min: 0, max: 100 },
    { key: "invert", label: "Invert", min: 0, max: 100 },
  ];

  const visibleSliders = adjustmentSliders.filter(
    (slider) => !visibleAdjustmentKeys || visibleAdjustmentKeys.includes(slider.key),
  );
  const lightSliders = visibleSliders.filter((slider) =>
    ["exposure", "brightness", "contrast", "highlights", "shadows"].includes(slider.key),
  );
  const colorSliders = visibleSliders.filter((slider) =>
    ["saturation", "vibrance", "temperature", "tint", "hue"].includes(slider.key),
  );
  const effectSliders = visibleSliders.filter((slider) =>
    ["sharpness", "blur", "vignette", "sepia", "grayscale", "invert"].includes(slider.key),
  );

  const renderSliderSection = (
    title: string | null,
    sliders: typeof adjustmentSliders,
  ) => {

    if (sliders.length === 0) return null;

    return (
      <div className="mb-1 md:mb-6">
        {title && <SectionTitle>{tx(title)}</SectionTitle>}
        <div className="space-y-3 md:space-y-4">
          {sliders.map((slider) => (
            <Slider
              key={slider.key}
              label={slider.label}
              value={adjustments[slider.key]}
              min={slider.min}
              max={slider.max}
              onChange={(value) => handleAdjustmentChange(slider.key, value)}
            />
          ))}
        </div>
      </div>
    );
  };

  return (
    <div className="flex max-h-[inherit] min-h-0 w-full flex-col border-t border-[#d9dad4] bg-white md:h-full md:w-full md:border-l md:border-t-0">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-[#e4e5df] px-3 py-2">
        <h2 className="text-sm font-semibold text-[#252925]">{t("m_d4c74ac02d25210f")}</h2>
        <button
          onClick={handleResetAdjustments}
          className="text-xs text-[#555a54] transition-colors hover:text-[#252925]"
        >
          {tx(visibleSliders.length === 1 ? "Reset" : "Reset all")}
        </button>
      </div>

      {/* Content */}
      <div className="min-h-0 overflow-y-auto overscroll-contain p-3 md:flex-1 md:p-4">
        <div className="md:hidden">
          {visibleSliders.length > 1 && <select aria-label={t("m_c416069b7f61a4a6")} className="mb-2 min-h-11 w-full rounded border border-[#cfd1ca] bg-white px-2 text-base" value={visibleSliders.some(slider => slider.key === selectedAdjustment) ? selectedAdjustment : visibleSliders[0]?.key} onChange={event => setSelectedAdjustment(event.target.value as keyof Adjustments)}>
            {visibleSliders.map(slider => <option key={slider.key} value={slider.key}>{tx(slider.label)}</option>)}
          </select>}
          {tx(renderSliderSection(null, [visibleSliders.find(slider => slider.key === selectedAdjustment) ?? visibleSliders[0]].filter(Boolean)))}
        </div>
        <div>
        {/* Transform section */}
        {showTransform && (
          <div className="mb-1 md:mb-6">
            <SectionTitle>{t("m_d2d68041b53daa75")}</SectionTitle>
            <div className="flex items-center gap-2">
              <ActionButton onClick={() => onRotate(-90)} title={t("m_1e8977c24ee39b44")}>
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
                  d="M15 15l-6 6m0 0l-6-6m6 6V9a6 6 0 0112 0v3"
                />
              </svg>
              </ActionButton>
              <ActionButton onClick={() => onRotate(90)} title={t("m_d2f1321248875601")}>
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
                  d="M9 15l6 6m0 0l6-6m-6 6V9a6 6 0 00-12 0v3"
                />
              </svg>
              </ActionButton>
              <ActionButton onClick={onFlipX} title={t("m_7bb5bf753e0dd431")}>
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
                  d="M7.5 21L3 16.5m0 0L7.5 12M3 16.5h13.5m0-13.5L21 7.5m0 0L16.5 12M21 7.5H7.5"
                />
              </svg>
              </ActionButton>
              <ActionButton onClick={onFlipY} title={t("m_06d6fcadf22e2572")}>
              <svg
                className="h-4 w-4 rotate-90"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M7.5 21L3 16.5m0 0L7.5 12M3 16.5h13.5m0-13.5L21 7.5m0 0L16.5 12M21 7.5H7.5"
                />
              </svg>
              </ActionButton>
            </div>
          </div>
        )}

        </div>
        <div className="hidden md:block">
        {/* Light section */}
        {tx(renderSliderSection(visibleSliders.length === 1 ? null : "Light", lightSliders))}

        {/* Color section */}
        {tx(renderSliderSection("Color", colorSliders))}

        {/* Effects section */}
        {tx(renderSliderSection("Effects", effectSliders))}
        </div>
      </div>
      {onComplete && <div className="shrink-0 p-3 pt-0"><button type="button" onClick={onComplete} disabled={isExporting} className="min-h-11 w-full rounded-md bg-[#1e211e] px-3 text-sm font-semibold text-white disabled:opacity-50">{tx(isExporting ? "Preparing result…" : "Create result")}</button></div>}
    </div>
  );
}
