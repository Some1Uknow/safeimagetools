import type { BatchEntitlement, BatchItem, BatchSettings } from "./types.ts";

export const FREE_BATCH_MAX_FILES = 5;
export const MAX_BATCH_RETAINED_FILES = 100;
export const PREMIUM_BATCH_MAX_FILES = MAX_BATCH_RETAINED_FILES;
export const MAX_BATCH_INPUT_BYTES = 32 * 1024 * 1024;
export const MAX_BATCH_INPUT_PIXELS = 24_000_000;
export const MAX_BATCH_OUTPUT_PIXELS = 24_000_000;
export const MAX_BATCH_OUTPUT_EDGE = 16_384;
export const MAX_BATCH_OUTPUT_BYTES = 128 * 1024 * 1024;
// ZIP assembly temporarily holds output Blobs, worker input buffers, archive bytes, and the
// resulting Blob. This keeps that work near 64 MiB of archive data (plus one live canvas), well
// below the broader 128 MiB retained-output limit.
export const MAX_BATCH_ZIP_INPUT_BYTES = 16 * 1024 * 1024;
export const BATCH_THUMBNAIL_EDGE = 112;

export function getBatchFileLimit(entitlement: BatchEntitlement): number {
  return entitlement.state === "active" || entitlement.state === "wallet" ? PREMIUM_BATCH_MAX_FILES : FREE_BATCH_MAX_FILES;
}

export function getInputResourceError(fileBytes: number, width: number, height: number): string | null {
  if (fileBytes > MAX_BATCH_INPUT_BYTES) return "This file is larger than the 32 MB browser safety limit.";
  if (width > MAX_BATCH_OUTPUT_EDGE || height > MAX_BATCH_OUTPUT_EDGE) {
    return "This image exceeds the 16,384-pixel edge limit for batch processing.";
  }
  if (width * height > MAX_BATCH_INPUT_PIXELS) {
    return "This image exceeds the 24-megapixel browser safety limit for batch processing.";
  }
  return null;
}

export function getOutputResourceError(width: number, height: number): string | null {
  if (width < 1 || height < 1 || !Number.isFinite(width) || !Number.isFinite(height)) {
    return "The requested output dimensions are not valid.";
  }
  if (width > MAX_BATCH_OUTPUT_EDGE || height > MAX_BATCH_OUTPUT_EDGE) {
    return "The requested output exceeds the 16,384-pixel edge limit.";
  }
  if (width * height > MAX_BATCH_OUTPUT_PIXELS) {
    return "The requested output exceeds the 24-megapixel browser safety limit.";
  }
  return null;
}

export function countSelectedEligible(items: readonly BatchItem[], settings: BatchSettings): number {
  return items.filter((item) =>
    item.status === "ready" &&
    item.selected &&
    !(settings.task === "convert" && item.format === settings.format),
  ).length;
}

export function getFreeSelectionError(count: number): string | null {
  return count > FREE_BATCH_MAX_FILES
    ? `A free batch can process up to ${FREE_BATCH_MAX_FILES} eligible images. Choose fewer images to continue.`
    : null;
}

export function getBatchRetainedFileLimitError(retainedCount: number, additionCount: number): string | null {
  if (retainedCount + additionCount <= MAX_BATCH_RETAINED_FILES) return null;
  const available = Math.max(0, MAX_BATCH_RETAINED_FILES - retainedCount);
  const excess = additionCount - available;
  const removeText = excess === 1 ? "Remove one file" : `Remove ${excess} files`;
  return `These ${additionCount} selected ${additionCount === 1 ? "file was" : "files were"} not added. You can keep up to ${MAX_BATCH_RETAINED_FILES} files at a time. ${removeText} and try again.`;
}

export function getBatchZipBudgetError(totalBytes: number): string | null {
  return totalBytes > MAX_BATCH_ZIP_INPUT_BYTES
    ? `These completed outputs are too large to package into one ZIP (maximum ${MAX_BATCH_ZIP_INPUT_BYTES / (1024 * 1024)} MB). Download the images individually.`
    : null;
}

export function isBatchItemPremiumLocked(item: Pick<BatchItem, "format">, entitlement: BatchEntitlement): boolean {
  return item.format === "heic" && entitlement.state !== "active" && entitlement.state !== "wallet";
}
