import { imageOutputSchemaJson } from "./image-contracts.mjs";
import { OUTPUT_ROUTE } from "./output-store.mjs";
import sharp from "sharp";

export { imageOutputSchemaJson };

async function createPreviewContent(data, outputMimeType) {
  if (outputMimeType !== "image/webp") {
    return { data, mimeType: outputMimeType };
  }

  // ChatGPT hosts do not consistently materialize WebP image content even
  // though WebP downloads are valid. Keep the requested WebP as the staged
  // download, but provide a bounded JPEG preview so the tool result remains
  // visible in hosts that only render PNG/JPEG image blocks.
  try {
    const preview = await sharp(data, { failOn: "none" })
      .resize({ width: 1280, height: 1280, fit: "inside", withoutEnlargement: true })
      .jpeg({ quality: 75, mozjpeg: true })
      .toBuffer();
    return { data: preview, mimeType: "image/jpeg" };
  } catch {
    return { data, mimeType: outputMimeType };
  }
}

export async function createImageToolResult({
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
  const preview = await createPreviewContent(data, outputMimeType);
  return {
    // Keep the result host-agnostic: a ChatGPT-safe native preview, a
    // materializable resource link for the requested output, and a plain
    // HTTPS fallback.
    content: [
      { type: "text", text: downloadMessage },
      {
        type: "image",
        data: preview.data.toString("base64"),
        mimeType: preview.mimeType,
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
      message: downloadMessage,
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
