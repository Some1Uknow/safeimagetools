export interface RedactionPoint { x: number; y: number }
export interface RedactionBox extends RedactionPoint { width: number; height: number }
export const MAX_REDACTION_BOXES = 100;
export const REDACTION_MAX_PIXELS = 12_000_000;

// Browser encoders can add fresh EXIF (notably Safari). Keep only rendering
// chunks in our newly rendered PNG; source bytes never enter this function.
export function cleanRedactionPng(bytes: Uint8Array): Uint8Array {
  const signature = [137, 80, 78, 71, 13, 10, 26, 10];
  if (!signature.every((value, index) => bytes[index] === value)) throw new Error("The browser did not create a PNG. Try another browser.");
  const keep = new Set(["IHDR", "PLTE", "IDAT", "IEND", "tRNS", "cHRM", "gAMA", "iCCP", "sRGB", "sBIT", "pHYs", "cICP", "mDCV", "cLLI"]);
  const parts = [bytes.subarray(0, 8)];
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let ended = false;
  for (let at = 8; at + 12 <= bytes.length;) {
    const end = at + view.getUint32(at) + 12;
    if (end > bytes.length) throw new Error("The PNG download could not be verified. Try again.");
    const type = String.fromCharCode(...bytes.subarray(at + 4, at + 8));
    if (keep.has(type)) parts.push(bytes.subarray(at, end));
    if (type === "IEND") { ended = end === bytes.length; break; }
    at = end;
  }
  if (!ended) throw new Error("The PNG download could not be verified. Try again.");
  const result = new Uint8Array(parts.reduce((total, part) => total + part.length, 0));
  let offset = 0;
  for (const part of parts) { result.set(part, offset); offset += part.length; }
  return result;
}

export function redactionBox(start: RedactionPoint, end: RedactionPoint, width: number, height: number): RedactionBox | null {
  if (![start.x, start.y, end.x, end.y, width, height].every(Number.isFinite) || !Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1) throw new Error("Invalid image selection.");
  if (start.x === end.x || start.y === end.y) return null;
  const left = Math.max(0, Math.min(width, Math.floor(Math.min(start.x, end.x))));
  const top = Math.max(0, Math.min(height, Math.floor(Math.min(start.y, end.y))));
  const right = Math.max(0, Math.min(width, Math.ceil(Math.max(start.x, end.x))));
  const bottom = Math.max(0, Math.min(height, Math.ceil(Math.max(start.y, end.y))));
  return right > left && bottom > top ? { x: left, y: top, width: right - left, height: bottom - top } : null;
}

export function paintRedactions(context: CanvasRenderingContext2D, boxes: readonly RedactionBox[]) {
  if (!boxes.length || boxes.length > MAX_REDACTION_BOXES) throw new Error("Add between 1 and 100 boxes before downloading.");
  // Integer bounds, opaque source-over fill, no filters or inherited transparency.
  context.save();
  try {
    context.globalAlpha = 1;
    context.globalCompositeOperation = "source-over";
    context.filter = "none";
    context.shadowBlur = 0;
    context.shadowOffsetX = context.shadowOffsetY = 0;
    context.fillStyle = "#000000";
    for (const box of boxes) {
      const safe = redactionBox(box, { x: box.x + box.width, y: box.y + box.height }, context.canvas.width, context.canvas.height);
      if (!safe || box.width <= 0 || box.height <= 0) throw new Error("Invalid image selection.");
      context.fillRect(safe.x, safe.y, safe.width, safe.height);
    }
  } finally { context.restore(); }
}
