/**
 * Geometry and print-sheet maths for the passport photo maker.
 *
 * Everything here is pure: millimetre/inch to pixel conversion, copy-fit
 * calculations, grid placement and JFIF print-density stamping. The browser
 * island only draws and encodes; it never decides sizes on its own.
 */

export const PRINT_DPI = 300;
const MM_PER_INCH = 25.4;

/** Upper bound on a single sheet render so a runaway control cannot freeze the tab. */
export const MAX_SHEET_PIXELS = 30_000_000;
export const MAX_COPIES = 40;

export interface PrintSizePreset {
  id: string;
  label: string;
  shortLabel: string;
  widthMm: number;
  heightMm: number;
  hint: string;
}

/**
 * Dimension presets only. The labels name a physical print size, not a
 * government requirement, and no preset claims official acceptance.
 */
export const PRINT_SIZE_PRESETS: readonly PrintSizePreset[] = [
  {
    id: "2x2in",
    label: "2 × 2 in (50.8 × 50.8 mm)",
    shortLabel: "2 × 2 in",
    widthMm: 50.8,
    heightMm: 50.8,
    hint: "50.8 × 50.8 mm",
  },
  {
    id: "35x45mm",
    label: "35 × 45 mm",
    shortLabel: "35 × 45 mm",
    widthMm: 35,
    heightMm: 45,
    hint: "35 × 45 mm",
  },
  {
    id: "50x70mm",
    label: "50 × 70 mm",
    shortLabel: "50 × 70 mm",
    widthMm: 50,
    heightMm: 70,
    hint: "50 × 70 mm",
  },
];

export interface SheetPreset {
  id: string;
  label: string;
  shortLabel: string;
  widthMm: number;
  heightMm: number;
}

export const SHEET_PRESETS: readonly SheetPreset[] = [
  { id: "4x6in", label: "4 × 6 in photo paper (101.6 × 152.4 mm)", shortLabel: "4 × 6 in", widthMm: 101.6, heightMm: 152.4 },
  { id: "a4", label: "A4 paper (210 × 297 mm)", shortLabel: "A4", widthMm: 210, heightMm: 297 },
];

/** Editable ranges. They keep a mistyped dimension from producing a broken sheet. */
export const MIN_PHOTO_MM = 10;
export const MAX_PHOTO_MM = 210;
export const MIN_MARGIN_MM = 0;
export const MAX_MARGIN_MM = 30;
export const MIN_GAP_MM = 0;
export const MAX_GAP_MM = 20;

export function mmToPx(mm: number, dpi: number = PRINT_DPI) {
  return Math.round((mm / MM_PER_INCH) * dpi);
}

export function pxToMm(px: number, dpi: number = PRINT_DPI) {
  return (px / dpi) * MM_PER_INCH;
}

export function formatMm(value: number) {
  return Number.isInteger(value) ? `${value}` : value.toFixed(1).replace(/\.0$/, "");
}

export function formatInches(widthMm: number, heightMm: number) {
  const format = (mm: number) => (mm / MM_PER_INCH).toFixed(2).replace(/0$/, "").replace(/\.0$/, "");
  return `${format(widthMm)} × ${format(heightMm)} in`;
}

export function findPrintSizePreset(id: string) {
  return PRINT_SIZE_PRESETS.find((preset) => preset.id === id);
}

export function findSheetPreset(id: string) {
  return SHEET_PRESETS.find((preset) => preset.id === id);
}

/** The preset that exactly matches a manual width/height pair, if any. */
export function matchPrintSizePreset(widthMm: number, heightMm: number) {
  return PRINT_SIZE_PRESETS.find(
    (preset) => Math.abs(preset.widthMm - widthMm) < 0.05 && Math.abs(preset.heightMm - heightMm) < 0.05,
  );
}

export function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

export interface SheetLayoutInput {
  sheetWidthMm: number;
  sheetHeightMm: number;
  photoWidthMm: number;
  photoHeightMm: number;
  marginMm: number;
  gapMm: number;
  requestedCopies: number;
  dpi?: number;
}

export interface SheetPosition {
  x: number;
  y: number;
}

export interface SheetLayout {
  dpi: number;
  sheetWidthPx: number;
  sheetHeightPx: number;
  photoWidthPx: number;
  photoHeightPx: number;
  marginPx: number;
  gapPx: number;
  usableWidthPx: number;
  usableHeightPx: number;
  columns: number;
  rows: number;
  /** Maximum copies the sheet can hold at this size and spacing. */
  capacity: number;
  /** How many copies the user asked for, clamped to the supported range. */
  requested: number;
  /** How many copies are actually placed. Never more than `capacity`. */
  placed: number;
  /** False when the requested count is larger than the sheet can hold. */
  fits: boolean;
  /** False when not even one copy fits at this size and spacing. */
  possible: boolean;
  /** Top-left corner of every placed copy, in sheet pixels. */
  positions: SheetPosition[];
}

/**
 * Lay out as many copies as genuinely fit.
 *
 * Copies are drawn at their exact print size and never stretched, cropped or
 * overlapped. Rows are centred horizontally inside the margins and the placed
 * block is centred vertically, so a partial sheet stays balanced.
 */
export function computeSheetLayout(input: SheetLayoutInput): SheetLayout {
  const dpi = input.dpi ?? PRINT_DPI;
  const sheetWidthPx = mmToPx(input.sheetWidthMm, dpi);
  const sheetHeightPx = mmToPx(input.sheetHeightMm, dpi);
  const photoWidthPx = Math.max(1, mmToPx(input.photoWidthMm, dpi));
  const photoHeightPx = Math.max(1, mmToPx(input.photoHeightMm, dpi));
  const marginPx = Math.max(0, mmToPx(input.marginMm, dpi));
  const gapPx = Math.max(0, mmToPx(input.gapMm, dpi));
  const usableWidthPx = Math.max(0, sheetWidthPx - marginPx * 2);
  const usableHeightPx = Math.max(0, sheetHeightPx - marginPx * 2);

  const requested = clamp(Math.round(input.requestedCopies) || 1, 1, MAX_COPIES);
  const columns = Math.max(0, Math.floor((usableWidthPx + gapPx) / (photoWidthPx + gapPx)));
  const rows = Math.max(0, Math.floor((usableHeightPx + gapPx) / (photoHeightPx + gapPx)));
  const capacity = columns * rows;
  const placed = Math.min(requested, capacity);
  const positions: SheetPosition[] = [];

  if (placed > 0) {
    const rowsUsed = Math.ceil(placed / columns);
    const blockHeightPx = rowsUsed * photoHeightPx + (rowsUsed - 1) * gapPx;
    const startY = marginPx + Math.floor((usableHeightPx - blockHeightPx) / 2);

    for (let index = 0; index < placed; index += 1) {
      const row = Math.floor(index / columns);
      const column = index % columns;
      const copiesInRow = Math.min(columns, placed - row * columns);
      const rowWidthPx = copiesInRow * photoWidthPx + (copiesInRow - 1) * gapPx;
      const startX = marginPx + Math.floor((usableWidthPx - rowWidthPx) / 2);
      positions.push({
        x: startX + column * (photoWidthPx + gapPx),
        y: startY + row * (photoHeightPx + gapPx),
      });
    }
  }

  return {
    dpi,
    sheetWidthPx,
    sheetHeightPx,
    photoWidthPx,
    photoHeightPx,
    marginPx,
    gapPx,
    usableWidthPx,
    usableHeightPx,
    columns,
    rows,
    capacity,
    requested,
    placed,
    fits: capacity >= requested,
    possible: capacity > 0,
    positions,
  };
}

/** The largest copy count this sheet supports, used to hint users before they ask. */
export function getSheetCapacity(input: Omit<SheetLayoutInput, "requestedCopies">) {
  return computeSheetLayout({ ...input, requestedCopies: 1 }).capacity;
}

export interface CropView {
  /** Source rectangle, in natural image pixels, that the frame currently shows. */
  sourceX: number;
  sourceY: number;
  sourceWidth: number;
  sourceHeight: number;
}

/**
 * Resolve the visible source rectangle for a fixed-aspect crop frame.
 *
 * `zoom` never drops below 1, so the frame can never show more than the image
 * holds, and the offsets are clamped so no empty area is ever exported.
 */
export function getCropView(
  imageWidth: number,
  imageHeight: number,
  aspect: number,
  zoom: number,
  offsetX: number,
  offsetY: number,
): CropView {
  const safeAspect = Math.max(0.01, aspect);
  const safeZoom = Math.max(1, zoom);
  const baseWidth = Math.min(imageWidth, imageHeight * safeAspect);
  const sourceWidth = baseWidth / safeZoom;
  const sourceHeight = sourceWidth / safeAspect;
  const maxX = Math.max(0, imageWidth - sourceWidth);
  const maxY = Math.max(0, imageHeight - sourceHeight);

  return {
    sourceX: clamp(offsetX, 0, maxX),
    sourceY: clamp(offsetY, 0, maxY),
    sourceWidth,
    sourceHeight,
  };
}

/** Centre the frame on the image at the given zoom. */
export function getCenteredOffset(imageWidth: number, imageHeight: number, aspect: number, zoom: number) {
  const view = getCropView(imageWidth, imageHeight, aspect, zoom, 0, 0);
  return {
    offsetX: Math.max(0, (imageWidth - view.sourceWidth) / 2),
    offsetY: Math.max(0, (imageHeight - view.sourceHeight) / 2),
  };
}

/**
 * Write a 300 PPI print density into a JPEG.
 *
 * Browsers export canvas JPEGs without a meaningful pixel density, so the
 * density is stamped afterwards: an existing JFIF APP0 segment is updated in
 * place, and one is inserted after the SOI marker when the encoder omitted it.
 * This records the intended print size; it does not make a printer accurate.
 */
export function stampJpegDensity(bytes: Uint8Array, dpi: number = PRINT_DPI): Uint8Array {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return bytes;

  let offset = 2;
  while (offset + 4 <= bytes.length) {
    if (bytes[offset] !== 0xff) break;
    const marker = bytes[offset + 1];
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd9)) {
      offset += 2;
      continue;
    }
    if (marker === 0xda) break;

    const length = (bytes[offset + 2] << 8) | bytes[offset + 3];
    if (length < 2 || offset + 2 + length > bytes.length) break;

    const isJfifApp0 =
      marker === 0xe0 &&
      length >= 16 &&
      bytes[offset + 4] === 0x4a &&
      bytes[offset + 5] === 0x46 &&
      bytes[offset + 6] === 0x49 &&
      bytes[offset + 7] === 0x46 &&
      bytes[offset + 8] === 0x00;

    if (isJfifApp0) {
      const patched = new Uint8Array(bytes);
      patched[offset + 11] = 1; // density units: dots per inch
      patched[offset + 12] = (dpi >> 8) & 0xff;
      patched[offset + 13] = dpi & 0xff;
      patched[offset + 14] = (dpi >> 8) & 0xff;
      patched[offset + 15] = dpi & 0xff;
      return patched;
    }

    offset += 2 + length;
  }

  const segment = new Uint8Array([
    0xff, 0xe0, 0x00, 0x10,
    0x4a, 0x46, 0x49, 0x46, 0x00,
    0x01, 0x01, 0x01,
    (dpi >> 8) & 0xff, dpi & 0xff,
    (dpi >> 8) & 0xff, dpi & 0xff,
    0x00, 0x00,
  ]);
  const stamped = new Uint8Array(bytes.length + segment.length);
  stamped.set(bytes.subarray(0, 2), 0);
  stamped.set(segment, 2);
  stamped.set(bytes.subarray(2), 2 + segment.length);
  return stamped;
}

/** Read the JFIF density back out of a JPEG, in dots per inch. */
export function readJpegDensity(bytes: Uint8Array): number | null {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
  let offset = 2;
  while (offset + 4 <= bytes.length) {
    if (bytes[offset] !== 0xff) return null;
    const marker = bytes[offset + 1];
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd9)) {
      offset += 2;
      continue;
    }
    if (marker === 0xda) return null;
    const length = (bytes[offset + 2] << 8) | bytes[offset + 3];
    if (length < 2 || offset + 2 + length > bytes.length) return null;
    if (marker === 0xe0 && length >= 16 && bytes[offset + 4] === 0x4a && bytes[offset + 5] === 0x46 && bytes[offset + 6] === 0x49 && bytes[offset + 7] === 0x46 && bytes[offset + 8] === 0x00) {
      if (bytes[offset + 11] !== 1) return null;
      return (bytes[offset + 12] << 8) | bytes[offset + 13];
    }
    offset += 2 + length;
  }
  return null;
}

export function photoFilename(widthPx: number, heightPx: number) {
  return `passport-photo-${widthPx}x${heightPx}.jpg`;
}

export function sheetFilename(sheetId: string, copies: number) {
  return `passport-photo-sheet-${sheetId}-${copies}-copies.jpg`;
}
