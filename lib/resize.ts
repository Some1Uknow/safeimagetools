import type { ExportResult } from "./export";
import type {
  ResizeBackground,
  ResizeFormat,
  ResizeMode,
} from "./types";

export const MIN_RESIZE_DIMENSION = 1;
export const MAX_RESIZE_DIMENSION = 16384;
export const RESIZE_PRESETS = [
  { width: 512, height: 512, label: "512 × 512" },
  { width: 1080, height: 1080, label: "1080 × 1080" },
  { width: 1080, height: 1350, label: "1080 × 1350" },
  { width: 1080, height: 1920, label: "1080 × 1920" },
  { width: 1920, height: 1080, label: "1920 × 1080" },
  { width: 2560, height: 1440, label: "2560 × 1440" },
  { width: 3440, height: 1440, label: "3440 × 1440" },
  { width: 3840, height: 2160, label: "3840 × 2160" },
  { width: 1200, height: 628, label: "1200 × 628" },
] as const;

export type ResizeErrorCode =
  | "invalid-dimensions"
  | "file-size-limit"
  | "invalid-image"
  | "encoding-failure"
  | "unsupported-format";

export class ResizeError extends Error {
  readonly code: ResizeErrorCode;

  constructor(code: ResizeErrorCode, message: string) {
    super(message);
    this.name = "ResizeError";
    this.code = code;
  }
}

export interface ResizeEncodeOptions {
  image: HTMLImageElement;
  width: number;
  height: number;
  format: ResizeFormat;
  mode: ResizeMode;
  background: ResizeBackground;
  maximumBytes?: number;
}

export type ResizeEncoder = (options: ResizeEncodeOptions) => Promise<Blob>;

export interface ResizeOptions {
  image: HTMLImageElement;
  sourceFile: Pick<File, "type" | "name">;
  width: number;
  height: number;
  format: ResizeFormat;
  mode?: ResizeMode;
  background?: ResizeBackground;
  maximumBytes?: number;
  encoder?: ResizeEncoder;
}

export interface ResizeDrawPlan {
  sourceX: number;
  sourceY: number;
  sourceWidth: number;
  sourceHeight: number;
  destinationX: number;
  destinationY: number;
  destinationWidth: number;
  destinationHeight: number;
}

export interface ResizeDetails {
  originalWidth: number;
  originalHeight: number;
  outputWidth: number;
  outputHeight: number;
}

export interface ResizeResult extends ExportResult {
  resize: ResizeDetails;
}

function getMimeType(format: ResizeFormat) {
  switch (format) {
    case "jpeg":
      return "image/jpeg";
    case "webp":
      return "image/webp";
    default:
      return "image/png";
  }
}

function getExtension(format: ResizeFormat) {
  return format === "jpeg" ? "jpg" : format;
}

export function getDefaultResizeFormat(
  sourceFile: Pick<File, "type" | "name">,
): ResizeFormat {
  const type = sourceFile.type.toLowerCase();
  if (type === "image/jpeg" || type === "image/jpg") return "jpeg";
  if (type === "image/webp") return "webp";
  if (type === "image/png") return "png";

  const extension = sourceFile.name.match(/\.([a-z0-9]+)$/i)?.[1]?.toLowerCase();
  if (extension === "jpg" || extension === "jpeg") return "jpeg";
  if (extension === "webp") return "webp";
  return "png";
}

function getOutputFilename(
  sourceFile: Pick<File, "name">,
  width: number,
  height: number,
  format: ResizeFormat,
) {
  const basename = sourceFile.name.replace(/\.[^.]+$/, "") || "image";
  return `${basename}-${width}x${height}.${getExtension(format)}`;
}

export function normalizeResizeDimension(value: number): number {
  if (!Number.isFinite(value)) {
    throw new ResizeError("invalid-dimensions", "Width and height must be valid numbers.");
  }

  const dimension = Math.round(value);
  if (dimension < MIN_RESIZE_DIMENSION || dimension > MAX_RESIZE_DIMENSION) {
    throw new ResizeError(
      "invalid-dimensions",
      `Choose dimensions from ${MIN_RESIZE_DIMENSION} to ${MAX_RESIZE_DIMENSION} pixels.`,
    );
  }

  return dimension;
}

function normalizeSourceDimensions(width: number, height: number) {
  if (
    !Number.isFinite(width) ||
    !Number.isFinite(height) ||
    width < 1 ||
    height < 1
  ) {
    throw new ResizeError(
      "invalid-image",
      "This image does not have usable dimensions for resizing.",
    );
  }

  return { width: Math.round(width), height: Math.round(height) };
}

export function calculateResizeDrawPlan(
  sourceWidth: number,
  sourceHeight: number,
  outputWidth: number,
  outputHeight: number,
  mode: ResizeMode,
): ResizeDrawPlan {
  const source = normalizeSourceDimensions(sourceWidth, sourceHeight);
  const output = {
    width: normalizeResizeDimension(outputWidth),
    height: normalizeResizeDimension(outputHeight),
  };

  if (mode === "stretch") {
    return {
      sourceX: 0,
      sourceY: 0,
      sourceWidth: source.width,
      sourceHeight: source.height,
      destinationX: 0,
      destinationY: 0,
      destinationWidth: output.width,
      destinationHeight: output.height,
    };
  }

  const scale = mode === "crop"
    ? Math.max(output.width / source.width, output.height / source.height)
    : Math.min(output.width / source.width, output.height / source.height);

  if (mode === "crop") {
    const visibleWidth = output.width / scale;
    const visibleHeight = output.height / scale;
    return {
      sourceX: (source.width - visibleWidth) / 2,
      sourceY: (source.height - visibleHeight) / 2,
      sourceWidth: visibleWidth,
      sourceHeight: visibleHeight,
      destinationX: 0,
      destinationY: 0,
      destinationWidth: output.width,
      destinationHeight: output.height,
    };
  }

  const destinationWidth = source.width * scale;
  const destinationHeight = source.height * scale;
  return {
    sourceX: 0,
    sourceY: 0,
    sourceWidth: source.width,
    sourceHeight: source.height,
    destinationX: (output.width - destinationWidth) / 2,
    destinationY: (output.height - destinationHeight) / 2,
    destinationWidth,
    destinationHeight,
  };
}

export function getResizeCanvasBackground(
  format: ResizeFormat,
  background: ResizeBackground,
): ResizeBackground {
  return format === "jpeg" && background === "transparent" ? "white" : background;
}

export function calculateAspectLockedDimensions(
  sourceWidth: number,
  sourceHeight: number,
  changed: "width" | "height",
  value: number,
) {
  const source = normalizeSourceDimensions(sourceWidth, sourceHeight);
  const nextValue = normalizeResizeDimension(value);

  if (changed === "width") {
    return {
      width: nextValue,
      height: Math.max(
        MIN_RESIZE_DIMENSION,
        Math.min(
          MAX_RESIZE_DIMENSION,
          Math.round((nextValue * source.height) / source.width),
        ),
      ),
    };
  }

  return {
    width: Math.max(
      MIN_RESIZE_DIMENSION,
      Math.min(
        MAX_RESIZE_DIMENSION,
        Math.round((nextValue * source.width) / source.height),
      ),
    ),
    height: nextValue,
  };
}

function createCanvasEncoder(): ResizeEncoder {
  return async ({ image, width, height, format, mode, background, maximumBytes }) => {
    if (typeof document === "undefined") {
      throw new ResizeError(
        "encoding-failure",
        "Image resizing requires a browser canvas.",
      );
    }

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) {
      throw new ResizeError(
        "encoding-failure",
        "Your browser could not prepare the image for resizing.",
      );
    }

    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = "high";
    context.clearRect(0, 0, width, height);

    const canvasBackground = getResizeCanvasBackground(format, background);
    if (canvasBackground !== "transparent") {
      context.fillStyle = canvasBackground;
      context.fillRect(0, 0, width, height);
    }

    const plan = calculateResizeDrawPlan(
      image.naturalWidth || image.width,
      image.naturalHeight || image.height,
      width,
      height,
      mode,
    );
    context.drawImage(
      image,
      plan.sourceX,
      plan.sourceY,
      plan.sourceWidth,
      plan.sourceHeight,
      plan.destinationX,
      plan.destinationY,
      plan.destinationWidth,
      plan.destinationHeight,
    );

    const mimeType = getMimeType(format);
    const quality = format === "png" ? undefined : 0.92;
    const encode = (quality?: number) => new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((blob) => {
        if (!blob?.size) {
          reject(new ResizeError("encoding-failure", "Your browser could not create the resized image."));
        } else if (blob.type.toLowerCase() !== mimeType) {
          reject(new ResizeError("unsupported-format", "Your browser could not encode this image in the requested format."));
        } else {
          resolve(blob);
        }
      }, mimeType, quality);
    });

    let blob = await encode(quality);
    if (maximumBytes !== undefined && blob.size > maximumBytes) {
      let low = 0;
      let high = quality ?? 0.92;
      blob = await encode(low);
      if (blob.size > maximumBytes) {
        throw new ResizeError("file-size-limit", "The JPEG cannot meet that file-size limit at these dimensions. Increase the limit or reduce the dimensions.");
      }
      for (let attempt = 0; attempt < 8; attempt++) {
        const candidateQuality = (low + high) / 2;
        const candidate = await encode(candidateQuality);
        if (candidate.size <= maximumBytes) {
          blob = candidate;
          low = candidateQuality;
        } else {
          high = candidateQuality;
        }
      }
    }

    return blob;
  };
}

export async function resizeImage(options: ResizeOptions): Promise<ResizeResult> {
  const originalWidth = options.image.naturalWidth || options.image.width;
  const originalHeight = options.image.naturalHeight || options.image.height;
  const source = normalizeSourceDimensions(originalWidth, originalHeight);
  const width = normalizeResizeDimension(options.width);
  const height = normalizeResizeDimension(options.height);
  const mode = options.mode ?? "fit";
  const background = options.background ?? "white";
  const { maximumBytes } = options;
  if (maximumBytes !== undefined && (options.format !== "jpeg" || !Number.isSafeInteger(maximumBytes) || maximumBytes < 1)) {
    throw new ResizeError("file-size-limit", "Enter a positive file-size limit for JPEG output.");
  }
  const encoder = options.encoder ?? createCanvasEncoder();

  let blob: Blob;
  try {
    blob = await encoder({
      image: options.image,
      width,
      height,
      format: options.format,
      mode,
      background,
      ...(maximumBytes === undefined ? {} : { maximumBytes }),
    });
  } catch (error) {
    if (error instanceof ResizeError) throw error;
    throw new ResizeError(
      "encoding-failure",
      "Your browser could not create the resized image.",
    );
  }

  const mimeType = getMimeType(options.format);
  if (!blob || blob.size <= 0) {
    throw new ResizeError(
      "encoding-failure",
      "Your browser could not create the resized image.",
    );
  }
  if (blob.type.toLowerCase() !== mimeType) {
    throw new ResizeError(
      "unsupported-format",
      `Your browser could not encode this image as ${options.format === "jpeg" ? "JPEG" : options.format.toUpperCase()}.`,
    );
  }

  return {
    blob,
    width,
    height,
    format: options.format,
    mimeType,
    filename: getOutputFilename(options.sourceFile, width, height, options.format),
    resize: {
      originalWidth: source.width,
      originalHeight: source.height,
      outputWidth: width,
      outputHeight: height,
    },
  };
}
