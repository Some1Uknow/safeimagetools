"use client";

import { preservedOutputFormat, preserveDownloadedFormat, outputExtension } from "@/lib/output-format";
import { useCallback, useEffect, useRef, useState } from "react";
import { usePremiumCheckout } from "@/lib/use-premium-checkout";
import { useBillingState, clearBillingState } from "@/lib/billing-state";
import { createBatchArchive } from "@/lib/batch/archive";
import { createUniqueBatchFilename } from "@/lib/batch/filenames";
import { preflightBatchFile } from "@/lib/batch/preflight";
import {
  createImageJob,
  createImageRender,
  cancelImageJob,
  fetchPrivateImage,
  getImageDownload,
  getImageJobStatus,
  ImageClientError,
  newImageOperationId,
  submitImageJob,
  uploadImage,
  type ImageJobStatus,
} from "@/lib/image-client";
import { makeCutoutPreview, prepareLocalPreview } from "@/lib/image-preview";
import { editorText } from "@/lib/i18n/french-editor";
import PremiumDialog from "./PremiumDialog";
import { captureAnalyticsEvent, createAnalyticsId, type AnalyticsErrorCategory } from "@/lib/analytics";

const MAX_ITEMS = 20;
const MAX_TOTAL_BYTES = 100 * 1024 * 1024;
const MAX_ITEM_BYTES = 10 * 1024 * 1024;
const MAX_PIXELS = 8_000_000;
const MAX_EDGE = 8_192;

type ItemState = "queued" | "processing" | "done" | "failed" | "cancelled";
interface Item {
  id: string;
  file: File;
  taskAttemptId: string;
  exportId?: string;
  state: ItemState;
  jobId?: string;
  preview?: Blob;
  previewUrl?: string;
  previewWidth?: number;
  previewHeight?: number;
  hdWidth?: number;
  hdHeight?: number;
  error?: string;
}

const analyticsContext = {
  tool_id: "bulk-background-remover",
  canonical_slug: "/bulk-background-remover",
  family: "ai-image",
  operation: "portrait-ai-batch",
  tool_category: "ai-image",
};

function analyticsFormat(file: File) {
  const mime = file.type.toLowerCase();
  if (mime === "image/jpeg") return "jpeg";
  if (mime === "image/png") return "png";
  if (mime === "image/webp") return "webp";
  return "unknown";
}

function analyticsErrorCategory(error: unknown): AnalyticsErrorCategory {
  if (error instanceof ImageClientError) {
    if (["unsupported_file", "animated_image", "staging_tester_required"].includes(error.code)) return "unsupported_format";
    if (["image_too_large", "upload_too_large"].includes(error.code)) return "invalid_image";
    if (error.code === "network_error" || error.code === "request_timeout") return "file_read_error";
    if (error.code === "download_failed" || error.code === "preview_missing") return "download_error";
  }
  return "unknown";
}

function wait(milliseconds: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) { reject(new DOMException("Request cancelled", "AbortError")); return; }
    const timer = window.setTimeout(() => { cleanup(); resolve(); }, milliseconds);
    const onAbort = () => { window.clearTimeout(timer); cleanup(); reject(new DOMException("Request cancelled", "AbortError")); };
    const cleanup = () => signal.removeEventListener("abort", onAbort);
    signal.addEventListener("abort", onAbort, { once: true });
  });
}

async function waitForImage(jobId: string, signal: AbortSignal, update: (status: ImageJobStatus) => void): Promise<ImageJobStatus> {
  const started = Date.now();
  while (Date.now() - started < 10 * 60_000) {
    if (document.hidden) {
      await new Promise<void>((resolve, reject) => {
        const onChange = () => { if (!document.hidden) { cleanup(); resolve(); } };
        const onAbort = () => { cleanup(); reject(new DOMException("Request cancelled", "AbortError")); };
        const cleanup = () => {
          document.removeEventListener("visibilitychange", onChange);
          signal.removeEventListener("abort", onAbort);
        };
        document.addEventListener("visibilitychange", onChange);
        signal.addEventListener("abort", onAbort, { once: true });
      });
    }
    const status = await getImageJobStatus(jobId, undefined, signal);
    update(status);
    if (status.state === "ready" || status.state === "failed" || status.state === "expired") return status;
    await wait(Date.now() - started < 30_000 ? 3_000 : 10_000, signal);
  }
  throw new ImageClientError("Processing took too long. Try again later.", "polling_timeout", 0);
}

async function waitForRender(jobId: string, renderId: string, signal: AbortSignal, update: (status: ImageJobStatus) => void): Promise<void> {
  const started = Date.now();
  while (Date.now() - started < 10 * 60_000) {
    const status = await getImageJobStatus(jobId, renderId, signal);
    update(status);
    if (status.render?.state === "ready") return;
    if (status.render?.state === "failed") throw new ImageClientError("The HD image could not be prepared.", status.render.errorCode ?? "render_failed", 0);
    await wait(Date.now() - started < 30_000 ? 3_000 : 10_000, signal);
  }
  throw new ImageClientError("The HD image took too long. Try again later.", "render_timeout", 0);
}

function safeMessage(error: unknown): string {
  if (error instanceof ImageClientError) {
    if (error.code === "free_daily_limit") return "Today’s free preview limit has been reached. Your completed results are still available.";
    if (error.code === "premium_required") return "An eligible HD download uses one credit.";
    if (error.code === "image_too_large" || error.code === "upload_too_large") return "This image is too large to process.";
    if (error.code === "no_clear_subject") return "No clear subject was found. Try a photo with one distinct subject.";
    if (error.code === "staging_tester_required") return "This staging tool is available only to approved test accounts.";
    if (error.code === "image_queue_full") return "Image processing is busy. Try again later.";
    if (error.code === "network_error") return "Could not connect to image processing. Check your connection and retry.";
  }
  return "This image could not be processed. Other files in the batch can still finish.";
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.rel = "noopener";
  link.dataset.clarityMask = "true";
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

function downloadName(file: File, suffix: string) {
  const filename = file.name;
  const base = filename.replace(/\.[^.]+$/, "").replace(/[\\/:*?"<>|]+/g, "-").trim() || "image";
  return `${base}-${suffix}.${outputExtension(preservedOutputFormat(file, true))}`;
}

export default function BulkBackgroundRemover({ locale = "en" }: { locale?: string } = {}) {
  const tx = (text: string) => editorText(locale, text);
  const billing = useBillingState();
  const [items, setItems] = useState<Item[]>([]);
  const [isPreflighting, setIsPreflighting] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [activeMessage, setActiveMessage] = useState("");
  const [validationError, setValidationError] = useState("");
  const [zipBusy, setZipBusy] = useState(false);
  const [zipError, setZipError] = useState("");
  const [paywallItem, setPaywallItem] = useState<Item | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const activeJobIdRef = useRef<string | null>(null);
  const objectUrlsRef = useRef(new Set<string>());
  const checkout = usePremiumCheckout({ source: "portrait_hd", toolId: "bulk-background-remover" }, Boolean(billing.session.data?.user));
  const completed = items.filter((item) => item.state === "done" && item.preview);
  const queued = items.filter((item) => item.state === "queued");

  useEffect(() => {
    captureAnalyticsEvent("tool_viewed", analyticsContext);
  }, []);

  useEffect(() => () => {
    abortRef.current?.abort();
    for (const url of objectUrlsRef.current) URL.revokeObjectURL(url);
    objectUrlsRef.current.clear();
  }, []);

  const updateItem = useCallback((id: string, update: (item: Item) => Item) => {
    setItems((current) => current.map((item) => item.id === id ? update(item) : item));
  }, []);

  const addFiles = useCallback(async (list: FileList | File[], uploadMethod: "file_picker" | "drag_drop" = "file_picker") => {
    const incoming = Array.from(list);
    if (incoming.length === 0) return;
    if (isProcessing || isPreflighting) return;
    setValidationError("");
    const existingBytes = items.reduce((sum, item) => sum + item.file.size, 0);
    const remainingCount = MAX_ITEMS - items.length;
    if (incoming.length > remainingCount) {
      setValidationError(tx(`This batch can hold ${MAX_ITEMS} images. Remove a file or choose fewer.`));
      return;
    }
    if (existingBytes + incoming.reduce((sum, file) => sum + file.size, 0) > MAX_TOTAL_BYTES) {
      setValidationError(tx("The batch can contain up to 100 MiB of input images total."));
      return;
    }

    setIsPreflighting(true);
    const additions: Item[] = [];
    for (const file of incoming) {
      const taskAttemptId = createAnalyticsId();
      const uploadProperties = {
        ...analyticsContext,
        task_attempt_id: taskAttemptId,
        file_count: 1,
        processing_mode: "server" as const,
        upload_method: uploadMethod,
        input_format: analyticsFormat(file),
      };
      captureAnalyticsEvent("upload_started", uploadProperties, true);
      try {
        if (file.size > MAX_ITEM_BYTES) throw new Error(tx("Choose an image under 10 MB."));
        const checked = await preflightBatchFile(file, { createThumbnail: async () => undefined });
        if (checked.width * checked.height > MAX_PIXELS || Math.max(checked.width, checked.height) > MAX_EDGE) {
          throw new Error(tx("Choose an image up to 8 megapixels with an edge no longer than 8,192 pixels."));
        }
        const normalizedFile = new File([file], file.name, { type: checked.format === "jpeg" ? "image/jpeg" : `image/${checked.format}`, lastModified: file.lastModified });
        const itemId = createAnalyticsId();
        additions.push({ id: itemId, taskAttemptId, file: normalizedFile, state: "queued" });
        const acceptedProperties = { ...uploadProperties, input_format: checked.format, result: "success" as const };
        captureAnalyticsEvent("file_uploaded", acceptedProperties, true);
        captureAnalyticsEvent("image_loaded", acceptedProperties, true);
      } catch (error) {
        captureAnalyticsEvent("upload_failed", {
          ...uploadProperties,
          result: "failure",
          failure_category: error instanceof Error && error.message.includes("supported") ? "unsupported_format" : "invalid_image",
        }, true);
        setValidationError(error instanceof Error ? error.message : tx("One of these files is not a supported still image."));
        break;
      }
    }
    if (additions.length) setItems((current) => [...current, ...additions]);
    setIsPreflighting(false);
  }, [isPreflighting, isProcessing, items]);

  const processBatch = useCallback(async () => {
    if (isProcessing || queued.length === 0) return;
    const controller = new AbortController();
    abortRef.current = controller;
    setIsProcessing(true);
    setActiveMessage(tx("Starting the sequential queue…"));
    setValidationError("");
    try {
      for (const item of queued) {
        if (controller.signal.aborted) break;
        const exportId = createAnalyticsId();
        updateItem(item.id, (current) => ({ ...current, state: "processing", error: undefined }));
        setActiveMessage(tx(`Processing ${item.file.name}…`));
        updateItem(item.id, (current) => ({ ...current, exportId }));
        const exportProperties = {
          ...analyticsContext,
          task_attempt_id: item.taskAttemptId,
          export_id: exportId,
          file_count: 1,
          processing_mode: "server" as const,
          input_format: analyticsFormat(item.file),
          output_format: preservedOutputFormat(item.file, true),
        };
        let exportStarted = false;
        try {
          const created = await createImageJob("remove-background", newImageOperationId(), controller.signal);
          activeJobIdRef.current = created.jobId;
          updateItem(item.id, (current) => ({ ...current, jobId: created.jobId }));
          await uploadImage(created, item.file, controller.signal);
          captureAnalyticsEvent("export_started", exportProperties, true);
          exportStarted = true;
          await submitImageJob(created.jobId, newImageOperationId(), controller.signal);
          const status = await waitForImage(created.jobId, controller.signal, (current) => {
            if (current.hdDimensions) updateItem(item.id, (existing) => ({ ...existing, hdWidth: current.hdDimensions!.width, hdHeight: current.hdDimensions!.height }));
          });
          if (status.state !== "ready" || !status.previewDimensions) {
            throw new ImageClientError("Could not create a preview for this photo.", status.errorCode ?? "processing_failed", 0);
          }
          const signed = await getImageDownload(created.jobId, "preview", undefined, controller.signal);
          let preview: Blob;
          if (signed.clientPreview) {
            if (!signed.maskUrl) throw new ImageClientError("The cutout preview is unavailable.", "preview_missing", 0);
            const mask = await fetchPrivateImage(signed.maskUrl, controller.signal);
            const local = await prepareLocalPreview(item.file, mask, signed.dimensions);
            preview = await makeCutoutPreview(local.source, local.mask);
          } else {
            if (!signed.downloadUrl) throw new ImageClientError("The cutout preview is unavailable.", "preview_missing", 0);
            preview = await fetchPrivateImage(signed.downloadUrl, controller.signal);
          }
          preview = await preserveDownloadedFormat(preview, item.file, true);
          const previewUrl = URL.createObjectURL(preview);
          objectUrlsRef.current.add(previewUrl);
          updateItem(item.id, (current) => ({
            ...current,
            state: "done",
            preview,
            previewUrl,
            previewWidth: signed.dimensions.width,
            previewHeight: signed.dimensions.height,
            hdWidth: status.hdDimensions?.width ?? current.hdWidth,
            hdHeight: status.hdDimensions?.height ?? current.hdHeight,
            error: undefined,
          }));
          captureAnalyticsEvent("export_completed", {
            ...exportProperties,
            output_bytes: preview.size,
            output_width: signed.dimensions.width,
            output_height: signed.dimensions.height,
            result: "success",
          }, true);
          captureAnalyticsEvent("result_viewed", { ...exportProperties, result: "success" }, true);
          void billing.refresh();
        } catch (error) {
          if (controller.signal.aborted || (error instanceof DOMException && error.name === "AbortError")) {
            updateItem(item.id, (current) => ({ ...current, state: "cancelled" }));
            break;
          }
          const message = tx(safeMessage(error));
          updateItem(item.id, (current) => ({ ...current, state: "failed", error: message }));
          captureAnalyticsEvent(exportStarted ? "export_failed" : "upload_failed", {
            ...exportProperties,
            result: "failure",
            failure_category: analyticsErrorCategory(error),
          }, true);
          if (error instanceof ImageClientError && ["free_daily_limit", "image_queue_full", "staging_tester_required"].includes(error.code)) {
            setActiveMessage(message);
            break;
          }
        } finally {
          activeJobIdRef.current = null;
        }
      }
      if (!controller.signal.aborted) setActiveMessage(tx("Queue finished. Review each cutout before downloading."));
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
      setIsProcessing(false);
    }
  }, [billing, isProcessing, queued, updateItem]);

  const stopBatch = useCallback(() => {
    abortRef.current?.abort();
    const jobId = activeJobIdRef.current;
    if (jobId) void cancelImageJob(jobId, newImageOperationId()).catch(() => undefined);
    setActiveMessage(tx("Stopping after the current request…"));
  }, []);

  const downloadPreview = useCallback((item: Item) => {
    if (!item.preview) return;
    downloadBlob(item.preview, downloadName(item.file, "background-removed-preview"));
    captureAnalyticsEvent("download_clicked", {
      ...analyticsContext,
      task_attempt_id: item.taskAttemptId,
      export_id: item.exportId,
      file_count: 1,
      processing_mode: "server",
      output_format: preservedOutputFormat(item.file, true),
      result: "success",
    }, true);
  }, []);

  const downloadZip = useCallback(async () => {
    if (completed.length === 0 || zipBusy) return;
    const exportId = createAnalyticsId();
    const exportProperties = {
      ...analyticsContext,
      export_id: exportId,
      file_count: completed.length,
      processing_mode: "batch" as const,
      output_format: "zip" as const,
    };
    setZipBusy(true);
    setZipError("");
    captureAnalyticsEvent("export_started", exportProperties, true);
    try {
      const used = new Set<string>();
      const entries = completed.flatMap((item) => item.preview ? [{
        name: createUniqueBatchFilename(downloadName(item.file, "background-removed"), used),
        blob: item.preview,
      }] : []);
      const zip = await createBatchArchive(entries);
      captureAnalyticsEvent("export_completed", { ...exportProperties, output_bytes: zip.size, result: "success" }, true);
      captureAnalyticsEvent("result_viewed", { ...exportProperties, result: "success" }, true);
      downloadBlob(zip, "safeimagetools-bulk-background-remover.zip");
      captureAnalyticsEvent("download_clicked", { ...exportProperties, result: "success" }, true);
    } catch (error) {
      setZipError(error instanceof Error ? error.message : tx("The ZIP could not be created. Download images individually."));
      captureAnalyticsEvent("export_failed", { ...exportProperties, result: "failure", failure_category: "encoding_failure" }, true);
    } finally {
      setZipBusy(false);
    }
  }, [completed, zipBusy]);

  const downloadHd = useCallback(async (item: Item) => {
    if (!item.jobId || !item.preview) return;
    if (billing.session.isPending) {
      setActiveMessage(tx("Checking account access before the HD download…"));
      await billing.refresh();
      return;
    }
    if (billing.session.data?.user && !billing.data) {
      setActiveMessage(tx("Checking your available credits before the HD download…"));
      await billing.refresh();
      return;
    }
    if (!billing.session.data?.user || (billing.data?.aiCreditsRemaining ?? 0) < 1) {
      setPaywallItem(item);
      setDialogOpen(true);
      return;
    }
    const controller = new AbortController();
    const exportId = createAnalyticsId();
    const exportProperties = {
      ...analyticsContext,
      task_attempt_id: item.taskAttemptId,
      export_id: exportId,
      file_count: 1,
      processing_mode: "server" as const,
      input_format: analyticsFormat(item.file),
      output_format: preservedOutputFormat(item.file, true),
    };
    captureAnalyticsEvent("export_started", exportProperties, true);
    setActiveMessage(tx(`Preparing HD result for ${item.file.name}…`));
    try {
      const render = await createImageRender(item.jobId, 0, newImageOperationId(), controller.signal);
      await waitForRender(item.jobId, render.renderId, controller.signal, () => undefined);
      const signed = await getImageDownload(item.jobId, "hd", render.renderId, controller.signal);
      if (!signed.downloadUrl) throw new ImageClientError("This HD download is unavailable.", "download_failed", 0);
      const output = await preserveDownloadedFormat(await fetchPrivateImage(signed.downloadUrl, controller.signal), item.file, true);
      captureAnalyticsEvent("export_completed", { ...exportProperties, output_bytes: output.size, result: "success" }, true);
      captureAnalyticsEvent("result_viewed", { ...exportProperties, result: "success" }, true);
      downloadBlob(output, downloadName(item.file, "background-removed-hd"));
      captureAnalyticsEvent("download_clicked", { ...exportProperties, image_tier: "hd", result: "success" }, true);
      setActiveMessage(tx(`HD result downloaded for ${item.file.name}.`));
      void billing.refresh();
    } catch (error) {
      if (error instanceof ImageClientError && error.code === "premium_required") {
        clearBillingState();
        void billing.refresh();
        setPaywallItem(item);
        setDialogOpen(true);
      } else {
        setActiveMessage(tx(safeMessage(error)));
        captureAnalyticsEvent("export_failed", { ...exportProperties, result: "failure", failure_category: analyticsErrorCategory(error) }, true);
      }
    }
  }, [billing]);

  const removeItem = useCallback((id: string) => {
    setItems((current) => {
      const found = current.find((item) => item.id === id);
      if (found?.previewUrl) {
        URL.revokeObjectURL(found.previewUrl);
        objectUrlsRef.current.delete(found.previewUrl);
      }
      return current.filter((item) => item.id !== id);
    });
  }, []);

  const selectFreePreview = useCallback(() => {
    setDialogOpen(false);
    if (paywallItem) downloadPreview(paywallItem);
  }, [downloadPreview, paywallItem]);

  return <section className="bg-[var(--sit-paper)] p-3 sm:p-5 lg:p-7" data-testid="bulk-background-remover">
    <div className="mx-auto grid max-w-6xl gap-4 lg:grid-cols-[minmax(0,1.3fr)_minmax(17rem,0.7fr)] lg:gap-6">
      <div className="min-w-0 space-y-4">
        <div
          className={`rounded-xl border-2 border-dashed bg-white p-5 text-center transition-colors sm:p-7 ${isDragging ? "border-[#4264d8] bg-[#f5f7ff]" : isProcessing || isPreflighting ? "border-[#c8cbc4]" : "border-[#b8bcb4] hover:border-[#626760]"}`}
          onDragEnter={(event) => { event.preventDefault(); setIsDragging(true); }}
          onDragOver={(event) => { event.preventDefault(); }}
          onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setIsDragging(false); }}
          onDrop={(event) => { event.preventDefault(); setIsDragging(false); if (event.dataTransfer.files.length) void addFiles(event.dataTransfer.files, "drag_drop"); }}
        >
          <p id="bulk-background-upload-heading" className="text-sm font-semibold text-[var(--sit-ink)]">{tx("Choose images to remove backgrounds")}</p>
          <p className="mt-1 text-xs leading-5 text-[var(--sit-muted)]">{tx(`Add up to ${MAX_ITEMS} static JPG, PNG, or WebP photos. Each image runs one at a time.`)}</p>
          <p className="mt-1 text-xs leading-5 text-[var(--sit-muted)]">{tx("Up to 10 MB and 8 megapixels per image · 100 MiB total · previews follow account limits · each eligible HD result uses one credit")}</p>
          <input ref={inputRef} type="file" multiple accept="image/jpeg,image/png,image/webp" onChange={(event) => { if (event.currentTarget.files) void addFiles(event.currentTarget.files, "file_picker"); event.currentTarget.value = ""; }} className="sr-only" aria-label={tx("Choose multiple JPG, PNG, or WebP images")} disabled={isProcessing || isPreflighting} />
          <button type="button" onClick={() => inputRef.current?.click()} disabled={isProcessing || isPreflighting} className="mt-4 inline-flex min-h-11 items-center justify-center rounded-lg bg-[var(--sit-accent)] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[var(--sit-accent-hover)] disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8] focus-visible:ring-offset-2">{isPreflighting ? tx("Checking images…") : items.length ? tx("Add images") : tx("Choose images")}</button>
          {validationError && <p className="mt-3 rounded-lg border border-[#e5c4c0] bg-[#fff6f4] p-3 text-sm text-[#a33b33]" role="alert">{validationError}</p>}
        </div>

        {items.length > 0 && <section className="overflow-hidden rounded-xl border border-[var(--sit-line)] bg-white" aria-label={tx("Background removal queue")}>
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e5e6e1] px-3 py-3 sm:px-4">
            <div><h3 className="text-sm font-semibold text-[var(--sit-ink)]">{items.length} {tx(items.length === 1 ? "image" : "images")}</h3><p className="mt-0.5 text-xs text-[var(--sit-muted)]">{tx(`${completed.length} ready · ${queued.length} queued · ${items.filter((item) => item.state === "failed").length} failed`)}</p></div>
            <div className="flex flex-wrap gap-2">
              {completed.length > 0 && <button type="button" onClick={() => void downloadZip()} disabled={zipBusy} className="min-h-9 rounded border border-[#c9cbc5] px-3 text-xs font-semibold text-[var(--sit-ink)] hover:bg-[var(--sit-paper)] disabled:cursor-not-allowed disabled:opacity-55 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8]">{zipBusy ? tx("Creating ZIP…") : tx("Download previews as ZIP")}</button>}
              {queued.length > 0 && <button type="button" onClick={() => void processBatch()} disabled={isProcessing || isPreflighting} className="min-h-11 rounded-lg bg-[var(--sit-accent)] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[var(--sit-accent-hover)] disabled:cursor-not-allowed disabled:opacity-55 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8]">{isProcessing ? tx("Processing…") : tx("Process queued images")}</button>}
              {isProcessing && <button type="button" onClick={stopBatch} className="min-h-9 rounded border border-[#c9cbc5] px-3 text-xs font-semibold text-[var(--sit-ink)] hover:bg-[var(--sit-paper)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8]">{tx("Stop queue")}</button>}
            </div>
          </div>
          {activeMessage && <p className="px-3 pt-3 text-sm text-[var(--sit-link)] sm:px-4" role="status" aria-live="polite">{activeMessage}</p>}
          {zipError && <p className="mx-3 mt-3 rounded-lg border border-[#e5c4c0] bg-[#fff6f4] p-3 text-sm text-[#a33b33] sm:mx-4" role="alert">{zipError}</p>}
          <ul className="divide-y divide-[#ecece8]">
            {items.map((item) => <li key={item.id} className="flex min-w-0 flex-col gap-3 px-3 py-3 sm:flex-row sm:items-center sm:px-4">
              <div className="flex min-w-0 flex-1 items-center gap-3">
                <div className="h-12 w-12 shrink-0 overflow-hidden rounded-md border border-[#e1e2dd] bg-[var(--sit-surface)] sm:h-14 sm:w-14">
                  {item.previewUrl ? <img src={item.previewUrl} alt={tx(`Preview with background removed: ${item.file.name}`)} className="h-full w-full object-contain" /> : <div className="flex h-full items-center justify-center text-[10px] font-bold text-[#777c74]">{item.file.type.split("/")[1]?.toUpperCase()}</div>}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="break-all text-sm font-medium text-[var(--sit-ink)]" title={item.file.name}>{item.file.name}</p>
                  <p className="mt-1 text-xs leading-5 text-[var(--sit-muted)]">{item.state === "queued" ? tx("Queued") : item.state === "processing" ? tx("Processing background…") : item.state === "done" ? tx(`Preview · ${item.previewWidth?.toLocaleString()} × ${item.previewHeight?.toLocaleString()}`) : item.state === "cancelled" ? tx("Stopped") : tx("Could not process")}</p>
                  {item.error && <p className="mt-1 text-xs leading-5 text-[#a33b33]" role="status">{item.error}</p>}
                </div>
              </div>
              <div className="flex flex-wrap gap-2 sm:shrink-0 sm:justify-end">
                {item.state === "done" && item.preview && <>
                  <button type="button" onClick={() => downloadPreview(item)} className="min-h-9 rounded border border-[#c9cbc5] px-2.5 text-xs font-semibold text-[var(--sit-ink)] hover:bg-[var(--sit-paper)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8]">{tx("Download preview")}</button>
                  <button type="button" onClick={() => void downloadHd(item)} className="min-h-9 rounded bg-[var(--sit-accent)] px-2.5 text-xs font-semibold text-white transition-colors hover:bg-[var(--sit-accent-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8]">{tx("Download HD · 1 credit")}</button>
                </>}
                {!isProcessing && <button type="button" onClick={() => removeItem(item.id)} aria-label={tx(`Remove ${item.file.name} from batch`)} className="min-h-8 px-2 text-xs font-medium text-[var(--sit-muted)] underline decoration-[#b8bcb4] underline-offset-2 hover:text-[var(--sit-ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8]">{tx("Remove")}</button>}
              </div>
            </li>)}
          </ul>
        </section>}
      </div>

      <aside className="h-fit rounded-xl border border-[var(--sit-line)] bg-white p-4 sm:p-5" aria-labelledby="bulk-background-details-heading">
        <h2 id="bulk-background-details-heading" className="text-base font-semibold text-[var(--sit-ink)]">{tx("Processing details")}</h2>
        <p className="mt-1 text-xs leading-5 text-[var(--sit-muted)]">{tx("Apply background removal to your queued photos.")}</p>
        <div className="mt-4 space-y-4 text-xs leading-5 text-[var(--sit-muted)]">
          <p><strong className="text-[var(--sit-ink)]">{tx("One at a time")}</strong><br />{tx("The queue runs each image through the existing background-removal process. A failed image does not stop the rest.")}</p>
          <p><strong className="text-[var(--sit-ink)]">{tx("Preview and HD")}</strong><br />{tx("Review resized previews. Each eligible full-size HD result uses one credit. A ZIP contains previews; HD files download individually.")}</p>
          <p><strong className="text-[var(--sit-ink)]">{tx("Privacy")}</strong><br />{tx("Photos are uploaded securely and removed within 24 hours.")}</p>
        </div>
      </aside>
    </div>
    <PremiumDialog locale={locale}
      previewUrl={paywallItem?.previewUrl ?? null}
      dimensions={paywallItem?.hdWidth && paywallItem?.hdHeight ? { width: paywallItem.hdWidth, height: paywallItem.hdHeight } : null}
      onFreePreview={selectFreePreview}
      open={dialogOpen}
      onOpenChange={setDialogOpen}
      onCheckout={checkout.start}
      busy={checkout.busy}
      message={checkout.message}
      checkoutEnabled={!billing.session.data?.user || billing.data?.checkoutEnabled === true}
      subscriptionBlocked={Boolean(billing.data?.premiumActive || billing.data?.checkoutBlocked)}
      subscriptionNeedsAttention={Boolean(billing.data?.checkoutBlocked && !billing.data?.premiumActive)}
      context={{ source: "portrait_hd", toolId: "bulk-background-remover" }}
    />
  </section>;
}
