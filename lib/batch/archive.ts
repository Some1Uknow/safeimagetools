import { getBatchZipBudgetError } from "./limits.ts";

export interface BatchArchiveEntry {
  name: string;
  blob: Blob;
}

export interface BatchArchiveOptions {
  signal?: AbortSignal;
  onProgress?: (completed: number, total: number) => void;
}

export async function createBatchArchive(
  entries: readonly BatchArchiveEntry[],
  options: BatchArchiveOptions = {},
): Promise<Blob> {
  if (entries.length === 0) throw new Error("There are no completed images to include in a ZIP file.");
  if (entries.some((entry) => !entry.name || entry.name.includes("/") || entry.name.includes("\\"))) {
    throw new Error("A file in this batch has an unsafe name. Retry the ZIP download.");
  }
  const totalBytes = entries.reduce((total, entry) => total + entry.blob.size, 0);
  const budgetError = getBatchZipBudgetError(totalBytes);
  if (budgetError) throw new Error(budgetError);
  if (typeof Worker === "undefined") throw new Error("ZIP downloads are not available in this browser.");

  return new Promise<Blob>((resolve, reject) => {
    const worker = new Worker(new URL("./archive.worker.ts", import.meta.url), { type: "module" });
    let settled = false;
    const finish = (error?: Error, blob?: Blob) => {
      if (settled) return;
      settled = true;
      options.signal?.removeEventListener("abort", onAbort);
      worker.terminate();
      if (error) reject(error);
      else if (blob) resolve(blob);
      else reject(new Error("The ZIP file could not be created."));
    };
    const onAbort = () => finish(new DOMException("ZIP creation cancelled.", "AbortError"));

    if (options.signal?.aborted) {
      onAbort();
      return;
    }
    options.signal?.addEventListener("abort", onAbort, { once: true });

    worker.onerror = () => finish(new Error("The ZIP worker stopped unexpectedly. Individual downloads are still available."));
    worker.onmessage = (event: MessageEvent<{ type: string; buffer?: ArrayBuffer; message?: string }>) => {
      if (event.data.type === "error") {
        finish(new Error(event.data.message ?? "The ZIP file could not be created."));
      } else if (event.data.type === "complete" && event.data.buffer) {
        finish(undefined, new Blob([event.data.buffer], { type: "application/zip" }));
      }
    };

    void (async () => {
      try {
        for (let index = 0; index < entries.length; index += 1) {
          if (options.signal?.aborted || settled) return;
          const buffer = await entries[index].blob.arrayBuffer();
          if (options.signal?.aborted || settled) return;
          worker.postMessage({
            type: "add",
            file: { name: entries[index].name, buffer },
          }, [buffer]);
          options.onProgress?.(index + 1, entries.length);
        }
        if (!settled) worker.postMessage({ type: "finish" });
      } catch {
        finish(new Error("The ZIP file could not be prepared. Individual downloads are still available."));
      }
    })();
  });
}
