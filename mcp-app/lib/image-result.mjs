import { imageOutputSchemaJson } from "./image-contracts.mjs";
import { OUTPUT_ROUTE } from "./output-store.mjs";

export { imageOutputSchemaJson };

export function createImageToolResult({
  outputStore,
  publicBaseUrl,
  instruction,
  inputFileId,
  data,
  info,
  outputFormat,
  outputMimeType,
  outputFileName,
  operationLabel = "transformed",
}) {
  if (!publicBaseUrl) throw new Error("The MCP server needs a public base URL to display the transformed image.");

  const staged = outputStore.stage(data, outputMimeType, outputFileName);
  const outputUrl = `${publicBaseUrl}${OUTPUT_ROUTE}/${staged.id}`;
  const downloadUrl = `${outputUrl}/download`;
  const expiresAt = new Date(staged.expiresAt).toISOString();
  const bytes = data.byteLength;
  const message = `Done — ${operationLabel} ${outputFileName} (${info.width}×${info.height}, ${bytes} bytes).`;
  const downloadMessage = `${message}\nDownload the transformed image: ${downloadUrl}`;
  const markupOutput = process.env.ILOVEIMG_MARKUP_OUTPUT === "1";
  const textMessage = markupOutput
    ? `${message}\n\n<img src="${outputUrl}" alt="Transformed image" />\n\n![Transformed image](${outputUrl})\n\n[Download the transformed image](${downloadUrl})`
    : downloadMessage;
  return {
    // Keep the result host-agnostic: native image bytes for preview, a
    // materializable resource link, and a plain HTTPS fallback.
    content: [
      { type: "text", text: textMessage },
      {
        type: "image",
        data: data.toString("base64"),
        mimeType: outputMimeType,
      },
      {
        type: "resource_link",
        uri: downloadUrl,
        name: outputFileName,
        title: "Download transformed image",
        description: `Temporary ${outputMimeType} result; available for about ${Math.round(outputStore.ttlMs / 60_000)} minutes.`,
        mimeType: outputMimeType,
      },
    ],
    structuredContent: {
      status: "ready",
      instruction,
      message: textMessage,
      input_file_id: inputFileId,
      output_format: outputFormat,
      output_mime_type: outputMimeType,
      output_file_name: outputFileName,
      output_url: outputUrl,
      download_url: downloadUrl,
      expires_at: expiresAt,
      width: info.width,
      height: info.height,
      bytes,
    },
  };
}
