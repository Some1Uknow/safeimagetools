import { z } from "zod";
import {
  aspectRatioPropertyJson,
  aspectRatioSchema,
  backgroundPropertyJson,
  backgroundSchema,
  cropPositionSchema,
  cropRectPropertyJson,
  cropRectSchema,
  formatPropertyJson,
  imageOutputSchemaJson,
  makeImageInputSchemaJson,
  openAIFileObjectSchema,
  outputFormatSchema,
  positionPropertyJson,
  qualityPropertyJson,
  qualitySchema,
} from "../lib/image-contracts.mjs";
import { executeSingleImageTool } from "../lib/image-tool.mjs";

const inputSchema = z.object({
  file: openAIFileObjectSchema,
  aspect_ratio: aspectRatioSchema,
  position: cropPositionSchema,
  crop_rect: cropRectSchema.optional(),
  format: outputFormatSchema.default("webp"),
  quality: qualitySchema,
  background: backgroundSchema,
}).strict();

export const cropImageTool = {
  definition: {
    name: "crop_image",
    title: "Crop image",
    description: "Crop an attached image to a free rectangle or website-supported aspect ratio such as 1:1, 4:5, 16:9, 9:16, 4:3, or 3:4.",
    inputSchema: makeImageInputSchemaJson({
      aspect_ratio: aspectRatioPropertyJson,
      position: positionPropertyJson,
      crop_rect: cropRectPropertyJson,
      format: { ...formatPropertyJson, default: "webp" },
      quality: qualityPropertyJson,
      background: backgroundPropertyJson,
    }),
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: true, idempotentHint: true },
    execution: { taskSupport: "forbidden" },
    _meta: {
      "openai/fileParams": ["file"],
      "openai/toolInvocation/invoking": "Cropping image…",
      "openai/toolInvocation/invoked": "Cropped image ready.",
    },
    outputSchema: imageOutputSchemaJson,
  },
  inputSchema,

  async execute({ file, aspect_ratio, position, crop_rect, format, quality, background }, context) {
    if (aspect_ratio === "free" && !crop_rect) throw new Error("Provide an aspect ratio or crop_rect for a free crop.");
    return executeSingleImageTool({
      file,
      instruction: crop_rect ? "Crop this image to the requested rectangle." : `Crop this image to ${aspect_ratio}.`,
      options: {
        format,
        quality,
        background,
        aspectRatio: aspect_ratio,
        position,
        cropRect: crop_rect,
      },
      outputSuffix: crop_rect ? "cropped" : `cropped-${aspect_ratio.replace(":", "x")}`,
      operationLabel: "cropped",
    }, context);
  },
};
