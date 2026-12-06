import { getCatalogueToolDefinitions, getToolDefinition, getToolFamilyDefinition } from "./tools";
import type { ToolDefinition } from "./tools";

const relatedSlugs: Record<string, readonly string[]> = {
  "transparent-background-maker": ["background-remover", "white-background-maker", "add-background-to-photo", "change-image-background-color"],
  "white-background-maker": ["transparent-background-maker", "change-image-background-color", "add-background-to-photo", "background-remover"],
  "change-image-background-color": ["white-background-maker", "add-background-to-photo", "transparent-background-maker", "background-remover"],
  "add-background-to-photo": ["transparent-background-maker", "white-background-maker", "change-image-background-color", "background-remover"],
  "background-remover": ["transparent-background-maker", "white-background-maker", "change-image-background-color", "add-background-to-photo"],
  "image-enhancer": ["brighten-image", "adjust-image", "darken-image", "image-filters"],
  "brighten-image": ["image-enhancer", "adjust-image", "darken-image"],
  "resize-image": ["square-image", "crop-image", "compress-image"],
  "gemini-watermark-remover": ["convert-image", "remove-image-metadata", "resize-image"],
  "ai-image-detector": ["exif-viewer", "remove-image-metadata", "redact-image", "editor"],
  "remove-image-metadata": ["exif-viewer", "redact-image", "crop-image", "heic-to-jpg"],
  "exif-viewer": ["remove-image-metadata", "redact-image", "crop-image"],
  "redact-image": ["remove-image-metadata", "blur-face", "crop-image", "resize-image"],
  editor: ["crop-image", "resize-image", "compress-image"],
  "square-image": ["square-image-cropper", "resize-image"],
  "passport-size-photo": ["passport-photo-maker", "resize-image", "crop-image"],
  "passport-photo-maker": ["passport-size-photo", "resize-image", "crop-image"],
  "compress-image": ["compress-image-to-50kb", "compress-image-to-100kb", "resize-image", "convert-image"],
  "compress-image-to-50kb": ["compress-image", "compress-image-to-100kb", "resize-image", "convert-image"],
  "compress-image-to-100kb": ["compress-image", "compress-image-to-50kb", "resize-image", "convert-image"],
  "crop-image": ["square-image-cropper", "crop-image-3x4", "crop-image-16x9", "resize-image"],
  "square-image-cropper": ["crop-image", "square-image"],
  "crop-image-3x4": ["crop-image", "crop-image-4x5", "resize-image"],
  "crop-image-4x5": ["crop-image", "crop-image-3x4", "resize-image"],
  "crop-image-4x3": ["crop-image", "crop-image-16x9", "resize-image"],
  "crop-image-16x9": ["crop-image", "crop-image-9x16", "resize-image-1920x1080"],
  "crop-image-9x16": ["crop-image", "crop-image-16x9", "resize-image-1080x1920"],
  "resize-image-1080x1080": ["resize-image", "square-image", "square-image-cropper"],
  "resize-image-1080x1920": ["resize-image", "crop-image-9x16", "resize-image-1920x1080"],
  "resize-image-1920x1080": ["resize-image", "crop-image-16x9", "resize-image-1080x1920"],
  "resize-image-512x512": ["resize-image", "square-image", "square-image-cropper"],
  "gta-6-wallpaper-maker": ["gta-6-thumbnail-maker", "4k-screenshot-resizer", "resize-image"],
  "gta-6-thumbnail-maker": ["gta-6-wallpaper-maker", "gta-6-filters", "compress-image"],
  "gta-6-screenshot-compressor": ["discord-image-compressor", "4k-screenshot-resizer", "compress-image"],
  "discord-image-compressor": ["gta-6-screenshot-compressor", "compress-image", "remove-image-metadata"],
  "4k-screenshot-resizer": ["gta-6-wallpaper-maker", "resize-image", "gta-6-screenshot-compressor"],
  "gaming-screenshot-enhancer": ["image-enhancer", "gta-6-filters", "adjust-image"],
  "gta-online-crew-emblem-resizer": ["square-image-cropper", "gaming-avatar-cropper", "resize-image"],
  "gaming-avatar-cropper": ["circle-crop", "square-image-cropper", "gta-6-wallpaper-maker"],
  "fivem-server-logo-resizer": ["square-image-cropper", "fivem-loading-screen-resizer", "resize-image"],
  "fivem-loading-screen-resizer": ["resize-image-1920x1080", "gta-6-wallpaper-maker", "compress-image"],
  "gta-6-filters": ["image-filters", "gta-6-thumbnail-maker", "gaming-screenshot-enhancer"],
  "gta-wasted-banner": ["gta-6-filters", "gta-6-thumbnail-maker", "image-filters"],
  "jpg-to-png": ["convert-image", "jpg-to-webp", "compress-image", "png-to-jpg"],
  "png-to-jpg": ["convert-image", "png-to-webp", "compress-image", "jpg-to-png"],
  "jpg-to-webp": ["convert-image", "jpg-to-png", "compress-image", "webp-to-jpg"],
  "png-to-webp": ["convert-image", "png-to-jpg", "compress-image", "webp-to-png"],
  "webp-to-jpg": ["convert-image", "webp-to-png", "compress-image", "jpg-to-webp"],
  "webp-to-png": ["convert-image", "webp-to-jpg", "compress-image", "png-to-webp"],
  "heic-to-jpg": ["convert-image", "compress-image", "resize-image"],
};

export function getRelatedTools(tool: ToolDefinition): ToolDefinition[] {
  if (tool.kind === "directory") return [];

  const parentSlug = getToolFamilyDefinition(tool.family)?.parentSlug;
  const slugs = relatedSlugs[tool.slug] ?? [
    ...(parentSlug ? [parentSlug] : []),
    ...getCatalogueToolDefinitions()
      .filter((candidate) => candidate.family === tool.family)
      .map((candidate) => candidate.slug),
    "editor",
    "resize-image",
  ];

  return [...new Set(slugs)]
    .filter((slug) => slug !== tool.slug)
    .map((slug) => getToolDefinition(slug))
    .filter((candidate): candidate is ToolDefinition => Boolean(candidate?.indexable && candidate.kind !== "directory"))
    .slice(0, 4);
}
