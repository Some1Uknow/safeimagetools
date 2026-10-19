import { BATCH_THUMBNAIL_EDGE, getInputResourceError, MAX_BATCH_INPUT_BYTES } from "./limits.ts";
import { decodeBatchImage } from "./decode.ts";
import { hasHeicHeader, MAX_HEIC_BYTES } from "../heic-validation.ts";
import type { BatchImageFormat, BatchInputFormat, BatchPreflightResult } from "./types.ts";

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const MAX_JPEG_HEADER_SEGMENTS = 1024;
const MAX_WEBP_HEADER_CHUNKS = 128;

export interface FileSignatureResult {
  format: BatchInputFormat | null;
  animated: boolean;
}

function matches(bytes: Uint8Array, offset: number, value: readonly number[]) {
  return value.every((byte, index) => bytes[offset + index] === byte);
}

function ascii(bytes: Uint8Array, offset: number, length: number) {
  return String.fromCharCode(...bytes.subarray(offset, offset + length));
}

function dimensionHeaderError() {
  return new Error("This image's dimensions could not be read from a valid header.");
}

async function readBytes(file: File, offset: number, length: number): Promise<Uint8Array> {
  if (offset < 0 || length < 0 || offset + length > file.size) throw dimensionHeaderError();
  return new Uint8Array(await file.slice(offset, offset + length).arrayBuffer());
}

function positiveDimensions(width: number, height: number) {
  if (!Number.isSafeInteger(width) || !Number.isSafeInteger(height) || width < 1 || height < 1) {
    throw dimensionHeaderError();
  }
  return { width, height };
}

async function readPngDimensions(file: File) {
  const bytes = await readBytes(file, 0, 33);
  if (!matches(bytes, 0, PNG_SIGNATURE) || ascii(bytes, 12, 4) !== "IHDR") throw dimensionHeaderError();
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.getUint32(8, false) !== 13) throw dimensionHeaderError();
  return positiveDimensions(view.getUint32(16, false), view.getUint32(20, false));
}

function isJpegStartOfFrame(marker: number) {
  return marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
}

function isJpegStandaloneMarker(marker: number) {
  return marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7);
}

async function readJpegDimensions(file: File) {
  const signature = await readBytes(file, 0, 3);
  if (signature[0] !== 0xff || signature[1] !== 0xd8 || signature[2] !== 0xff) throw dimensionHeaderError();

  let offset = 2;
  for (let segmentCount = 0; segmentCount < MAX_JPEG_HEADER_SEGMENTS && offset < file.size; segmentCount += 1) {
    const markerWindow = await readBytes(file, offset, Math.min(64, file.size - offset));
    let markerOffset = 0;
    while (markerOffset < markerWindow.length && markerWindow[markerOffset] === 0xff) markerOffset += 1;
    if (markerOffset === 0 || markerOffset >= markerWindow.length) throw dimensionHeaderError();

    const marker = markerWindow[markerOffset];
    if (marker === 0x00 || marker === 0xd8 || marker === 0xd9 || marker === 0xda) throw dimensionHeaderError();
    offset += markerOffset + 1;
    if (isJpegStandaloneMarker(marker)) continue;

    const lengthBytes = await readBytes(file, offset, 2);
    const segmentLength = (lengthBytes[0] << 8) | lengthBytes[1];
    if (segmentLength < 2 || offset + segmentLength > file.size) throw dimensionHeaderError();

    if (isJpegStartOfFrame(marker)) {
      if (segmentLength < 11) throw dimensionHeaderError();
      const frame = await readBytes(file, offset + 2, 6);
      const height = (frame[1] << 8) | frame[2];
      const width = (frame[3] << 8) | frame[4];
      const components = frame[5];
      if (components < 1 || segmentLength !== 8 + components * 3) throw dimensionHeaderError();
      return positiveDimensions(width, height);
    }

    offset += segmentLength;
  }
  throw dimensionHeaderError();
}

function readUint24LE(bytes: Uint8Array, offset: number) {
  return bytes[offset] | (bytes[offset + 1] << 8) | (bytes[offset + 2] << 16);
}

async function readWebpDimensions(file: File) {
  const riff = await readBytes(file, 0, 12);
  if (ascii(riff, 0, 4) !== "RIFF" || ascii(riff, 8, 4) !== "WEBP") throw dimensionHeaderError();
  const riffSize = new DataView(riff.buffer, riff.byteOffset, riff.byteLength).getUint32(4, true);
  const riffEnd = riffSize + 8;
  if (riffSize < 4 || riffEnd > file.size) throw dimensionHeaderError();

  let offset = 12;
  for (let chunkCount = 0; chunkCount < MAX_WEBP_HEADER_CHUNKS && offset + 8 <= riffEnd; chunkCount += 1) {
    const chunkHeader = await readBytes(file, offset, 8);
    const chunk = ascii(chunkHeader, 0, 4);
    const chunkSize = new DataView(chunkHeader.buffer, chunkHeader.byteOffset, chunkHeader.byteLength).getUint32(4, true);
    const payloadOffset = offset + 8;
    const paddedSize = chunkSize + (chunkSize % 2);
    if (paddedSize > riffEnd - payloadOffset) throw dimensionHeaderError();

    if (chunk === "VP8X") {
      if (chunkSize < 10) throw dimensionHeaderError();
      const frame = await readBytes(file, payloadOffset, 10);
      return positiveDimensions(readUint24LE(frame, 4) + 1, readUint24LE(frame, 7) + 1);
    }
    if (chunk === "VP8 ") {
      if (chunkSize < 10) throw dimensionHeaderError();
      const frame = await readBytes(file, payloadOffset, 10);
      if (frame[3] !== 0x9d || frame[4] !== 0x01 || frame[5] !== 0x2a) throw dimensionHeaderError();
      const width = ((frame[7] & 0x3f) << 8) | frame[6];
      const height = ((frame[9] & 0x3f) << 8) | frame[8];
      return positiveDimensions(width, height);
    }
    if (chunk === "VP8L") {
      if (chunkSize < 5) throw dimensionHeaderError();
      const frame = await readBytes(file, payloadOffset, 5);
      if (frame[0] !== 0x2f || (frame[4] & 0xe0) !== 0) throw dimensionHeaderError();
      const width = 1 + frame[1] + ((frame[2] & 0x3f) << 8);
      const height = 1 + ((frame[2] >> 6) & 0x03) + (frame[3] << 2) + ((frame[4] & 0x0f) << 10);
      return positiveDimensions(width, height);
    }

    offset = payloadOffset + paddedSize;
  }
  throw dimensionHeaderError();
}

export async function readBatchImageDimensions(file: File, format: BatchImageFormat) {
  if (format === "png") return readPngDimensions(file);
  if (format === "jpeg") return readJpegDimensions(file);
  return readWebpDimensions(file);
}

export function detectBatchFileSignature(bytes: Uint8Array): FileSignatureResult {
  if (hasHeicHeader(bytes)) return { format: "heic", animated: false };
  if (matches(bytes, 0, [0xff, 0xd8, 0xff])) return { format: "jpeg", animated: false };
  if (matches(bytes, 0, PNG_SIGNATURE)) {
    let offset = 8;
    while (offset + 8 <= bytes.length) {
      const size = (bytes[offset] << 24) | (bytes[offset + 1] << 16) | (bytes[offset + 2] << 8) | bytes[offset + 3];
      const chunk = ascii(bytes, offset + 4, 4);
      if (chunk === "acTL") return { format: "png", animated: true };
      if (size < 0) break;
      const next = offset + 12 + size;
      if (next <= offset || next > bytes.length) break;
      offset = next;
    }
    return { format: "png", animated: false };
  }
  if (ascii(bytes, 0, 4) !== "RIFF" || ascii(bytes, 8, 4) !== "WEBP") {
    return { format: null, animated: false };
  }

  if (ascii(bytes, 12, 4) === "VP8X" && bytes.length > 20 && (bytes[20] & 0x02) !== 0) {
    return { format: "webp", animated: true };
  }

  let offset = 12;
  while (offset + 8 <= bytes.length) {
    const chunk = ascii(bytes, offset, 4);
    if (chunk === "ANIM" || chunk === "ANMF") return { format: "webp", animated: true };
    const size = bytes[offset + 4] | (bytes[offset + 5] << 8) | (bytes[offset + 6] << 16) | (bytes[offset + 7] << 24);
    if (!Number.isSafeInteger(size) || size < 0) break;
    const next = offset + 8 + size + (size % 2);
    if (next <= offset || next > bytes.length) break;
    offset = next;
  }

  return { format: "webp", animated: false };
}

export interface PreflightOptions {
  allowHeic?: boolean;
  decode?: typeof decodeBatchImage;
  createThumbnail?: (image: HTMLImageElement, width: number, height: number) => Promise<string | undefined>;
}

export async function createBatchThumbnail(
  image: HTMLImageElement,
  width: number,
  height: number,
): Promise<string | undefined> {
  if (typeof document === "undefined" || typeof URL === "undefined") return undefined;
  const scale = Math.min(1, BATCH_THUMBNAIL_EDGE / Math.max(width, height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const context = canvas.getContext("2d");
  if (!context) return undefined;
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  try {
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
    if (!blob || blob.size === 0) return undefined;
    return URL.createObjectURL(blob);
  } catch {
    return undefined;
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}

export async function preflightBatchFile(
  file: File,
  options: PreflightOptions = {},
): Promise<BatchPreflightResult> {
  if (file.size <= 0) throw new Error("This file is empty.");
  if (file.size > MAX_BATCH_INPUT_BYTES) {
    throw new Error(getInputResourceError(file.size, 1, 1)!);
  }

  const header = new Uint8Array(await file.slice(0, 4096).arrayBuffer());
  const signature = detectBatchFileSignature(header);
  if (!signature.format) throw new Error(options.allowHeic ? "Choose a still HEIC, JPG, PNG, or WebP image." : "Choose a static JPG, PNG, or WebP image.");
  if (signature.format === "heic" && !options.allowHeic) {
    throw new Error("HEIC is supported in Batch Convert. Choose JPG, PNG, or WebP here.");
  }
  if (signature.format === "heic" && file.size > MAX_HEIC_BYTES) {
    throw new Error("Choose a HEIC photo under 20 MB.");
  }
  if (signature.animated) throw new Error("Animated images are not supported. Choose a still JPG, PNG, or WebP image.");

  // HEIC's worker validates dimensions before allocating the RGBA output.
  if (signature.format !== "heic") {
    const headerDimensions = await readBatchImageDimensions(file, signature.format);
    const headerResourceError = getInputResourceError(file.size, headerDimensions.width, headerDimensions.height);
    if (headerResourceError) throw new Error(headerResourceError);
  }

  const decode = options.decode ?? decodeBatchImage;
  const decoded = await decode(file);
  try {
    const resourceError = getInputResourceError(file.size, decoded.width, decoded.height);
    if (resourceError) throw new Error(resourceError);
    const createThumbnail = options.createThumbnail ?? createBatchThumbnail;
    const thumbnailUrl = await createThumbnail(decoded.image, decoded.width, decoded.height);
    return {
      format: signature.format,
      width: decoded.width,
      height: decoded.height,
      ...(thumbnailUrl ? { thumbnailUrl } : {}),
    };
  } finally {
    decoded.release();
  }
}
