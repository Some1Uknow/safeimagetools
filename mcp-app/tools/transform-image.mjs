import { z } from "zod";
import { imageInstructionInputSchemaJson, imageOutputSchemaJson, openAIFileObjectSchema } from "../lib/image-contracts.mjs";
import { executeSingleImageTool } from "../lib/image-tool.mjs";
import { parseImageInstruction } from "../lib/image-pipeline.mjs";

const inputSchema = z.object({
  file: openAIFileObjectSchema,
  instruction: z.string().min(1),
}).strict();

export const transformImageTool = {
  definition: {
    name: "transform_image",
    title: "Transform image",
    description:
      "Use when the user attaches an image and asks for a deterministic image transformation such as converting format, resizing, cropping, compressing to a target file size, making a square, rotating, flipping, applying a filter, or making a simple adjustment. Return the transformed image directly in the ChatGPT conversation.",
    inputSchema: imageInstructionInputSchemaJson,
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      openWorldHint: false,
      idempotentHint: true,
    },
    execution: { taskSupport: "forbidden" },
    _meta: {
      "openai/fileParams": ["file"],
      "openai/toolInvocation/invoking": "Preparing image transform…",
      "openai/toolInvocation/invoked": "Image transform ready.",
    },
    outputSchema: imageOutputSchemaJson,
  },
  inputSchema,

  async execute({ file, instruction }, context) {
    const inputFormat = file.mime_type?.toLowerCase().includes("png")
      ? "png"
      : file.mime_type?.toLowerCase().includes("jpeg") || file.mime_type?.toLowerCase().includes("jpg")
        ? "jpeg"
        : "webp";
    const options = parseImageInstruction(instruction, inputFormat);
    return executeSingleImageTool({
      file,
      instruction,
      options,
      operationLabel: "transformed",
    }, context);
  },
};
