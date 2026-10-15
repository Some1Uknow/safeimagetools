// Shared browser/server dimensions; image processing and downloads retain source aspect ratio.
export const IMAGE_PREVIEW = Object.freeze({ maxEdge: 900, scale: 0.65 });

export function previewDimensions(width: number, height: number) {
  const scale = Math.min(IMAGE_PREVIEW.scale, IMAGE_PREVIEW.maxEdge / Math.max(width, height));
  return { width: Math.max(1, Math.floor(width * scale)), height: Math.max(1, Math.floor(height * scale)) };
}
