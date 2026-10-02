import { createToolRegistry } from "./registry.mjs";
import { adjustImageTool } from "./adjust-image.mjs";
import { annotateImageTool } from "./annotate-image.mjs";
import { applyFilterTool } from "./apply-filter.mjs";
import { batchTransformTool } from "./batch-transform.mjs";
import { compressImageTool } from "./compress-image.mjs";
import { convertImageTool } from "./convert-image.mjs";
import { cropImageTool } from "./crop-image.mjs";
import { editImageTool } from "./edit-image.mjs";
import { resizeImageTool } from "./resize-image.mjs";
import { rotateFlipImageTool } from "./rotate-flip-image.mjs";
import { transformImageTool } from "./transform-image.mjs";

export const toolRegistry = createToolRegistry([
  adjustImageTool,
  annotateImageTool,
  applyFilterTool,
  batchTransformTool,
  compressImageTool,
  convertImageTool,
  cropImageTool,
  editImageTool,
  resizeImageTool,
  rotateFlipImageTool,
  transformImageTool,
]);
