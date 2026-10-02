import { MAX_INPUT_BYTES } from "./image-contracts.mjs";

export async function downloadInputImage(file) {
  if (!/^https?:$/i.test(new URL(file.download_url).protocol)) {
    throw new Error("The input file URL must use HTTPS or HTTP.");
  }

  const response = await fetch(file.download_url, {
    signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok) throw new Error(`ChatGPT input download failed (${response.status}).`);

  const contentLength = Number(response.headers.get("content-length") ?? 0);
  if (contentLength > MAX_INPUT_BYTES) throw new Error("The input image is larger than the 25 MB V1 limit.");

  const inputBuffer = Buffer.from(await response.arrayBuffer());
  if (inputBuffer.byteLength > MAX_INPUT_BYTES) throw new Error("The input image is larger than the 25 MB V1 limit.");
  return inputBuffer;
}
