export interface CircleCropValues {
  /** Horizontal centre of the circle as a percentage of the source width. */
  centerX: number;
  /** Vertical centre of the circle as a percentage of the source height. */
  centerY: number;
  /** Circle diameter as a percentage of the source's shorter side. */
  diameter: number;
  /** How much the source is magnified inside the circle. */
  zoom: number;
}

export interface CircleCropSourceRect {
  /** Square output size in whole pixels. */
  size: number;
  /** Source x coordinate sampled before scaling into the output. */
  sourceX: number;
  /** Source y coordinate sampled before scaling into the output. */
  sourceY: number;
  /** Width and height of the sampled source square. */
  sourceSize: number;
}

export const DEFAULT_CIRCLE_CROP: CircleCropValues = {
  centerX: 50,
  centerY: 50,
  diameter: 100,
  zoom: 1,
};

export const MIN_CIRCLE_DIAMETER_PERCENT = 10;
export const MIN_CIRCLE_DIAMETER_PX = 32;
export const MIN_CIRCLE_ZOOM = 1;
export const MAX_CIRCLE_ZOOM = 4;

function clamp(value: number, minimum: number, maximum: number) {
  return Math.min(maximum, Math.max(minimum, value));
}

function finiteSetting(value: unknown, fallback: number) {
  if (value === undefined || value === null || value === "") return fallback;
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

export function getMinimumCircleDiameterPercent(
  width: number,
  height: number,
) {
  const shortSide = Math.max(1, Math.min(width, height));
  return Math.min(
    100,
    Math.max(MIN_CIRCLE_DIAMETER_PERCENT, (MIN_CIRCLE_DIAMETER_PX / shortSide) * 100),
  );
}

/**
 * Clamp persisted editor values to the current source. The circle always stays
 * fully inside the image, so a drag or resize can never expose blank pixels.
 */
export function getCircleCropValues(
  settings: Record<string, unknown>,
  width: number,
  height: number,
): CircleCropValues {
  const safeWidth = Math.max(1, width);
  const safeHeight = Math.max(1, height);
  const minimumDiameter = getMinimumCircleDiameterPercent(safeWidth, safeHeight);
  const diameter = clamp(
    finiteSetting(settings.diameter, DEFAULT_CIRCLE_CROP.diameter),
    minimumDiameter,
    100,
  );
  const zoom = clamp(
    finiteSetting(settings.zoom, DEFAULT_CIRCLE_CROP.zoom),
    MIN_CIRCLE_ZOOM,
    MAX_CIRCLE_ZOOM,
  );

  const shortSide = Math.min(safeWidth, safeHeight);
  const radius = (shortSide * diameter) / 100 / 2;
  const minimumCenterX = (radius / safeWidth) * 100;
  const minimumCenterY = (radius / safeHeight) * 100;

  return {
    centerX: clamp(
      finiteSetting(settings.centerX, DEFAULT_CIRCLE_CROP.centerX),
      minimumCenterX,
      100 - minimumCenterX,
    ),
    centerY: clamp(
      finiteSetting(settings.centerY, DEFAULT_CIRCLE_CROP.centerY),
      minimumCenterY,
      100 - minimumCenterY,
    ),
    diameter,
    zoom,
  };
}

export function getCircleCropOutputSize(
  values: CircleCropValues,
  width: number,
  height: number,
) {
  const shortSide = Math.max(1, Math.min(width, height));
  return Math.min(
    shortSide,
    Math.max(1, Math.round((shortSide * values.diameter) / 100)),
  );
}

/**
 * Resolve the square source region that becomes the circular output. Zoom
 * samples a smaller part of the image while the output resolution stays tied
 * to the selected diameter.
 */
export function getCircleCropSourceRect(
  values: CircleCropValues,
  width: number,
  height: number,
): CircleCropSourceRect {
  const size = getCircleCropOutputSize(values, width, height);
  const sourceSize = Math.min(
    Math.min(width, height),
    Math.max(1, size / values.zoom),
  );
  const centerX = (values.centerX / 100) * width;
  const centerY = (values.centerY / 100) * height;
  const half = sourceSize / 2;

  return {
    size,
    sourceX: clamp(centerX - half, 0, Math.max(0, width - sourceSize)),
    sourceY: clamp(centerY - half, 0, Math.max(0, height - sourceSize)),
    sourceSize,
  };
}

export function drawCircleCrop(
  context: CanvasRenderingContext2D,
  source: CanvasImageSource,
  values: CircleCropValues,
  width: number,
  height: number,
  outputSize = getCircleCropOutputSize(values, width, height),
) {
  const rect = getCircleCropSourceRect(values, width, height);
  context.save();
  context.clearRect(0, 0, outputSize, outputSize);
  context.beginPath();
  context.arc(outputSize / 2, outputSize / 2, outputSize / 2, 0, Math.PI * 2);
  context.clip();
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = "high";
  context.drawImage(
    source,
    rect.sourceX,
    rect.sourceY,
    rect.sourceSize,
    rect.sourceSize,
    0,
    0,
    outputSize,
    outputSize,
  );
  context.restore();
}
