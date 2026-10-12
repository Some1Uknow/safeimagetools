import { getCatalogueToolDefinitions, getToolDefinition, getToolFamilyDefinition } from "./tools";
import type { ToolDefinition } from "./tools";

const relatedSlugs: Record<string, readonly string[]> = {
  editor: ["crop-image", "resize-image", "compress-image"],
  "resize-image": ["square-image", "crop-image", "compress-image"],
  "square-image": ["crop-image-1x1", "resize-image-1080x1080", "resize-image"],
  "passport-size-photo": ["resize-image", "crop-image-3x4", "compress-image-to-50kb"],
  "compress-image": ["compress-image-to-50kb", "resize-image", "convert-image"],
  "compress-image-to-50kb": ["compress-image", "resize-image", "passport-size-photo"],
  "crop-image": ["crop-image-1x1", "crop-image-3x4", "crop-image-16x9", "resize-image"],
  "crop-image-1x1": ["crop-image", "square-image", "resize-image-1080x1080"],
  "crop-image-3x4": ["crop-image", "crop-image-4x5", "resize-image"],
  "crop-image-4x5": ["crop-image", "crop-image-3x4", "resize-image"],
  "crop-image-4x3": ["crop-image", "crop-image-16x9", "resize-image"],
  "crop-image-16x9": ["crop-image", "crop-image-9x16", "resize-image-1920x1080"],
  "crop-image-9x16": ["crop-image", "crop-image-16x9", "resize-image-1080x1920"],
  "resize-image-1080x1080": ["resize-image", "square-image", "crop-image-1x1"],
  "resize-image-1080x1920": ["resize-image", "crop-image-9x16", "resize-image-1920x1080"],
  "resize-image-1920x1080": ["resize-image", "crop-image-16x9", "resize-image-1080x1920"],
  "resize-image-512x512": ["resize-image", "square-image", "resize-image-1080x1080"],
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
