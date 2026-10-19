export interface GeminiResult {
  imageData: ImageData;
  meta: { applied?: boolean; reason?: string; qualityStatus?: string; position?: { x: number; y: number; width: number; height: number }; [key: string]: unknown };
}
export function removeWatermarkFromImageDataSync(image: ImageData): GeminiResult;
