import { z } from "zod";
import {
  imageOutputSchemaJson,
  makeImageInputSchemaJson,
  openAIFileObjectSchema,
  outputFormatSchema,
  qualityPropertyJson,
  qualitySchema,
  formatPropertyJson,
  positionPropertyJson,
  resizeBackgroundPropertyJson,
  resizeBackgroundSchema,
  resizeModePropertyJson,
  resizeModeSchema,
  cropPositionSchema,
} from "../lib/image-contracts.mjs";
import { executeSingleImageTool } from "../lib/image-tool.mjs";

const inputSchema = z.object({
  file: openAIFileObjectSchema,
  width: z.number().int().min(1).max(16384),
  height: z.number().int().min(1).max(16384),
  mode: resizeModeSchema,
  background: resizeBackgroundSchema,
  position: cropPositionSchema,
  format: outputFormatSchema.default("webp"),
  quality: qualitySchema,
}).strict();

export const resizeImageTool = {
  definition: {
    name: "resize_image",
    title: "Resize image",
    description: "Resize an attached image to exact pixel dimensions using crop-to-fill, fit-without-cropping, or explicit stretch behavior.",
    inputSchema: makeImageInputSchemaJson({
      width: { type: "integer", minimum: 1, maximum: 16384 },
      height: { type: "integer", minimum: 1, maximum: 16384 },
      mode: resizeModePropertyJson,
      background: resizeBackgroundPropertyJson,
      position: positionPropertyJson,
      format: { ...formatPropertyJson, default: "webp" },
      quality: qualityPropertyJson,
    }, ["width", "height"]),
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false, idempotentHint: true },
    execution: { taskSupport: "forbidden" },
    _meta: {
      "openai/fileParams": ["file"],
      "openai/toolInvocation/invoking": "Resizing image…",
      "openai/toolInvocation/invoked": "Resized image ready.",
    },
    outputSchema: imageOutputSchemaJson,
  },
  inputSchema,

  async execute({ file, width, height, mode, background, position, format, quality }, context) {
    return executeSingleImageTool({
      file,
      instruction: `Resize this image to ${width}×${height} using ${mode} mode.`,
      options: {
        format,
        quality,
        background: background === "transparent" ? "transparent" : "#ffffff",
        resize: { width, height, mode, background, position },
      },
      outputSuffix: `resized-${width}x${height}`,
      operationLabel: "resized",
    }, context);
  },
};
