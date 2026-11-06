export type UtilityToolId =
  | "bulk-crop"
  | "image-to-avif"
  | "blur-face"
  | "resize-pixels-kb"
  | "signature-resizer"
  | "combine-images"
  | "resize-cm-mm"
  | "circle-crop"
  | "photo-collage"
  | "watermark-image"
  | "bulk-watermark"
  | "image-to-pdf"
  | "jpg-to-pdf"
  | "png-to-pdf"
  | "pdf-to-image"
  | "pdf-to-jpg"
  | "pdf-to-png"
  | "favicon-generator"
  | "og-image-generator"
  | "image-to-base64"
  | "gif-maker"
  | "video-to-gif"
  | "compress-gif";

export type UtilitySettings = Record<string, string | number | boolean>;

export interface UtilityOutput {
  blob: Blob;
  filename: string;
  mimeType: string;
  width?: number;
  height?: number;
  text?: string;
  notice?: string;
}

export type UtilityImageFormat = "jpeg" | "png" | "webp";

export interface UtilityInput {
  files: File[];
  asset?: File | null;
  settings: UtilitySettings;
  signal?: AbortSignal;
  onProgress?: (completed: number, total: number) => void;
}
