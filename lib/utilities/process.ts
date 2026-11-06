import type { UtilityInput, UtilityOutput, UtilityToolId } from "./types";
import {
  processBase64,
  processCircleCrop,
  processCollage,
  processFaceBlur,
  processFavicon,
  processImageToAvif,
  processOgImage,
  processPhysicalResize,
  processCombineImages,
  processPixelSizeResize,
  processSignatureResizer,
  processWatermark,
} from "./image-processors";
import { detectImageFormat } from "./canvas";

export async function processUtility(id: UtilityToolId, input: UtilityInput): Promise<UtilityOutput[]> {
  const file = input.files[0];
  switch (id) {
    case "image-to-avif":
      return [await processImageToAvif(requireFile(file), input)];
    case "blur-face":
      return [await processFaceBlur(requireFile(file), input)];
    case "resize-cm-mm":
      return [await processPhysicalResize(requireFile(file), input)];
    case "circle-crop":
      return [await processCircleCrop(requireFile(file), input)];
    case "photo-collage":
      return [await processCollage(input.files, input)];
    case "bulk-crop":
    case "bulk-watermark":
      throw new Error("Bulk crop and watermark run through the batch workspace.");
    case "watermark-image":
      return [await processWatermark(requireFile(file), input)];
    case "resize-pixels-kb":
      return [await processPixelSizeResize(requireFile(file), input)];
    case "signature-resizer":
      return [await processSignatureResizer(requireFile(file), input)];
    case "combine-images":
      return [await processCombineImages(input.files, input)];
    case "favicon-generator":
      return processFavicon(requireFile(file), input);
    case "og-image-generator":
      return [await processOgImage(file, input)];
    case "image-to-base64":
      return [await processBase64(requireFile(file), input)];
    case "image-to-pdf": {
      const { processImagesToPdf } = await import("./document-processors");
      return [await processImagesToPdf(input.files, input)];
    }
    case "jpg-to-pdf": {
      const { processImagesToPdf } = await import("./document-processors");
      for (const f of input.files) {
        const format = await detectImageFormat(f);
        if (format !== "jpeg") throw new Error(`${f.name}: Upload only JPG images for this tool.`);
      }
      return [await processImagesToPdf(input.files, input)];
    }
    case "png-to-pdf": {
      const { processImagesToPdf } = await import("./document-processors");
      for (const f of input.files) {
        const format = await detectImageFormat(f);
        if (format !== "png") throw new Error(`${f.name}: Upload only PNG images for this tool.`);
      }
      return [await processImagesToPdf(input.files, input)];
    }
    case "pdf-to-image": {
      const { processPdfToImages } = await import("./document-processors");
      return processPdfToImages(requireFile(file), input);
    }
    case "pdf-to-jpg": {
      const { processPdfToImages } = await import("./document-processors");
      return processPdfToImages(requireFile(file), { ...input, settings: { ...input.settings, format: "jpeg" } });
    }
    case "pdf-to-png": {
      const { processPdfToImages } = await import("./document-processors");
      return processPdfToImages(requireFile(file), { ...input, settings: { ...input.settings, format: "png" } });
    }
    case "gif-maker": {
      const { processGifMaker } = await import("./animation-processors");
      return [await processGifMaker(input.files, input)];
    }
    case "video-to-gif": {
      const { processVideoToGif } = await import("./animation-processors");
      return [await processVideoToGif(requireFile(file), input)];
    }
    case "compress-gif": {
      const { processGifCompression } = await import("./animation-processors");
      return [await processGifCompression(requireFile(file), input)];
    }
    default:
      throw new Error(`No processor is registered for ${String(id)}.`);
  }
}

function requireFile(file?: File): File {
  if (!file) throw new Error("Choose a file before processing.");
  return file;
}
