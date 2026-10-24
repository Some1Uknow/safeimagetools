import type { ExportFormat } from "./types";

/** Every editing tool preserves the input format. Only converters choose a new one.
 * JPEG cutouts use PNG internally because JPEG cannot represent transparency.
 */
export function preservedOutputFormat(source: Pick<File, "type" | "name"> | null, transparency = false): ExportFormat {
  const mime = source?.type.toLowerCase();
  const extension = source?.name.split(".").pop()?.toLowerCase();
  const format: ExportFormat = mime === "image/jpeg" || mime === "image/jpg" ? "jpeg"
    : mime === "image/png" ? "png" : mime === "image/webp" ? "webp"
    : extension === "jpg" || extension === "jpeg" ? "jpeg" : extension === "webp" ? "webp" : "png";
  return transparency && format === "jpeg" ? "png" : format;
}
export const outputMime = (format: ExportFormat) => `image/${format}`;
export const outputExtension = (format: ExportFormat) => format === "jpeg" ? "jpg" : format;

/** Reject browser fallback (for example unsupported WebP silently becoming PNG). */
export function encodeCanvas(canvas: HTMLCanvasElement, format: ExportFormat): Promise<Blob> {
  return new Promise((resolve, reject) => canvas.toBlob(blob => {
    if (blob?.size && blob.type.toLowerCase() === outputMime(format)) resolve(blob);
    else reject(new Error(`Your browser could not encode this image as ${format.toUpperCase()}. Try another browser.`));
  }, outputMime(format), format === "png" ? undefined : 0.95));
}

/** AI rendering stays internal; adapt the actual downloaded bytes, not just the extension. */
export async function preserveDownloadedFormat(blob: Blob, source: Pick<File, "type" | "name"> | null, transparency = false): Promise<Blob> {
  const format = preservedOutputFormat(source, transparency);
  if (blob.type === outputMime(format)) return blob;
  const bitmap = await createImageBitmap(blob);
  const canvas = document.createElement("canvas");
  try {
    canvas.width = bitmap.width; canvas.height = bitmap.height;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Your browser could not prepare the download.");
    if (format === "jpeg") { context.fillStyle = "#ffffff"; context.fillRect(0, 0, canvas.width, canvas.height); }
    context.drawImage(bitmap, 0, 0);
    return await encodeCanvas(canvas, format);
  } finally { bitmap.close(); canvas.width = canvas.height = 0; }
}
