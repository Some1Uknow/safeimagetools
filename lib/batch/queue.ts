import { createUniqueBatchFilename } from "./filenames.ts";
import { MAX_BATCH_OUTPUT_BYTES } from "./limits.ts";

export interface BatchQueueItem {
  id: string;
}

export type BatchQueueUpdate<TResult> =
  | { status: "queued" }
  | { status: "processing" }
  | { status: "done"; result: TResult }
  | { status: "failed"; error: string }
  | { status: "cancelled"; error?: string };

export interface BatchQueueOptions<TItem extends BatchQueueItem, TSettings, TResult extends { blob: Blob; filename: string }> {
  items: readonly TItem[];
  settings: TSettings;
  processItem: (item: TItem, settings: TSettings, signal?: AbortSignal) => Promise<TResult>;
  confirmPaidResult?: (item: TItem, result: TResult) => Promise<void>;
  updateItem: (id: string, update: BatchQueueUpdate<TResult>) => void;
  shouldStop?: () => boolean;
  initialOutputBytes?: number;
  maxOutputBytes?: number;
  existingFilenames?: readonly string[];
  signal?: AbortSignal;
}

export interface BatchQueueSummary {
  completed: number;
  failed: number;
  cancelled: number;
  stopped: boolean;
  outputBytes: number;
}

function errorMessage(error: unknown) {
  return error instanceof Error && error.message
    ? error.message
    : "This image could not be processed. Try it again or choose another file.";
}

export async function runSequentialBatch<
  TItem extends BatchQueueItem,
  TSettings,
  TResult extends { blob: Blob; filename: string },
>(options: BatchQueueOptions<TItem, TSettings, TResult>): Promise<BatchQueueSummary> {
  let outputBytes = options.initialOutputBytes ?? 0;
  const maxOutputBytes = options.maxOutputBytes ?? MAX_BATCH_OUTPUT_BYTES;
  const usedFilenames = new Set(
    (options.existingFilenames ?? []).map((filename) => filename.toLocaleLowerCase("en-US")),
  );
  let completed = 0;
  let failed = 0;
  let cancelled = 0;
  let stopped = false;

  for (let index = 0; index < options.items.length; index += 1) {
    const item = options.items[index];
    if (options.signal?.aborted || options.shouldStop?.()) {
      stopped = true;
      for (const remaining of options.items.slice(index)) {
        options.updateItem(remaining.id, { status: "cancelled" });
        cancelled += 1;
      }
      break;
    }

    options.updateItem(item.id, { status: "processing" });
    try {
      const processed = await options.processItem(item, options.settings, options.signal);
      options.signal?.throwIfAborted();
      if (processed.blob.size <= 0) throw new Error("The image processor returned an empty file.");
      if (outputBytes + processed.blob.size > maxOutputBytes) {
        options.updateItem(item.id, {
          status: "failed",
          error: `This result would exceed the ${Math.round(maxOutputBytes / (1024 * 1024))} MB batch output safety limit. Download completed results and run a smaller batch.`,
        });
        failed += 1;
        stopped = true;
        for (const remaining of options.items.slice(index + 1)) {
          options.updateItem(remaining.id, {
            status: "cancelled",
            error: "Not processed because the batch output safety limit was reached.",
          });
          cancelled += 1;
        }
        break;
      }

      // No-op compression/resize results remain downloadable without a credit debit.
      if (options.confirmPaidResult && !("alreadyUnderTarget" in processed && processed.alreadyUnderTarget) && !("unchanged" in processed && processed.unchanged)) {
        await options.confirmPaidResult(item, processed);
      }

      outputBytes += processed.blob.size;
      const result = {
        ...processed,
        filename: createUniqueBatchFilename(processed.filename, usedFilenames),
      } as TResult;
      options.updateItem(item.id, { status: "done", result });
      completed += 1;
    } catch (error) {
      if (options.signal?.aborted || (error instanceof Error && error.name === "AbortError")) {
        options.updateItem(item.id, { status: "cancelled", error: "Processing was canceled. You can retry this image." });
        cancelled += 1;
        stopped = true;
        for (const remaining of options.items.slice(index + 1)) {
          options.updateItem(remaining.id, { status: "cancelled", error: "Not processed because the batch was canceled." });
          cancelled += 1;
        }
        break;
      }
      options.updateItem(item.id, { status: "failed", error: errorMessage(error) });
      failed += 1;
    }
    // Let input events and paint run before the next image so Cancel remains responsive.
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
  }

  if (options.shouldStop?.() && cancelled === 0 && completed + failed < options.items.length) {
    stopped = true;
  }

  return { completed, failed, cancelled, stopped, outputBytes };
}
