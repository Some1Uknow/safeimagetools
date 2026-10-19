"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { COMPRESSION_PRESETS_KB, MIN_COMPRESSION_TARGET_KB } from "@/lib/compress";
import { getConversionLabel } from "@/lib/conversion";
import { createBatchArchive } from "@/lib/batch/archive";
import { useBillingState } from "@/lib/billing-state";
import { getBatchArchiveFilename } from "@/lib/batch/filenames";
import {
  FREE_BATCH_MAX_FILES,
  PREMIUM_BATCH_MAX_FILES,
  getBatchFileLimit,
  isBatchItemPremiumLocked,
  getBatchRetainedFileLimitError,
  getBatchZipBudgetError,
  MAX_BATCH_INPUT_BYTES,
  MAX_BATCH_INPUT_PIXELS,
  MAX_BATCH_OUTPUT_BYTES,
  MAX_BATCH_ZIP_INPUT_BYTES,
} from "@/lib/batch/limits";
import { isBatchItemNoChange, processBatchItem, calculateBatchResizeDimensions } from "@/lib/batch/operations";
import { preflightBatchFile } from "@/lib/batch/preflight";
import { runSequentialBatch } from "@/lib/batch/queue";
import type { BatchQueueUpdate } from "@/lib/batch/queue";
import type { BatchEntitlement, BatchImageFormat, BatchItem, BatchSettings, BatchTask } from "@/lib/batch/types";

interface BatchProcessorProps {
  task: BatchTask;
}

type ZipStatus = "idle" | "creating" | "ready" | "error";

function newId() {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function getDefaultSettings(task: BatchTask): BatchSettings {
  if (task === "resize") {
    return { task, method: "fit", maxWidth: 1080, maxHeight: 1080, percentage: 50, format: "original" };
  }
  if (task === "compress") return { task, targetKb: 100, format: "auto" };
  return { task, format: "webp", quality: 90, background: "#ffffff" };
}

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(bytes < 10 * 1024 ? 1 : 0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(bytes < 10 * 1024 * 1024 ? 1 : 0)} MB`;
}

function fileFormatName(format?: BatchImageFormat | "heic") {
  if (!format) return "Unknown format";
  return getConversionLabel(format);
}

function downloadBlob(blob: Blob, filename: string, ownedUrls: Set<string>) {
  const url = URL.createObjectURL(blob);
  ownedUrls.add(url);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.dataset.clarityMask = "true";
  link.rel = "noopener";
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => {
    URL.revokeObjectURL(url);
    ownedUrls.delete(url);
  }, 60_000);
}

function countOutputBytes(items: readonly BatchItem[]) {
  return items.reduce((sum, item) => sum + (item.status === "done" ? item.result?.outputBytes ?? 0 : 0), 0);
}

function getResizePreview(item: BatchItem, settings: BatchSettings) {
  if (settings.task !== "resize" || !item.width || !item.height) return null;
  try {
    const { width, height } = calculateBatchResizeDimensions(item.width, item.height, settings);
    return `${width} × ${height}`;
  } catch {
    return null;
  }
}

export function BatchProcessor({ task }: BatchProcessorProps) {
  const billing = useBillingState();
  const [items, setItems] = useState<BatchItem[]>([]);
  const [settings, setSettings] = useState<BatchSettings>(() => getDefaultSettings(task));
  const [jobStatus, setJobStatus] = useState<"empty" | "preflighting" | "configuring" | "processing" | "completed" | "stopped">("empty");
  const [zipStatus, setZipStatus] = useState<ZipStatus>("idle");
  const [zipError, setZipError] = useState<string | null>(null);
  const [zipProgress, setZipProgress] = useState({ completed: 0, total: 0 });
  const [zipBlob, setZipBlob] = useState<Blob | null>(null);
  const [showReplaceNotice, setShowReplaceNotice] = useState(false);
  const [fileLimitNotice, setFileLimitNotice] = useState<string | null>(null);
  const [zipAddNotice, setZipAddNotice] = useState(false);
  const [stopRequested, setStopRequested] = useState(false);
  const [jobProgress, setJobProgress] = useState({ completed: 0, total: 0 });
  const entitlement: BatchEntitlement = billing.loading ? {state:"checking"} : billing.data?.premiumActive ? {state:"active",product:"premium-subscription"} : billing.error ? {state:"unavailable"} : {state:"free"};
  const fileInputRef = useRef<HTMLInputElement>(null);
  const itemsRef = useRef(items);
  const stopRef = useRef(false);
  const snapshotRef = useRef<BatchSettings | null>(null);
  const zipAbortRef = useRef<AbortController | null>(null);
  const zipJobIdRef = useRef(0);
  const ownedObjectUrlsRef = useRef(new Set<string>());
  const ownedThumbnailUrlsRef = useRef(new Set<string>());
  const mountedRef = useRef(true);
  itemsRef.current = items;

  const fileLimit = getBatchFileLimit(entitlement);
  const isPremiumLocked = useCallback((item: Pick<BatchItem, "format">) => isBatchItemPremiumLocked(item, entitlement), [entitlement.state]);
  const hasLockedHeic = items.some(item => item.format === "heic" && isPremiumLocked(item));
  const title = task === "resize" ? "Resize" : task === "compress" ? "Compress" : "Convert";
  const formatList = task === "convert" ? entitlement.state === "active" ? "HEIC, JPG, PNG and WebP" : "HEIC (Premium), JPG, PNG and WebP" : "JPG, PNG and WebP";

  useEffect(() => {
    mountedRef.current = true;
    const returnUrl = new URL(window.location.href);
    const hadProviderReturnFields = ["license_key", "email", "payment_id", "status"]
      .some((key) => returnUrl.searchParams.has(key));
    if (hadProviderReturnFields) {
      for (const key of ["license_key", "email", "payment_id", "status"]) returnUrl.searchParams.delete(key);
      window.history.replaceState(window.history.state, "", `${returnUrl.pathname}${returnUrl.search}${returnUrl.hash}`);
    }
    const stopOnPageHide = () => {
      stopRef.current = true;
      zipAbortRef.current?.abort();
    };
    window.addEventListener("pagehide", stopOnPageHide);
    return () => {
      stopOnPageHide();
      zipJobIdRef.current += 1;
      mountedRef.current = false;
      window.removeEventListener("pagehide", stopOnPageHide);
      for (const url of ownedThumbnailUrlsRef.current) URL.revokeObjectURL(url);
      ownedThumbnailUrlsRef.current.clear();
      for (const url of ownedObjectUrlsRef.current) URL.revokeObjectURL(url);
      ownedObjectUrlsRef.current.clear();
    };
  }, []);

  const readyItems = useMemo(() => items.filter((item) => item.status === "ready"), [items]);
  const eligibleItems = useMemo(
    () => readyItems.filter((item) => !isBatchItemNoChange(item, settings) && !isPremiumLocked(item)),
    [readyItems, settings, isPremiumLocked],
  );
  const selectableItems = useMemo(
    () => items.filter((item) => (item.status === "ready" || item.status === "cancelled") && !isBatchItemNoChange(item, settings) && !isPremiumLocked(item)),
    [items, settings, isPremiumLocked],
  );
  const selectedCount = useMemo(() => eligibleItems.filter((item) => item.selected).length, [eligibleItems]);
  const selectionError = selectedCount > fileLimit
    ? `This Batch job can include up to ${fileLimit} eligible images. Choose fewer images to continue.`
    : null;
  const completedItems = useMemo(
    () => items.filter((item) => item.status === "done" && item.result),
    [items],
  );
  const failedItems = useMemo(() => items.filter((item) => item.status === "failed"), [items]);
  const processingItems = useMemo(() => items.filter((item) => item.status === "processing"), [items]);
  const completedCount = completedItems.length;
  const failedCount = failedItems.length;
  const cancelledCount = items.filter((item) => item.status === "cancelled").length;
  const currentProcessingItem = processingItems[0];
  const hasPreviousOutputs = completedItems.length > 0;
  const outputBytes = countOutputBytes(items);
  const zipBudgetError = getBatchZipBudgetError(outputBytes);
  const resultsUseEarlierSettings = completedItems.length > 0 && snapshotRef.current !== null &&
    JSON.stringify(snapshotRef.current) !== JSON.stringify(settings);
  const isBusy = jobStatus === "preflighting" || jobStatus === "processing" || zipStatus === "creating";

  const revokeItemThumbnail = useCallback((item: BatchItem) => {
    if (item.thumbnailUrl) {
      URL.revokeObjectURL(item.thumbnailUrl);
      ownedThumbnailUrlsRef.current.delete(item.thumbnailUrl);
    }
  }, []);

  const invalidateZip = useCallback(() => {
    zipJobIdRef.current += 1;
    zipAbortRef.current?.abort();
    zipAbortRef.current = null;
    setZipBlob(null);
    setZipStatus("idle");
    setZipError(null);
    setZipProgress({ completed: 0, total: 0 });
  }, []);

  const addFiles = useCallback(async (fileList: FileList | File[]) => {
    const files = Array.from(fileList);
    if (files.length === 0) return;
    if (zipStatus === "creating" || zipAbortRef.current) {
      setZipAddNotice(true);
      return;
    }
    if (jobStatus === "preflighting" || jobStatus === "processing") return;
    const existing = itemsRef.current;
    const fileLimitError = getBatchRetainedFileLimitError(existing.length, files.length);
    if (fileLimitError) {
      setFileLimitNotice(fileLimitError);
      return;
    }
    setFileLimitNotice(null);
    setZipAddNotice(false);
    setShowReplaceNotice(false);
    invalidateZip();
    const additions: BatchItem[] = files.map((file) => ({
      id: newId(), file, name: file.name || "image", status: "checking", selected: false,
    }));
    let selectedSlots = existing.filter((item) => item.status === "ready" && item.selected && !isBatchItemNoChange(item, settings) && !isPremiumLocked(item)).length;
    const nextItems = [...existing, ...additions];
    itemsRef.current = nextItems;
    setItems(nextItems);
    setJobStatus("preflighting");

    for (const item of additions) {
      try {
        const result = await preflightBatchFile(item.file, { allowHeic: task === "convert" });
        if (result.thumbnailUrl) ownedThumbnailUrlsRef.current.add(result.thumbnailUrl);
        if (!mountedRef.current) {
          if (result.thumbnailUrl) {
            URL.revokeObjectURL(result.thumbnailUrl);
            ownedThumbnailUrlsRef.current.delete(result.thumbnailUrl);
          }
          return;
        }
        const readyItem = { ...item, ...result, status: "ready" as const, selected: false };
        const selected = !isBatchItemNoChange(readyItem, settings) && !isPremiumLocked(readyItem) && selectedSlots < fileLimit;
        if (selected) selectedSlots += 1;
        setItems((current) => current.map((existingItem) => existingItem.id === item.id
          ? { ...readyItem, selected }
          : existingItem));
      } catch (error) {
        if (!mountedRef.current) return;
        setItems((current) => current.map((existingItem) => existingItem.id === item.id
          ? {
            ...existingItem,
            status: "invalid",
            selected: false,
            error: error instanceof Error ? error.message : "This file could not be checked.",
          }
          : existingItem));
      }
    }
    if (mountedRef.current) setJobStatus("configuring");
  }, [fileLimit, invalidateZip, isPremiumLocked, jobStatus, settings, task, zipStatus]);

  const updateSettings = useCallback((update: (current: BatchSettings) => BatchSettings) => {
    setSettings((current) => update(current));
  }, []);

  const toggleSelected = useCallback((id: string, selected: boolean) => {
    const current = itemsRef.current;
    const item = current.find((candidate) => candidate.id === id);
    if (!item || (item.status !== "ready" && item.status !== "cancelled")) return;
    if (selected && isPremiumLocked(item)) return;
    if (selected) {
      const eligibleSelected = current.filter((candidate) =>
        candidate.status === "ready" && candidate.selected && !isBatchItemNoChange(candidate, settings) && !isPremiumLocked(candidate),
      ).length;
      if (!isBatchItemNoChange(item, settings) && !isPremiumLocked(item) && eligibleSelected >= fileLimit) return;
    }
    setItems((previous) => previous.map((candidate) => candidate.id === id
      ? { ...candidate, status: selected && candidate.status === "cancelled" ? "ready" : candidate.status, selected }
      : candidate));
  }, [fileLimit, settings, isPremiumLocked]);

  const selectFreeImages = useCallback(() => {
    let selected = 0;
    setItems((current) => current.map((item) => {
      if ((item.status !== "ready" && item.status !== "cancelled") || isBatchItemNoChange(item, settings) || isPremiumLocked(item)) {
        return { ...item, selected: false };
      }
      const nextSelected = selected < FREE_BATCH_MAX_FILES;
      if (nextSelected) selected += 1;
      return {
        ...item,
        status: nextSelected && item.status === "cancelled" ? "ready" : item.status,
        selected: nextSelected,
      };
    }));
  }, [settings, isPremiumLocked]);

  const selectAllEligible = useCallback(() => {
    if (entitlement.state !== "active") return;
    let selected = 0;
    setItems((current) => current.map((item) => {
      if ((item.status !== "ready" && item.status !== "cancelled") || isBatchItemNoChange(item, settings) || isPremiumLocked(item)) {
        return { ...item, selected: false };
      }
      const nextSelected = selected < PREMIUM_BATCH_MAX_FILES;
      if (nextSelected) selected += 1;
      return {
        ...item,
        status: nextSelected && item.status === "cancelled" ? "ready" : item.status,
        selected: nextSelected,
      };
    }));
  }, [entitlement.state, settings, isPremiumLocked]);

  const removeItem = useCallback((id: string) => {
    const item = itemsRef.current.find((candidate) => candidate.id === id);
    if (!item || !["ready", "invalid", "cancelled"].includes(item.status)) return;
    revokeItemThumbnail(item);
    const nextItems = itemsRef.current.filter((candidate) => candidate.id !== id);
    itemsRef.current = nextItems;
    setItems(nextItems);
    setFileLimitNotice(null);
  }, [revokeItemThumbnail]);

  const applyQueueUpdate = useCallback((id: string, update: BatchQueueUpdate<NonNullable<BatchItem["result"]>>) => {
    if (!mountedRef.current) return;
    if (update.status === "done" || update.status === "failed" || update.status === "cancelled") {
      setJobProgress((current) => ({ ...current, completed: Math.min(current.total, current.completed + 1) }));
    }
    setItems((current) => current.map((item) => {
      if (item.id !== id) return item;
      if (update.status === "done") return { ...item, status: "done", result: update.result, error: undefined };
      if (update.status === "failed") return { ...item, status: "failed", result: undefined, error: update.error };
      if (update.status === "cancelled") return { ...item, status: "cancelled", selected: false, result: undefined, error: update.error };
      if (update.status === "queued") return { ...item, status: "queued", result: undefined, error: undefined };
      return { ...item, status: "processing", error: undefined };
    }));
  }, []);

  const runQueue = useCallback(async (queueItems: BatchItem[], snapshot: BatchSettings, retry: boolean) => {
    if (queueItems.length === 0 || !mountedRef.current) return;
    stopRef.current = false;
    setStopRequested(false);
    setJobStatus("processing");
    setJobProgress({ completed: 0, total: queueItems.length });
    invalidateZip();
    const alreadyDone = retry ? itemsRef.current.filter((item) => item.status === "done" && item.result) : [];
    const summary = await runSequentialBatch({
      items: queueItems,
      settings: snapshot,
      processItem: (item, savedSettings) => processBatchItem(item, savedSettings, entitlement),
      updateItem: applyQueueUpdate,
      shouldStop: () => stopRef.current,
      initialOutputBytes: countOutputBytes(alreadyDone),
      existingFilenames: alreadyDone.flatMap((item) => item.result ? [item.result.filename] : []),
    });
    if (!mountedRef.current) return;
    setJobStatus(summary.stopped ? "stopped" : "completed");
    setStopRequested(false);
  }, [applyQueueUpdate, invalidateZip, entitlement]);

  const startNewBatch = useCallback(() => {
    const selected = itemsRef.current.filter((item) =>
      item.status === "ready" && item.selected && !isBatchItemNoChange(item, settings) && !isPremiumLocked(item),
    );
    if (selected.length === 0 || selected.length > fileLimit) return;
    const snapshot = Object.freeze({ ...settings }) as BatchSettings;
    snapshotRef.current = snapshot;
    setItems((current) => current.map((item) => {
      if (item.status === "invalid") return item;
      const reset = ["done", "failed", "cancelled"].includes(item.status);
      return {
        ...item,
        status: selected.some((candidate) => candidate.id === item.id) ? "queued" : reset ? "ready" : item.status,
        selected: reset ? false : item.selected,
        result: undefined,
        error: reset ? undefined : item.error,
      };
    }));
    setShowReplaceNotice(false);
    void runQueue(selected, snapshot, false);
  }, [fileLimit, runQueue, settings, isPremiumLocked]);

  const requestStart = useCallback(() => {
    if (selectionError || selectedCount === 0) return;
    if (hasPreviousOutputs) setShowReplaceNotice(true);
    else startNewBatch();
  }, [hasPreviousOutputs, selectedCount, selectionError, startNewBatch]);

  const retryFailed = useCallback(() => {
    const snapshot = snapshotRef.current;
    const retryItems = itemsRef.current.filter((item) => item.status === "failed" && !isPremiumLocked(item));
    if (!snapshot || retryItems.length === 0) return;
    setItems((current) => current.map((item) => retryItems.some((retryItem) => retryItem.id === item.id)
      ? { ...item, status: "queued", error: undefined }
      : item));
    void runQueue(retryItems, snapshot, true);
  }, [runQueue, isPremiumLocked]);

  const stopAfterCurrent = useCallback(() => {
    stopRef.current = true;
    setStopRequested(true);
  }, []);

  const downloadItem = useCallback((item: BatchItem) => {
    if (item.status === "done" && item.result) downloadBlob(item.result.blob, item.result.filename, ownedObjectUrlsRef.current);
    else if (item.status === "ready" && isBatchItemNoChange(item, settings)) downloadBlob(item.file, item.name, ownedObjectUrlsRef.current);
  }, [settings]);

  const createZip = useCallback(async () => {
    if (completedItems.length === 0 || zipStatus === "creating") return;
    if (zipBudgetError) {
      setZipStatus("error");
      setZipError(zipBudgetError);
      return;
    }
    const archiveJobId = zipJobIdRef.current + 1;
    zipJobIdRef.current = archiveJobId;
    const controller = new AbortController();
    zipAbortRef.current = controller;
    setZipAddNotice(false);
    setZipStatus("creating");
    setZipError(null);
    setZipProgress({ completed: 0, total: completedItems.length });
    try {
      const archive = await createBatchArchive(
        completedItems.flatMap((item) => item.result ? [{ name: item.result.filename, blob: item.result.blob }] : []),
        {
          signal: controller.signal,
          onProgress: (completed, total) => {
            if (mountedRef.current && zipJobIdRef.current === archiveJobId) setZipProgress({ completed, total });
          },
        },
      );
      if (controller.signal.aborted || !mountedRef.current || zipJobIdRef.current !== archiveJobId) return;
      setZipBlob(archive);
      setZipStatus("ready");
      downloadBlob(archive, getBatchArchiveFilename(task), ownedObjectUrlsRef.current);
    } catch (error) {
      if (controller.signal.aborted || !mountedRef.current || zipJobIdRef.current !== archiveJobId) {
        if (controller.signal.aborted && mountedRef.current && zipJobIdRef.current === archiveJobId) setZipStatus("idle");
        return;
      }
      setZipStatus("error");
      setZipError(error instanceof Error ? error.message : "The ZIP file could not be created.");
    } finally {
      if (zipAbortRef.current === controller) zipAbortRef.current = null;
    }
  }, [completedItems, task, zipBudgetError, zipStatus]);

  const cancelZip = useCallback(() => {
    const controller = zipAbortRef.current;
    if (!controller) return;
    zipJobIdRef.current += 1;
    zipAbortRef.current = null;
    controller.abort();
    if (mountedRef.current) {
      setZipStatus(zipBlob ? "ready" : "idle");
      setZipError(null);
    }
  }, [zipBlob]);

  const handleFilesChange = useCallback((event: React.ChangeEvent<HTMLInputElement>) => {
    const selected = event.currentTarget.files;
    // FileList is live: clearing the input before copying it empties the selection.
    const files = selected ? Array.from(selected) : [];
    event.currentTarget.value = "";
    if (files.length) void addFiles(files);
  }, [addFiles]);

  const showJpegBackground = settings.task === "resize"
    ? settings.format === "jpeg" && items.some((item) => item.format === "png" || item.format === "webp" || item.format === "heic")
    : settings.task === "convert"
      ? settings.format === "jpeg" && items.some((item) => item.format === "png" || item.format === "webp" || item.format === "heic")
      : false;

  const aggregateCompression = useMemo(() => {
    const successful = completedItems.filter((item) => item.result);
    const originalBytes = successful.reduce((sum, item) => sum + (item.result?.originalBytes ?? 0), 0);
    const output = successful.reduce((sum, item) => sum + (item.result?.outputBytes ?? 0), 0);
    return { originalBytes, outputBytes: output, difference: originalBytes - output };
  }, [completedItems]);

  const outputList = completedItems;

  return (
    <section className="bg-[#f6f6f3] p-3 sm:p-5 lg:p-7" aria-labelledby="batch-tool-heading">
      <div className="mx-auto grid max-w-6xl gap-4 lg:grid-cols-[minmax(0,1.3fr)_minmax(17rem,0.7fr)] lg:gap-6">
        <div className="min-w-0 space-y-4">
          <div
            className={`rounded-xl border-2 border-dashed bg-white p-5 text-center transition-colors sm:p-7 ${jobStatus === "processing" || jobStatus === "preflighting" ? "border-[#c8cbc4]" : "border-[#b8bcb4] hover:border-[#626760]"}`}
            onDragOver={(event) => { event.preventDefault(); }}
            onDrop={(event) => {
              event.preventDefault();
              if (event.dataTransfer.files.length) void addFiles(event.dataTransfer.files);
            }}
          >
            <p className="text-sm font-semibold text-[#252925]">Add images to {title.toLowerCase()}</p>
            <p className="mt-1 text-xs leading-5 text-[#626760]">{formatList} · {entitlement.state === "active" ? "Up to 100 images per batch" : "Up to 5 images free"}</p>
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept={task === "convert" ? "image/heic,image/heif,.heic,.heif,image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp" : "image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"}
              className="sr-only"
              onChange={handleFilesChange}
              disabled={isBusy}
              aria-label={`Choose images to ${title.toLowerCase()}`}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={isBusy}
              className="mt-4 inline-flex min-h-11 items-center justify-center rounded-lg bg-[#1e211e] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#343832] disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8] focus-visible:ring-offset-2"
            >
              {items.length ? "Add images" : "Choose images"}
            </button>
            {jobStatus === "preflighting" && <p className="mt-3 text-xs text-[#626760]" role="status">Checking images one at a time…</p>}
            {zipAddNotice && <p className="mt-3 text-xs text-[#7a5b0b]" role="status">Wait for ZIP creation to finish before adding images. The current batch was kept unchanged.</p>}
          </div>

          {fileLimitNotice && <p className="rounded-lg border border-[#d5c69a] bg-[#fff9e7] p-3 text-sm text-[#554619]" role="status">{fileLimitNotice}</p>}

          {items.length > 0 && (
            <section className="overflow-hidden rounded-xl border border-[#d8dad4] bg-white" aria-label="Selected images">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e5e6e1] px-3 py-3 sm:px-4">
                <div>
                  <h2 className="text-sm font-semibold text-[#252925]">Images</h2>
                  <p className="mt-0.5 text-xs text-[#626760]" aria-live="polite">
                    {readyItems.length} ready · {items.filter((item) => item.status === "invalid").length} invalid · {selectedCount} selected for {entitlement.state === "active" ? "this Premium batch" : "this free batch"}
                  </p>
                  {selectedCount >= fileLimit && selectableItems.some((item) => !item.selected) && (
                    <p className="mt-1 text-xs leading-5 text-[#626760]">
                      {entitlement.state === "active" ? `${"Premium batches"} include up to ${fileLimit} eligible images.` : `Free batches include up to ${fileLimit} images.`} Uncheck one selected image to choose a different file.
                    </p>
                  )}
                </div>
                {selectableItems.length > FREE_BATCH_MAX_FILES && jobStatus !== "processing" && jobStatus !== "preflighting" && zipStatus !== "creating" && (
                  <button type="button" onClick={entitlement.state === "active" ? selectAllEligible : selectFreeImages} className="min-h-9 rounded border border-[#c9cbc5] px-3 text-xs font-semibold text-[#343832] hover:bg-[#f6f6f3] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8]">
                    {entitlement.state === "active" ? "Select all eligible" : "Choose up to 5 free"}
                  </button>
                )}
              </div>
              <ul className="divide-y divide-[#ecece8]">
                {items.map((item) => {
                  const noChange = isBatchItemNoChange(item, settings);
                  const previewDimensions = getResizePreview(item, settings);
                  const canSelect = (item.status === "ready" || item.status === "cancelled") && !noChange && !isPremiumLocked(item) && jobStatus !== "processing" && jobStatus !== "preflighting" && zipStatus !== "creating";
                  const downloadable = item.status === "done" && Boolean(item.result) || noChange && item.status === "ready";
                  return (
                    <li key={item.id} data-batch-item={item.id} data-clarity-mask="true" className="flex min-w-0 gap-3 px-3 py-3 sm:px-4">
                      {item.thumbnailUrl ? (
                        <img src={item.thumbnailUrl} alt="" className="h-12 w-12 shrink-0 rounded-md border border-[#e1e2dd] bg-[#f5f5f2] object-contain sm:h-14 sm:w-14" />
                      ) : (
                        <div aria-hidden="true" className="flex h-12 w-12 shrink-0 items-center justify-center rounded-md border border-[#e1e2dd] bg-[#f5f5f2] text-[10px] font-bold text-[#777c74] sm:h-14 sm:w-14">IMG</div>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex min-w-0 items-start gap-2">
                          {canSelect && (
                            <input
                              type="checkbox"
                              className="mt-1 h-4 w-4 shrink-0 accent-[#1e211e]"
                              checked={item.selected}
                              disabled={selectedCount >= fileLimit && !item.selected}
                              onChange={(event) => toggleSelected(item.id, event.currentTarget.checked)}
                              aria-label={`Include ${item.name} in this batch`}
                            />
                          )}
                          <p className="min-w-0 break-all text-sm font-medium text-[#252925]">{item.name}</p>
                        </div>
                        <p className="mt-1 text-xs leading-5 text-[#626760]">
                          {item.format ? `${fileFormatName(item.format)} · ${item.width} × ${item.height} · ${formatBytes(item.file.size)}` : formatBytes(item.file.size)}
                          {previewDimensions ? ` · output ${previewDimensions}` : ""}
                        </p>
                        <p className={`mt-1 text-xs leading-5 ${item.status === "invalid" || item.status === "failed" ? "text-[#a33b33]" : "text-[#626760]"}`}>
                          {item.status === "checking" ? "Checking…" :
                            item.status === "invalid" ? (item.error ?? "Unsupported image.") :
                              item.status === "queued" ? "Queued" :
                                item.status === "processing" ? "Processing…" :
                                  item.status === "done" ? item.result?.alreadyUnderTarget ? "Already under target. Original file kept." : `Done · ${formatBytes(item.result?.outputBytes ?? 0)}` :
                                    item.status === "failed" ? (item.error ?? "Could not process this image.") :
                                      item.status === "cancelled" ? (item.error ?? "Not processed. You can start another batch.") :
                                        isPremiumLocked(item) ? "Premium required for batch HEIC conversion" : noChange ? `Already ${fileFormatName(item.format)}. No conversion needed.` : "Ready"}
                        </p>
                        {item.status === "done" && item.result?.resized && (
                          <p className="mt-1 text-xs text-[#7a5b0b]">Dimensions were reduced to reach the selected file-size target.</p>
                        )}
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-2">
                        {downloadable && (
                          <button type="button" onClick={() => downloadItem(item)} className="min-h-9 rounded border border-[#c9cbc5] px-2.5 text-xs font-semibold text-[#343832] hover:bg-[#f6f6f3] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8]">
                            {noChange && item.status === "ready" ? "Download original" : "Download"}
                          </button>
                        )}
                        {["ready", "invalid", "cancelled"].includes(item.status) && jobStatus !== "processing" && zipStatus !== "creating" && (
                          <button type="button" onClick={() => removeItem(item.id)} className="min-h-8 px-2 text-xs text-[#626760] underline decoration-[#b8bcb4] underline-offset-2 hover:text-[#1e211e] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8]" aria-label={`Remove ${item.name}`}>
                            Remove
                          </button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
        </div>

        <aside className="h-fit rounded-xl border border-[#d8dad4] bg-white p-4 sm:p-5" aria-labelledby="batch-settings-heading">
          <h2 id="batch-settings-heading" className="text-base font-semibold text-[#252925]">{title} settings</h2>
          <p className="mt-1 text-xs leading-5 text-[#626760]">Apply to all selected images.</p>

          {hasLockedHeic && <section aria-label="Premium HEIC conversion" className="mb-4 border border-[#d8dad4] bg-white p-4">
            <p className="text-sm font-semibold">Batch HEIC conversion is included with Premium.</p>
            <div className="mt-3 flex flex-wrap gap-3 text-sm"><a className="underline underline-offset-4" href="/pricing">View Premium plans</a><a className="underline underline-offset-4" href="/heic-to-jpg">Convert one HEIC photo free</a></div>
          </section>}
          <fieldset disabled={jobStatus === "processing" || jobStatus === "preflighting" || zipStatus === "creating"} className="disabled:opacity-70">
          {settings.task === "resize" && (
            <div className="mt-4 space-y-4">
              <fieldset>
                <legend className="text-xs font-semibold text-[#343832]">Resize method</legend>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <label className={`flex min-h-10 cursor-pointer items-center gap-2 rounded border px-3 text-xs ${settings.method === "fit" ? "border-[#1e211e] bg-[#f5f5f2] font-semibold" : "border-[#d8dad4]"}`}>
                    <input type="radio" name="batch-resize-method" checked={settings.method === "fit"} onChange={() => updateSettings((current) => current.task === "resize" ? { ...current, method: "fit" } : current)} />
                    Fit within
                  </label>
                  <label className={`flex min-h-10 cursor-pointer items-center gap-2 rounded border px-3 text-xs ${settings.method === "percentage" ? "border-[#1e211e] bg-[#f5f5f2] font-semibold" : "border-[#d8dad4]"}`}>
                    <input type="radio" name="batch-resize-method" checked={settings.method === "percentage"} onChange={() => updateSettings((current) => current.task === "resize" ? { ...current, method: "percentage" } : current)} />
                    Percentage
                  </label>
                </div>
              </fieldset>
              {settings.method === "fit" ? (
                <div className="grid grid-cols-2 gap-3">
                  <label className="text-xs font-medium text-[#343832]">Maximum width
                    <input type="number" min={1} max={16_384} value={settings.maxWidth} onChange={(event) => updateSettings((current) => current.task === "resize" ? { ...current, maxWidth: Number(event.target.value) } : current)} className="mt-1 block min-h-10 w-full rounded border border-[#c9cbc5] px-3 text-sm" />
                  </label>
                  <label className="text-xs font-medium text-[#343832]">Maximum height
                    <input type="number" min={1} max={16_384} value={settings.maxHeight} onChange={(event) => updateSettings((current) => current.task === "resize" ? { ...current, maxHeight: Number(event.target.value) } : current)} className="mt-1 block min-h-10 w-full rounded border border-[#c9cbc5] px-3 text-sm" />
                  </label>
                </div>
              ) : (
                <label className="block text-xs font-medium text-[#343832]">Scale each image by (%)
                  <input type="number" min={1} max={500} value={settings.percentage} onChange={(event) => updateSettings((current) => current.task === "resize" ? { ...current, percentage: Number(event.target.value) } : current)} className="mt-1 block min-h-10 w-full rounded border border-[#c9cbc5] px-3 text-sm" />
                </label>
              )}
              <label className="block text-xs font-medium text-[#343832]">Output format
                <select value={settings.format} onChange={(event) => updateSettings((current) => current.task === "resize" ? { ...current, format: event.target.value as "original" | BatchImageFormat } : current)} className="mt-1 block min-h-10 w-full rounded border border-[#c9cbc5] bg-white px-3 text-sm">
                  <option value="original">Keep each original format</option>
                  <option value="jpeg">JPG</option><option value="png">PNG</option><option value="webp">WebP</option>
                </select>
              </label>
              {showJpegBackground && <p className="text-xs leading-5 text-[#626760]">Transparent areas become white when output is JPG.</p>}
              <p className="text-xs leading-5 text-[#626760]">Fit preserves each image’s aspect ratio, does not add padding, and does not enlarge smaller images.</p>
            </div>
          )}

          {settings.task === "compress" && (
            <div className="mt-4 space-y-4">
              <label className="block text-xs font-medium text-[#343832]">Target size per image (KB)
                <input type="number" min={MIN_COMPRESSION_TARGET_KB} max={32_768} value={settings.targetKb} onChange={(event) => updateSettings((current) => current.task === "compress" ? { ...current, targetKb: Number(event.target.value) } : current)} className="mt-1 block min-h-10 w-full rounded border border-[#c9cbc5] px-3 text-sm" />
              </label>
              <div className="flex flex-wrap gap-2">
                {COMPRESSION_PRESETS_KB.map((target) => (
                  <button key={target} type="button" onClick={() => updateSettings((current) => current.task === "compress" ? { ...current, targetKb: target } : current)} className={`min-h-8 rounded border px-2.5 text-xs ${settings.targetKb === target ? "border-[#1e211e] bg-[#f5f5f2] font-semibold" : "border-[#d8dad4]"}`}>
                    {target >= 1024 ? "1 MB" : `${target} KB`}
                  </button>
                ))}
              </div>
              <label className="block text-xs font-medium text-[#343832]">Output format
                <select value={settings.format} onChange={(event) => updateSettings((current) => current.task === "compress" ? { ...current, format: event.target.value as "auto" | "jpeg" | "png" | "webp" } : current)} className="mt-1 block min-h-10 w-full rounded border border-[#c9cbc5] bg-white px-3 text-sm">
                  <option value="auto">Keep original format</option><option value="jpeg">JPG</option><option value="png">PNG</option><option value="webp">WebP</option>
                </select>
              </label>
              <p className="text-xs leading-5 text-[#626760]">Small file limits may reduce image dimensions.</p>
            </div>
          )}

          {settings.task === "convert" && (
            <div className="mt-4 space-y-4">
              <label className="block text-xs font-medium text-[#343832]">Convert all selected images to
                <select value={settings.format} onChange={(event) => updateSettings((current) => current.task === "convert" ? { ...current, format: event.target.value as BatchImageFormat } : current)} className="mt-1 block min-h-10 w-full rounded border border-[#c9cbc5] bg-white px-3 text-sm">
                  <option value="webp">WebP</option><option value="jpeg">JPG</option><option value="png">PNG</option>
                </select>
              </label>
              {(settings.format === "jpeg" || settings.format === "webp") && (
                <label className="block text-xs font-medium text-[#343832]">Quality ({settings.quality}%)
                  <input type="range" min={10} max={100} value={settings.quality} onChange={(event) => updateSettings((current) => current.task === "convert" ? { ...current, quality: Number(event.target.value) } : current)} className="mt-2 block w-full accent-[#1e211e]" />
                </label>
              )}
              {settings.format === "jpeg" && items.some((item) => item.format === "png" || item.format === "webp" || item.format === "heic") && (
                <label className="flex items-center justify-between gap-3 text-xs font-medium text-[#343832]">Background for transparent pixels
                  <input type="color" value={settings.background} onChange={(event) => updateSettings((current) => current.task === "convert" ? { ...current, background: event.target.value } : current)} className="h-10 w-14 cursor-pointer rounded border border-[#c9cbc5] bg-white p-1" />
                </label>
              )}
              <p className="text-xs leading-5 text-[#626760]">Images already in the target format remain available as originals and are excluded from the conversion ZIP.</p>
            </div>
          )}
          </fieldset>

          {settings.task === "convert" && readyItems.length > 0 && eligibleItems.length === 0 && (
            <p className="mt-3 text-xs leading-5 text-[#626760]" role="status">
              All ready images are already {fileFormatName(settings.format)}. Choose a different output format to create converted files.
            </p>
          )}

          <details className="mt-4 text-xs leading-5 text-[#555a54]"><summary className="min-h-11 cursor-pointer py-3">Limits & details</summary>
            <p>Browser safety limits apply to all users: up to {formatBytes(MAX_BATCH_INPUT_BYTES)} and {MAX_BATCH_INPUT_PIXELS / 1_000_000} megapixels per input image; up to {formatBytes(MAX_BATCH_OUTPUT_BYTES)} of completed outputs per batch. One ZIP can include up to {formatBytes(MAX_BATCH_ZIP_INPUT_BYTES)} so archive creation stays within device memory; larger results stay available individually.</p>
            <p className="mt-1">Keep this tab open while images process. Images stay on your device.</p>
          </details>

          {entitlement.state === "active" && <p className="mt-3 text-xs leading-5 text-[#2f6844]" role="status">Premium · up to {PREMIUM_BATCH_MAX_FILES} images per batch</p>}

          {eligibleItems.length > FREE_BATCH_MAX_FILES && entitlement.state !== "active" && (
            <section className="mt-4 rounded-lg border border-[#d8dad4] bg-white p-3 sm:p-4" aria-label="Premium batch options">
              <p className="text-sm font-semibold leading-6 text-[#252925]">
                {eligibleItems.length} images ready. Process 5 free, or up to 100 with Premium.
              </p>
              <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                <a href={billing.session.data?.user ? "/pricing" : `/sign-in?${new URLSearchParams({ returnTo: "/pricing" })}`} className="inline-flex min-h-11 flex-1 items-center justify-center rounded-lg bg-[#1e211e] px-4 py-2 text-sm font-semibold text-white hover:bg-[#343832] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8]">View Premium plans</a>
                <button type="button" onClick={selectFreeImages} disabled={jobStatus === "processing" || jobStatus === "preflighting" || zipStatus === "creating"} className="min-h-11 flex-1 rounded-lg border border-[#c9cbc5] px-4 py-2 text-sm font-semibold text-[#343832] hover:bg-[#f6f6f3] disabled:cursor-not-allowed disabled:opacity-55 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8]">
                  Choose up to 5 free
                </button>
              </div>


            </section>
          )}
          {selectionError && <p className="mt-3 text-xs leading-5 text-[#a33b33]" role="alert">{selectionError}</p>}

          {jobStatus === "processing" ? (
            <div className="mt-4 space-y-3" aria-live="polite" role="status">
              <p className="text-sm font-semibold text-[#252925]">
                Processing {Math.min(jobProgress.completed + 1, jobProgress.total)} of {jobProgress.total}{currentProcessingItem ? ` · ${currentProcessingItem.name}` : ""}
              </p>
              <p className="text-xs text-[#626760]">Progress shows how many images have finished. Leave this tab open.</p>
              <button type="button" onClick={stopAfterCurrent} disabled={stopRequested} className="min-h-10 w-full rounded border border-[#c9cbc5] px-4 text-sm font-semibold text-[#343832] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8]">
                {stopRequested ? "Stopping after current image…" : "Stop after current image"}
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={requestStart}
              disabled={selectedCount === 0 || Boolean(selectionError) || jobStatus === "preflighting" || zipStatus === "creating"}
              className="mt-4 min-h-12 w-full rounded-lg bg-[#1e211e] px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#343832] disabled:cursor-not-allowed disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8] focus-visible:ring-offset-2"
            >
              {jobStatus === "preflighting" ? "Checking images…" : `${title} ${selectedCount} ${selectedCount === 1 ? "image" : "images"}`}
            </button>
          )}

          {showReplaceNotice && (
            <div className="mt-3 rounded-lg border border-[#d5c69a] bg-[#fff9e7] p-3" role="alertdialog" aria-label="Replace previous results">
              <p className="text-xs leading-5 text-[#554619]">Starting this batch will replace the previous outputs. Download them first if you want to keep them.</p>
              <div className="mt-3 flex gap-2">
                <button type="button" onClick={() => setShowReplaceNotice(false)} className="min-h-9 flex-1 rounded border border-[#c9cbc5] px-2 text-xs font-semibold">Cancel</button>
                <button type="button" onClick={startNewBatch} className="min-h-9 flex-1 rounded bg-[#1e211e] px-2 text-xs font-semibold text-white">Replace and start</button>
              </div>
            </div>
          )}

          {jobStatus === "stopped" && <p className="mt-3 text-xs leading-5 text-[#7a5b0b]" role="status">Stopped after the current image. Completed results are preserved{cancelledCount ? `; ${cancelledCount} image${cancelledCount === 1 ? " was" : "s were"} not processed` : ""}.</p>}
          {jobStatus === "completed" && failedCount > 0 && <p className="mt-3 text-xs leading-5 text-[#7a5b0b]" role="status">The batch finished with {completedCount} completed and {failedCount} failed. Successful results are still available below.</p>}
          {failedCount > 0 && jobStatus !== "processing" && (
            <button type="button" onClick={retryFailed} className="mt-3 min-h-10 w-full rounded border border-[#c9cbc5] px-3 text-xs font-semibold text-[#343832] hover:bg-[#f6f6f3] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8]">
              Retry {failedCount} failed {failedCount === 1 ? "image" : "images"} with original settings
            </button>
          )}
        </aside>
      </div>

      {items.some((item) => item.status === "done" || item.status === "failed") && (
        <section className="mx-auto mt-5 max-w-6xl rounded-xl border border-[#d8dad4] bg-white p-4 sm:p-5" aria-labelledby="batch-results-heading">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 id="batch-results-heading" className="text-base font-semibold text-[#252925]">Batch results</h2>
              <p className="mt-1 text-sm text-[#555a54]">{completedCount} ready · {failedCount} failed{cancelledCount ? ` · ${cancelledCount} not processed` : ""}</p>
              {resultsUseEarlierSettings && <p className="mt-1 text-xs text-[#7a5b0b]" role="status">Previous results used earlier settings.</p>}
              {task === "compress" && completedCount > 0 && (
                <p className="mt-1 text-xs text-[#626760]">
                  Successful files: {formatBytes(aggregateCompression.originalBytes)} → {formatBytes(aggregateCompression.outputBytes)}
                  {aggregateCompression.difference >= 0 ? ` · ${formatBytes(aggregateCompression.difference)} smaller` : ` · ${formatBytes(Math.abs(aggregateCompression.difference))} larger`}
                </p>
              )}
            </div>
            {completedCount > 0 && (
              <div className="flex flex-wrap gap-2">
                {zipStatus === "creating" ? (
                  <>
                    <span className="min-h-10 rounded bg-[#f5f5f2] px-3 py-2 text-xs text-[#555a54]" role="status">Preparing ZIP {zipProgress.completed} of {zipProgress.total}…</span>
                    <button type="button" onClick={cancelZip} className="min-h-10 rounded border border-[#c9cbc5] px-3 text-xs font-semibold">Cancel ZIP</button>
                  </>
                ) : (
                  <button type="button" onClick={() => void createZip()} disabled={Boolean(zipBudgetError)} title={zipBudgetError ?? undefined} className="min-h-10 rounded-lg bg-[#1e211e] px-4 py-2 text-xs font-semibold text-white hover:bg-[#343832] disabled:cursor-not-allowed disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8]">
                    Download ZIP ({completedCount} {completedCount === 1 ? "image" : "images"})
                  </button>
                )}
                {zipBlob && zipStatus === "ready" && (
                  <button type="button" onClick={() => downloadBlob(zipBlob, getBatchArchiveFilename(task), ownedObjectUrlsRef.current)} className="min-h-10 rounded border border-[#c9cbc5] px-3 text-xs font-semibold text-[#343832]">Save ZIP again</button>
                )}
              </div>
            )}
          </div>
          {zipBudgetError && completedCount > 0 && <p className="mt-3 text-xs text-[#7a5b0b]" role="status">{zipBudgetError} Individual downloads are still available.</p>}
          {zipError && <p className="mt-3 text-xs text-[#a33b33]" role="alert">{zipError} Individual downloads are still available.</p>}
          {outputBytes > 0 && <p className="mt-2 text-xs text-[#626760]">{zipBudgetError ? `Completed outputs total ${formatBytes(outputBytes)}; they are too large for one ZIP.` : `ZIP includes ${completedCount} completed output${completedCount === 1 ? "" : "s"} (${formatBytes(outputBytes)} before archiving).`} No-change originals and failed files are excluded.</p>}
          <ul className="mt-4 divide-y divide-[#ecece8] border-t border-[#ecece8]">
            {outputList.map((item) => (
              <li key={item.id} className="flex min-w-0 items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="break-all text-sm font-medium text-[#252925]">{item.result?.filename}</p>
                  <p className="mt-1 text-xs text-[#626760]">
                    {item.result?.width} × {item.result?.height} · {formatBytes(item.result?.outputBytes ?? 0)} · {fileFormatName(item.result?.format)}
                    {task === "compress" && item.result?.alreadyUnderTarget ? " · already under target, unchanged" : ""}
                    {task === "resize" && item.result ? ` · from ${item.result.originalWidth} × ${item.result.originalHeight}` : ""}
                  </p>
                </div>
                <button type="button" onClick={() => downloadItem(item)} className="min-h-10 shrink-0 rounded border border-[#c9cbc5] px-3 text-xs font-semibold text-[#343832] hover:bg-[#f6f6f3] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8]">Download</button>
              </li>
            ))}
          </ul>
          {jobProgress.total > FREE_BATCH_MAX_FILES && entitlement.state !== "active" && <p className="mt-3 text-xs text-[#626760]">Each free batch is limited to {FREE_BATCH_MAX_FILES} eligible images. There is no daily quota.</p>}
        </section>
      )}

      <p className="mx-auto mt-4 max-w-6xl px-1 text-xs leading-5 text-[#626760]">
        {items.filter((item) => item.format).length} images checked. Supported input: {formatList}. Output quality is the same for every free batch; no account or watermark is added.
      </p>
    </section>
  );
}
