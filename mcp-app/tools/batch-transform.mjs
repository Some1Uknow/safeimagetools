import { z } from "zod";
import {
  imageBatchOutputSchemaJson,
  imageFilePropertyJson,
  openAIFileObjectSchema,
} from "../lib/image-contracts.mjs";
import { executeBatchImageTool } from "../lib/image-tool.mjs";
import { parseImageInstruction } from "../lib/image-pipeline.mjs";

const inputSchema = z.object({
  files: z.array(openAIFileObjectSchema).min(1).max(10),
  instruction: z.string().min(1),
}).strict();

export const batchTransformTool = {
  definition: {
    name: "batch_transform",
    title: "Transform multiple images",
    description: "Apply the same deterministic image instruction to multiple attached images, such as converting all to WebP, resizing all to a fixed size, or compressing all to a target size.",
    inputSchema: {
      type: "object",
      properties: {
        files: { type: "array", minItems: 1, maxItems: 10, items: imageFilePropertyJson },
        instruction: { type: "string", minLength: 1 },
      },
      required: ["files", "instruction"],
      additionalProperties: false,
      $schema: "http://json-schema.org/draft-07/schema#",
    },
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: true, idempotentHint: true },
    execution: { taskSupport: "forbidden" },
    _meta: {
      "openai/fileParams": ["files"],
      "openai/toolInvocation/invoking": "Transforming images…",
      "openai/toolInvocation/invoked": "Transformed images ready.",
    },
    outputSchema: imageBatchOutputSchemaJson,
  },
  inputSchema,

  async execute({ files, instruction }, context) {
    const firstMime = files[0].mime_type?.toLowerCase() ?? "";
    const inputFormat = firstMime.includes("png") ? "png" : firstMime.includes("jpeg") || firstMime.includes("jpg") ? "jpeg" : "webp";
    return executeBatchImageTool({
      files,
      instruction,
      options: parseImageInstruction(instruction, inputFormat),
      outputSuffix: "batch",
      operationLabel: "processed",
    }, context);
  },
};
