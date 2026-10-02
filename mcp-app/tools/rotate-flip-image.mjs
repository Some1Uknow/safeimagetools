import { z } from "zod";
import {
  formatPropertyJson,
  imageOutputSchemaJson,
  makeImageInputSchemaJson,
  openAIFileObjectSchema,
  outputFormatSchema,
  qualityPropertyJson,
  qualitySchema,
} from "../lib/image-contracts.mjs";
import { executeSingleImageTool } from "../lib/image-tool.mjs";

const inputSchema = z.object({
  file: openAIFileObjectSchema,
  rotation: z.union([z.literal(0), z.literal(90), z.literal(180), z.literal(270)]).default(0),
  flip_horizontal: z.boolean().default(false),
  flip_vertical: z.boolean().default(false),
  format: outputFormatSchema.default("webp"),
  quality: qualitySchema,
}).strict();

export const rotateFlipImageTool = {
  definition: {
    name: "rotate_flip_image",
    title: "Rotate or flip image",
    description: "Rotate an attached image by 90, 180, or 270 degrees, and/or mirror it horizontally or vertically.",
    inputSchema: makeImageInputSchemaJson({
      rotation: { type: "integer", enum: [0, 90, 180, 270], default: 0 },
      flip_horizontal: { type: "boolean", default: false },
      flip_vertical: { type: "boolean", default: false },
      format: { ...formatPropertyJson, default: "webp" },
      quality: qualityPropertyJson,
    }),
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false, idempotentHint: true },
    execution: { taskSupport: "forbidden" },
    _meta: {
      "openai/fileParams": ["file"],
      "openai/toolInvocation/invoking": "Rotating image…",
      "openai/toolInvocation/invoked": "Rotated image ready.",
    },
    outputSchema: imageOutputSchemaJson,
  },
  inputSchema,

  async execute({ file, rotation, flip_horizontal, flip_vertical, format, quality }, context) {
    return executeSingleImageTool({
      file,
      instruction: "Apply the requested rotation and mirror operations to this image.",
      options: {
        format,
        quality,
        rotation,
        flipHorizontal: flip_horizontal,
        flipVertical: flip_vertical,
      },
      outputSuffix: "transformed",
      operationLabel: "transformed",
    }, context);
  },
};
