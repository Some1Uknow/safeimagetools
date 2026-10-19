import {
  getConversionFilename,
  getConversionFormat,
  getConversionLabel,
  getConversionMimeType,
  isLossyConversionFormat,
  needsConversionBackground,
} from "./conversion.ts";
import type { ConversionFormat, ConversionInputFormat } from "./conversion.ts";

export interface ConvertImageOptions {
  file: Pick<File, "name" | "type">;
  image: HTMLImageElement;
  inputFormat?: ConversionInputFormat;
  outputFormat: ConversionFormat;
  quality?: number;
  background?: string;
}

export interface ConvertImageResult {
  blob: Blob;
  format: ConversionFormat;
  filename: string;
  width: number;
  height: number;
}

export async function convertImage(options: ConvertImageOptions): Promise<ConvertImageResult> {
  const inputFormat = options.inputFormat ?? getConversionFormat(options.file);
  if (!inputFormat) throw new Error("Choose a JPG, PNG, or WebP image.");
  if (inputFormat === options.outputFormat) {
    throw new Error("Choose a different output format before converting.");
  }

  const width = options.image.naturalWidth || options.image.width;
  const height = options.image.naturalHeight || options.image.height;
  if (!Number.isFinite(width) || !Number.isFinite(height) || width < 1 || height < 1) {
    throw new Error(`The ${getConversionLabel(inputFormat)} has no usable dimensions.`);
  }
  if (typeof document === "undefined") throw new Error("Image conversion requires a browser canvas.");

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  try {
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Canvas is unavailable.");

    if (needsConversionBackground(inputFormat, options.outputFormat)) {
      context.fillStyle = options.background ?? "#ffffff";
      context.fillRect(0, 0, width, height);
    } else {
      context.clearRect(0, 0, width, height);
    }
    context.drawImage(options.image, 0, 0, width, height);

    const mimeType = getConversionMimeType(options.outputFormat);
    const quality = isLossyConversionFormat(options.outputFormat)
      ? Math.min(1, Math.max(0, (options.quality ?? 90) / 100))
      : undefined;
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (result) => {
          if (result && result.size > 0 && result.type.toLowerCase() === mimeType) resolve(result);
          else reject(new Error(`The browser could not create a ${getConversionLabel(options.outputFormat)}.`));
        },
        mimeType,
        quality,
      );
    });

    return {
      blob,
      format: options.outputFormat,
      filename: getConversionFilename(options.file.name, options.outputFormat),
      width,
      height,
    };
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}
