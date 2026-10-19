import { removeImageMetadata } from "./image-metadata";
import { inspectImageMetadataDetails } from "./metadata-details";

let source: Uint8Array | undefined;
self.onmessage = async (event: MessageEvent<{ type: "inspect"; file: File } | { type: "clean"; removeColorProfile?: boolean }>) => {
  try {
    if (event.data.type === "inspect") {
      source = new Uint8Array(await event.data.file.arrayBuffer());
      self.postMessage({ type: "inspected", inspection: await inspectImageMetadataDetails(source) });
    } else {
      if (!source) throw new Error("Choose your photo again.");
      const result = removeImageMetadata(source, { removeColorProfile: event.data.removeColorProfile });
      self.postMessage({ type: "cleaned", buffer: result.bytes.buffer }, { transfer: [result.bytes.buffer] });
    }
  } catch (error) {
    self.postMessage({ type: "error", message: error instanceof Error ? error.message : "This photo could not be read. Choose another image." });
  }
};
