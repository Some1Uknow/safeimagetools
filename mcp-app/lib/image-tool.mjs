import { downloadInputImage } from "./image-input.mjs";
import { FORMAT_INFO, getOutputFileName, processImage } from "./image-pipeline.mjs";
import { createImageToolResult } from "./image-result.mjs";

export async function executeSingleImageTool(
  { file, instruction, options, outputSuffix = "", operationLabel = "processed" },
  { publicBaseUrl, outputStore },
) {
  const inputBuffer = await downloadInputImage(file);
  const result = await processImage(inputBuffer, options);
  const outputFormat = result.info.format === "jpeg" ? "jpeg" : result.info.format;
  const outputMimeType = FORMAT_INFO[outputFormat]?.mimeType ?? `image/${outputFormat}`;
  const outputFileName = getOutputFileName(file.file_name, outputFormat, outputSuffix);

  return await createImageToolResult({
    outputStore,
    publicBaseUrl,
    instruction: instruction ?? operationLabel,
    inputFileId: file.file_id,
    data: result.data,
    info: result.info,
    outputFormat,
    outputMimeType,
    outputFileName,
    operationLabel,
  });
}

export async function executeBatchImageTool(
  { files, instruction, options, outputSuffix = "batch", operationLabel = "processed" },
  context,
) {
  const results = await Promise.all(files.map((file) => executeSingleImageTool({
    file,
    instruction,
    options,
    outputSuffix,
    operationLabel,
  }, context)));

  const message = `Done — ${operationLabel} ${results.length} images. The results are shown below.`;
  return {
    content: [
      { type: "text", text: message },
      ...results.flatMap((result) => result.content.filter((item) => item.type === "image" || item.type === "resource_link")),
    ],
    structuredContent: {
      status: "ready",
      instruction: instruction ?? operationLabel,
      message,
      outputs: results.map((result) => result.structuredContent),
    },
  };
}
