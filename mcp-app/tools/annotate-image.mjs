import { z } from "zod";
import {
  drawingPathPropertyJson,
  drawingPathSchema,
  exportScalePropertyJson,
  exportScaleSchema,
  formatPropertyJson,
  imageOutputSchemaJson,
  makeImageInputSchemaJson,
  openAIFileObjectSchema,
  outputFormatSchema,
  qualityPropertyJson,
  qualitySchema,
  shapeOverlayPropertyJson,
  shapeOverlaySchema,
  textOverlayPropertyJson,
  textOverlaySchema,
} from "../lib/image-contracts.mjs";
import { executeSingleImageTool } from "../lib/image-tool.mjs";

const inputSchema = z.object({
  file: openAIFileObjectSchema,
  texts: z.array(textOverlaySchema).max(100).default([]),
  shapes: z.array(shapeOverlaySchema).max(100).default([]),
  drawing_paths: z.array(drawingPathSchema).max(500).default([]),
  scale: exportScaleSchema,
  format: outputFormatSchema.default("webp"),
  quality: qualitySchema,
}).strict();

export const annotateImageTool = {
  definition: {
    name: "annotate_image",
    title: "Draw, add text, or add shapes",
    description: "Use the website editor's annotation tools to draw brush strokes, erase strokes, add text, or place rectangles, circles, triangles, lines, arrows, and stars on an attached image.",
    inputSchema: makeImageInputSchemaJson({
      texts: { type: "array", maxItems: 100, items: textOverlayPropertyJson },
      shapes: { type: "array", maxItems: 100, items: shapeOverlayPropertyJson },
      drawing_paths: { type: "array", maxItems: 500, items: drawingPathPropertyJson },
      scale: exportScalePropertyJson,
      format: { ...formatPropertyJson, default: "webp" },
      quality: qualityPropertyJson,
    }),
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: true, idempotentHint: true },
    execution: { taskSupport: "forbidden" },
    _meta: {
      "openai/fileParams": ["file"],
      "openai/toolInvocation/invoking": "Adding image annotations…",
      "openai/toolInvocation/invoked": "Annotated image ready.",
    },
    outputSchema: imageOutputSchemaJson,
  },
  inputSchema,

  async execute({ file, texts, shapes, drawing_paths, scale, format, quality }, context) {
    if (!texts.length && !shapes.length && !drawing_paths.length) throw new Error("Provide text, shapes, or drawing_paths to annotate the image.");
    return executeSingleImageTool({
      file,
      instruction: "Add the requested text, shapes, and drawing annotations to this image.",
      options: { format, quality, scale, texts, shapes, drawingPaths: drawing_paths },
      outputSuffix: "annotated",
      operationLabel: "annotated",
    }, context);
  },
};
