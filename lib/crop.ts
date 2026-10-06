import type { AspectRatio, CropRect } from "./types";

export type CropHandle = "nw" | "n" | "ne" | "e" | "se" | "s" | "sw" | "w" | "move";

export interface CropPoint {
  x: number;
  y: number;
}

export interface CropBounds {
  width: number;
  height: number;
}

export function hitTestCropHandle(rect: CropRect, point: CropPoint, imagePerCssPixel: number): CropHandle | null {
  const inside = point.x >= rect.x && point.x <= rect.x + rect.width &&
    point.y >= rect.y && point.y <= rect.y + rect.height;
  // Leave a move region inside even a very small frame. Touch targets outside
  // the frame remain generous, and the nearest handle wins when they overlap.
  const radius = inside
    ? Math.min(24 * imagePerCssPixel, Math.min(rect.width, rect.height) / 4)
    : 24 * imagePerCssPixel;
  const handles: Array<{ x: number; y: number; name: Exclude<CropHandle, "move"> }> = [
    { x: rect.x, y: rect.y, name: "nw" },
    { x: rect.x + rect.width / 2, y: rect.y, name: "n" },
    { x: rect.x + rect.width, y: rect.y, name: "ne" },
    { x: rect.x + rect.width, y: rect.y + rect.height / 2, name: "e" },
    { x: rect.x + rect.width, y: rect.y + rect.height, name: "se" },
    { x: rect.x + rect.width / 2, y: rect.y + rect.height, name: "s" },
    { x: rect.x, y: rect.y + rect.height, name: "sw" },
    { x: rect.x, y: rect.y + rect.height / 2, name: "w" },
  ];
  const nearest = handles.map(handle => ({ ...handle, distance: Math.hypot(point.x - handle.x, point.y - handle.y) }))
    .sort((a, b) => a.distance - b.distance)[0];
  return nearest.distance <= radius ? nearest.name : inside ? "move" : null;
}

const RATIO_VALUES: Record<Exclude<AspectRatio, "free">, number> = {
  "1:1": 1,
  "4:5": 4 / 5,
  "16:9": 16 / 9,
  "9:16": 9 / 16,
  "4:3": 4 / 3,
  "3:4": 3 / 4,
  "3:2": 3 / 2,
  "2:3": 2 / 3,
};

export function getAspectRatioValue(aspectRatio: AspectRatio): number | null {
  return aspectRatio === "free" ? null : RATIO_VALUES[aspectRatio];
}

export function createInitialCropRect(
  image: Pick<HTMLImageElement, "naturalWidth" | "naturalHeight" | "width" | "height">,
  aspectRatio: AspectRatio,
): CropRect | null {
  const ratio = getAspectRatioValue(aspectRatio);
  if (!ratio) return null;

  const imageWidth = image.naturalWidth || image.width;
  const imageHeight = image.naturalHeight || image.height;
  if (!imageWidth || !imageHeight) return null;

  const maxWidth = imageWidth * 0.84;
  const maxHeight = imageHeight * 0.84;
  let width = maxWidth;
  let height = width / ratio;

  if (height > maxHeight) {
    height = maxHeight;
    width = height * ratio;
  }

  return {
    x: (imageWidth - width) / 2,
    y: (imageHeight - height) / 2,
    width,
    height,
  };
}

const MIN_CROP_SIZE = 24;

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

function normalizeRect(rect: CropRect, bounds: CropBounds, minSize = MIN_CROP_SIZE): CropRect {
  const widthLimit = Math.max(minSize, bounds.width);
  const heightLimit = Math.max(minSize, bounds.height);
  const width = clamp(rect.width, minSize, widthLimit);
  const height = clamp(rect.height, minSize, heightLimit);

  return {
    x: clamp(rect.x, 0, Math.max(0, bounds.width - width)),
    y: clamp(rect.y, 0, Math.max(0, bounds.height - height)),
    width,
    height,
  };
}

function fitRatioRect(
  rect: CropRect,
  handle: Exclude<CropHandle, "move">,
  ratio: number,
  bounds: CropBounds,
  minSize: number,
): CropRect {
  const safeRatio = Math.max(0.01, ratio);
  const horizontal = handle.includes("e") || handle.includes("w");
  const vertical = handle.includes("n") || handle.includes("s");
  const centerX = rect.x + rect.width / 2;
  const centerY = rect.y + rect.height / 2;

  let width = rect.width;
  let height = rect.height;
  let x = rect.x;
  let y = rect.y;

  if (horizontal && vertical) {
    const anchorX = handle.includes("w") ? rect.x + rect.width : rect.x;
    const anchorY = handle.includes("n") ? rect.y + rect.height : rect.y;
    width = Math.max(rect.width, rect.height * safeRatio);
    height = width / safeRatio;
    x = handle.includes("w") ? anchorX - width : anchorX;
    y = handle.includes("n") ? anchorY - height : anchorY;
  } else if (horizontal) {
    width = Math.max(rect.width, minSize);
    height = width / safeRatio;
    x = handle.includes("w") ? rect.x + rect.width - width : rect.x;
    y = centerY - height / 2;
  } else if (vertical) {
    height = Math.max(rect.height, minSize);
    width = height * safeRatio;
    x = centerX - width / 2;
    y = handle.includes("n") ? rect.y + rect.height - height : rect.y;
  }

  const maxWidthForBounds = Math.min(bounds.width, bounds.height * safeRatio);
  width = Math.min(width, maxWidthForBounds);
  height = width / safeRatio;

  if (horizontal && vertical) {
    const maxWidthFromAnchorX = handle.includes("w") ? x + width : bounds.width - x;
    const maxHeightFromAnchorY = handle.includes("n") ? y + height : bounds.height - y;
    const availableWidth = Math.min(
      Math.max(0, maxWidthFromAnchorX),
      Math.max(0, maxHeightFromAnchorY) * safeRatio,
    );
    width = Math.min(width, availableWidth);
    height = width / safeRatio;
    x = handle.includes("w") ? rect.x + rect.width - width : rect.x;
    y = handle.includes("n") ? rect.y + rect.height - height : rect.y;
  } else if (horizontal) {
    const centeredHeightLimit = Math.min(centerY, bounds.height - centerY) * 2;
    width = Math.min(width, centeredHeightLimit * safeRatio);
    height = width / safeRatio;
    x = handle.includes("w") ? rect.x + rect.width - width : rect.x;
    y = centerY - height / 2;
  } else if (vertical) {
    const centeredWidthLimit = Math.min(centerX, bounds.width - centerX) * 2;
    width = Math.min(width, centeredWidthLimit);
    height = width / safeRatio;
    x = centerX - width / 2;
    y = handle.includes("n") ? rect.y + rect.height - height : rect.y;
  }

  const fitted = normalizeRect({ x, y, width, height }, bounds, minSize);
  const fittedHeight = fitted.width / safeRatio;
  if (fittedHeight <= bounds.height && fittedHeight >= minSize) {
    return normalizeRect({ ...fitted, height: fittedHeight }, bounds, minSize);
  }

  const fallbackWidth = Math.min(bounds.width, bounds.height * safeRatio);
  const fallbackHeight = fallbackWidth / safeRatio;
  return {
    x: (bounds.width - fallbackWidth) / 2,
    y: (bounds.height - fallbackHeight) / 2,
    width: fallbackWidth,
    height: fallbackHeight,
  };
}

export function createCropRectFromDrag(
  start: CropPoint,
  current: CropPoint,
  ratio: number | null,
  bounds: CropBounds,
  minSize = MIN_CROP_SIZE,
): CropRect {
  const startX = clamp(start.x, 0, bounds.width);
  const startY = clamp(start.y, 0, bounds.height);
  const currentX = clamp(current.x, 0, bounds.width);
  const currentY = clamp(current.y, 0, bounds.height);

  let width = Math.abs(currentX - startX);
  let height = Math.abs(currentY - startY);
  const directionX = currentX >= startX ? 1 : -1;
  const directionY = currentY >= startY ? 1 : -1;

  if (ratio) {
    const widthFromPointer = width;
    const heightFromPointer = height;
    if (widthFromPointer >= heightFromPointer * ratio) {
      width = widthFromPointer;
      height = width / ratio;
    } else {
      height = heightFromPointer;
      width = height * ratio;
    }

    const maxWidth = directionX > 0 ? bounds.width - startX : startX;
    const maxHeight = directionY > 0 ? bounds.height - startY : startY;
    const widthLimit = Math.min(maxWidth, maxHeight * ratio);
    width = Math.min(width, widthLimit);
    height = width / ratio;
  }

  if (!ratio) {
    width = Math.min(width, directionX > 0 ? bounds.width - startX : startX);
    height = Math.min(height, directionY > 0 ? bounds.height - startY : startY);
  }

  const rect = {
    x: directionX > 0 ? startX : startX - width,
    y: directionY > 0 ? startY : startY - height,
    width,
    height,
  };

  return normalizeRect(rect, bounds, minSize);
}

export function resizeCropRect(
  initial: CropRect,
  handle: CropHandle,
  delta: CropPoint,
  ratio: number | null,
  bounds: CropBounds,
  minSize = MIN_CROP_SIZE,
): CropRect {
  const start = normalizeRect(initial, bounds, minSize);
  if (handle === "move") {
    return normalizeRect(
      {
        ...start,
        x: start.x + delta.x,
        y: start.y + delta.y,
      },
      bounds,
      minSize,
    );
  }

  const left = handle.includes("w")
    ? start.x + delta.x
    : start.x;
  const right = handle.includes("e")
    ? start.x + start.width + delta.x
    : start.x + start.width;
  const top = handle.includes("n")
    ? start.y + delta.y
    : start.y;
  const bottom = handle.includes("s")
    ? start.y + start.height + delta.y
    : start.y + start.height;

  const candidate = {
    x: Math.min(left, right),
    y: Math.min(top, bottom),
    width: Math.abs(right - left),
    height: Math.abs(bottom - top),
  };

  if (!ratio) return normalizeRect(candidate, bounds, minSize);
  return fitRatioRect(candidate, handle, ratio, bounds, minSize);
}
