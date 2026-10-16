import { z } from "zod";
import {
  adjustmentsPropertyJson,
  adjustmentsSchema,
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
  adjustments: adjustmentsSchema.default({}),
  format: outputFormatSchema.default("webp"),
  quality: qualitySchema,
}).strict();

export const adjustImageTool = {
  definition: {
    name: "adjust_image",
    title: "Adjust image",
    description: "Apply the website editor's numeric image adjustments: brightness, contrast, saturation, exposure, highlights, shadows, temperature, tint, vibrance, sharpness, blur, vignette, hue, sepia, grayscale, or invert.",
    inputSchema: makeImageInputSchemaJson({
      adjustments: adjustmentsPropertyJson,
      format: { ...formatPropertyJson, default: "webp" },
      quality: qualityPropertyJson,
    }, ["adjustments"]),
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: true, idempotentHint: true },
    execution: { taskSupport: "forbidden" },
    _meta: {
      "openai/fileParams": ["file"],
      "openai/toolInvocation/invoking": "Adjusting image…",
      "openai/toolInvocation/invoked": "Adjusted image ready.",
    },
    outputSchema: imageOutputSchemaJson,
  },
  inputSchema,

  async execute({ file, adjustments, format, quality }, context) {
    if (!Object.keys(adjustments).length) throw new Error("Provide at least one image adjustment.");
    return executeSingleImageTool({
      file,
      instruction: "Apply the requested image adjustments.",
      options: { format, quality, adjustments },
      outputSuffix: "adjusted",
      operationLabel: "adjusted",
    }, context);
  },
};
