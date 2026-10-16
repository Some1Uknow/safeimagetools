import { z } from "zod";
import {
  backgroundPropertyJson,
  backgroundSchema,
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
  output_format: outputFormatSchema,
  quality: qualitySchema,
  background: backgroundSchema,
}).strict();

export const convertImageTool = {
  definition: {
    name: "convert_image",
    title: "Convert image format",
    description: "Convert an attached JPG, PNG, or WebP image to PNG, JPEG, or WebP while keeping its pixel dimensions. Use a background color when converting transparency to JPEG.",
    inputSchema: makeImageInputSchemaJson({
      output_format: formatPropertyJson,
      quality: qualityPropertyJson,
      background: backgroundPropertyJson,
    }, ["output_format"]),
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: true, idempotentHint: true },
    execution: { taskSupport: "forbidden" },
    _meta: {
      "openai/fileParams": ["file"],
      "openai/toolInvocation/invoking": "Converting image…",
      "openai/toolInvocation/invoked": "Converted image ready.",
    },
    outputSchema: imageOutputSchemaJson,
  },
  inputSchema,

  async execute({ file, output_format, quality, background }, context) {
    return executeSingleImageTool({
      file,
      instruction: `Convert this image to ${output_format}.`,
      options: { format: output_format, quality, background },
      outputSuffix: `converted-${output_format}`,
      operationLabel: "converted",
    }, context);
  },
};
