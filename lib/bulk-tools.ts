import type { ToolOperation } from "./tools";

export interface BulkToolDefinition {
  slug: string;
  title: string;
  description: string;
  operation: ToolOperation;
}

export const bulkTools: readonly BulkToolDefinition[] = [
  { slug: "batch-resize", title: "Bulk Image Resizer", description: "Resize multiple JPG, PNG, and WebP images to shared dimensions or a percentage.", operation: "resize" },
  { slug: "batch-compress", title: "Bulk Image Compressor", description: "Compress multiple JPG, PNG, and WebP images to a target file size.", operation: "compression" },
  { slug: "batch-convert", title: "Bulk Image Converter", description: "Convert HEIC, JPG, PNG, and WebP images to one shared output format.", operation: "conversion" },
  { slug: "bulk-crop", title: "Bulk Crop Images", description: "Apply one relative crop to multiple JPG, PNG, or WebP images, then review each result.", operation: "utility" },
  { slug: "bulk-watermark", title: "Bulk Watermark Images", description: "Add a positioned text or logo watermark to multiple JPG, PNG, or WebP images.", operation: "utility" },
  { slug: "bulk-background-remover", title: "Bulk Background Remover", description: "Remove backgrounds from multiple photos, review previews, and download your results.", operation: "portrait-ai" },
];
