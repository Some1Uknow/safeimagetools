"use client";

import { useMemo } from "react";
import { FILTER_PRESETS } from "@/lib/filters";
import { renderCompositeToCanvas } from "@/lib/render";
import { DEFAULT_ADJUSTMENTS } from "@/lib/types";
import { editorText } from "@/lib/i18n/french-editor";

interface FiltersPanelProps {
  activeFilter: string | null;
  locale?: string;
  onApplyFilter: (filterId: string) => void;
  previewImage: HTMLImageElement | null;
  visibleFilterIds?: string[];
  onComplete?: () => void;
  isExporting?: boolean;
}

export function FiltersPanel({
  activeFilter,
  locale = "en",
  onApplyFilter,
  previewImage,
  visibleFilterIds,
  onComplete,
  isExporting,
}: FiltersPanelProps) {
  const tx = (text: string) => editorText(locale, text);
  const visibleFilters = FILTER_PRESETS.filter(
    (filter) => !visibleFilterIds || visibleFilterIds.includes(filter.id),
  );

  // Generate preview thumbnails
  const filterPreviews = useMemo(() => {
    if (!previewImage) return {};

    const previews: Record<string, string> = {};
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    if (!ctx) return previews;

    const size = 80;
    const side = Math.min(previewImage.naturalWidth || previewImage.width, previewImage.naturalHeight || previewImage.height);
    const cropRect = { x: ((previewImage.naturalWidth || previewImage.width) - side)/2, y: ((previewImage.naturalHeight || previewImage.height) - side)/2, width: side, height: side };
    const thumbnail = document.createElement("canvas");
    thumbnail.width = thumbnail.height = size;
    const thumbnailCtx = thumbnail.getContext("2d");
    if (!thumbnailCtx) return previews;
    thumbnailCtx.drawImage(previewImage, cropRect.x, cropRect.y, side, side, 0, 0, size, size);
    for (const filter of FILTER_PRESETS.filter(filter => !visibleFilterIds || visibleFilterIds.includes(filter.id))) {
      renderCompositeToCanvas(canvas, {
        image: thumbnail,
        adjustments: { ...DEFAULT_ADJUSTMENTS, ...filter.adjustments },
        transform: { rotation: 0, flipX: false, flipY: false },
        drawingPaths: [], texts: [], shapes: [],
      });
      previews[filter.id] = canvas.toDataURL("image/jpeg", 0.7);
    }

    return previews;
  }, [previewImage, visibleFilterIds]);

  return (
    <div className="filter-panel flex max-h-[inherit] min-h-0 w-full flex-col border-t border-[var(--sit-line)] bg-white md:h-full md:w-full md:border-l md:border-t-0">
      {/* Header */}
      <div className="filter-panel-header flex items-center justify-between border-b border-[#e4e5df] px-3 py-2">
        <h2 className="text-sm font-semibold text-[var(--sit-ink)]">{tx("Filters")}</h2>
        {activeFilter && activeFilter !== "none" && (
          <button
            onClick={() => onApplyFilter("none")}
            className="text-xs text-[var(--sit-muted)] transition-colors hover:text-[var(--sit-ink)]"
          >
            {tx("Reset")}
          </button>
        )}
      </div>

      {/* Filter grid */}
      <div className="filter-strip min-h-0 overflow-x-auto overscroll-contain p-3 md:flex-1 md:overflow-y-auto md:p-4">
        <div className="flex gap-3 md:grid md:grid-cols-2">
          {visibleFilters.map((filter) => (
            <button
              key={filter.id}
              aria-label={tx(filter.name)}
              aria-pressed={activeFilter === filter.id}
              onClick={() => onApplyFilter(filter.id)}
              className={`
                filter-tile group relative w-20 shrink-0 md:w-auto overflow-hidden rounded-xl transition-all duration-200
                ${
                  activeFilter === filter.id ||
                  (filter.id === "none" && !activeFilter)
                    ? "ring-2 ring-gray-900 ring-offset-2"
                    : "hover:ring-1 hover:ring-gray-300"
                }
              `}
            >
              {/* Preview image */}
              <div
                data-clarity-mask="true"
                className={`${
                  "aspect-square"
                } w-full overflow-hidden bg-gray-100`}
              >
                {filterPreviews[filter.id] ? (
                  <img
                    src={filterPreviews[filter.id]}
                    alt={tx(filter.name)}
                    width={80}
                    height={80}
                    loading="lazy"
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center">
                    <div className="h-6 w-6 animate-pulse rounded-full bg-gray-200" />
                  </div>
                )}
              </div>

              {/* Label */}
              <div className="filter-label absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/60 to-transparent px-2 py-2">
                <span className="text-xs font-medium text-white">
                  {tx(filter.name)}
                </span>
              </div>

              {/* Active indicator */}
              {(activeFilter === filter.id ||
                (filter.id === "none" && !activeFilter)) && (
                <div className="filter-indicator absolute right-2 top-2 flex h-5 w-5 items-center justify-center rounded-full bg-gray-900">
                  <svg
                    className="h-3 w-3 text-white"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={3}
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M4.5 12.75l6 6 9-13.5"
                    />
                  </svg>
                </div>
              )}
            </button>
          ))}
        </div>
      </div>
      {onComplete && <div className="filter-action shrink-0 p-3 pt-0"><button type="button" onClick={onComplete} disabled={isExporting} className="min-h-11 w-full rounded-md bg-[var(--sit-accent)] px-3 text-sm font-semibold text-white disabled:opacity-50">{isExporting ? tx("Preparing result…") : tx("Create result")}</button></div>}
    </div>
  );
}
