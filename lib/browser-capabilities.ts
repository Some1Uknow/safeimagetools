let webpEncodingSupported: boolean | undefined;

export function canEncodeWebp(): boolean {
  if (typeof document === "undefined") return false;
  if (webpEncodingSupported !== undefined) return webpEncodingSupported;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1;
  try {
    webpEncodingSupported = canvas.toDataURL("image/webp").startsWith("data:image/webp;");
  } catch {
    webpEncodingSupported = false;
  }
  return webpEncodingSupported;
}

export function supportedCanvasFormat<T extends "png" | "jpeg" | "webp">(preferred: T, fallback: T): T {
  return preferred === "webp" && !canEncodeWebp() ? fallback : preferred;
}
