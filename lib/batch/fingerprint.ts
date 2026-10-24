import type { BatchItem, BatchSettings } from "./types.ts";

/**
 * Identifies an active browser batch without uploading image contents. The digest only leaves
 * the browser; names and file metadata remain local. The server uses it to reject the same
 * active selection submitted from another tab.
 */
export async function createBatchFingerprint(items: readonly BatchItem[], settings: BatchSettings): Promise<string> {
  const files = items.map((item) => ({
    name: item.file.name,
    size: item.file.size,
    lastModified: item.file.lastModified,
    format: item.format ?? null,
    width: item.width ?? null,
    height: item.height ?? null,
  })).sort((left, right) => JSON.stringify(left).localeCompare(JSON.stringify(right)));
  const payload = JSON.stringify({ settings, files });
  const digest = await globalThis.crypto.subtle.digest("SHA-256", new TextEncoder().encode(payload));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}
