import type {
  Adjustments,
  CropRect,
  DrawingPath,
  ExportSettings,
  ShapeOverlay,
  TextOverlay,
  Transform,
} from "./types";
import { renderCompositeToCanvas } from "./render";

export interface ExportOptions {
  image: HTMLImageElement;
  adjustments: Adjustments;
  transform: Transform;
  drawingPaths: DrawingPath[];
  texts: TextOverlay[];
  shapes: ShapeOverlay[];
  cropRect?: CropRect | null;
  settings: ExportSettings;
}

export interface ExportResult {
  blob: Blob;
  width: number;
  height: number;
  format: ExportSettings["format"];
  mimeType: string;
  filename: string;
}

function getMimeType(format: ExportSettings["format"]) {
  switch (format) {
    case "jpeg":
      return "image/jpeg";
    case "webp":
      return "image/webp";
    default:
      return "image/png";
  }
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality: number,
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob && blob.size > 0 && blob.type.toLowerCase() === mimeType) resolve(blob);
        else reject(new Error("The browser could not create an image export."));
      },
      mimeType,
      quality,
    );
  });
}

export async function exportImage(options: ExportOptions): Promise<ExportResult> {
  const mimeType = getMimeType(options.settings.format);
  const canvas = document.createElement("canvas");
  const dimensions = renderCompositeToCanvas(canvas, {
    image: options.image,
    adjustments: options.adjustments,
    transform: options.transform,
    drawingPaths: options.drawingPaths,
    texts: options.texts,
    shapes: options.shapes,
    cropRect: options.cropRect,
    scale: options.settings.scale,
  });
  const quality = options.settings.format === "png" ? 1 : options.settings.quality / 100;
  const blob = await canvasToBlob(canvas, mimeType, quality);
  const extension = options.settings.format === "jpeg" ? "jpg" : options.settings.format;

  return {
    blob,
    width: dimensions.width,
    height: dimensions.height,
    format: options.settings.format,
    mimeType,
    filename: `edited-image.${extension}`,
  };
}

export function downloadExportResult(result: ExportResult) {
  const url = URL.createObjectURL(result.blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = result.filename;
  link.rel = "noopener";
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
