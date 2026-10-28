import { zipSync } from "fflate";
import { encodeCanvas, outputMime } from "../output-format";
import { detectImageFormat } from "../image-signature";
import type { DetectedImageFormat } from "../image-signature";
import type { UtilityImageFormat, UtilityOutput } from "./types";

export { detectImageFormat };
export type { DetectedImageFormat };

export const MAX_UTILITY_IMAGE_BYTES = 25 * 1024 * 1024;
export const MAX_UTILITY_PIXELS = 24_000_000;

export function cleanBaseName(name: string) {
  return (name.replace(/\.[^.]+$/, "").replace(/[\\/:*?"<>|]/g, "-").trim() || "image").slice(0, 90);
}

export function assertImageFile(file: File) {
  if (file.size <= 0) throw new Error("Choose a non-empty image file.");
  if (file.size > MAX_UTILITY_IMAGE_BYTES) throw new Error("Choose an image smaller than 25 MB.");
}

export async function requireSourceImageFormat(file: File): Promise<UtilityImageFormat> {
  const format = await detectImageFormat(file);
  if (format === "jpeg" || format === "png" || format === "webp") return format;
  if (format === "avif") throw new Error("This editing tool preserves JPG, PNG, and WebP. Convert the AVIF to one of those formats first.");
  throw new Error("Choose a still JPG, PNG, or WebP image.");
}

export async function decodeImage(
  file: File,
  allowedFormats: readonly DetectedImageFormat[] = ["jpeg", "png", "webp"],
  signal?: AbortSignal,
): Promise<ImageBitmap> {
  signal?.throwIfAborted();
  assertImageFile(file);
  const detected = await detectImageFormat(file);
  signal?.throwIfAborted();
  if (!allowedFormats.includes(detected)) {
    if (detected === "avif") throw new Error("This browser tool does not support AVIF input here. Convert it to JPG, PNG, or WebP first.");
    if (detected === "gif") throw new Error("Choose a still JPG, PNG, or WebP image for this tool.");
    throw new Error("Choose a supported image file and check that its contents match the selected format.");
  }
  if (typeof createImageBitmap !== "function") throw new Error("This browser cannot open images in this tool.");
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    if (signal?.aborted) {
      bitmap.close();
      signal.throwIfAborted();
    }
    if (!bitmap.width || !bitmap.height || bitmap.width * bitmap.height > MAX_UTILITY_PIXELS) {
      bitmap.close();
      throw new Error("Choose an image with usable dimensions under 24 megapixels.");
    }
    return bitmap;
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") throw error;
    if (error instanceof Error && error.message.startsWith("Choose")) throw error;
    throw new Error("This browser could not decode the selected image. Try a JPG, PNG, or WebP copy.");
  }
}

export function makeCanvas(width: number, height: number) {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width < 1 || height < 1 || width > 16_384 || height > 16_384 || width * height > MAX_UTILITY_PIXELS) {
    throw new Error("These dimensions exceed the browser canvas safety limit. Reduce the output dimensions and try again.");
  }
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width);
  canvas.height = Math.round(height);
  let context: CanvasRenderingContext2D | null;
  try {
    context = canvas.getContext("2d", { willReadFrequently: true });
  } catch (error) {
    canvas.width = canvas.height = 0;
    throw error;
  }
  if (!context) {
    canvas.width = canvas.height = 0;
    throw new Error("The browser could not prepare an image canvas.");
  }
  return { canvas, context };
}

export function drawContained(
  context: CanvasRenderingContext2D,
  image: CanvasImageSource,
  sourceWidth: number,
  sourceHeight: number,
  x: number,
  y: number,
  width: number,
  height: number,
) {
  const scale = Math.min(width / sourceWidth, height / sourceHeight);
  const drawWidth = sourceWidth * scale;
  const drawHeight = sourceHeight * scale;
  context.drawImage(image, x + (width - drawWidth) / 2, y + (height - drawHeight) / 2, drawWidth, drawHeight);
}

export function drawCovered(
  context: CanvasRenderingContext2D,
  image: CanvasImageSource,
  sourceWidth: number,
  sourceHeight: number,
  x: number,
  y: number,
  width: number,
  height: number,
) {
  const scale = Math.max(width / sourceWidth, height / sourceHeight);
  const drawWidth = sourceWidth * scale;
  const drawHeight = sourceHeight * scale;
  context.drawImage(image, x + (width - drawWidth) / 2, y + (height - drawHeight) / 2, drawWidth, drawHeight);
}

export function canvasBlob(canvas: HTMLCanvasElement, type: string, quality?: number) {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob || blob.size === 0) return reject(new Error("The browser could not create this image."));
      if (blob.type.toLowerCase() !== type.toLowerCase()) {
        return reject(new Error(`This browser cannot encode ${type.replace("image/", "").toUpperCase()} here. Choose a supported output or try another browser.`));
      }
      resolve(blob);
    }, type, quality);
  });
}

export function encodeImageCanvas(canvas: HTMLCanvasElement, format: UtilityImageFormat) {
  return encodeCanvas(canvas, format);
}

export async function yieldToBrowser(signal?: AbortSignal) {
  signal?.throwIfAborted();
  await new Promise<void>((resolve) => setTimeout(resolve, 0));
  signal?.throwIfAborted();
}

export function output(
  blob: Blob,
  filename: string,
  width?: number,
  height?: number,
  notice?: string,
  text?: string,
): UtilityOutput {
  return { blob, filename, mimeType: blob.type || "application/octet-stream", width, height, notice, text };
}

export function addSuffix(filename: string, suffix: string, extension: string) {
  return `${cleanBaseName(filename)}-${suffix}.${extension}`;
}

export async function zipOutputs(files: readonly UtilityOutput[], filename: string) {
  if (!files.length) throw new Error("There are no completed files to package.");
  const archive: Record<string, Uint8Array> = Object.create(null) as Record<string, Uint8Array>;
  const usedNames = new Set<string>();
  for (let index = 0; index < files.length; index += 1) {
    const file = files[index];
    const dot = file.filename.lastIndexOf(".");
    const base = dot > 0 ? file.filename.slice(0, dot) : file.filename;
    const extension = dot > 0 ? file.filename.slice(dot) : "";
    let name = file.filename;
    let duplicate = 2;
    while (usedNames.has(name)) {
      name = `${base} (${duplicate})${extension}`;
      duplicate += 1;
    }
    usedNames.add(name);
    archive[name] = new Uint8Array(await file.blob.arrayBuffer());
  }
  const zipped = zipSync(archive, { level: 0 });
  return output(new Blob([zipped], { type: "application/zip" }), filename);
}

export function writeUint32(target: Uint8Array, offset: number, value: number) {
  target[offset] = value >>> 24;
  target[offset + 1] = value >>> 16;
  target[offset + 2] = value >>> 8;
  target[offset + 3] = value;
}

/** Add standard PNG pHYs pixels-per-metre metadata for a requested print DPI. */
export async function addPngResolution(blob: Blob, dpi: number) {
  const source = new Uint8Array(await blob.arrayBuffer());
  const signature = [137, 80, 78, 71, 13, 10, 26, 10];
  if (source.length < 33 || !signature.every((value, index) => source[index] === value)) {
    throw new Error("The browser returned an invalid PNG image.");
  }
  const pixelsPerMeter = Math.round(dpi / 0.0254);
  const chunk = new Uint8Array(21);
  writeUint32(chunk, 0, 9);
  chunk.set([112, 72, 89, 115], 4); // pHYs
  writeUint32(chunk, 8, pixelsPerMeter);
  writeUint32(chunk, 12, pixelsPerMeter);
  chunk[16] = 1;
  writeUint32(chunk, 17, pngCrc32(chunk.subarray(4, 17)));
  const result = new Uint8Array(source.length + chunk.length);
  result.set(source.subarray(0, 33), 0);
  result.set(chunk, 33);
  result.set(source.subarray(33), 54);
  return new Blob([result], { type: "image/png" });
}

/** Add or update JFIF density so JPEG print dimensions match the selected DPI. */
export async function addJpegResolution(blob: Blob, dpi: number) {
  const source = new Uint8Array(await blob.arrayBuffer());
  if (source.length < 4 || source[0] !== 0xff || source[1] !== 0xd8) {
    throw new Error("The browser returned an invalid JPG image.");
  }
  const density = Math.max(1, Math.min(65_535, Math.round(dpi)));
  let offset = 2;
  while (offset + 4 <= source.length && source[offset] === 0xff) {
    const marker = source[offset + 1];
    if (marker === 0xda || marker === 0xd9) break;
    const length = (source[offset + 2] << 8) | source[offset + 3];
    if (length < 2 || offset + 2 + length > source.length) break;
    if (marker === 0xe0 && length >= 16 && String.fromCharCode(...source.subarray(offset + 4, offset + 9)) === "JFIF\0") {
      source[offset + 11] = 1;
      source[offset + 12] = density >>> 8;
      source[offset + 13] = density & 0xff;
      source[offset + 14] = density >>> 8;
      source[offset + 15] = density & 0xff;
      return new Blob([source], { type: outputMime("jpeg") });
    }
    offset += length + 2;
  }
  const jfif = new Uint8Array([0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x02, 0x01, density >>> 8, density & 0xff, density >>> 8, density & 0xff, 0x00, 0x00]);
  const result = new Uint8Array(source.length + jfif.length);
  result.set(source.subarray(0, 2), 0);
  result.set(jfif, 2);
  result.set(source.subarray(2), 2 + jfif.length);
  return new Blob([result], { type: outputMime("jpeg") });
}

function pngCrc32(bytes: Uint8Array) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1;
  }
  return (crc ^ 0xffffffff) >>> 0;
}

export function arrayBufferToBase64(buffer: ArrayBuffer) {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  const block = 0x8000;
  for (let offset = 0; offset < bytes.length; offset += block) {
    binary += String.fromCharCode(...bytes.subarray(offset, Math.min(offset + block, bytes.length)));
  }
  return btoa(binary);
}
