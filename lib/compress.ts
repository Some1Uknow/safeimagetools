import type { CompressionFormat } from "./types";
import type { ExportResult } from "./export";

export const COMPRESSION_PRESETS_KB = [20, 50, 100, 200, 500, 1024, 5120, 8192, 10240, 20480] as const;
export const MIN_COMPRESSION_TARGET_KB = 5;
export const MAX_COMPRESSION_QUALITY = 1;
export const MIN_COMPRESSION_QUALITY = 0.1;
export const MAX_QUALITY_SEARCH_ITERATIONS = 10;
export const MAX_RESIZE_ROUNDS = 10;
export const MIN_OUTPUT_DIMENSION = 64;

export function compressionLimitBytes(kb: number, strict = false) {
  return strict ? Math.floor(kb * 1000) - 1 : Math.round(kb * 1024);
}

const RESIZE_SAFETY_FACTOR = 0.98;

export function getInitialCompressionTargetKb(
  sourceFile: Pick<File, "size">,
  fixedTargetKb?: number,
) {
  if (
    fixedTargetKb !== undefined &&
    Number.isInteger(fixedTargetKb) &&
    fixedTargetKb >= MIN_COMPRESSION_TARGET_KB
  ) {
    return fixedTargetKb;
  }

  const sourceKb = Math.floor(sourceFile.size / 1024);
  return Math.max(
    MIN_COMPRESSION_TARGET_KB,
    Math.min(100, sourceKb || MIN_COMPRESSION_TARGET_KB),
  );
}

/** True when the UI target can be submitted to compressImageToTarget. */
export function isValidCompressionTargetKb(targetKb: number) {
  return Number.isFinite(targetKb) && targetKb >= MIN_COMPRESSION_TARGET_KB;
}

/**
 * Parse a target-size field the way mobile Safari number inputs produce it.
 * Empty / incomplete values become null so the UI can restore a fallback.
 */
export function parseCompressionTargetKb(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const value = Number(trimmed);
  if (!Number.isFinite(value)) return null;
  return value;
}

export type CompressionErrorCode =
  | "invalid-target"
  | "invalid-image"
  | "encoding-failure"
  | "unsupported-format"
  | "impossible-target";

export class CompressionError extends Error {
  readonly code: CompressionErrorCode;

  constructor(code: CompressionErrorCode, message: string) {
    super(message);
    this.name = "CompressionError";
    this.code = code;
  }
}

export interface CompressionEncodeOptions {
  image: HTMLImageElement;
  width: number;
  height: number;
  quality: number;
  format: CompressionFormat;
}

export type CompressionEncoder = (
  options: CompressionEncodeOptions,
) => Promise<Blob>;

export interface CompressionOptions {
  image: HTMLImageElement;
  sourceFile: File;
  targetBytes: number;
  format: CompressionFormat;
  encoder?: CompressionEncoder;
}

export interface CompressionDetails {
  originalBytes: number;
  outputBytes: number;
  targetBytes: number;
  quality: number | null;
  originalWidth: number;
  originalHeight: number;
  outputWidth: number;
  outputHeight: number;
  resized: boolean;
  alreadyUnderTarget: boolean;
}

export interface CompressionResult extends ExportResult {
  compression: CompressionDetails;
}

interface Candidate {
  blob: Blob;
  width: number;
  height: number;
  quality: number;
}

function getMimeType(format: CompressionFormat) {
  return format === "jpeg" ? "image/jpeg" : `image/${format}`;
}

function getExtension(format: CompressionFormat) {
  return format === "jpeg" ? "jpg" : format;
}

export function getDefaultCompressionFormat(
  sourceFile: Pick<File, "type" | "name">,
): CompressionFormat {
  const type = sourceFile.type.toLowerCase();
  if (type === "image/jpeg" || type === "image/jpg") return "jpeg";
  if (type === "image/webp") return "webp";
  if (type === "image/png") return "png";
  if (type.startsWith("image/")) return "png";

  const extension = sourceFile.name.match(/\.([a-z0-9]+)$/i)?.[1]?.toLowerCase();
  if (extension === "jpg" || extension === "jpeg") return "jpeg";
  return extension === "webp" ? "webp" : "png";
}

function getSourceFormat(sourceFile: File): CompressionFormat | null {
  const type = sourceFile.type.toLowerCase();
  if (type === "image/jpeg" || type === "image/jpg") return "jpeg";
  if (type === "image/webp") return "webp";
  if (type === "image/png") return "png";
  if (type.startsWith("image/")) return null;

  const extension = sourceFile.name.match(/\.([a-z0-9]+)$/i)?.[1]?.toLowerCase();
  if (extension === "jpg" || extension === "jpeg") return "jpeg";
  if (extension === "webp") return "webp";
  if (extension === "png") return "png";
  return null;
}

function getOutputFilename(sourceFile: File, format: CompressionFormat) {
  const basename = sourceFile.name.replace(/\.[^.]+$/, "") || "image";
  return `${basename}-compressed.${getExtension(format)}`;
}

function getImageDimensions(image: HTMLImageElement) {
  const width = image.naturalWidth || image.width;
  const height = image.naturalHeight || image.height;
  if (!Number.isFinite(width) || !Number.isFinite(height) || width < 1 || height < 1) {
    throw new CompressionError(
      "invalid-image",
      "This image does not have usable dimensions for compression.",
    );
  }

  return { width: Math.round(width), height: Math.round(height) };
}

function validateTargetBytes(targetBytes: number) {
  if (
    !Number.isFinite(targetBytes) ||
    targetBytes < compressionLimitBytes(MIN_COMPRESSION_TARGET_KB, true)
  ) {
    throw new CompressionError(
      "invalid-target",
      `Choose a target of at least ${MIN_COMPRESSION_TARGET_KB} KB.`,
    );
  }
}

function createCanvasEncoder(): CompressionEncoder {
  return async ({ image, width, height, quality, format }) => {
    if (typeof document === "undefined") {
      throw new CompressionError(
        "encoding-failure",
        "Image compression requires a browser canvas.",
      );
    }

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    // Resized PNGs are read back immediately. A CPU-backed canvas also
    // avoids sharp jumps in WebKit output size between nearby scales.
    const resizingPng = format === "png" &&
      (width !== image.naturalWidth || height !== image.naturalHeight);
    const context = canvas.getContext("2d", resizingPng ? { willReadFrequently: true } : undefined);
    if (!context) {
      throw new CompressionError(
        "encoding-failure",
        "Your browser could not prepare the image for compression.",
      );
    }

    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = "high";
    context.clearRect(0, 0, width, height);

    if (format === "jpeg") {
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, width, height);
    }

    context.drawImage(image, 0, 0, width, height);

    const mimeType = getMimeType(format);
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (nextBlob) => {
          if (nextBlob) resolve(nextBlob);
          else reject(new Error("Canvas returned no image data."));
        },
        mimeType,
        quality,
      );
    }).catch((error) => {
      if (error instanceof CompressionError) throw error;
      throw new CompressionError(
        "encoding-failure",
        "Your browser could not create the compressed image.",
      );
    });

    if (blob.size <= 0) {
      throw new CompressionError(
        "encoding-failure",
        "Your browser could not create the compressed image.",
      );
    }

    if (blob.type.toLowerCase() !== mimeType) {
      throw new CompressionError(
        "unsupported-format",
        `Your browser could not encode this image as ${format === "jpeg" ? "JPEG" : format === "png" ? "PNG" : "WebP"}.`,
      );
    }

    return blob;
  };
}

async function encodeCandidate(
  encoder: CompressionEncoder,
  options: CompressionEncodeOptions,
): Promise<Candidate> {
  try {
    const blob = await encoder(options);
    if (!blob || blob.size <= 0) {
      throw new Error("The encoder returned an empty image.");
    }
    const expectedMimeType = getMimeType(options.format);
    if (blob.type.toLowerCase() !== expectedMimeType) {
      throw new CompressionError(
        "unsupported-format",
        `Your browser could not encode this image as ${options.format === "jpeg" ? "JPEG" : options.format === "png" ? "PNG" : "WebP"}.`,
      );
    }
    return { ...options, blob };
  } catch (error) {
    if (error instanceof CompressionError) throw error;
    throw new CompressionError(
      "encoding-failure",
      "Your browser could not create the compressed image.",
    );
  }
}

interface DimensionSearchResult {
  best: Candidate | null;
  minimumQualityCandidate: Candidate;
}

async function findBestAtDimensions(
  options: Omit<CompressionOptions, "sourceFile" | "targetBytes"> & {
    width: number;
    height: number;
    targetBytes: number;
    encoder: CompressionEncoder;
  },
  knownMinimumQuality?: Candidate,
): Promise<DimensionSearchResult> {
  const base = {
    image: options.image,
    width: options.width,
    height: options.height,
    format: options.format,
  } as const;
  const highestQuality = await encodeCandidate(options.encoder, {
    ...base,
    quality: MAX_COMPRESSION_QUALITY,
  });

  if (highestQuality.blob.size <= options.targetBytes) {
    return {
      best: highestQuality,
      minimumQualityCandidate: highestQuality,
    };
  }

  // PNG encoding ignores quality. Resize to meet the target without changing format.
  if (options.format === "png") {
    return { best: null, minimumQualityCandidate: highestQuality };
  }

  const minimumQuality =
    knownMinimumQuality ??
    (await encodeCandidate(options.encoder, {
      ...base,
      quality: MIN_COMPRESSION_QUALITY,
    }));

  if (minimumQuality.blob.size > options.targetBytes) {
    return { best: null, minimumQualityCandidate: minimumQuality };
  }

  let lowQuality = MIN_COMPRESSION_QUALITY;
  let highQuality = MAX_COMPRESSION_QUALITY;
  let best = minimumQuality;

  for (let iteration = 0; iteration < MAX_QUALITY_SEARCH_ITERATIONS; iteration += 1) {
    const quality = (lowQuality + highQuality) / 2;
    const candidate = await encodeCandidate(options.encoder, {
      ...base,
      quality,
    });

    if (candidate.blob.size <= options.targetBytes) {
      best = candidate;
      lowQuality = quality;
    } else {
      highQuality = quality;
    }
  }

  return { best, minimumQualityCandidate: minimumQuality };
}

function getMinimumDimensions(width: number, height: number) {
  const scale = Math.min(1, MIN_OUTPUT_DIMENSION / Math.min(width, height));
  return {
    width: Math.max(1, Math.floor(width * scale)),
    height: Math.max(1, Math.floor(height * scale)),
  };
}

function greatestCommonDivisor(left: number, right: number) {
  let a = Math.abs(Math.round(left));
  let b = Math.abs(Math.round(right));
  while (b) {
    const remainder = a % b;
    a = b;
    b = remainder;
  }
  return a || 1;
}

function getDimensionsAtScale(
  width: number,
  height: number,
  scale: number,
  minimumWidth: number,
  minimumHeight: number,
) {
  const divisor = greatestCommonDivisor(width, height);
  const ratioWidth = width / divisor;
  const ratioHeight = height / divisor;

  // Common photo aspect ratios (3:2, 4:3, 16:9 and similar) can be scaled in
  // whole ratio units, which keeps previews and exports pixel-aligned instead
  // of drifting by a pixel on one axis.
  if (ratioWidth <= 32 && ratioHeight <= 32) {
    const units = Math.max(1, Math.round((width * scale) / ratioWidth));
    return {
      width: Math.max(minimumWidth, ratioWidth * units),
      height: Math.max(minimumHeight, ratioHeight * units),
    };
  }

  const scaledWidth = width * scale;
  const scaledHeight = height * scale;
  const nextWidth = Math.max(minimumWidth, Math.round(scaledWidth));
  const nextHeight = Math.max(minimumHeight, Math.round(scaledHeight));
  if (width >= height) {
    return {
      width: nextWidth,
      height: Math.max(minimumHeight, Math.round(nextWidth * height / width)),
    };
  }
  return {
    width: Math.max(minimumWidth, Math.round(nextHeight * width / height)),
    height: nextHeight,
  };
}

function createResult(
  sourceFile: File,
  format: CompressionFormat,
  targetBytes: number,
  originalWidth: number,
  originalHeight: number,
  candidate: Candidate,
  alreadyUnderTarget: boolean,
): CompressionResult {
  if (candidate.blob.size > targetBytes) {
    throw new CompressionError(
      "impossible-target",
      "This target is too small for the image. Try a higher file-size limit.",
    );
  }

  return {
    blob: candidate.blob,
    width: candidate.width,
    height: candidate.height,
    format,
    mimeType: getMimeType(format),
    filename: getOutputFilename(sourceFile, format),
    compression: {
      originalBytes: sourceFile.size,
      outputBytes: candidate.blob.size,
      targetBytes,
      quality: alreadyUnderTarget ? null : candidate.quality,
      originalWidth,
      originalHeight,
      outputWidth: candidate.width,
      outputHeight: candidate.height,
      resized: candidate.width !== originalWidth || candidate.height !== originalHeight,
      alreadyUnderTarget,
    },
  };
}

export async function compressImageToTarget(
  options: CompressionOptions,
): Promise<CompressionResult> {
  validateTargetBytes(options.targetBytes);
  const { width: originalWidth, height: originalHeight } = getImageDimensions(options.image);

  if (
    options.sourceFile.size <= options.targetBytes &&
    getSourceFormat(options.sourceFile) === options.format
  ) {
    const originalCandidate: Candidate = {
      blob: options.sourceFile,
      width: originalWidth,
      height: originalHeight,
      quality: MAX_COMPRESSION_QUALITY,
    };
    return createResult(
      options.sourceFile,
      options.format,
      options.targetBytes,
      originalWidth,
      originalHeight,
      originalCandidate,
      true,
    );
  }

  const encoder = options.encoder ?? createCanvasEncoder();
  const initialSearch = await findBestAtDimensions({
    image: options.image,
    width: originalWidth,
    height: originalHeight,
    format: options.format,
    targetBytes: options.targetBytes,
    encoder,
  });
  if (initialSearch.best) {
    return createResult(
      options.sourceFile,
      options.format,
      options.targetBytes,
      originalWidth,
      originalHeight,
      initialSearch.best,
      false,
    );
  }

  const minimumDimensions = getMinimumDimensions(originalWidth, originalHeight);
  const minimumScale = Math.min(
    1,
    MIN_OUTPUT_DIMENSION / Math.min(originalWidth, originalHeight),
  );
  if (minimumScale >= 1) {
    throw new CompressionError(
      "impossible-target",
      "This target is too small for the image. Try a higher file-size limit.",
    );
  }

  // Find the largest dimensions that can meet the target at the minimum
  // encoder quality. Geometric bisection keeps the number of encodes bounded
  // while landing much closer to the largest usable resolution than a fixed
  // percentage drop or a jump straight to the 64px floor.
  const estimatedScale = Math.max(
    minimumScale,
    Math.min(
      1,
      Math.sqrt(
        options.targetBytes / initialSearch.minimumQualityCandidate.blob.size,
      ) * RESIZE_SAFETY_FACTOR,
    ),
  );
  let lowScale = minimumScale;
  let highScale = 1;
  let bestCandidate: Candidate | null = null;
  let bestScale = 0;
  const probedDimensions = new Set<string>();

  for (let resizeRound = 0; resizeRound < MAX_RESIZE_ROUNDS; resizeRound += 1) {
    const scale =
      resizeRound === 0 ? estimatedScale : Math.sqrt(lowScale * highScale);
    const next = getDimensionsAtScale(
      originalWidth,
      originalHeight,
      scale,
      minimumDimensions.width,
      minimumDimensions.height,
    );
    const key = `${next.width}x${next.height}`;
    if (probedDimensions.has(key)) break;
    probedDimensions.add(key);

    const candidate = await encodeCandidate(encoder, {
      image: options.image,
      width: next.width,
      height: next.height,
      quality: MIN_COMPRESSION_QUALITY,
      format: options.format,
    });

    if (candidate.blob.size <= options.targetBytes) {
      if (!bestCandidate || scale > bestScale) {
        bestCandidate = candidate;
        bestScale = scale;
      }
      lowScale = scale;
    } else {
      highScale = scale;
    }

    if (bestCandidate && highScale / lowScale < 1.01) break;
  }

  if (!bestCandidate && !probedDimensions.has(`${minimumDimensions.width}x${minimumDimensions.height}`)) {
    const candidate = await encodeCandidate(encoder, {
      image: options.image,
      width: minimumDimensions.width,
      height: minimumDimensions.height,
      quality: MIN_COMPRESSION_QUALITY,
      format: options.format,
    });
    if (candidate.blob.size <= options.targetBytes) {
      bestCandidate = candidate;
      bestScale = minimumScale;
    }
  }

  if (!bestCandidate) {
    throw new CompressionError(
      "impossible-target",
      "This target is too small for the image. Try a higher file-size limit.",
    );
  }

  // At the largest feasible resolution, spend the remaining size budget on
  // encoder quality instead of dropping further into a fixed low quality.
  if (options.format !== "png") {
    const refined = await findBestAtDimensions(
      {
        image: options.image,
        width: bestCandidate.width,
        height: bestCandidate.height,
        format: options.format,
        targetBytes: options.targetBytes,
        encoder,
      },
      bestCandidate,
    );
    if (!refined.best) {
      throw new CompressionError(
        "impossible-target",
        "This target is too small for the image. Try a higher file-size limit.",
      );
    }
    bestCandidate = refined.best;
  }

  return createResult(
    options.sourceFile,
    options.format,
    options.targetBytes,
    originalWidth,
    originalHeight,
    bestCandidate,
    false,
  );
}
