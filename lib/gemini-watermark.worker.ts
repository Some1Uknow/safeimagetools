import { removeWatermarkFromImageDataSync } from "./vendor/gemini-engine.js";

self.onmessage = (event: MessageEvent<{ width: number; height: number; pixels: Uint8ClampedArray<ArrayBuffer> }>) => {
  try {
    const { width, height, pixels } = event.data;
    if (!Number.isInteger(width) || !Number.isInteger(height) || width < 80 || height < 80 || width * height > 12_000_000 || pixels.length !== width * height * 4) {
      throw new Error("Choose an image between 80 pixels per edge and 12 megapixels.");
    }
    const result = removeWatermarkFromImageDataSync(new ImageData(pixels, width, height));
    if (result.meta.applied !== true || result.meta.qualityStatus !== "clean") {
      throw new Error("A supported visible Gemini mark could not be removed confidently. Try the original downloaded image, without cropping or resizing it.");
    }
    self.postMessage({ width, height, pixels: result.imageData.data }, { transfer: [result.imageData.data.buffer] });
  } catch (error) {
    self.postMessage({ error: error instanceof Error ? error.message : "This image could not be processed." });
  }
};
