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
import { WEBSITE_FILTER_PRESETS } from "../lib/image-pipeline.mjs";

const filterIds = Object.keys(WEBSITE_FILTER_PRESETS);
const inputSchema = z.object({
  file: openAIFileObjectSchema,
  filter_id: z.enum(filterIds),
  format: outputFormatSchema.default("webp"),
  quality: qualitySchema,
}).strict();

export const applyFilterTool = {
  definition: {
    name: "apply_filter",
    title: "Apply image filter",
    description: `Apply one of the website editor's photo filters: ${filterIds.filter((id) => id !== "none").join(", ")}.`,
    inputSchema: makeImageInputSchemaJson({
      filter_id: { type: "string", enum: filterIds },
      format: { ...formatPropertyJson, default: "webp" },
      quality: qualityPropertyJson,
    }, ["filter_id"]),
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: true, idempotentHint: true },
    execution: { taskSupport: "forbidden" },
    _meta: {
      "openai/fileParams": ["file"],
      "openai/toolInvocation/invoking": "Applying image filter…",
      "openai/toolInvocation/invoked": "Filtered image ready.",
    },
    outputSchema: imageOutputSchemaJson,
  },
  inputSchema,

  async execute({ file, filter_id, format, quality }, context) {
    return executeSingleImageTool({
      file,
      instruction: `Apply the ${filter_id} filter to this image.`,
      options: { format, quality, filterId: filter_id },
      outputSuffix: filter_id,
      operationLabel: "filtered",
    }, context);
  },
};
