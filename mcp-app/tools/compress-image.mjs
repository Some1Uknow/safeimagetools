import { z } from "zod";
import {
  imageOutputSchemaJson,
  makeImageInputSchemaJson,
  openAIFileObjectSchema,
  qualityPropertyJson,
  qualitySchema,
  formatPropertyJson,
} from "../lib/image-contracts.mjs";
import { executeSingleImageTool } from "../lib/image-tool.mjs";

const inputSchema = z.object({
  file: openAIFileObjectSchema,
  target_kb: z.number().int().min(5).max(10240).default(100),
  // JPEG is the safest default for a natural-language compression request:
  // ChatGPT can preview it everywhere while callers can still explicitly ask
  // for WebP when they need the smaller output format.
  format: z.enum(["jpeg", "webp"]).default("jpeg"),
  quality: qualitySchema,
}).strict();

export const compressImageTool = {
  definition: {
    name: "compress_image",
    title: "Compress image",
    description: "Compress an attached image to a target file size in KB, using the website's JPEG or WebP compression workflow.",
    inputSchema: makeImageInputSchemaJson({
      target_kb: { type: "integer", minimum: 5, maximum: 10240, default: 100 },
      format: { ...formatPropertyJson, enum: ["jpeg", "webp"], default: "jpeg" },
      quality: qualityPropertyJson,
    }),
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: true, idempotentHint: true },
    execution: { taskSupport: "forbidden" },
    _meta: {
      "openai/fileParams": ["file"],
      "openai/toolInvocation/invoking": "Compressing image…",
      "openai/toolInvocation/invoked": "Compressed image ready.",
    },
    outputSchema: imageOutputSchemaJson,
  },
  inputSchema,

  async execute({ file, target_kb, format, quality }, context) {
    return executeSingleImageTool({
      file,
      instruction: `Compress this image to ${target_kb} KB or less as ${format}.`,
      options: { format, quality, targetBytes: target_kb * 1024 },
      outputSuffix: `compressed-${target_kb}kb`,
      operationLabel: "compressed",
    }, context);
  },
};
