import { compressImageToTarget } from "../compress.ts";
import { convertImage } from "../convert-image.ts";
import { resizeImage } from "../resize.ts";
import { decodeBatchImage } from "./decode.ts";
import { getOutputResourceError, isBatchItemPremiumLocked } from "./limits.ts";
import { encodeCanvas, outputExtension } from "../output-format.ts";
import { drawBatchWatermark } from "./watermark.ts";
import type { BatchEntitlement, BatchImageFormat, BatchInputFormat, BatchItem, BatchOperationResult, BatchResizeSettings, BatchSettings } from "./types.ts";

export interface BatchDimensions {
  width: number;
  height: number;
}

function clampDimension(value: number) {
  return Math.max(1, Math.round(value));
}

export function calculateBatchResizeDimensions(
  sourceWidth: number,
  sourceHeight: number,
  settings: BatchResizeSettings,
): BatchDimensions {
  if (!Number.isFinite(sourceWidth) || !Number.isFinite(sourceHeight) || sourceWidth < 1 || sourceHeight < 1) {
    throw new Error("This image does not have usable dimensions for resizing.");
  }
  if (settings.method === "percentage") {
    const scale = settings.percentage / 100;
    if (!Number.isFinite(scale) || scale <= 0) throw new Error("Choose a resize percentage greater than zero.");
    return {
      width: clampDimension(sourceWidth * scale),
      height: clampDimension(sourceHeight * scale),
    };
  }
  if (!Number.isFinite(settings.maxWidth) || !Number.isFinite(settings.maxHeight) || settings.maxWidth < 1 || settings.maxHeight < 1) {
    throw new Error("Choose valid maximum width and height values.");
  }
  const scale = Math.min(settings.maxWidth / sourceWidth, settings.maxHeight / sourceHeight, 1);
  return {
    width: clampDimension(sourceWidth * scale),
    height: clampDimension(sourceHeight * scale),
  };
}

export function isBatchItemNoChange(item: Pick<BatchItem, "format" | "width" | "height">, settings: BatchSettings): boolean {
  if (settings.task === "convert") return item.format === settings.format;
  if (settings.task === "crop") return settings.x === 0 && settings.y === 0 && settings.width === 100 && settings.height === 100;
  if (settings.task === "watermark") return false;
  if (settings.task !== "resize" || !item.format || !item.width || !item.height) return false;
  const outputFormat = item.format;
  if (outputFormat !== item.format) return false;
  try {
    const output = calculateBatchResizeDimensions(item.width, item.height, settings);
    return output.width === item.width && output.height === item.height;
  } catch {
    return false;
  }
}

function assertReady(item: BatchItem): asserts item is BatchItem & { format: BatchInputFormat; width: number; height: number } {
  if (!item.format || !item.width || !item.height) {
    throw new Error("This image did not finish checking. Remove it and choose it again.");
  }
}

function normalizeResult(
  result: {
    blob: Blob;
    filename: string;
    format: BatchOperationResult["format"];
    mimeType?: string;
    width: number;
    height: number;
    originalWidth: number;
    originalHeight: number;
    originalBytes: number;
    alreadyUnderTarget?: boolean;
    unchanged?: boolean;
    resized?: boolean;
  },
): BatchOperationResult {
  return {
    ...result,
    mimeType: result.mimeType ?? result.blob.type,
    outputBytes: result.blob.size,
  };
}

export async function processBatchItem(item: BatchItem, settings: BatchSettings, entitlement: BatchEntitlement = { state: "free" }, watermarkLogo?: File | null, signal?: AbortSignal): Promise<BatchOperationResult> {
  signal?.throwIfAborted();
  assertReady(item);
  if (isBatchItemPremiumLocked(item, entitlement)) throw new Error("Batch HEIC conversion needs credits. Convert one HEIC photo free with the single-image tool.");
  if (isBatchItemNoChange(item, settings)) throw new Error("These settings do not change this image.");

  if (item.format === "heic" && settings.task !== "convert") {
    throw new Error("Use Batch Convert for HEIC photos.");
  }
  const decoded = await decodeBatchImage(item.file, signal);
  try {
    signal?.throwIfAborted();
    if (settings.task === "crop" || settings.task === "watermark") {
      const format = item.format as BatchImageFormat;
      if (settings.task === "crop") {
        const { x, y, width: cropWidth, height: cropHeight } = settings;
        if (![x, y, cropWidth, cropHeight].every(Number.isFinite) || x < 0 || y < 0 || cropWidth <= 0 || cropHeight <= 0 || x + cropWidth > 100 || y + cropHeight > 100) {
          throw new Error("Keep the crop rectangle inside the reference image.");
        }
        const left = Math.round(decoded.width * x / 100);
        const top = Math.round(decoded.height * y / 100);
        const right = Math.min(decoded.width, Math.round(decoded.width * (x + cropWidth) / 100));
        const bottom = Math.min(decoded.height, Math.round(decoded.height * (y + cropHeight) / 100));
        const width = Math.max(1, right - left);
        const height = Math.max(1, bottom - top);
        const cropped = document.createElement("canvas");
        try {
          cropped.width = width;
          cropped.height = height;
          const cropContext = cropped.getContext("2d");
          if (!cropContext) throw new Error("The browser could not prepare this crop.");
          cropContext.drawImage(decoded.image, left, top, width, height, 0, 0, width, height);
          const blob = await encodeCanvas(cropped, format);
          signal?.throwIfAborted();
          return normalizeResult({
            blob,
            filename: `${item.name.replace(/\.[^.]+$/, "")}-cropped.${outputExtension(format)}`,
            format,
            width,
            height,
            originalWidth: decoded.width,
            originalHeight: decoded.height,
            originalBytes: item.file.size,
          });
        } finally {
          cropped.width = cropped.height = 0;
        }
      }

      let logoImage: Awaited<ReturnType<typeof decodeBatchImage>> | null = null;
      if (watermarkLogo) {
        logoImage = await decodeBatchImage(watermarkLogo, signal);
      }
      const canvas = document.createElement("canvas");
      try {
        canvas.width = decoded.width;
        canvas.height = decoded.height;
        const context = canvas.getContext("2d");
        if (!context) throw new Error("The browser could not prepare this image.");
        context.drawImage(decoded.image, 0, 0);
        const width = decoded.width;
        const height = decoded.height;
        drawBatchWatermark(context, width, height, settings, logoImage?.image ?? null);
        const blob = await encodeCanvas(canvas, format);
        signal?.throwIfAborted();
        return normalizeResult({
          blob,
          filename: `${item.name.replace(/\.[^.]+$/, "")}-watermarked.${outputExtension(format)}`,
          format,
          width,
          height,
          originalWidth: decoded.width,
          originalHeight: decoded.height,
          originalBytes: item.file.size,
        });
      } finally {
        canvas.width = canvas.height = 0;
        logoImage?.release();
      }
    }

    if (settings.task === "resize") {
      const dimensions = calculateBatchResizeDimensions(decoded.width, decoded.height, settings);
      const resourceError = getOutputResourceError(dimensions.width, dimensions.height);
      if (resourceError) throw new Error(resourceError);
      const format = item.format === "heic" ? "jpeg" : item.format;
      const result = await resizeImage({
        image: decoded.image,
        sourceFile: item.file,
        width: dimensions.width,
        height: dimensions.height,
        format,
        // Dimensions are calculated per source image with the same aspect ratio, so stretching
        // exactly fills that per-image canvas without crop or padding.
        mode: "stretch",
        background: format === "jpeg" ? "white" : "transparent",
      });
      signal?.throwIfAborted();
      return normalizeResult({
        blob: result.blob,
        filename: result.filename,
        format: result.format,
        mimeType: result.mimeType,
        width: result.width,
        height: result.height,
        unchanged: result.width === decoded.width && result.height === decoded.height && format === item.format,
        originalWidth: result.resize.originalWidth,
        originalHeight: result.resize.originalHeight,
        originalBytes: item.file.size,
      });
    }

    if (settings.task === "compress") {
      const format = item.format === "jpeg" ? "jpeg" : item.format === "webp" ? "webp" : "png";
      const result = await compressImageToTarget({
        image: decoded.image,
        sourceFile: item.file,
        targetBytes: settings.targetKb * 1024,
        format,
      });
      signal?.throwIfAborted();
      return normalizeResult({
        blob: result.blob,
        filename: result.filename,
        format: result.format,
        mimeType: result.mimeType,
        width: result.width,
        height: result.height,
        originalWidth: result.compression.originalWidth,
        originalHeight: result.compression.originalHeight,
        originalBytes: result.compression.originalBytes,
        alreadyUnderTarget: result.compression.alreadyUnderTarget,
        resized: result.compression.resized,
      });
    }

    const result = await convertImage({
      file: item.file,
      image: decoded.image,
      inputFormat: item.format,
      outputFormat: settings.format,
      quality: settings.quality,
      background: settings.background,
    });
    signal?.throwIfAborted();
    return normalizeResult({
      blob: result.blob,
      filename: result.filename,
      format: result.format,
      mimeType: result.blob.type,
      width: result.width,
      height: result.height,
      originalWidth: decoded.width,
      originalHeight: decoded.height,
      originalBytes: item.file.size,
    });
  } finally {
    decoded.release();
  }
}
