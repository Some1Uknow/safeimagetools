import { zipSync } from "fflate";

interface ArchiveFile {
  name: string;
  buffer: ArrayBuffer;
}

type WorkerMessage =
  | { type: "add"; file: ArchiveFile }
  | { type: "finish" };

const files: Record<string, Uint8Array> = Object.create(null) as Record<string, Uint8Array>;
const workerScope = self as unknown as {
  onmessage: ((event: MessageEvent<WorkerMessage>) => void) | null;
  postMessage: (message: unknown, transfer?: Transferable[]) => void;
};

workerScope.onmessage = (event: MessageEvent<WorkerMessage>) => {
  if (event.data.type === "add") {
    files[event.data.file.name] = new Uint8Array(event.data.file.buffer);
    return;
  }

  try {
    const archive = zipSync(files, { level: 0 });
    const ownsFullBuffer = archive.buffer instanceof ArrayBuffer &&
      archive.byteOffset === 0 &&
      archive.byteLength === archive.buffer.byteLength;
    const buffer = ownsFullBuffer ? archive.buffer : archive.slice().buffer as ArrayBuffer;
    workerScope.postMessage({ type: "complete", buffer }, [buffer]);
  } catch {
    workerScope.postMessage({ type: "error", message: "The ZIP file could not be created." });
  }
};
