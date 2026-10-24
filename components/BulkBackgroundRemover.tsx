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
import PremiumDialog from "./PremiumDialog";

const MAX_ITEMS = 20;
const MAX_TOTAL_BYTES = 100 * 1024 * 1024;
const MAX_ITEM_BYTES = 10 * 1024 * 1024;
const MAX_PIXELS = 8_000_000;
const MAX_EDGE = 8_192;

type ItemState = "queued" | "processing" | "done" | "failed" | "cancelled";
interface Item {
  id: string;
  file: File;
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

export default function BulkBackgroundRemover() {
  const billing = useBillingState();
  const [items, setItems] = useState<Item[]>([]);
  const [isPreflighting, setIsPreflighting] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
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

  useEffect(() => () => {
    abortRef.current?.abort();
    for (const url of objectUrlsRef.current) URL.revokeObjectURL(url);
    objectUrlsRef.current.clear();
  }, []);

  const updateItem = useCallback((id: string, update: (item: Item) => Item) => {
    setItems((current) => current.map((item) => item.id === id ? update(item) : item));
  }, []);

  const addFiles = useCallback(async (list: FileList | File[]) => {
    const incoming = Array.from(list);
    if (incoming.length === 0) return;
    if (isProcessing || isPreflighting) return;
    setValidationError("");
    const existingBytes = items.reduce((sum, item) => sum + item.file.size, 0);
    const remainingCount = MAX_ITEMS - items.length;
    if (incoming.length > remainingCount) {
      setValidationError(`This batch can hold ${MAX_ITEMS} images. Remove a file or choose fewer.`);
      return;
    }
    if (existingBytes + incoming.reduce((sum, file) => sum + file.size, 0) > MAX_TOTAL_BYTES) {
      setValidationError("The batch can contain up to 100 MiB of input images total.");
      return;
    }

    setIsPreflighting(true);
    const additions: Item[] = [];
    for (const file of incoming) {
      try {
        if (file.size > MAX_ITEM_BYTES) throw new Error("Choose an image under 10 MB.");
        const checked = await preflightBatchFile(file, { createThumbnail: async () => undefined });
        if (checked.width * checked.height > MAX_PIXELS || Math.max(checked.width, checked.height) > MAX_EDGE) {
          throw new Error("Choose an image up to 8 megapixels with an edge no longer than 8,192 pixels.");
        }
        additions.push({ id: crypto.randomUUID(), file, state: "queued" });
      } catch (error) {
        setValidationError(error instanceof Error ? error.message : "One of these files is not a supported still image.");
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
    setActiveMessage("Starting the sequential queue…");
    setValidationError("");
    try {
      for (const item of queued) {
        if (controller.signal.aborted) break;
        updateItem(item.id, (current) => ({ ...current, state: "processing", error: undefined }));
        setActiveMessage(`Processing ${item.file.name}…`);
        try {
          const created = await createImageJob("remove-background", newImageOperationId(), controller.signal);
          activeJobIdRef.current = created.jobId;
          updateItem(item.id, (current) => ({ ...current, jobId: created.jobId }));
          await uploadImage(created, item.file, controller.signal);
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
          void billing.refresh();
        } catch (error) {
          if (controller.signal.aborted || (error instanceof DOMException && error.name === "AbortError")) {
            updateItem(item.id, (current) => ({ ...current, state: "cancelled" }));
            break;
          }
          const message = safeMessage(error);
          updateItem(item.id, (current) => ({ ...current, state: "failed", error: message }));
          if (error instanceof ImageClientError && ["free_daily_limit", "image_queue_full", "staging_tester_required"].includes(error.code)) {
            setActiveMessage(message);
            break;
          }
        } finally {
          activeJobIdRef.current = null;
        }
      }
      if (!controller.signal.aborted) setActiveMessage("Queue finished. Review each cutout before downloading.");
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
      setIsProcessing(false);
    }
  }, [billing, isProcessing, queued, updateItem]);

  const stopBatch = useCallback(() => {
    abortRef.current?.abort();
    const jobId = activeJobIdRef.current;
    if (jobId) void cancelImageJob(jobId, newImageOperationId()).catch(() => undefined);
    setActiveMessage("Stopping after the current request…");
  }, []);

  const downloadZip = useCallback(async () => {
    if (completed.length === 0 || zipBusy) return;
    setZipBusy(true);
    setZipError("");
    try {
      const used = new Set<string>();
      const entries = completed.flatMap((item) => item.preview ? [{
        name: createUniqueBatchFilename(downloadName(item.file, "background-removed"), used),
        blob: item.preview,
      }] : []);
      const zip = await createBatchArchive(entries);
      downloadBlob(zip, "safeimagetools-bulk-background-remover.zip");
    } catch (error) {
      setZipError(error instanceof Error ? error.message : "The ZIP could not be created. Download images individually.");
    } finally {
      setZipBusy(false);
    }
  }, [completed, zipBusy]);

  const downloadHd = useCallback(async (item: Item) => {
    if (!item.jobId || !item.preview) return;
    if (billing.session.isPending) {
      setActiveMessage("Checking account access before the HD download…");
      await billing.refresh();
      return;
    }
    if (billing.session.data?.user && !billing.data) {
      setActiveMessage("Checking your available credits before the HD download…");
      await billing.refresh();
      return;
    }
    if (!billing.session.data?.user || (billing.data?.aiCreditsRemaining ?? 0) < 1) {
      setPaywallItem(item);
      setDialogOpen(true);
      return;
    }
    const controller = new AbortController();
    setActiveMessage(`Preparing HD result for ${item.file.name}…`);
    try {
      const render = await createImageRender(item.jobId, 0, newImageOperationId(), controller.signal);
      await waitForRender(item.jobId, render.renderId, controller.signal, () => undefined);
      const signed = await getImageDownload(item.jobId, "hd", render.renderId, controller.signal);
      if (!signed.downloadUrl) throw new ImageClientError("This HD download is unavailable.", "download_failed", 0);
      const output = await preserveDownloadedFormat(await fetchPrivateImage(signed.downloadUrl, controller.signal), item.file, true);
      downloadBlob(output, downloadName(item.file, "background-removed-hd"));
      setActiveMessage(`HD result downloaded for ${item.file.name}.`);
      void billing.refresh();
    } catch (error) {
      if (error instanceof ImageClientError && error.code === "premium_required") {
        clearBillingState();
        void billing.refresh();
        setPaywallItem(item);
        setDialogOpen(true);
      } else {
        setActiveMessage(safeMessage(error));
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
    if (paywallItem?.preview) downloadBlob(paywallItem.preview, downloadName(paywallItem.file, "background-removed-preview"));
  }, [paywallItem]);

  return <section className="bg-[var(--sit-paper)] p-4 sm:p-6" data-testid="bulk-background-remover">
    <div className="mx-auto max-w-5xl">
      <div className="rounded-xl border border-dashed border-[#c5c8bf] bg-white p-5 sm:p-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-semibold text-[var(--sit-ink)]">Choose images to remove backgrounds</h2>
            <p className="mt-1 text-sm leading-6 text-[var(--sit-muted)]">Add up to {MAX_ITEMS} static JPG, PNG, or WebP photos. The queue processes one image at a time.</p>
          </div>
          <button type="button" onClick={() => inputRef.current?.click()} disabled={isProcessing || isPreflighting} className="min-h-11 rounded-lg bg-[var(--sit-accent)] px-5 text-sm font-semibold text-white hover:bg-[#343934] disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8] focus-visible:ring-offset-2">{isPreflighting ? "Checking images…" : "Choose images"}</button>
        </div>
        <p className="mt-3 text-xs leading-5 text-[var(--sit-muted)]">Up to 10 MB and 8 megapixels per image · 100 MiB total input · previews follow existing account limits · each eligible HD result uses one credit</p>
        <input ref={inputRef} type="file" multiple accept="image/jpeg,image/png,image/webp" onChange={(event) => { if (event.currentTarget.files) void addFiles(event.currentTarget.files); event.currentTarget.value = ""; }} className="sr-only" aria-label="Choose multiple JPG, PNG, or WebP images" />
        {validationError && <p className="mt-3 text-sm text-[#8b3528]" role="alert">{validationError}</p>}
      </div>

      {items.length > 0 && <section className="mt-5 rounded-xl border border-[var(--sit-line)] bg-white p-4 sm:p-5" aria-label="Background removal queue">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><h3 className="font-semibold text-[var(--sit-ink)]">{items.length} {items.length === 1 ? "image" : "images"}</h3><p className="mt-1 text-xs text-[var(--sit-muted)]">{completed.length} ready · {queued.length} queued</p></div>
          <div className="flex flex-wrap gap-2">
            {completed.length > 0 && <button type="button" onClick={() => void downloadZip()} disabled={zipBusy} className="min-h-11 rounded-md border border-[#cfd1c9] px-4 text-sm font-semibold text-[var(--sit-ink)] disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8]">{zipBusy ? "Creating ZIP…" : "Download previews as ZIP"}</button>}
            {queued.length > 0 && <button type="button" onClick={() => void processBatch()} disabled={isProcessing || isPreflighting} className="min-h-11 rounded-md bg-[var(--sit-accent)] px-4 text-sm font-semibold text-white disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8]">{isProcessing ? "Processing…" : "Process queued images"}</button>}
            {isProcessing && <button type="button" onClick={stopBatch} className="min-h-11 rounded-md border border-[#cfd1c9] px-4 text-sm font-medium text-[var(--sit-ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8]">Stop queue</button>}
          </div>
        </div>
        {activeMessage && <p className="mt-3 text-sm text-[#4264d8]" role="status" aria-live="polite">{activeMessage}</p>}
        {zipError && <p className="mt-2 text-sm text-[#8b3528]" role="alert">{zipError}</p>}
        <ul className="mt-4 divide-y divide-[#ecece7]">
          {items.map((item) => <li key={item.id} className="flex flex-col gap-3 py-4 first:pt-0 sm:flex-row sm:items-center">
            <div className="flex min-w-0 flex-1 items-center gap-3">
              <div className="h-16 w-16 shrink-0 overflow-hidden rounded-md border border-[var(--sit-line)] bg-[var(--sit-paper)]">
                {item.previewUrl ? <img src={item.previewUrl} alt={`Preview with background removed: ${item.file.name}`} className="h-full w-full object-contain" /> : <div className="flex h-full items-center justify-center text-[10px] text-[var(--sit-muted)]">{item.file.type.split("/")[1]?.toUpperCase()}</div>}
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-[var(--sit-ink)]" title={item.file.name}>{item.file.name}</p>
                <p className="mt-1 text-xs text-[var(--sit-muted)]">{item.state === "queued" ? "Queued" : item.state === "processing" ? "Processing background…" : item.state === "done" ? `Preview · ${item.previewWidth?.toLocaleString()} × ${item.previewHeight?.toLocaleString()}` : item.state === "cancelled" ? "Stopped" : "Could not process"}</p>
                {item.error && <p className="mt-1 text-xs text-[#8b3528]" role="status">{item.error}</p>}
              </div>
            </div>
            <div className="flex flex-wrap gap-2 sm:justify-end">
              {item.state === "done" && item.preview && <>
                <button type="button" onClick={() => downloadBlob(item.preview!, downloadName(item.file, "background-removed-preview"))} className="min-h-10 rounded-md border border-[#cfd1c9] px-3 text-xs font-semibold text-[var(--sit-ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8]">Download preview</button>
                <button type="button" onClick={() => void downloadHd(item)} className="min-h-10 rounded-md bg-[var(--sit-accent)] px-3 text-xs font-semibold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8]">Download HD · 1 credit</button>
              </>}
              {!isProcessing && <button type="button" onClick={() => removeItem(item.id)} aria-label={`Remove ${item.file.name} from batch`} className="min-h-10 rounded-md px-3 text-xs font-medium text-[var(--sit-muted)] underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8]">Remove</button>}
            </div>
          </li>)}
        </ul>
      </section>}
      <PremiumDialog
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
    </div>
  </section>;
}
