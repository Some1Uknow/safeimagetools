"use client";

import PremiumDialog from "../PremiumDialog";
import { usePremiumCheckout } from "@/lib/use-premium-checkout";
import type { PaywallSource } from "@/lib/premium-analytics";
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
import { drawBatchWatermark } from "@/lib/batch/watermark";
import { preflightBatchFile } from "@/lib/batch/preflight";
import { runSequentialBatch } from "@/lib/batch/queue";
import type { BatchQueueUpdate } from "@/lib/batch/queue";
import type { BatchEntitlement, BatchImageFormat, BatchItem, BatchSettings, BatchTask } from "@/lib/batch/types";
import { getBatchCreditPlan } from "@/lib/batch/credit-tariff";
import { createBatchFingerprint } from "@/lib/batch/fingerprint";
import { finishBatchCreditOperation, reserveBatchCredits, settleBatchCreditItem } from "@/lib/batch/credits-client";
import { captureAnalyticsEvent, type AnalyticsProperties } from "@/lib/analytics";
import { editorText } from "@/lib/i18n/french-editor";

interface BatchProcessorProps {
  task: BatchTask;
  uploadHeading?: string;
  locale?: string;
}

type ZipStatus = "idle" | "creating" | "ready" | "error";

interface BatchAnalyticsContext {
  taskAttemptId: string;
  flowId: string;
  attemptNumber: number;
  uploadMethod: "file_picker" | "drag_drop";
  inputFormat?: string;
  inputSizeBucket: string;
  inputPixelBucket?: string;
  uploadStartedAt: number;
  exportId?: string;
  exportStartedAt?: number;
  downloadClickIndex: number;
}

interface ZipAnalyticsContext {
  flowId: string;
  exportId: string;
  downloadClickIndex: number;
}

function newId() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const bytes = new Uint8Array(16);
  if (typeof crypto !== "undefined") crypto.getRandomValues(bytes);
  else for (let index = 0; index < bytes.length; index += 1) bytes[index] = Math.floor(Math.random() * 256);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = [...bytes].map((value) => value.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function getDefaultSettings(task: BatchTask): BatchSettings {
  if (task === "crop") return { task, x: 10, y: 10, width: 80, height: 80 };
  if (task === "watermark") return { task, text: "Your name or brand", color: "#ffffff", opacity: 0.55, scale: 16, position: "bottom-right", tiled: false, logoSelected: false };
  if (task === "resize") {
    return { task, method: "fit", maxWidth: 1080, maxHeight: 1080, percentage: 50, format: "original" };
  }
  if (task === "compress") return { task, targetKb: 100, format: "auto" };
  return { task, format: "webp", quality: 90, background: "#ffffff" };
}

function batchSize(bytes: number, french: boolean) {
  if (bytes < 1024) return french ? `${bytes} o` : `${bytes} B`;
  const megabytes = bytes >= 1024 * 1024;
  const amount = bytes / (megabytes ? 1024 * 1024 : 1024);
  const value = amount.toFixed(amount < 10 ? 1 : 0);
  if (french) return `${value.replace(".", ",")} ${megabytes ? "Mo" : "Ko"}`;
  return `${value} ${megabytes ? "MB" : "KB"}`;
}

function getInputSizeBucket(bytes: number) {
  if (bytes < 1024 * 1024) return "under_1mb";
  if (bytes < 5 * 1024 * 1024) return "1_to_5mb";
  if (bytes < 20 * 1024 * 1024) return "5_to_20mb";
  return "20mb_plus";
}

function getInputPixelBucket(width: number, height: number) {
  const megapixels = (width * height) / 1_000_000;
  if (megapixels < 1) return "under_1mp";
  if (megapixels < 5) return "1_to_5mp";
  if (megapixels < 12) return "5_to_12mp";
  return "12mp_plus";
}

function getPreflightReasonCode(error: unknown) {
  const message = error instanceof Error ? error.message.toLowerCase() : "";
  if (message.includes("animated")) return "animated_image";
  if (message.includes("heic") || message.includes("static jpg")) return "unsupported_format";
  if (message.includes("dimension")) return "dimensions_unreadable";
  if (message.includes("empty")) return "empty_file";
  if (message.includes("large") || message.includes("limit") || message.includes("resource")) return "input_limit_exceeded";
  return "preflight_failed";
}

function getBatchItemAnalyticsProperties(context: BatchAnalyticsContext): AnalyticsProperties {
  return {
    task_attempt_id: context.taskAttemptId,
    flow_id: context.flowId,
    attempt_number: context.attemptNumber,
    upload_method: context.uploadMethod,
    input_format: context.inputFormat,
    input_size_bucket: context.inputSizeBucket,
    input_pixel_bucket: context.inputPixelBucket,
    export_id: context.exportId,
  };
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

function containedPreviewRect(width: number, height: number, edge = 224) {
  const scale = Math.min(edge / width, edge / height);
  const renderedWidth = width * scale;
  const renderedHeight = height * scale;
  return {
    left: (edge - renderedWidth) / 2,
    top: (edge - renderedHeight) / 2,
    width: renderedWidth,
    height: renderedHeight,
  };
}

export function BatchProcessor({ task, uploadHeading, locale = "en" }: BatchProcessorProps) {
  const tx = (text: string) => editorText(locale, text);
  const french = locale === "fr";
  const formatBytes = (bytes: number) => batchSize(bytes, french);
  const routeSlug = task === "crop" ? "bulk-crop" : task === "watermark" ? "bulk-watermark" : `batch-${task}`;
  const analyticsToolContext = useMemo(() => ({
    tool_id: routeSlug,
    canonical_slug: `/${routeSlug}`,
    family: task === "crop" ? "crop" : task === "watermark" ? "watermark" : "batch",
    operation: task === "crop" || task === "watermark" ? task : `batch-${task}`,
    tool_category: task === "crop" ? "crop" : task === "watermark" ? "watermark" : "batch",
  }), [routeSlug, task]);
  const billing = useBillingState();
  const [premiumOpen, setPremiumOpen] = useState(false);
  const [premiumSource, setPremiumSource] = useState<PaywallSource>("batch_limit");
  const checkout = usePremiumCheckout({ source: premiumSource, toolId: routeSlug }, Boolean(billing.session.data?.user));
  const openPremium = (source: PaywallSource) => { setPremiumSource(source); setPremiumOpen(true); };
  useEffect(() => { if (billing.data?.premiumActive) setPremiumOpen(false); }, [billing.data?.premiumActive]);
  const [items, setItems] = useState<BatchItem[]>([]);
  const [outputPreviewUrls, setOutputPreviewUrls] = useState<Map<string, string>>(() => new Map());
  const [settings, setSettings] = useState<BatchSettings>(() => getDefaultSettings(task));
  const [watermarkLogo, setWatermarkLogo] = useState<File | null>(null);
  const [jobStatus, setJobStatus] = useState<"empty" | "preflighting" | "configuring" | "processing" | "completed" | "stopped">("empty");
  const [zipStatus, setZipStatus] = useState<ZipStatus>("idle");
  const [zipError, setZipError] = useState<string | null>(null);
  const [zipProgress, setZipProgress] = useState({ completed: 0, total: 0 });
  const [zipBlob, setZipBlob] = useState<Blob | null>(null);
  const [showReplaceNotice, setShowReplaceNotice] = useState(false);
  const [fileLimitNotice, setFileLimitNotice] = useState<string | null>(null);
  const [zipAddNotice, setZipAddNotice] = useState(false);
  const [showCreditConfirm, setShowCreditConfirm] = useState(false);
  const [batchActionError, setBatchActionError] = useState<string | null>(null);
  const [stopRequested, setStopRequested] = useState(false);
  const [jobProgress, setJobProgress] = useState({ completed: 0, total: 0 });
  const balance = typeof billing.data?.aiCreditsRemaining === "number" && Number.isFinite(billing.data.aiCreditsRemaining)
    ? billing.data.aiCreditsRemaining
    : null;
  const entitlement: BatchEntitlement = billing.loading
    ? {state:"checking"}
    : billing.data?.premiumActive
      ? {state:"active",product:"premium-subscription"}
      : billing.error
        ? {state:"unavailable"}
        : balance !== null && balance > 0
          ? {state:"wallet",product:"credit-balance"}
          : {state:"free"};
  const fileInputRef = useRef<HTMLInputElement>(null);
  const itemsRef = useRef(items);
  const stopRef = useRef(false);
  const runLockRef = useRef(false);
  const batchControllerRef = useRef<AbortController | null>(null);
  const snapshotRef = useRef<BatchSettings | null>(null);
  const snapshotWatermarkLogoRef = useRef<File | null>(null);
  const zipAbortRef = useRef<AbortController | null>(null);
  const zipJobIdRef = useRef(0);
  const cropPreviewRef = useRef<HTMLDivElement>(null);
  const cropGestureRef = useRef<{ pointerId: number; mode: "draw" | "move" | "resize"; startX: number; startY: number; x: number; y: number; width: number; height: number } | null>(null);
  const ownedObjectUrlsRef = useRef(new Set<string>());
  const ownedThumbnailUrlsRef = useRef(new Set<string>());
  const batchAnalyticsByItemRef = useRef(new Map<string, BatchAnalyticsContext>());
  const batchFlowIdRef = useRef<string | null>(null);
  const batchStartedAtRef = useRef<number | null>(null);
  const zipAnalyticsRef = useRef<ZipAnalyticsContext | null>(null);
  const mountedRef = useRef(true);
  itemsRef.current = items;

  const fileLimit = getBatchFileLimit(entitlement);
  const isCreditLocked = useCallback((item: Pick<BatchItem, "format">) => isBatchItemPremiumLocked(item, entitlement), [entitlement.state]);
  const hasLockedHeic = items.some(item => item.format === "heic" && isCreditLocked(item));
  const title = task === "resize" ? "Resize" : task === "compress" ? "Compress" : task === "convert" ? "Convert" : task === "crop" ? "Crop" : "Watermark";
  const formatList = task === "convert" ? "HEIC (1 credit each), JPG, PNG and WebP" : "JPG, PNG and WebP";

  useEffect(() => {
    captureAnalyticsEvent("tool_viewed", analyticsToolContext);
  }, [analyticsToolContext]);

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
      batchControllerRef.current?.abort();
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
  const watermarkPreviewRef = useRef<HTMLCanvasElement>(null);
  const [watermarkPreviewError, setWatermarkPreviewError] = useState<string | null>(null);
  const representativeItem = items.find((item) => item.status === "ready" && item.selected) ?? readyItems[0] ?? null;
  const eligibleItems = useMemo(
    () => readyItems.filter((item) => !isBatchItemNoChange(item, settings) && !isCreditLocked(item)),
    [readyItems, settings, isCreditLocked],
  );
  const selectableItems = useMemo(
    () => items.filter((item) => (item.status === "ready" || item.status === "cancelled") && !isBatchItemNoChange(item, settings) && !isCreditLocked(item)),
    [items, settings, isCreditLocked],
  );
  const selectedItems = useMemo(() => eligibleItems.filter((item) => item.selected), [eligibleItems]);
  const selectedCount = selectedItems.length;
  const creditPlan = useMemo(() => getBatchCreditPlan(selectedItems), [selectedItems]);
  const maxCreditCost = creditPlan.maxCredits;
  const selectionError = selectedCount > fileLimit
    ? tx(`This Batch job can include up to ${fileLimit} eligible images. Choose fewer images to continue.`)
    : null;
  const completedItems = useMemo(
    () => items.filter((item) => item.status === "done" && item.result),
    [items],
  );
  useEffect(() => {
    const urls = new Map<string, string>();
    for (const item of completedItems) {
      if (item.result) urls.set(item.id, URL.createObjectURL(item.result.blob));
    }
    setOutputPreviewUrls(urls);
    return () => { for (const url of urls.values()) URL.revokeObjectURL(url); };
  }, [completedItems]);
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
  const isBusy = jobStatus === "preflighting" || jobStatus === "processing" || zipStatus === "creating" || showCreditConfirm;

  useEffect(() => {
    if (task !== "watermark" || settings.task !== "watermark" || !representativeItem || !watermarkPreviewRef.current) return;
    let cancelled = false;
    let source: ImageBitmap | null = null;
    let logo: ImageBitmap | null = null;
    setWatermarkPreviewError(null);
    const render = async () => {
      try {
        source = await createImageBitmap(representativeItem.file, { imageOrientation: "from-image" });
        if (cancelled) return;
        const scale = Math.min(640 / source.width, 640 / source.height, 1);
        const width = Math.max(1, Math.round(source.width * scale));
        const height = Math.max(1, Math.round(source.height * scale));
        const canvas = watermarkPreviewRef.current;
        if (!canvas) return;
        canvas.width = width;
        canvas.height = height;
        const context = canvas.getContext("2d");
        if (!context) throw new Error("The browser could not prepare the watermark preview.");
        context.drawImage(source, 0, 0, width, height);
        if (watermarkLogo) {
          logo = await createImageBitmap(watermarkLogo, { imageOrientation: "from-image" });
          if (cancelled) return;
        }
        drawBatchWatermark(context, width, height, settings, logo);
      } catch {
        if (!cancelled) setWatermarkPreviewError(tx("Preview unavailable for this file. The selected watermark settings will still be used during processing."));
      } finally {
        source?.close();
        logo?.close();
      }
    };
    void render();
    return () => {
      cancelled = true;
      source?.close();
      logo?.close();
    };
  }, [representativeItem, settings, task, watermarkLogo]);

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

  const addFiles = useCallback(async (fileList: FileList | File[], uploadMethod: "file_picker" | "drag_drop") => {
    const files = Array.from(fileList);
    if (files.length === 0) return;
    const selectionFlowId = newId();
    if (zipStatus === "creating" || zipAbortRef.current) {
      setZipAddNotice(true);
      captureAnalyticsEvent("validation_failed", { ...analyticsToolContext, flow_id: selectionFlowId, batch_task: task, stage: "file_selection", result: "failure", reason_code: "zip_creation_active" });
      return;
    }
    if (jobStatus === "preflighting" || jobStatus === "processing" || showCreditConfirm) return;
    const existing = itemsRef.current;
    const fileLimitError = getBatchRetainedFileLimitError(existing.length, files.length);
    if (fileLimitError) {
      setFileLimitNotice(fileLimitError);
      captureAnalyticsEvent("validation_failed", { ...analyticsToolContext, flow_id: selectionFlowId, batch_task: task, stage: "file_selection", result: "failure", reason_code: "retained_file_limit", batch_file_count: files.length });
      return;
    }
    setFileLimitNotice(null);
    setZipAddNotice(false);
    setShowReplaceNotice(false);
    invalidateZip();
    const additions: BatchItem[] = files.map((file) => ({
      id: newId(), file, name: file.name || "image", status: "checking", selected: false,
    }));
    for (const item of additions) {
      const context: BatchAnalyticsContext = {
        taskAttemptId: item.id,
        flowId: selectionFlowId,
        attemptNumber: 1,
        uploadMethod,
        inputFormat: item.file.type || "unknown",
        inputSizeBucket: getInputSizeBucket(item.file.size),
        uploadStartedAt: performance.now(),
        downloadClickIndex: 0,
      };
      batchAnalyticsByItemRef.current.set(item.id, context);
      captureAnalyticsEvent("upload_started", {
        ...analyticsToolContext,
        ...getBatchItemAnalyticsProperties(context),
        batch_task: task,
      });
    }
    let selectedSlots = existing.filter((item) => item.status === "ready" && item.selected && !isCreditLocked(item)).length;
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
        const analyticsContext = batchAnalyticsByItemRef.current.get(item.id);
        if (analyticsContext) {
          analyticsContext.inputFormat = result.format;
          analyticsContext.inputPixelBucket = getInputPixelBucket(result.width, result.height);
          captureAnalyticsEvent("file_uploaded", {
            ...analyticsToolContext,
            ...getBatchItemAnalyticsProperties(analyticsContext),
            batch_task: task,
            input_format: result.format,
            result: "success",
            upload_duration_ms: Math.round(performance.now() - analyticsContext.uploadStartedAt),
          });
          captureAnalyticsEvent("image_loaded", {
            ...analyticsToolContext,
            ...getBatchItemAnalyticsProperties(analyticsContext),
            batch_task: task,
            input_format: result.format,
            upload_duration_ms: Math.round(performance.now() - analyticsContext.uploadStartedAt),
          });
        }
        const selected = !isCreditLocked(readyItem) && selectedSlots < fileLimit;
        if (selected) selectedSlots += 1;
        setItems((current) => current.map((existingItem) => existingItem.id === item.id
          ? { ...readyItem, selected }
          : existingItem));
      } catch (error) {
        if (!mountedRef.current) return;
        const analyticsContext = batchAnalyticsByItemRef.current.get(item.id);
        if (analyticsContext) {
          const reasonCode = getPreflightReasonCode(error);
          captureAnalyticsEvent("upload_failed", {
            ...analyticsToolContext,
            ...getBatchItemAnalyticsProperties(analyticsContext),
            batch_task: task,
            stage: "image_decode",
            result: "failure",
            failure_category: reasonCode === "unsupported_format" ? "unsupported_format" : reasonCode === "dimensions_unreadable" ? "invalid_dimensions" : "invalid_image",
            reason_code: reasonCode,
            upload_duration_ms: Math.round(performance.now() - analyticsContext.uploadStartedAt),
          });
        }
        setItems((current) => current.map((existingItem) => existingItem.id === item.id
          ? {
            ...existingItem,
            status: "invalid",
            selected: false,
            error: error instanceof Error ? error.message : tx("This file could not be checked."),
          }
          : existingItem));
      }
    }
    if (mountedRef.current) setJobStatus("configuring");
  }, [analyticsToolContext, fileLimit, invalidateZip, isCreditLocked, jobStatus, settings, showCreditConfirm, task, zipStatus]);

  const updateSettings = useCallback((update: (current: BatchSettings) => BatchSettings) => {
    const next = update(settings);
    if (next === settings) return;
    const currentValues = settings as unknown as Record<string, string | number>;
    const nextValues = next as unknown as Record<string, string | number>;
    for (const key of Object.keys(currentValues)) {
      if (currentValues[key] === nextValues[key]) continue;
      if (key === "format") {
        const value = String(nextValues[key]);
        captureAnalyticsEvent("format_selected", {
          ...analyticsToolContext,
          batch_task: task,
          format_scope: task === "compress" ? "compression" : task === "resize" ? "resize" : "export",
          control_key: `batch_${task}_format`,
          control_value: String(value),
          ...(value === "png" || value === "jpeg" || value === "webp" ? { output_format: value } : {}),
        });
      } else {
        captureAnalyticsEvent("control_changed", {
          ...analyticsToolContext,
          batch_task: task,
          control_key: `batch_${task}_${String(key)}`,
          control_value: key === "background" ? "custom" : nextValues[key],
        });
      }
    }
    setSettings(next);
  }, [analyticsToolContext, settings, task]);

  const updateCropRectangle = useCallback((x: number, y: number, width: number, height: number) => {
    updateSettings((current) => {
      if (current.task !== "crop") return current;
      const safeWidth = Math.max(5, Math.min(100, width));
      const safeHeight = Math.max(5, Math.min(100, height));
      return { ...current, x: Math.max(0, Math.min(100 - safeWidth, x)), y: Math.max(0, Math.min(100 - safeHeight, y)), width: safeWidth, height: safeHeight };
    });
  }, [updateSettings]);

  const cropPreviewPoint = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    const frame = cropPreviewRef.current;
    if (!frame || !representativeItem?.width || !representativeItem.height) return null;
    const bounds = frame.getBoundingClientRect();
    const box = containedPreviewRect(representativeItem.width, representativeItem.height, frame.clientWidth);
    const x = (event.clientX - bounds.left - box.left) / box.width * 100;
    const y = (event.clientY - bounds.top - box.top) / box.height * 100;
    if (x < 0 || x > 100 || y < 0 || y > 100) return null;
    return { x, y };
  }, [representativeItem]);

  const beginCropGesture = (event: React.PointerEvent<HTMLDivElement>, mode: "draw" | "move" | "resize") => {
    if (settings.task !== "crop" || jobStatus === "processing" || !event.isPrimary || event.button !== 0) return;
    const point = cropPreviewPoint(event);
    if (!point) return;
    event.preventDefault();
    cropGestureRef.current = { pointerId: event.pointerId, mode, startX: point.x, startY: point.y, x: settings.x, y: settings.y, width: settings.width, height: settings.height };
    event.currentTarget.setPointerCapture(event.pointerId);
    if (mode === "draw") updateCropRectangle(point.x, point.y, 5, 5);
  };

  const moveCropGesture = (event: React.PointerEvent<HTMLDivElement>) => {
    const gesture = cropGestureRef.current;
    if (!gesture || gesture.pointerId !== event.pointerId) return;
    const point = cropPreviewPoint(event);
    if (!point) return;
    const dx = point.x - gesture.startX, dy = point.y - gesture.startY;
    if (gesture.mode === "draw") {
      updateCropRectangle(Math.min(gesture.startX, point.x), Math.min(gesture.startY, point.y), Math.abs(dx), Math.abs(dy));
    } else if (gesture.mode === "move") {
      updateCropRectangle(gesture.x + dx, gesture.y + dy, gesture.width, gesture.height);
    } else {
      updateCropRectangle(gesture.x, gesture.y, gesture.width + dx, gesture.height + dy);
    }
  };

  const endCropGesture = (event: React.PointerEvent<HTMLDivElement>) => {
    const gesture = cropGestureRef.current;
    if (!gesture || gesture.pointerId !== event.pointerId) return;
    const point = cropPreviewPoint(event);
    if (point && gesture.mode === "draw") {
      updateCropRectangle(Math.min(gesture.startX, point.x), Math.min(gesture.startY, point.y), Math.abs(point.x - gesture.startX), Math.abs(point.y - gesture.startY));
    }
    cropGestureRef.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
  };

  const chooseWatermarkLogo = useCallback(async (file?: File) => {
    if (!file) {
      setWatermarkLogo(null);
      updateSettings((current) => current.task === "watermark" ? { ...current, logoSelected: false } : current);
      return;
    }
    try {
      const checked = await preflightBatchFile(file, { allowHeic: false });
      if (checked.thumbnailUrl) URL.revokeObjectURL(checked.thumbnailUrl);
      setWatermarkLogo(file);
      updateSettings((current) => current.task === "watermark" ? { ...current, logoSelected: true } : current);
      setBatchActionError(null);
    } catch (error) {
      setBatchActionError(error instanceof Error ? tx(`Watermark logo: ${error.message}`) : tx("Choose a valid JPG, PNG, or WebP watermark logo."));
    }
  }, [updateSettings]);

  const toggleSelected = useCallback((id: string, selected: boolean) => {
    const current = itemsRef.current;
    const item = current.find((candidate) => candidate.id === id);
    if (!item || (item.status !== "ready" && item.status !== "cancelled")) return;
    if (selected && isCreditLocked(item)) return;
    if (selected) {
      const eligibleSelected = current.filter((candidate) =>
        candidate.status === "ready" && candidate.selected && !isBatchItemNoChange(candidate, settings) && !isCreditLocked(candidate),
      ).length;
      if (!isBatchItemNoChange(item, settings) && !isCreditLocked(item) && eligibleSelected >= fileLimit) return;
    }
    setItems((previous) => previous.map((candidate) => candidate.id === id
      ? { ...candidate, status: selected && candidate.status === "cancelled" ? "ready" : candidate.status, selected }
      : candidate));
  }, [fileLimit, settings, isCreditLocked]);

  const selectFreeImages = useCallback(() => {
    let selected = 0;
    setItems((current) => current.map((item) => {
      if ((item.status !== "ready" && item.status !== "cancelled") || item.format === "heic" || isBatchItemNoChange(item, settings) || isCreditLocked(item)) {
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
  }, [settings, isCreditLocked]);

  const selectAllEligible = useCallback(() => {
    if (entitlement.state !== "active" && entitlement.state !== "wallet") return;
    let selected = 0;
    setItems((current) => current.map((item) => {
      if ((item.status !== "ready" && item.status !== "cancelled") || isBatchItemNoChange(item, settings) || isCreditLocked(item)) {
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
  }, [entitlement.state, settings, isCreditLocked]);

  const removeItem = useCallback((id: string) => {
    const item = itemsRef.current.find((candidate) => candidate.id === id);
    if (!item || !["ready", "invalid", "cancelled"].includes(item.status)) return;
    revokeItemThumbnail(item);
    const nextItems = itemsRef.current.filter((candidate) => candidate.id !== id);
    batchAnalyticsByItemRef.current.delete(id);
    itemsRef.current = nextItems;
    setItems(nextItems);
    setFileLimitNotice(null);
  }, [revokeItemThumbnail, task]);

  const applyQueueUpdate = useCallback((id: string, update: BatchQueueUpdate<NonNullable<BatchItem["result"]>>) => {
    if (!mountedRef.current) return;
    const analyticsContext = batchAnalyticsByItemRef.current.get(id);
    if (update.status === "done" || update.status === "failed" || update.status === "cancelled") {
      setJobProgress((current) => ({ ...current, completed: Math.min(current.total, current.completed + 1) }));
    }
    if (analyticsContext && update.status === "done") {
      captureAnalyticsEvent("export_completed", {
        ...analyticsToolContext,
        ...getBatchItemAnalyticsProperties(analyticsContext),
        batch_task: task,
        output_format: update.result.format,
        output_bytes: update.result.outputBytes,
        output_width: update.result.width,
        output_height: update.result.height,
        duration_ms: Math.round(performance.now() - (analyticsContext.exportStartedAt ?? performance.now())),
        result: "success",
      });
      captureAnalyticsEvent("result_viewed", {
        ...analyticsToolContext,
        ...getBatchItemAnalyticsProperties(analyticsContext),
        batch_task: task,
        output_format: update.result.format,
        result: "success",
      });
      analyticsContext.exportStartedAt = undefined;
    } else if (analyticsContext && update.status === "failed") {
      captureAnalyticsEvent("export_failed", {
        ...analyticsToolContext,
        ...getBatchItemAnalyticsProperties(analyticsContext),
        batch_task: task,
        result: "failure",
        failure_category: "unknown",
        reason_code: "batch_processing_failed",
        duration_ms: Math.round(performance.now() - (analyticsContext.exportStartedAt ?? performance.now())),
      });
      analyticsContext.exportStartedAt = undefined;
    }
    setItems((current) => current.map((item) => {
      if (item.id !== id) return item;
      if (update.status === "done") return { ...item, status: "done", result: update.result, error: undefined };
      if (update.status === "failed") return { ...item, status: "failed", result: undefined, error: update.error };
      if (update.status === "cancelled") return { ...item, status: "cancelled", selected: false, result: undefined, error: update.error };
      if (update.status === "queued") return { ...item, status: "queued", result: undefined, error: undefined };
      return { ...item, status: "processing", error: undefined };
    }));
  }, [analyticsToolContext, task]);

  const runQueue = useCallback(async (queueItems: BatchItem[], snapshot: BatchSettings, retry: boolean) => {
    if (queueItems.length === 0 || !mountedRef.current || runLockRef.current) return;
    runLockRef.current = true;
    const controller = new AbortController();
    batchControllerRef.current = controller;
    stopRef.current = false;
    setStopRequested(false);
    setBatchActionError(null);
    setJobStatus("processing");
    setJobProgress({ completed: 0, total: queueItems.length });
    invalidateZip();
    const flowId = newId();
    const batchStartedAt = performance.now();
    batchFlowIdRef.current = flowId;
    batchStartedAtRef.current = batchStartedAt;
    for (const item of queueItems) {
      const previous = batchAnalyticsByItemRef.current.get(item.id);
      const context: BatchAnalyticsContext = {
        taskAttemptId: item.id,
        flowId,
        attemptNumber: previous ? previous.attemptNumber + (previous.exportId ? 1 : 0) : retry ? 2 : 1,
        uploadMethod: previous?.uploadMethod ?? "file_picker",
        inputFormat: previous?.inputFormat ?? item.format ?? item.file.type ?? "unknown",
        inputSizeBucket: previous?.inputSizeBucket ?? getInputSizeBucket(item.file.size),
        inputPixelBucket: previous?.inputPixelBucket ?? (item.width && item.height ? getInputPixelBucket(item.width, item.height) : undefined),
        uploadStartedAt: previous?.uploadStartedAt ?? batchStartedAt,
        exportId: newId(),
        exportStartedAt: undefined,
        downloadClickIndex: previous?.downloadClickIndex ?? 0,
      };
      batchAnalyticsByItemRef.current.set(item.id, context);
    }
    captureAnalyticsEvent("batch_started", {
      ...analyticsToolContext,
      flow_id: flowId,
      batch_task: task,
      batch_file_count: queueItems.length,
      batch_paid_item_count: queueItems.filter((item) => item.billable).length,
    });
    const alreadyDone = retry ? itemsRef.current.filter((item) => item.status === "done" && item.result) : [];
    const billableItemIds = queueItems.filter((item) => item.billable).map((item) => item.id);
    let operationId: string | null = null;
    let reservationCreated = false;
    let batchFailureReason: string | null = null;
    let summary = { completed: 0, failed: 0, cancelled: queueItems.length, stopped: true, outputBytes: countOutputBytes(alreadyDone) };
    try {
      if (billableItemIds.length > 0) {
        operationId = newId();
        const fingerprint = await createBatchFingerprint(queueItems, snapshot);
        const reservation = await reserveBatchCredits(operationId, task, fingerprint, billableItemIds);
        if (reservation.state !== "reserved" || reservation.reservedCredits !== billableItemIds.length) {
          throw new Error(tx("This batch reservation expired. Check your balance and start again."));
        }
        reservationCreated = true;
        const reservedOperationId = operationId;
        setItems((current) => current.map((item) => billableItemIds.includes(item.id)
          ? { ...item, creditOperationId: reservedOperationId }
          : item));
        queueItems = queueItems.map((item) => billableItemIds.includes(item.id)
          ? { ...item, creditOperationId: reservedOperationId }
          : item);
      }
      summary = await runSequentialBatch({
        items: queueItems,
        settings: snapshot,
        processItem: async (item, savedSettings, signal) => {
          const analyticsContext = batchAnalyticsByItemRef.current.get(item.id);
          if (analyticsContext) {
            analyticsContext.exportStartedAt = performance.now();
            captureAnalyticsEvent("export_started", {
              ...analyticsToolContext,
              ...getBatchItemAnalyticsProperties(analyticsContext),
              batch_task: task,
              format_scope: savedSettings.task === "compress" ? "compression" : savedSettings.task === "resize" ? "resize" : "export",
            });
          }
          return processBatchItem(item, savedSettings, entitlement, snapshotWatermarkLogoRef.current, signal);
        },
        confirmPaidResult: async (item) => {
          if (!item.billable || !operationId) return;
          const receipt = await settleBatchCreditItem(operationId, item.id, true);
          if (receipt.state !== "consumed") throw new Error(tx("Credit use could not be confirmed for this image. Retry it after checking your balance."));
        },
        updateItem: applyQueueUpdate,
        shouldStop: () => stopRef.current,
        signal: controller.signal,
        initialOutputBytes: countOutputBytes(alreadyDone),
        existingFilenames: alreadyDone.flatMap((item) => item.result ? [item.result.filename] : []),
      });
    } catch (error) {
      batchFailureReason = reservationCreated ? "batch_runtime_failed" : "credit_reservation_failed";
      setBatchActionError(error instanceof Error ? error.message : tx("Credits could not be reserved for this batch. Try again."));
      if (!reservationCreated) {
        const queuedIds = new Set(queueItems.map((item) => item.id));
        setItems((current) => current.map((item) => queuedIds.has(item.id) && item.status === "queued"
          ? { ...item, status: "ready", billable: false, creditOperationId: undefined }
          : item));
      }
    } finally {
      if (operationId && reservationCreated) {
        try {
          await finishBatchCreditOperation(operationId);
        } catch {
          setBatchActionError(tx("We could not confirm that unused credits were released. Check your balance before starting another paid batch."));
        }
        void billing.refresh();
      }
      runLockRef.current = false;
      if (batchControllerRef.current === controller) batchControllerRef.current = null;
    }
    if (!mountedRef.current) return;
    const commonBatchProperties = {
      ...analyticsToolContext,
      flow_id: flowId,
      batch_task: task,
      batch_file_count: queueItems.length,
      batch_completed_count: summary.completed,
      batch_failed_count: summary.failed,
      batch_cancelled_count: summary.cancelled,
      batch_output_bytes: summary.outputBytes,
      batch_stopped: summary.stopped,
      duration_ms: Math.round(performance.now() - batchStartedAt),
    };
    if (batchFailureReason) {
      captureAnalyticsEvent("batch_failed", { ...commonBatchProperties, result: "failure", failure_category: "unknown", reason_code: batchFailureReason });
    } else {
      captureAnalyticsEvent("batch_completed", commonBatchProperties);
    }
    setJobStatus(summary.stopped ? "stopped" : "completed");
    setStopRequested(false);
  }, [analyticsToolContext, applyQueueUpdate, billing.refresh, invalidateZip, entitlement, task]);

  const startNewBatch = useCallback(() => {
    const selected = itemsRef.current.filter((item) =>
      item.status === "ready" && item.selected && !isBatchItemNoChange(item, settings) && !isCreditLocked(item),
    );
    if (selected.length === 0 || selected.length > fileLimit) return;
    const selectedCreditPlan = getBatchCreditPlan(selected);
    const billableIds = new Set(selectedCreditPlan.billableItemIds);
    const snapshot = Object.freeze({ ...settings }) as BatchSettings;
    snapshotRef.current = snapshot;
    snapshotWatermarkLogoRef.current = watermarkLogo;
    const queueItems = selected.map((item) => ({ ...item, billable: billableIds.has(item.id), creditOperationId: undefined }));
    setItems((current) => current.map((item) => {
      if (item.status === "invalid") return item;
      const reset = ["done", "failed", "cancelled"].includes(item.status);
      const selectedItem = queueItems.find((candidate) => candidate.id === item.id);
      return {
        ...item,
        status: selectedItem ? "queued" : reset ? "ready" : item.status,
        selected: reset ? false : item.selected,
        billable: selectedItem?.billable ?? false,
        creditOperationId: selectedItem ? undefined : item.creditOperationId,
        result: undefined,
        error: reset ? undefined : item.error,
      };
    }));
    setShowReplaceNotice(false);
    setShowCreditConfirm(false);
    void runQueue(queueItems, snapshot, false);
  }, [fileLimit, runQueue, settings, watermarkLogo, isCreditLocked]);

  const requestCreditConfirmation = useCallback(() => {
    if (maxCreditCost === 0) { startNewBatch(); return; }
    if (billing.session.isPending || billing.loading) {
      setBatchActionError(tx("Checking your credit balance. Try again in a moment."));
      return;
    }
    if (!billing.session.data?.user) {
      openPremium("batch_limit");
      return;
    }
    if (billing.error || balance === null) {
      setBatchActionError(tx("We can’t verify your credit balance right now. Try again before starting this batch."));
      return;
    }
    if (balance < maxCreditCost) {
      setBatchActionError(tx(`This batch can use up to ${maxCreditCost} credits. Your balance is ${balance}. Get credits or choose fewer images.`));
      openPremium("batch_limit");
      return;
    }
    setBatchActionError(null);
    setShowCreditConfirm(true);
  }, [balance, billing.error, billing.loading, billing.session.data?.user, billing.session.isPending, maxCreditCost, startNewBatch]);

  const requestStart = useCallback(() => {
    if (selectionError || selectedCount === 0) return;
    if (hasPreviousOutputs) setShowReplaceNotice(true);
    else requestCreditConfirmation();
  }, [hasPreviousOutputs, requestCreditConfirmation, selectedCount, selectionError]);

  const retryFailed = useCallback(async () => {
    const snapshot = snapshotRef.current;
    const failed = itemsRef.current.filter((item) => item.status === "failed" && !isCreditLocked(item));
    if (!snapshot || failed.length === 0) return;
    setBatchActionError(null);
    const retryItems: BatchItem[] = [];
    try {
      for (const item of failed) {
        let billable = item.billable === true;
        if (billable && item.creditOperationId) {
          const prior = await settleBatchCreditItem(item.creditOperationId, item.id, false);
          billable = prior.state !== "consumed";
        }
        retryItems.push({ ...item, billable, creditOperationId: undefined });
      }
    } catch (error) {
      setBatchActionError(error instanceof Error ? error.message : tx("The previous credit charge could not be checked. Try again."));
      return;
    }
    setItems((current) => current.map((item) => retryItems.some((retryItem) => retryItem.id === item.id)
      ? { ...item, status: "queued", error: undefined, billable: retryItems.find((retryItem) => retryItem.id === item.id)?.billable, creditOperationId: undefined }
      : item));
    void runQueue(retryItems, snapshot, true);
  }, [runQueue, isCreditLocked, task]);

  const stopAfterCurrent = useCallback(() => {
    stopRef.current = true;
    setStopRequested(true);
  }, []);

  const downloadItem = useCallback((item: BatchItem) => {
    const analyticsContext = batchAnalyticsByItemRef.current.get(item.id);
    let outputFormat: BatchImageFormat | undefined;
    if (item.status === "done" && item.result) {
      downloadBlob(item.result.blob, item.result.filename, ownedObjectUrlsRef.current);
      outputFormat = item.result.format;
    } else if (item.status === "ready" && isBatchItemNoChange(item, settings)) {
      downloadBlob(item.file, item.name, ownedObjectUrlsRef.current);
      outputFormat = item.format === "heic" ? undefined : item.format;
    } else {
      return;
    }
    if (analyticsContext) {
      analyticsContext.downloadClickIndex += 1;
      captureAnalyticsEvent("download_clicked", {
        ...analyticsToolContext,
        ...getBatchItemAnalyticsProperties(analyticsContext),
        batch_task: task,
        output_format: outputFormat,
        result: "success",
        download_click_index: analyticsContext.downloadClickIndex,
      });
    }
  }, [analyticsToolContext, settings, task]);

  const trackZipDownload = useCallback(() => {
    const zipAnalytics = zipAnalyticsRef.current;
    if (!zipAnalytics) return;
    zipAnalytics.downloadClickIndex += 1;
    captureAnalyticsEvent("download_clicked", {
      ...analyticsToolContext,
      flow_id: zipAnalytics.flowId,
      export_id: zipAnalytics.exportId,
      batch_task: task,
      batch_file_count: completedItems.length,
      output_format: "zip",
      result: "success",
      download_click_index: zipAnalytics.downloadClickIndex,
    });
  }, [analyticsToolContext, completedItems.length, task]);

  const createZip = useCallback(async () => {
    if (completedItems.length === 0 || zipStatus === "creating") return;
    if (zipBudgetError) {
      setZipStatus("error");
      setZipError(zipBudgetError);
      return;
    }
    const archiveJobId = zipJobIdRef.current + 1;
    zipJobIdRef.current = archiveJobId;
    const flowId = batchFlowIdRef.current ?? newId();
    const exportId = newId();
    const exportStartedAt = performance.now();
    zipAnalyticsRef.current = { flowId, exportId, downloadClickIndex: 0 };
    captureAnalyticsEvent("export_started", {
      ...analyticsToolContext,
      flow_id: flowId,
      export_id: exportId,
      batch_task: task,
      batch_file_count: completedItems.length,
      output_format: "zip",
    });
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
      captureAnalyticsEvent("export_completed", {
        ...analyticsToolContext,
        flow_id: flowId,
        export_id: exportId,
        batch_task: task,
        batch_file_count: completedItems.length,
        output_format: "zip",
        output_bytes: archive.size,
        duration_ms: Math.round(performance.now() - exportStartedAt),
        result: "success",
      });
      captureAnalyticsEvent("result_viewed", {
        ...analyticsToolContext,
        flow_id: flowId,
        export_id: exportId,
        batch_task: task,
        batch_file_count: completedItems.length,
        output_format: "zip",
        result: "success",
      });
      downloadBlob(archive, getBatchArchiveFilename(task), ownedObjectUrlsRef.current);
      trackZipDownload();
    } catch (error) {
      if (controller.signal.aborted || !mountedRef.current || zipJobIdRef.current !== archiveJobId) {
        if (controller.signal.aborted && mountedRef.current && zipJobIdRef.current === archiveJobId) setZipStatus("idle");
        return;
      }
      setZipStatus("error");
      setZipError(error instanceof Error ? error.message : tx("The ZIP file could not be created."));
      captureAnalyticsEvent("export_failed", {
        ...analyticsToolContext,
        flow_id: flowId,
        export_id: exportId,
        batch_task: task,
        batch_file_count: completedItems.length,
        output_format: "zip",
        duration_ms: Math.round(performance.now() - exportStartedAt),
        result: "failure",
        failure_category: "encoding_failure",
        reason_code: "batch_zip_creation_failed",
      });
    } finally {
      if (zipAbortRef.current === controller) zipAbortRef.current = null;
    }
  }, [analyticsToolContext, completedItems, task, trackZipDownload, zipBudgetError, zipStatus]);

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
    if (files.length) void addFiles(files, "file_picker");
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
  const batchCompleted = jobStatus === "completed" || jobStatus === "stopped";

  return (
    <section className="rounded-xl border border-[var(--sit-line)] bg-white p-3 sm:p-5 lg:p-7" aria-labelledby="batch-tool-heading">
      <h2 id="batch-tool-heading" data-upload-heading className="sr-only">{tx(uploadHeading ?? `Choose images to ${title.toLowerCase()}`)}</h2>
      <div className={`mx-auto grid gap-4 lg:gap-6 ${items.length && !batchCompleted ? "max-w-6xl lg:grid-cols-[minmax(0,1.3fr)_minmax(17rem,0.7fr)]" : "max-w-6xl grid-cols-1"}`}>
        <div className="min-w-0 space-y-4">
          <div
            className={`rounded-xl border-2 border-dashed bg-[#fafaf8] transition-colors ${items.length > 0 && task === "watermark" ? "p-3 text-left" : "p-5 text-center sm:p-7"} ${jobStatus === "processing" || jobStatus === "preflighting" ? "border-[#c8cbc4]" : "border-[#b8bcb4] hover:border-[#626760]"}`}
            onDragOver={(event) => { event.preventDefault(); }}
            onDrop={(event) => {
              event.preventDefault();
              if (event.dataTransfer.files.length) void addFiles(event.dataTransfer.files, "drag_drop");
            }}
          >
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept={task === "convert" ? "image/heic,image/heif,.heic,.heif,image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp" : "image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"}
              tabIndex={-1}
              className="sr-only"
              onChange={handleFilesChange}
              disabled={isBusy}
              aria-label={tx(`Choose images to ${title.toLowerCase()}`)}
            />
            {items.length > 0 && task === "watermark" ? (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-[var(--sit-ink)]">{tx(`${items.length} ${items.length === 1 ? "image" : "images"} added`)}</p>
                  <p className="mt-1 text-xs leading-5 text-[var(--sit-muted)]">{tx("JPG, PNG, or WebP · add more images here")}</p>
                </div>
                <button type="button" onClick={() => fileInputRef.current?.click()} disabled={isBusy} className="inline-flex min-h-11 items-center justify-center rounded-lg bg-[var(--sit-accent)] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[var(--sit-accent-hover)] disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8] focus-visible:ring-offset-2">{tx("Add images")}</button>
              </div>
            ) : (
              <>
                <p className="text-sm font-semibold text-[var(--sit-ink)]">{tx(uploadHeading ?? `Add images to ${title.toLowerCase()}`)}</p>
                <p className="mt-1 text-xs leading-5 text-[var(--sit-muted)]">{tx(formatList)} · {entitlement.state === "active" || entitlement.state === "wallet" ? tx("Up to 100 images per batch") : tx("First 5 ordinary images free")}</p>
                <p data-upload-limits className="mt-1 text-xs leading-5 text-[var(--sit-muted)]">{tx("Up to 100 images retained · 32 MB and 24 MP per image. The first 5 ordinary images are free; any additional paid items follow the existing credit confirmation.")}</p>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isBusy}
                  className="mt-4 inline-flex min-h-11 items-center justify-center rounded-lg bg-[var(--sit-accent)] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[var(--sit-accent-hover)] disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8] focus-visible:ring-offset-2"
                >
                  {items.length ? tx("Add images") : tx("Choose images")}
                </button>
              </>
            )}
            {jobStatus === "preflighting" && <p className="mt-3 text-xs text-[var(--sit-muted)]" role="status">{tx("Checking images one at a time…")}</p>}
            {zipAddNotice && <p className="mt-3 text-xs text-[#7a5b0b]" role="status">{tx("Wait for ZIP creation to finish before adding images. The current batch was kept unchanged.")}</p>}
          </div>

          {fileLimitNotice && <p className="rounded-lg border border-[#d5c69a] bg-[#fff9e7] p-3 text-sm text-[#554619]" role="status">{tx(fileLimitNotice)}</p>}

          {task === "watermark" && representativeItem && (
            <figure data-watermark-preview className="rounded-xl border border-[#d8dad4] bg-white p-3 sm:p-4">
              <h2 className="mb-3 text-sm font-semibold text-[var(--sit-ink)]">{tx("Live watermark preview")}</h2>
              <div className="flex min-h-64 w-full items-center justify-center overflow-hidden rounded-lg border border-[var(--sit-line)] bg-[var(--sit-paper)] p-3 sm:min-h-80 sm:p-5">
                <canvas ref={watermarkPreviewRef} aria-label={tx("Watermark preview on the first ready image")} className="max-h-[min(60vh,480px)] max-w-full object-contain" />
              </div>
              <figcaption className="mt-3 break-all text-xs leading-5 text-[var(--sit-muted)]">{tx(`Preview on ${representativeItem.name}. The position, size, opacity, and tiling match the images you create.`)}</figcaption>
              {watermarkPreviewError && <p className="mt-2 text-xs text-[#7a5b0b]" role="status">{watermarkPreviewError}</p>}
            </figure>
          )}

          {items.length > 0 && (
            <section className="overflow-hidden rounded-xl border border-[#d8dad4] bg-white" aria-label={tx("Selected images")}>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e5e6e1] px-3 py-3 sm:px-4">
                <div>
                  <h2 className="text-sm font-semibold text-[var(--sit-ink)]">{tx("Images")}</h2>
                  <p className="mt-0.5 text-xs text-[var(--sit-muted)]" aria-live="polite">
                    {tx(`${readyItems.length} ready · ${items.filter((item) => item.status === "invalid").length} invalid · ${selectedCount} selected`)}
                  </p>
                  {selectedCount >= fileLimit && selectableItems.some((item) => !item.selected) && (
                    <p className="mt-1 text-xs leading-5 text-[var(--sit-muted)]">
                      {tx(`${entitlement.state === "active" || entitlement.state === "wallet" ? `Paid batches include up to ${fileLimit} eligible images.` : `Free batches include up to ${fileLimit} ordinary images.`} Uncheck one selected image to choose a different file.`)}
                    </p>
                  )}
                </div>
                {selectableItems.length > FREE_BATCH_MAX_FILES && jobStatus !== "processing" && jobStatus !== "preflighting" && zipStatus !== "creating" && (
                  <button type="button" onClick={entitlement.state === "active" || entitlement.state === "wallet" ? selectAllEligible : selectFreeImages} className="min-h-9 rounded border border-[#c9cbc5] px-3 text-xs font-semibold text-[#343832] hover:bg-[var(--sit-paper)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8]">
                    {entitlement.state === "active" || entitlement.state === "wallet" ? tx("Select up to 100") : tx("Choose up to 5 free")}
                  </button>
                )}
              </div>
              <ul className="divide-y divide-[#ecece8]">
                {items.map((item) => {
                  const noChange = isBatchItemNoChange(item, settings);
                  const previewDimensions = getResizePreview(item, settings);
                  const canSelect = (item.status === "ready" || item.status === "cancelled") && !noChange && !isCreditLocked(item) && jobStatus !== "processing" && jobStatus !== "preflighting" && zipStatus !== "creating" && !showCreditConfirm;
                  const downloadable = item.status === "done" && Boolean(item.result) || noChange && item.status === "ready";
                  return (
                    <li key={item.id} data-batch-item={item.id} data-clarity-mask="true" className="flex min-w-0 gap-3 px-3 py-3 sm:px-4">
                      {item.thumbnailUrl ? (
                        <img src={item.thumbnailUrl} alt="" className="h-12 w-12 shrink-0 rounded-md border border-[#e1e2dd] bg-[var(--sit-surface)] object-contain sm:h-14 sm:w-14" />
                      ) : (
                        <div aria-hidden="true" className="flex h-12 w-12 shrink-0 items-center justify-center rounded-md border border-[#e1e2dd] bg-[var(--sit-surface)] text-[10px] font-bold text-[#777c74] sm:h-14 sm:w-14">IMG</div>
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
                              aria-label={tx(`Include ${item.name} in this batch`)}
                            />
                          )}
                          <p className="min-w-0 break-all text-sm font-medium text-[var(--sit-ink)]">{item.name}</p>
                        </div>
                        <p className="mt-1 text-xs leading-5 text-[var(--sit-muted)]">
                          {item.format ? `${fileFormatName(item.format)} · ${item.width} × ${item.height} · ${formatBytes(item.file.size)}` : formatBytes(item.file.size)}
                          {previewDimensions ? tx(` · output ${previewDimensions}`) : ""}
                        </p>
                        <p className={`mt-1 text-xs leading-5 ${item.status === "invalid" || item.status === "failed" ? "text-[#a33b33]" : "text-[var(--sit-muted)]"}`}>
                          {item.status === "checking" ? tx("Checking…") :
                            item.status === "invalid" ? (tx(item.error ?? "Unsupported image.")) :
                              item.status === "queued" ? tx("Queued") :
                                item.status === "processing" ? tx("Processing…") :
                                  item.status === "done" ? item.result?.alreadyUnderTarget ? tx("Already under target. Original file kept.") : tx(`Done · ${formatBytes(item.result?.outputBytes ?? 0)}`) :
                                    item.status === "failed" ? (item.error ?? tx("Could not process this image.")) :
                                      item.status === "cancelled" ? (item.error ?? tx("Not processed. You can start another batch.")) :
                                      isCreditLocked(item) ? tx("Credits required for bulk HEIC conversion") : noChange ? settings.task === "convert" ? tx(`Already ${fileFormatName(item.format)}. No conversion needed.`) : tx("These settings do not change this image.") : tx("Ready")}
                        </p>
                        {item.status === "done" && item.result?.resized && (
                          <p className="mt-1 text-xs text-[#7a5b0b]">{tx("Dimensions were reduced to reach the selected file-size target.")}</p>
                        )}
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-2">
                        {downloadable && (
                          <button type="button" onClick={() => downloadItem(item)} className="min-h-9 rounded border border-[#c9cbc5] px-2.5 text-xs font-semibold text-[#343832] hover:bg-[var(--sit-paper)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8]">
                            {noChange && item.status === "ready" ? tx("Download original") : tx("Download")}
                          </button>
                        )}
                        {["ready", "invalid", "cancelled"].includes(item.status) && jobStatus !== "processing" && zipStatus !== "creating" && (
                          <button type="button" onClick={() => removeItem(item.id)} className="min-h-8 px-2 text-xs text-[var(--sit-muted)] underline decoration-[#b8bcb4] underline-offset-2 hover:text-[var(--sit-ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8]" aria-label={french ? `Retirer ${item.name}` : `Remove ${item.name}`}>
                            {tx("Remove")}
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

        {items.length > 0 && !batchCompleted && <aside className="h-fit rounded-xl border border-[#d8dad4] bg-white p-4 sm:p-5" aria-labelledby="batch-settings-heading">
          <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 id="batch-settings-heading" className="text-base font-semibold text-[var(--sit-ink)]">{tx(`${title} settings`)}</h2>
              <p className="mt-1 text-xs leading-5 text-[var(--sit-muted)]">{tx(`Apply to all selected images. ${selectedCount} selected.`)}</p>
            </div>
          </div>

          {hasLockedHeic && <section aria-label={tx("Credits for bulk HEIC conversion")} className="mb-4 border border-[#d8dad4] bg-white p-4">
            <p className="text-sm font-semibold">{tx("Bulk HEIC conversion uses 1 credit per converted image.")}</p>
            <div className="mt-3 flex flex-wrap gap-3 text-sm"><button type="button" className="min-h-11 underline underline-offset-4" onClick={() => openPremium("batch_heic")}>{tx("Get credits")}</button><a className="underline underline-offset-4" href="/heic-to-jpg">{tx("Convert one HEIC photo free")}</a></div>
          </section>}
          <fieldset disabled={jobStatus === "processing" || jobStatus === "preflighting" || zipStatus === "creating"} className="disabled:opacity-70">
          {settings.task === "crop" && (
            <div className="mt-4 space-y-4">
              <p className="text-xs leading-5 text-[var(--sit-muted)]">{tx("Drag on the photo to mark the crop. Move the blue frame or resize its corner. This same relative crop is used for every selected image.")}</p>
              {representativeItem && settings.task === "crop" && (() => {
                const box = containedPreviewRect(representativeItem.width ?? 1, representativeItem.height ?? 1);
                return <figure className="mt-4">
                  <div ref={cropPreviewRef} className="relative h-56 w-56 max-w-full touch-none overflow-hidden bg-[var(--sit-paper)] ring-1 ring-inset ring-[var(--sit-line)]" aria-label={tx("Crop preview")} onPointerDown={(event) => {
                    const target = event.target as HTMLElement;
                    const resizeGrip = target.closest<HTMLElement>("[data-crop-resize]");
                    const resizeBounds = resizeGrip?.getBoundingClientRect();
                    const onVisibleResizeGrip = resizeBounds && event.clientX >= resizeBounds.right - 24 && event.clientY >= resizeBounds.bottom - 24;
                    beginCropGesture(event, onVisibleResizeGrip ? "resize" : target.closest("[data-crop-selection]") ? "move" : "draw");
                  }} onPointerMove={moveCropGesture} onPointerUp={endCropGesture} onPointerCancel={() => { cropGestureRef.current = null; }} onLostPointerCapture={() => { cropGestureRef.current = null; }}>
                    {representativeItem.thumbnailUrl && <img src={representativeItem.thumbnailUrl} alt={tx("Reference image crop preview")} className="absolute inset-0 h-full w-full object-contain" />}
                    <div data-crop-selection role="group" tabIndex={0} aria-label={tx("Crop area")} onKeyDown={(event) => {
                      if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)) return;
                      event.preventDefault(); const step = event.shiftKey ? 5 : 1;
                      updateCropRectangle(settings.x + (event.key === "ArrowRight" ? step : event.key === "ArrowLeft" ? -step : 0), settings.y + (event.key === "ArrowDown" ? step : event.key === "ArrowUp" ? -step : 0), settings.width, settings.height);
                    }} className="absolute cursor-move border-2 border-[#4264d8] bg-[#4264d8]/15 outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#4264d8]" style={{
                      left: box.left + box.width * settings.x / 100,
                      top: box.top + box.height * settings.y / 100,
                      width: box.width * settings.width / 100,
                      height: box.height * settings.height / 100,
                    }}>
                      <span aria-hidden="true" className="absolute left-1 top-1 rounded bg-[#4264d8] px-1.5 py-0.5 text-[10px] font-semibold text-white">{tx("Crop area")}</span>
                      <button type="button" data-crop-resize aria-label={tx("Resize crop area")} onKeyDown={(event) => {
                        if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)) return;
                        event.preventDefault(); event.stopPropagation(); const step = event.shiftKey ? 5 : 1;
                        updateCropRectangle(settings.x, settings.y, settings.width + (event.key === "ArrowRight" ? step : event.key === "ArrowLeft" ? -step : 0), settings.height + (event.key === "ArrowDown" ? step : event.key === "ArrowUp" ? -step : 0));
                      }} className="absolute bottom-0 right-0 z-10 inline-flex h-11 w-11 cursor-nwse-resize items-end justify-end rounded-full bg-transparent p-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8]"><span aria-hidden="true" className="h-4 w-4 rounded-full border-2 border-white bg-[#4264d8] shadow" /></button>
                    </div>
                  </div>
                  <figcaption className="mt-2 break-all text-[11px] leading-5 text-[var(--sit-muted)]">{tx(`Crop preview on ${representativeItem.name}; the same relative area is used for every selected image.`)}</figcaption>
                </figure>;
              })()}
            </div>
          )}
          {settings.task === "watermark" && (
            <div className="mt-4 space-y-4">
              <label className="block text-xs font-medium text-[#343832]">{tx("Watermark text")}
                <input type="text" maxLength={100} value={settings.text} onChange={(event) => updateSettings((current) => current.task === "watermark" ? { ...current, text: event.target.value } : current)} className="mt-1 block min-h-10 w-full rounded border border-[#c9cbc5] px-3 text-sm" />
              </label>
              <label className="block text-xs font-medium text-[#343832]">{tx("Or choose a logo image")}
                <input type="file" accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp" onChange={(event) => { const file = event.currentTarget.files?.[0]; event.currentTarget.value = ""; void chooseWatermarkLogo(file); }} className="mt-1 block min-h-10 w-full text-xs" aria-label={tx("Choose a watermark logo image")} />
              </label>
              {watermarkLogo && <p className="flex items-center justify-between gap-2 text-xs text-[var(--sit-muted)]"><span className="min-w-0 truncate">{tx(`Logo: ${watermarkLogo.name}`)}</span><button type="button" onClick={() => void chooseWatermarkLogo()} className="min-h-9 shrink-0 px-2 underline underline-offset-2">{tx("Remove logo")}</button></p>}
              <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_5rem]">
                <fieldset><legend className="mb-2 text-xs font-semibold text-[#343832]">{tx("Place watermark")}</legend><div className="grid w-fit grid-cols-3 gap-1" aria-label={tx("Watermark position")}>
                  {["top-left", "top-right", "center", "bottom-left", "bottom-right"].map((position) => {
                    const label = position.replaceAll("-", " ");
                    const coordinates: Record<typeof position, string> = { "top-left": "col-start-1 row-start-1", "top-right": "col-start-3 row-start-1", center: "col-start-2 row-start-2", "bottom-left": "col-start-1 row-start-3", "bottom-right": "col-start-3 row-start-3" };
                    return <button key={position} type="button" aria-label={tx(`Place watermark ${label}`)} aria-pressed={settings.position === position} onClick={() => updateSettings((current) => current.task === "watermark" ? { ...current, position: position as typeof current.position } : current)} className={`${coordinates[position as keyof typeof coordinates]} min-h-11 min-w-11 rounded-lg border ${settings.position === position ? "border-[var(--sit-accent)] bg-[var(--sit-wash)]" : "border-[#d8dad4] bg-white hover:bg-[var(--sit-paper)]"} focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8]`}><span aria-hidden="true" className="mx-auto block h-2.5 w-2.5 rounded-full bg-[#4264d8]" /></button>;
                  })}
                </div></fieldset>
                <label className="text-xs font-medium text-[#343832]">{tx("Text color")}
                  <input type="color" value={settings.color} onChange={(event) => updateSettings((current) => current.task === "watermark" ? { ...current, color: event.target.value } : current)} className="mt-1 h-11 w-full cursor-pointer rounded border border-[#c9cbc5] bg-white p-1" />
                </label>
              </div>
              <fieldset><legend className="mb-2 text-xs font-semibold text-[#343832]">{tx("Size")}</legend><div className="grid grid-cols-3 gap-2">{[{ label: tx("Small"), value: 8 }, { label: tx("Medium"), value: 16 }, { label: tx("Large"), value: 26 }].map((size) => <button key={size.value} type="button" aria-pressed={settings.scale === size.value} onClick={() => updateSettings((current) => current.task === "watermark" ? { ...current, scale: size.value } : current)} className={`min-h-10 rounded-lg border text-xs font-semibold ${settings.scale === size.value ? "border-[var(--sit-accent)] bg-[var(--sit-wash)]" : "border-[#d8dad4] bg-white"}`}>{size.label}</button>)}</div></fieldset>
              <fieldset><legend className="mb-2 text-xs font-semibold text-[#343832]">{tx("Opacity")}</legend><div className="grid grid-cols-3 gap-2">{[{ label: tx("Subtle"), value: 0.35 }, { label: tx("Standard"), value: 0.55 }, { label: tx("Bold"), value: 0.75 }].map((level) => <button key={level.value} type="button" aria-pressed={settings.opacity === level.value} onClick={() => updateSettings((current) => current.task === "watermark" ? { ...current, opacity: level.value } : current)} className={`min-h-10 rounded-lg border text-xs font-semibold ${settings.opacity === level.value ? "border-[var(--sit-accent)] bg-[var(--sit-wash)]" : "border-[#d8dad4] bg-white"}`}>{level.label}</button>)}</div></fieldset>
              <label className="flex min-h-11 items-center gap-3 text-sm text-[var(--sit-ink)]"><input type="checkbox" checked={settings.tiled} onChange={(event) => updateSettings((current) => current.task === "watermark" ? { ...current, tiled: event.target.checked } : current)} className="h-4 w-4 accent-[#1e211e]" />{tx("Tile across each image")}</label>
              <p className="text-[11px] leading-5 text-[var(--sit-muted)]">{tx("The watermark is applied to each selected image in its original JPG, PNG, or WebP format. Your files stay on this device.")}</p>
            </div>
          )}
          {settings.task === "resize" && (
            <div className="mt-4 space-y-4">
              <fieldset>
                <legend className="text-xs font-semibold text-[#343832]">{tx("Resize method")}</legend>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <label className={`flex min-h-10 cursor-pointer items-center gap-2 rounded border px-3 text-xs ${settings.method === "fit" ? "border-[var(--sit-accent)] bg-[var(--sit-surface)] font-semibold" : "border-[#d8dad4]"}`}>
                    <input type="radio" name="batch-resize-method" checked={settings.method === "fit"} onChange={() => updateSettings((current) => current.task === "resize" ? { ...current, method: "fit" } : current)} />
                    {tx("Fit within")}
                  </label>
                  <label className={`flex min-h-10 cursor-pointer items-center gap-2 rounded border px-3 text-xs ${settings.method === "percentage" ? "border-[var(--sit-accent)] bg-[var(--sit-surface)] font-semibold" : "border-[#d8dad4]"}`}>
                    <input type="radio" name="batch-resize-method" checked={settings.method === "percentage"} onChange={() => updateSettings((current) => current.task === "resize" ? { ...current, method: "percentage" } : current)} />
                    {tx("Percentage")}
                  </label>
                </div>
              </fieldset>
              {settings.method === "fit" ? (
                <div className="grid grid-cols-2 gap-3">
                  <label className="text-xs font-medium text-[#343832]">{tx("Maximum width")}
                    <input type="number" min={1} max={16_384} value={settings.maxWidth} onChange={(event) => updateSettings((current) => current.task === "resize" ? { ...current, maxWidth: Number(event.target.value) } : current)} className="mt-1 block min-h-10 w-full rounded border border-[#c9cbc5] px-3 text-sm" />
                  </label>
                  <label className="text-xs font-medium text-[#343832]">{tx("Maximum height")}
                    <input type="number" min={1} max={16_384} value={settings.maxHeight} onChange={(event) => updateSettings((current) => current.task === "resize" ? { ...current, maxHeight: Number(event.target.value) } : current)} className="mt-1 block min-h-10 w-full rounded border border-[#c9cbc5] px-3 text-sm" />
                  </label>
                </div>
              ) : (
                <label className="block text-xs font-medium text-[#343832]">{tx("Scale each image by (%)")}
                  <input type="number" min={1} max={500} value={settings.percentage} onChange={(event) => updateSettings((current) => current.task === "resize" ? { ...current, percentage: Number(event.target.value) } : current)} className="mt-1 block min-h-10 w-full rounded border border-[#c9cbc5] px-3 text-sm" />
                </label>
              )}
              <label className="block text-xs font-medium text-[#343832]">{tx("Output format")}
                <select disabled value="original" className="mt-1 block min-h-10 w-full rounded border border-[#c9cbc5] bg-white px-3 text-sm"><option value="original">{tx("Keep original format")}</option></select>
              </label>
              {showJpegBackground && <p className="text-xs leading-5 text-[var(--sit-muted)]">{tx("Transparent areas become white when output is JPG.")}</p>}
              <p className="text-xs leading-5 text-[var(--sit-muted)]">{tx("Fit preserves each image’s aspect ratio, does not add padding, and does not enlarge smaller images.")}</p>
            </div>
          )}

          {settings.task === "compress" && (
            <div className="mt-4 space-y-4">
              <label className="block text-xs font-medium text-[#343832]">{tx("Target size per image (KB)")}
                <input type="number" min={MIN_COMPRESSION_TARGET_KB} max={32_768} value={settings.targetKb} onChange={(event) => updateSettings((current) => current.task === "compress" ? { ...current, targetKb: Number(event.target.value) } : current)} className="mt-1 block min-h-10 w-full rounded border border-[#c9cbc5] px-3 text-sm" />
              </label>
              <div className="flex flex-wrap gap-2">
                {COMPRESSION_PRESETS_KB.map((target) => (
                  <button key={target} type="button" onClick={() => updateSettings((current) => current.task === "compress" ? { ...current, targetKb: target } : current)} className={`min-h-8 rounded border px-2.5 text-xs ${settings.targetKb === target ? "border-[var(--sit-accent)] bg-[var(--sit-surface)] font-semibold" : "border-[#d8dad4]"}`}>
                    {target >= 1024 ? `${target / 1024} ${french ? "Mo" : "MB"}` : `${target} ${french ? "Ko" : "KB"}`}
                  </button>
                ))}
              </div>
              <label className="block text-xs font-medium text-[#343832]">{tx("Output format")}
                <select disabled value="auto" className="mt-1 block min-h-10 w-full rounded border border-[#c9cbc5] bg-white px-3 text-sm"><option value="auto">{tx("Keep original format")}</option></select>
              </label>
              <p className="text-xs leading-5 text-[var(--sit-muted)]">{tx("Small file limits may reduce image dimensions.")}</p>
            </div>
          )}

          {settings.task === "convert" && (
            <div className="mt-4 space-y-4">
              <label className="block text-xs font-medium text-[#343832]">{tx("Convert all selected images to")}
                <select value={settings.format} onChange={(event) => updateSettings((current) => current.task === "convert" ? { ...current, format: event.target.value as BatchImageFormat } : current)} className="mt-1 block min-h-10 w-full rounded border border-[#c9cbc5] bg-white px-3 text-sm">
                  <option value="webp">WebP</option><option value="jpeg">JPG</option><option value="png">PNG</option>
                </select>
              </label>
              {(settings.format === "jpeg" || settings.format === "webp") && (
                <label className="block text-xs font-medium text-[#343832]">{tx(`Quality (${settings.quality}%)`)}
                  <input type="range" min={10} max={100} value={settings.quality} onChange={(event) => updateSettings((current) => current.task === "convert" ? { ...current, quality: Number(event.target.value) } : current)} className="mt-2 block w-full accent-[#1e211e]" />
                </label>
              )}
              {settings.format === "jpeg" && items.some((item) => item.format === "png" || item.format === "webp" || item.format === "heic") && (
                <label className="flex items-center justify-between gap-3 text-xs font-medium text-[#343832]">{tx("Background for transparent pixels")}
                  <input type="color" value={settings.background} onChange={(event) => updateSettings((current) => current.task === "convert" ? { ...current, background: event.target.value } : current)} className="h-10 w-14 cursor-pointer rounded border border-[#c9cbc5] bg-white p-1" />
                </label>
              )}
              <p className="text-xs leading-5 text-[var(--sit-muted)]">{tx("Images already in the target format remain available as originals and are excluded from the conversion ZIP.")}</p>
            </div>
          )}
          </fieldset>

          {settings.task === "convert" && readyItems.length > 0 && eligibleItems.length === 0 && (
            <p className="mt-3 text-xs leading-5 text-[var(--sit-muted)]" role="status">
              {tx(`All ready images are already ${fileFormatName(settings.format)}. Choose a different output format to create converted files.`)}
            </p>
          )}

          <details className="mt-4 text-xs leading-5 text-[var(--sit-muted)]"><summary className="min-h-11 cursor-pointer py-3">{tx("Limits & details")}</summary>
            <p>{french
              ? `Chaque image peut peser jusqu’à ${formatBytes(MAX_BATCH_INPUT_BYTES)} et contenir jusqu’à ${MAX_BATCH_INPUT_PIXELS / 1_000_000} mégapixels. Les fichiers créés ne peuvent pas dépasser ${formatBytes(MAX_BATCH_OUTPUT_BYTES)} au total par lot. Au-delà de ${formatBytes(MAX_BATCH_ZIP_INPUT_BYTES)}, téléchargez les fichiers séparément pour éviter de saturer la mémoire de votre appareil.`
              : tx(`Browser safety limits apply to all users: up to ${formatBytes(MAX_BATCH_INPUT_BYTES)} and ${MAX_BATCH_INPUT_PIXELS / 1_000_000} megapixels per input image; up to ${formatBytes(MAX_BATCH_OUTPUT_BYTES)} of completed outputs per batch. One ZIP can include up to ${formatBytes(MAX_BATCH_ZIP_INPUT_BYTES)} so archive creation stays within device memory; larger results stay available individually.`)}</p>
            <p className="mt-1">{tx("Keep this tab open while images process. Images stay on your device.")}</p>
          </details>

          {(entitlement.state === "active" || entitlement.state === "wallet") && <p className="mt-3 text-xs leading-5 text-[#2f6844]" role="status">{tx(`Up to ${PREMIUM_BATCH_MAX_FILES} images per paid batch. Each paid image uses 1 credit.`)}</p>}

          {eligibleItems.length > FREE_BATCH_MAX_FILES && (
            <section className="mt-4 rounded-lg border border-[#d8dad4] bg-white p-3 sm:p-4" aria-label={tx("Bulk credit options")}>
              <p className="text-sm font-semibold leading-6 text-[var(--sit-ink)]">
                {tx(`${eligibleItems.length} images ready. The first 5 ordinary images are free; additional ordinary images and every HEIC conversion use 1 credit each.`)}
              </p>
              <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                <button type="button" onClick={() => openPremium("batch_limit")} className="inline-flex min-h-11 flex-1 items-center justify-center rounded-lg bg-[var(--sit-accent)] px-4 py-2 text-sm font-semibold text-white hover:bg-[var(--sit-accent-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8]">{tx("Get credits")}</button>
                <button type="button" onClick={selectFreeImages} disabled={jobStatus === "processing" || jobStatus === "preflighting" || zipStatus === "creating"} className="min-h-11 flex-1 rounded-lg border border-[#c9cbc5] px-4 py-2 text-sm font-semibold text-[#343832] hover:bg-[var(--sit-paper)] disabled:cursor-not-allowed disabled:opacity-55 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8]">
                  {tx("Choose up to 5 ordinary images free")}
                </button>
              </div>


            </section>
          )}
          {selectionError && <p className="mt-3 text-xs leading-5 text-[#a33b33]" role="alert">{tx(selectionError)}</p>}
          {selectedCount > 0 && <p className="mt-3 text-xs leading-5 text-[var(--sit-muted)]" aria-live="polite">
            {tx("Maximum cost for this selection:")} <strong>{tx(`${maxCreditCost} ${maxCreditCost === 1 ? "credit" : "credits"}`)}</strong>.
            {creditPlan.freeOrdinaryImages > 0 ? french
              ? creditPlan.freeOrdinaryImages === 1
                ? " La première image JPG, PNG ou WebP est gratuite."
                : ` Les ${creditPlan.freeOrdinaryImages} premières images JPG, PNG ou WebP sont gratuites.`
              : tx(` First ${creditPlan.freeOrdinaryImages} ordinary image${creditPlan.freeOrdinaryImages === 1 ? " is" : "s are"} free.`) : ""}
            {maxCreditCost > 0 && balance !== null ? " " + tx(`Available balance: ${balance} ${balance === 1 ? "credit" : "credits"}.`) : ""}
          </p>}
          {batchActionError && <p className="mt-3 rounded-lg border border-[#e5c4c0] bg-[#fff6f4] p-3 text-sm text-[#a33b33]" role="alert">{tx(batchActionError)}</p>}

          {jobStatus === "processing" ? (
            <div className="mt-4 space-y-3" aria-live="polite" role="status">
              <p className="text-sm font-semibold text-[var(--sit-ink)]">
                {tx(`Processing ${Math.min(jobProgress.completed + 1, jobProgress.total)} of ${jobProgress.total}${currentProcessingItem ? ` · ${currentProcessingItem.name}` : ""}`)}
              </p>
              <p className="text-xs text-[var(--sit-muted)]">{tx("Progress shows how many images have finished. Leave this tab open.")}</p>
              <button type="button" onClick={stopAfterCurrent} disabled={stopRequested} className="min-h-10 w-full rounded border border-[#c9cbc5] px-4 text-sm font-semibold text-[#343832] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8]" aria-label={tx("Cancel this batch after the current image finishes")}>
                {stopRequested ? tx("Canceling after current image…") : tx("Cancel batch after current image")}
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={requestStart}
              disabled={selectedCount === 0 || Boolean(selectionError) || jobStatus === "preflighting" || zipStatus === "creating"}
              className="mt-4 min-h-12 w-full rounded-lg bg-[var(--sit-accent)] px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-[var(--sit-accent-hover)] disabled:cursor-not-allowed disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8] focus-visible:ring-offset-2"
            >
              {jobStatus === "preflighting" ? tx("Checking images…") : tx(`${title} ${selectedCount} ${selectedCount === 1 ? "image" : "images"}`)}
            </button>
          )}

          {showReplaceNotice && (
            <div className="mt-3 rounded-lg border border-[#d5c69a] bg-[#fff9e7] p-3" role="alertdialog" aria-label={tx("Replace previous results")}>
              <p className="text-xs leading-5 text-[#554619]">{tx("Starting this batch will replace the previous outputs. Download them first if you want to keep them.")}</p>
              <div className="mt-3 flex gap-2">
                <button type="button" onClick={() => setShowReplaceNotice(false)} className="min-h-9 flex-1 rounded border border-[#c9cbc5] px-2 text-xs font-semibold">{tx("Cancel")}</button>
                <button type="button" onClick={() => { setShowReplaceNotice(false); requestCreditConfirmation(); }} className="min-h-9 flex-1 rounded bg-[var(--sit-accent)] px-2 text-xs font-semibold text-white">{tx("Replace and continue")}</button>
              </div>
            </div>
          )}

          {showCreditConfirm && <div className="mt-3 rounded-lg border border-[#c9b9ee] bg-[#f7f3ff] p-4" role="alertdialog" aria-labelledby="batch-credit-confirm-heading" aria-describedby="batch-credit-confirm-copy">
            <h3 id="batch-credit-confirm-heading" className="text-sm font-semibold text-[var(--sit-ink)]">{tx("Confirm credit use")}</h3>
            <p id="batch-credit-confirm-copy" className="mt-2 text-xs leading-5 text-[var(--sit-muted)]">{tx(`This batch can use up to ${maxCreditCost} ${maxCreditCost === 1 ? "credit" : "credits"}. We reserve that amount now and charge only for completed, validated results. Failed, cancelled, unchanged and unused items cost nothing. You can download completed results or create a ZIP without another charge.`)}</p>
            <div className="mt-3 flex gap-2">
              <button type="button" onClick={() => setShowCreditConfirm(false)} className="min-h-10 flex-1 rounded border border-[#c9cbc5] px-3 text-xs font-semibold">{tx("Cancel")}</button>
              <button type="button" onClick={startNewBatch} className="min-h-10 flex-1 rounded bg-[var(--sit-accent)] px-3 text-xs font-semibold text-white">{tx("Confirm and process")}</button>
            </div>
          </div>}

        </aside>}
      </div>

      {(items.some((item) => item.status === "done" || item.status === "failed") || batchCompleted) && (
        <section className="mx-auto mt-5 max-w-6xl rounded-xl border border-[#d8dad4] bg-white p-4 sm:p-5" aria-labelledby="batch-results-heading">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 id="batch-results-heading" className="text-lg font-semibold text-[var(--sit-ink)]">{tx("Bulk results")}</h2>
              <p className="mt-1 text-sm text-[var(--sit-muted)]">{tx(`${completedCount} ready · ${failedCount} failed${cancelledCount ? ` · ${cancelledCount} not processed` : ""}`)}</p>
              {jobStatus === "stopped" && <p role="status" className="mt-2 text-sm text-[#343832]">
                {french ? "Traitement arrêté après l’image en cours. Les fichiers déjà créés restent disponibles." : "Stopped after the current image. Completed results are preserved."}
              </p>}
              {resultsUseEarlierSettings && <p className="mt-1 text-xs text-[#7a5b0b]" role="status">{tx("Previous results used earlier settings.")}</p>}
              {task === "compress" && completedCount > 0 && (
                <p className="mt-1 text-xs text-[var(--sit-muted)]">
                  {french
                    ? `Fichiers compressés : ${formatBytes(aggregateCompression.originalBytes)} → ${formatBytes(aggregateCompression.outputBytes)}`
                    : tx(`Successful files: ${formatBytes(aggregateCompression.originalBytes)} → ${formatBytes(aggregateCompression.outputBytes)}`)}
                  {aggregateCompression.difference >= 0 ? tx(` · ${formatBytes(aggregateCompression.difference)} smaller`) : tx(` · ${formatBytes(Math.abs(aggregateCompression.difference))} larger`)}
                </p>
              )}
            </div>
            {completedCount > 0 && (
              <div className="flex flex-wrap gap-2">
                {zipStatus === "creating" ? (
                  <>
                    <span className="min-h-10 rounded bg-[var(--sit-surface)] px-3 py-2 text-xs text-[var(--sit-muted)]" role="status">{tx(`Preparing ZIP ${zipProgress.completed} of ${zipProgress.total}…`)}</span>
                    <button type="button" onClick={cancelZip} className="min-h-10 rounded border border-[#c9cbc5] px-3 text-xs font-semibold">{tx("Cancel ZIP")}</button>
                  </>
                ) : (
                  <button type="button" onClick={() => void createZip()} disabled={Boolean(zipBudgetError)} title={zipBudgetError ? tx(zipBudgetError) : undefined} className="min-h-10 rounded-lg bg-[var(--sit-accent)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--sit-accent-hover)] disabled:cursor-not-allowed disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8]">
                    {tx(`Download ZIP (${completedCount} ${completedCount === 1 ? "image" : "images"})`)}
                  </button>
                )}
                {zipBlob && zipStatus === "ready" && (
                  <button type="button" onClick={() => { downloadBlob(zipBlob, getBatchArchiveFilename(task), ownedObjectUrlsRef.current); trackZipDownload(); }} className="min-h-10 rounded border border-[#c9cbc5] px-3 text-xs font-semibold text-[#343832]">{tx("Save ZIP again")}</button>
                )}
              </div>
            )}
            {batchCompleted && <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => setJobStatus("configuring")} className="min-h-10 rounded border border-[#c9cbc5] px-3 text-xs font-semibold text-[#343832] hover:bg-[var(--sit-paper)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8]">{tx("Back to settings")}</button>
            </div>}
          </div>
          {batchActionError && <p className="mt-3 rounded-lg border border-[#e5c4c0] bg-[#fff6f4] p-3 text-sm text-[#a33b33]" role="alert">{tx(batchActionError)}</p>}
          {failedCount > 0 && jobStatus !== "processing" && <button type="button" onClick={retryFailed} className="mt-3 min-h-11 rounded-lg border border-[#c9cbc5] px-4 text-sm font-semibold text-[#343832] hover:bg-[var(--sit-paper)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8]">{tx(`Retry ${failedCount} failed ${failedCount === 1 ? "image" : "images"} with original settings`)}</button>}
          {zipBudgetError && completedCount > 0 && <p className="mt-3 text-xs text-[#7a5b0b]" role="status">{tx(`${zipBudgetError} Individual downloads are still available.`)}</p>}
          {zipError && <p className="mt-3 text-xs text-[#a33b33]" role="alert">{tx(`${zipError} Individual downloads are still available.`)}</p>}
          {outputBytes > 0 && <p className="mt-2 text-xs text-[var(--sit-muted)]">{zipBudgetError ? tx(`Completed outputs total ${formatBytes(outputBytes)}; they are too large for one ZIP.`) : tx(`ZIP includes ${completedCount} completed output${completedCount === 1 ? "" : "s"} (${formatBytes(outputBytes)} before archiving).`)} {tx("No-change originals and failed files are excluded.")}</p>}
          {failedItems.length > 0 && <section className="mt-4 rounded-lg border border-[#ead1ce] bg-[#fff8f7] p-3" aria-label={tx("Failed files")}>
            <h3 className="text-sm font-semibold text-[#7b302a]">{tx("Files that need attention")}</h3>
            <ul className="mt-2 divide-y divide-[#f0dfdd]">
              {failedItems.map((item) => <li key={item.id} className="py-2">
                <p className="break-all text-sm font-medium text-[var(--sit-ink)]">{item.name}</p>
                <p className="mt-1 text-xs leading-5 text-[#8b3932]" role="status">{item.error ?? tx("This image could not be processed.")}</p>
              </li>)}
            </ul>
          </section>}
          <ul className="mt-4 divide-y divide-[#ecece8] border-t border-[#ecece8]">
            {outputList.map((item) => (
              <li key={item.id} className="flex min-w-0 items-center gap-3 py-3">
                {outputPreviewUrls.get(item.id) && <img src={outputPreviewUrls.get(item.id)} alt={tx(`Preview of ${item.result?.filename ?? "completed image"}`)} className="h-14 w-14 shrink-0 rounded border border-[#e1e2dd] bg-[var(--sit-surface)] object-contain sm:h-16 sm:w-16" />}
                <div className="min-w-0 flex-1">
                  <p className="break-all text-sm font-medium text-[var(--sit-ink)]">{item.result?.filename}</p>
                  <p className="mt-1 text-xs text-[var(--sit-muted)]">
                    {item.result?.width} × {item.result?.height} · {formatBytes(item.result?.outputBytes ?? 0)} · {item.result?.format ? fileFormatName(item.result.format) : french ? "Format inconnu" : "Unknown format"}
                    {task === "compress" && item.result?.alreadyUnderTarget ? tx(" · already under target, unchanged") : ""}
                    {task === "resize" && item.result ? tx(` · from ${item.result.originalWidth} × ${item.result.originalHeight}`) : ""}
                  </p>
                </div>
                <button type="button" onClick={() => downloadItem(item)} className="min-h-10 shrink-0 rounded border border-[#c9cbc5] px-3 text-xs font-semibold text-[#343832] hover:bg-[var(--sit-paper)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8]">{tx("Download")}</button>
              </li>
            ))}
          </ul>
          {jobProgress.total > FREE_BATCH_MAX_FILES && <p className="mt-3 text-xs text-[var(--sit-muted)]">{tx(`The first ${FREE_BATCH_MAX_FILES} ordinary images in a batch are free. Paid items use credits only after a successful result.`)}</p>}
        </section>
      )}

      <p className="mx-auto mt-4 max-w-6xl px-1 text-xs leading-5 text-[var(--sit-muted)]">
        {tx(`${items.filter((item) => item.format).length} images checked. Supported input: ${formatList}. Output quality is the same for every free batch; no account or watermark is added.`)}
      </p>
      <PremiumDialog locale={locale} batchCount={items.length} batchThumbnails={items.flatMap(item => item.thumbnailUrl ? [item.thumbnailUrl] : []).slice(0, 6)} onFreeBatch={selectFreeImages} open={premiumOpen} onOpenChange={setPremiumOpen} onCheckout={checkout.start} busy={checkout.busy} message={checkout.message} checkoutEnabled={!billing.session.data?.user || billing.data?.checkoutEnabled === true} subscriptionBlocked={Boolean(billing.data?.premiumActive || billing.data?.checkoutBlocked)} subscriptionNeedsAttention={Boolean(billing.data?.checkoutBlocked && !billing.data?.premiumActive)} context={{ source: premiumSource, toolId: `batch-${task}` }} />
    </section>
  );
}
