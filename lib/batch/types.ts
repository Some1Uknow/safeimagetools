import type { CompressionFormat, ResizeFormat } from "../types.ts";
import type { ConversionFormat } from "../conversion.ts";

export type BatchTask = "resize" | "compress" | "convert" | "crop" | "watermark";

export type BatchItemStatus =
  | "checking"
  | "ready"
  | "invalid"
  | "queued"
  | "processing"
  | "done"
  | "failed"
  | "cancelled";

export type BatchJobStatus =
  | "empty"
  | "preflighting"
  | "configuring"
  | "processing"
  | "completed"
  | "stopped";

export type BatchEntitlement =
  | { state: "free" }
  | { state: "checking" }
  | { state: "active"; product: "premium-subscription" }
  | { state: "wallet"; product: "credit-balance" }
  | { state: "unavailable" };

export type BatchResizeSettings = {
  task: "resize";
  method: "fit" | "percentage";
  maxWidth: number;
  maxHeight: number;
  percentage: number;
  format: "original" | ResizeFormat;
};

export type BatchCompressSettings = {
  task: "compress";
  targetKb: number;
  format: "auto" | CompressionFormat;
};

export type BatchConvertSettings = {
  task: "convert";
  format: ConversionFormat;
  quality: number;
  background: string;
};

export type BatchCropSettings = {
  task: "crop";
  x: number;
  y: number;
  width: number;
  height: number;
};

export type BatchWatermarkSettings = {
  task: "watermark";
  text: string;
  color: string;
  opacity: number;
  scale: number;
  position: "top-left" | "top-right" | "center" | "bottom-left" | "bottom-right";
  tiled: boolean;
  logoSelected: boolean;
};

export type BatchSettings =
  | BatchResizeSettings
  | BatchCompressSettings
  | BatchConvertSettings
  | BatchCropSettings
  | BatchWatermarkSettings;

export type BatchImageFormat = ConversionFormat;
export type BatchInputFormat = BatchImageFormat | "heic";

export interface BatchPreflightResult {
  format: BatchInputFormat;
  width: number;
  height: number;
  thumbnailUrl?: string;
}

export interface BatchOperationResult {
  blob: Blob;
  filename: string;
  format: BatchImageFormat;
  mimeType: string;
  width: number;
  height: number;
  originalWidth: number;
  originalHeight: number;
  originalBytes: number;
  outputBytes: number;
  alreadyUnderTarget?: boolean;
  unchanged?: boolean;
  resized?: boolean;
}

export interface BatchItem {
  id: string;
  file: File;
  name: string;
  status: BatchItemStatus;
  selected: boolean;
  format?: BatchInputFormat;
  width?: number;
  height?: number;
  thumbnailUrl?: string;
  error?: string;
  noChange?: boolean;
  billable?: boolean;
  creditOperationId?: string;
  result?: BatchOperationResult;
}
