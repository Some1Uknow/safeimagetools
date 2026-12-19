"use client";

import { usePremiumCheckout } from "@/lib/use-premium-checkout";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ToolDefinition, PortraitAIAction, PortraitBackgroundMode } from "@/lib/tools";
import { captureAnalyticsEvent, createAnalyticsId, getToolAnalyticsContext } from "@/lib/analytics";
import { editorText } from "@/lib/i18n/french-editor";
import {
  cancelImageJob,
  claimImageJob,
  createImageJob,
  createImageRender,
  fetchPrivateImage,
  getImageDownload,
  getImageJobStatus,
  ImageClientError,
  newImageOperationId,
  submitImageJob,
  uploadImage,
  type ImageDimensions,
  type ImageJobStatus,
} from "@/lib/image-client";
import { clearImageContext, readImageContext, saveImageContext } from "@/lib/image-session";
import { makeBlurPreview, makeCutoutPreview, prepareLocalPreview } from "@/lib/image-preview";
import { preservedOutputFormat, preserveDownloadedFormat, outputExtension } from "@/lib/output-format";
import { detectSourceImageFormat } from "@/lib/image-signature";
import type { ExportFormat } from "@/lib/types";
import { compositePng } from "@/lib/image-composite";
import { useBillingState, clearBillingState } from "@/lib/billing-state";
import type { CheckoutOffer } from "@/lib/premium-pricing";
import DownloadOptions from "./DownloadOptions";
import PremiumDialog from "./PremiumDialog";
import { TaskToolbar } from "./editor/TaskToolbar";
import { PanelShell } from "./editor/PanelShell";

const MAX_FILE_BYTES = 10 * 1024 * 1024;
const MAX_SOURCE_PIXELS = 8_000_000;
const MAX_SOURCE_EDGE = 8_192;
const MIN_BLUR = 0;
const MAX_BLUR = 40;
const DEFAULT_BLUR = 20;

type Stage = "empty" | "selected" | "uploading" | "queued" | "processing" | "ready" | "error";
type AccessState = "checking" | "signed-out" | "free" | "premium" | "unavailable";

interface Props { task: ToolDefinition; action: PortraitAIAction; backgroundMode?: PortraitBackgroundMode; locale?: string }

function checkerboardStyle(): React.CSSProperties {
  return {
    backgroundColor: "#f2f2ee",
    backgroundImage: "linear-gradient(45deg,#d9dad4 25%,transparent 25%),linear-gradient(-45deg,#d9dad4 25%,transparent 25%),linear-gradient(45deg,transparent 75%,#d9dad4 75%),linear-gradient(-45deg,transparent 75%,#d9dad4 75%)",
    backgroundSize: "20px 20px",
    backgroundPosition: "0 0,0 10px,10px -10px,-10px 0",
  };
}

function safeBaseName(filename: string) {
  const base = filename.replace(/\.[^.]+$/, "").replace(/[\\/:*?"<>|]+/g, "-").trim();
  return base || "image";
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

function errorText(error: unknown): string {
  if (error instanceof ImageClientError) {
    if (["free_daily_limit", "free_budget_exhausted", "image_budget_exhausted", "image_queue_full"].includes(error.code)) {
      if (error.code === "free_daily_limit") return "You’ve used today’s free previews. Try again tomorrow.";
      return "Image processing is busy right now. Try again later.";
    }
    if (error.code === "image_too_large" || error.code === "upload_too_large") return "This photo is too large to process. Choose a static image under 10 MB and 8 megapixels.";
    if (error.code === "unsupported_file" || error.code === "animated_image") return "Choose a static JPG, PNG, or WebP photo.";
    if (error.code === "no_clear_subject") return "We couldn’t find a clear subject in this photo. Try a closer, less crowded image.";
    if (error.code === "job_expired") return "This image has expired. Choose it again to make a new preview.";
    if (error.code === "render_limit_reached") return "You’ve used all HD downloads for this image. You can still download the free preview.";
    if (error.code === "premium_required") return "Get credits to download at the original size. Your free preview is still available.";
    if (error.code === "network_error") return "We can’t connect right now. Check your connection and try again.";
    if (error.code === "request_timeout") return "This is taking longer than expected. Check the image status before trying again.";
    if (error.code === "paid_success_limit") return "You’ve used this month’s images. You can still download your free preview.";
    if (error.code === "staging_tester_required") return "This test tool is only available to approved accounts.";
    return "We couldn’t finish this image. Try again shortly.";
  }
  return "We couldn’t finish this step. Try again shortly.";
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

async function waitUntilVisible(signal: AbortSignal): Promise<void> {
  if (!document.hidden) return;
  await new Promise<void>((resolve, reject) => {
    const onChange = () => {
      if (document.hidden) return;
      cleanup();
      resolve();
    };
    const onAbort = () => { cleanup(); reject(new DOMException("Request cancelled", "AbortError")); };
    const cleanup = () => {
      document.removeEventListener("visibilitychange", onChange);
      signal.removeEventListener("abort", onAbort);
    };
    document.addEventListener("visibilitychange", onChange);
    signal.addEventListener("abort", onAbort, { once: true });
  });
}

async function pollImage(jobId: string, signal: AbortSignal, onStatus: (status: ImageJobStatus) => void): Promise<ImageJobStatus> {
  const started = Date.now();
  while (Date.now() - started < 10 * 60_000) {
    await waitUntilVisible(signal);
    const status = await getImageJobStatus(jobId, undefined, signal);
    onStatus(status);
    if (status.state === "ready" || status.state === "failed" || status.state === "expired") return status;
    await wait(Date.now() - started < 30_000 ? 3_000 : 10_000, signal);
  }
  throw new ImageClientError("Processing is taking longer than expected. Check again shortly.", "polling_timeout", 0);
}

async function pollRender(jobId: string, renderId: string, signal: AbortSignal, onStatus: (status: ImageJobStatus) => void): Promise<void> {
  const started = Date.now();
  while (Date.now() - started < 10 * 60_000) {
    await waitUntilVisible(signal);
    const status = await getImageJobStatus(jobId, renderId, signal);
    onStatus(status);
    if (status.render?.state === "ready") return;
    if (status.render?.state === "failed") throw new ImageClientError("Your HD image could not be prepared. Try again later.", status.render.errorCode ?? "render_failed", 0);
    await wait(Date.now() - started < 30_000 ? 3_000 : 10_000, signal);
  }
  throw new ImageClientError("Your HD image is taking longer than expected. Check again shortly.", "render_timeout", 0);
}

export function PortraitAIImageTool({ task, action, backgroundMode: initialBackgroundMode = "transparent", locale = "en" }: Props) {
  const tx = (text: string) => editorText(locale, text);
  const toolContext = useMemo(() => getToolAnalyticsContext(task), [task]);
  const isBlur = action === "blur-background";
  const billing = useBillingState();
  const session = billing.session;
  const checkoutEnabled = !session.data?.user || billing.data?.checkoutEnabled === true;
  const sessionUserId = session.data?.user.id ?? null;
  const [restoredFormat, setRestoredFormat] = useState<ExportFormat>("png");
  const [file, setFile] = useState<File | null>(null);
  const [sourceUrl, setSourceUrl] = useState<string | null>(null);
  const [previewDimensions, setPreviewDimensions] = useState<ImageDimensions | null>(null);
  const [hdDimensions, setHdDimensions] = useState<ImageDimensions | null>(null);
  const [resultUrl, setResultUrl] = useState<string | null>(null);
  const [stage, setStage] = useState<Stage>("empty");
  const [jobId, setJobId] = useState<string | null>(null);
  const [blurStrength, setBlurStrength] = useState(DEFAULT_BLUR);
  const [backgroundMode, setBackgroundMode] = useState<PortraitBackgroundMode>(initialBackgroundMode);
  const [backgroundColor, setBackgroundColor] = useState("#ffffff");
  const [backgroundFile, setBackgroundFile] = useState<File | null>(null);
  const [backgroundError, setBackgroundError] = useState("");
  const [statusMessage, setStatusMessage] = useState("");
  const [error, setError] = useState("");
  const [continuityWarning, setContinuityWarning] = useState("");
  const [access, setAccess] = useState<AccessState>("checking");
  const [premiumActive, setPremiumActive] = useState(false);
  const [allowanceText, setAllowanceText] = useState("");
  const [isBusy, setIsBusy] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);

  const [checkoutMessage, setCheckoutMessage] = useState("");
  const checkout = usePremiumCheckout({ source: "portrait_hd", toolId: task.slug }, Boolean(session.data?.user));
  const [isDragging, setIsDragging] = useState(false);
  const [currentStatus, setCurrentStatus] = useState<ImageJobStatus | null>(null);
  const [restoreNotice, setRestoreNotice] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);
  const backgroundInputRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const createKeyRef = useRef<string | null>(null);
  const restoredJobRef = useRef<string | null>(null);
  const previewSequenceRef = useRef(0);
  const backgroundSequenceRef = useRef(0);
  const sourceUrlRef = useRef<string | null>(null);
  const resultUrlRef = useRef<string | null>(null);
  const originalFileRef = useRef<File | null>(null);
  const sourceBlobRef = useRef<Blob | null>(null);
  const maskBlobRef = useRef<Blob | null>(null);
  const previewBlobRef = useRef<Blob | null>(null);
  const baseResultBlobRef = useRef<Blob | null>(null);
  const objectUrlsRef = useRef(new Set<string>());
  const premiumConfirmedRef = useRef(false);
  const previewAnalyticsJobRef = useRef<string | null>(null);
  const attemptNumberRef = useRef(0);
  const taskAttemptIdRef = useRef<string | null>(null);
  const exportIdRef = useRef<string | null>(null);
  const createdJobRef = useRef<{ jobId: string; upload: { url: string; fields: Record<string, string>; expiresAt: string }; expiresAt: string } | null>(null);
  const submitKeyRef = useRef<string | null>(null);

  const makeObjectUrl = useCallback((blob: Blob) => {
    const url = URL.createObjectURL(blob);
    objectUrlsRef.current.add(url);
    return url;
  }, []);
  const revokeObjectUrl = useCallback((url: string | null) => {
    if (!url || !objectUrlsRef.current.has(url)) return;
    URL.revokeObjectURL(url);
    objectUrlsRef.current.delete(url);
  }, []);
  const setPreview = useCallback((blob: Blob) => {
    previewBlobRef.current = blob;
    revokeObjectUrl(resultUrlRef.current);
    const nextUrl = makeObjectUrl(blob);
    resultUrlRef.current = nextUrl;
    setResultUrl(nextUrl);
  }, [makeObjectUrl, revokeObjectUrl]);
  const saveContext = useCallback((id: string, strength = blurStrength) => {
    const saved = saveImageContext({ jobId: id, action, strength, sourceFormat: file ? preservedOutputFormat(file) : restoredFormat });
    setContinuityWarning(saved ? "" : tx("Keep this tab open. Your browser couldn’t save the image for your return from sign-in or checkout."));
    return saved;
  }, [action, blurStrength, file, restoredFormat, locale]);

  useEffect(() => {
    if (toolContext) captureAnalyticsEvent("tool_viewed", toolContext);
  }, [toolContext]);

  useEffect(() => () => {
    abortRef.current?.abort();
    for (const url of objectUrlsRef.current) URL.revokeObjectURL(url);
    objectUrlsRef.current.clear();
  }, []);

  const refreshAccess = billing.refresh;
  useEffect(() => {
    if (!session.data?.user) {
      setAccess(session.isPending ? "checking" : "signed-out");
      setPremiumActive(false);
      setAllowanceText("");
      return;
    }
    if (!billing.data) {
      setAccess(billing.error ? "unavailable" : "checking");
      setPremiumActive(false);
      return;
    }
    const status = billing.data;
    setAccess(billing.error ? "unavailable" : status.aiCreditsRemaining > 0 ? "premium" : "free");
    setPremiumActive(status.aiCreditsRemaining > 0 && !billing.error);
    setAllowanceText(tx(`${status.usage.remaining} subscription credits · ${status.purchasedCredits} purchased credits`));
    if (status.premiumActive && !premiumConfirmedRef.current) {
      premiumConfirmedRef.current = true;
      if (toolContext) captureAnalyticsEvent("subscription_confirmed", { ...toolContext, ...(status.plan ? { plan: status.plan } : {}) });
    }
  }, [billing.data, billing.error, session.data?.user.id, session.isPending, toolContext]);

  const acceptFile = useCallback(async (selected: File, uploadMethod: "file_picker" | "drag_drop") => {
    setError("");
    setStatusMessage("");
    const taskAttemptId = createAnalyticsId();
    const attemptNumber = ++attemptNumberRef.current;
    taskAttemptIdRef.current = taskAttemptId;
    exportIdRef.current = null;
    const uploadStartedAt = performance.now();
    const uploadProperties = {
      ...toolContext,
      task_attempt_id: taskAttemptId,
      attempt_number: attemptNumber,
      upload_method: uploadMethod,
      input_format: "unknown",
      input_size_bucket: getInputSizeBucket(selected.size),
    };
    let detectedFormat: Awaited<ReturnType<typeof detectSourceImageFormat>>;
    try { detectedFormat = await detectSourceImageFormat(selected); }
    catch (failure) {
      setError(failure instanceof Error ? failure.message : tx("Choose a static JPG, PNG, or WebP photo."));
      if (toolContext) captureAnalyticsEvent("upload_failed", {
        ...uploadProperties,
        stage: "file_selection",
        result: "failure",
        failure_category: "unsupported_format",
        upload_duration_ms: Math.round(performance.now() - uploadStartedAt),
      });
      return;
    }
    const sourceFile = new File([selected], selected.name, { type: detectedFormat === "jpeg" ? "image/jpeg" : `image/${detectedFormat}`, lastModified: selected.lastModified });
    const validatedProperties = { ...uploadProperties, input_format: detectedFormat };
    if (toolContext) captureAnalyticsEvent("upload_started", validatedProperties);
    if (sourceFile.size > MAX_FILE_BYTES) {
      setError(tx("Choose a photo smaller than 10 MB."));
      if (toolContext) captureAnalyticsEvent("upload_failed", {
        ...validatedProperties,
        stage: "file_selection",
        result: "failure",
        failure_category: "invalid_image",
        reason_code: "file_too_large",
        upload_duration_ms: Math.round(performance.now() - uploadStartedAt),
      });
      return;
    }
    let bitmap: ImageBitmap;
    try { bitmap = await createImageBitmap(sourceFile); }
    catch {
      setError(tx("This photo could not be opened. Try a JPG, PNG, or WebP image."));
      if (toolContext) captureAnalyticsEvent("upload_failed", {
        ...validatedProperties,
        stage: "image_decode",
        result: "failure",
        failure_category: "image_decode_error",
        upload_duration_ms: Math.round(performance.now() - uploadStartedAt),
      });
      return;
    }
    const width = bitmap.width;
    const height = bitmap.height;
    bitmap.close();
    if (!width || !height || width * height > MAX_SOURCE_PIXELS || Math.max(width, height) > MAX_SOURCE_EDGE) {
      setError(tx("Choose an image up to 8 megapixels with an edge no longer than 8,192 pixels."));
      if (toolContext) captureAnalyticsEvent("upload_failed", {
        ...validatedProperties,
        stage: "image_decode",
        result: "failure",
        failure_category: "invalid_dimensions",
        input_pixel_bucket: getInputPixelBucket(width, height),
        upload_duration_ms: Math.round(performance.now() - uploadStartedAt),
      });
      return;
    }
    if (toolContext) captureAnalyticsEvent("file_uploaded", {
      ...validatedProperties,
      input_pixel_bucket: getInputPixelBucket(width, height),
      result: "success",
      upload_duration_ms: Math.round(performance.now() - uploadStartedAt),
    });
    revokeObjectUrl(sourceUrlRef.current);
    const url = makeObjectUrl(sourceFile);
    sourceUrlRef.current = url;
    originalFileRef.current = sourceFile;
    setFile(sourceFile);
    setSourceUrl(url);
    setPreviewDimensions(null);
    setHdDimensions(null);
    revokeObjectUrl(resultUrlRef.current);
    resultUrlRef.current = null;
    setResultUrl(null);
    previewBlobRef.current = null;
    baseResultBlobRef.current = null;
    sourceBlobRef.current = null;
    maskBlobRef.current = null;
    setCurrentStatus(null);
    setJobId(null);
    setBlurStrength(DEFAULT_BLUR);
    setStage("selected");
    clearImageContext();
    createKeyRef.current = null;
    createdJobRef.current = null;
    submitKeyRef.current = null;
    if (toolContext) captureAnalyticsEvent("image_loaded", {
      ...validatedProperties,
      input_pixel_bucket: getInputPixelBucket(width, height),
      upload_duration_ms: Math.round(performance.now() - uploadStartedAt),
    });
  }, [locale, makeObjectUrl, revokeObjectUrl, toolContext]);

  const acceptFiles = useCallback((files: FileList | null, uploadMethod: "file_picker" | "drag_drop") => {
    if (!files?.length) return;
    if (files.length > 1) {
      setError(tx("Choose one image at a time."));
      return;
    }
    void acceptFile(files[0], uploadMethod);
  }, [acceptFile, locale]);

  const acceptBackgroundFile = useCallback(async (selected: File | undefined) => {
    setBackgroundError("");
    if (!selected) return;
    if (!selected.type || !["image/jpeg", "image/png", "image/webp"].includes(selected.type.toLowerCase())) {
      setBackgroundError(tx("Choose a static JPG, PNG, or WebP background photo."));
      return;
    }
    if (selected.size > MAX_FILE_BYTES) {
      setBackgroundError(tx("Choose a background photo smaller than 10 MB."));
      return;
    }
    let bitmap: ImageBitmap;
    try { bitmap = await createImageBitmap(selected); }
    catch { setBackgroundError(tx("This background photo could not be opened.")); return; }
    const valid = bitmap.width > 0 && bitmap.height > 0 && bitmap.width * bitmap.height <= MAX_SOURCE_PIXELS && Math.max(bitmap.width, bitmap.height) <= MAX_SOURCE_EDGE;
    bitmap.close();
    if (!valid) {
      setBackgroundError(tx("Choose a background photo up to 8 megapixels with an edge no longer than 8,192 pixels."));
      return;
    }
    setBackgroundFile(selected);
    setBackgroundMode("image");
  }, [locale]);

  useEffect(() => {
    if (isBlur || stage !== "ready") return;
    const base = baseResultBlobRef.current;
    if (!base) return;
    const sequence = ++backgroundSequenceRef.current;
    const apply = async () => {
      try {
        const result = backgroundMode === "transparent"
          ? base
          : backgroundMode === "color"
            ? await compositePng(base, { mode: "color", color: backgroundColor })
            : backgroundFile
              ? await compositePng(base, { mode: "image", image: backgroundFile })
              : base;
        if (sequence === backgroundSequenceRef.current) {
          setPreview(result);
          setBackgroundError("");
        }
      } catch {
        if (sequence === backgroundSequenceRef.current) setBackgroundError(tx("The selected background could not be applied. Choose another image or color."));
      }
    };
    void apply();
    return () => { backgroundSequenceRef.current += 1; };
  }, [backgroundColor, backgroundFile, backgroundMode, isBlur, setPreview, stage]);

  const setFromJobStatus = useCallback((status: ImageJobStatus) => {
    setCurrentStatus(status);
    if (status.previewDimensions) setPreviewDimensions(status.previewDimensions);
    if (status.hdDimensions) setHdDimensions(status.hdDimensions);
    if (status.state === "queued") { setStage("queued"); setStatusMessage(tx("Waiting…")); }
    else if (status.state === "processing") { setStage("processing"); setStatusMessage(tx("Processing…")); }
  }, [locale]);

  const applyReadyPreview = useCallback(async (id: string, status: ImageJobStatus, signal: AbortSignal, strength: number) => {
    if (!status.previewDimensions || !status.hdDimensions) throw new ImageClientError(tx("This image result is incomplete. Choose it again."), "preview_missing", 0);
    const signed = await getImageDownload(id, "preview", undefined, signal);
    setPreviewDimensions(signed.dimensions);
    setHdDimensions(status.hdDimensions);
    if (isBlur || signed.clientPreview) {
      if (!signed.sourceUrl || !signed.maskUrl) throw new ImageClientError(tx("This blur preview is unavailable. Choose the image again."), "preview_missing", 0);
      let [sourceBlob, maskBlob] = await Promise.all([
        signed.clientPreview && originalFileRef.current ? Promise.resolve(originalFileRef.current) : fetchPrivateImage(signed.sourceUrl, signal),
        fetchPrivateImage(signed.maskUrl, signal),
      ]);
      if (signed.clientPreview) {
        const local = await prepareLocalPreview(sourceBlob, maskBlob, signed.dimensions);
        sourceBlob = local.source;
        maskBlob = local.mask;
      }
      if (signal.aborted) throw new DOMException("Request cancelled", "AbortError");
      sourceBlobRef.current = sourceBlob;
      maskBlobRef.current = maskBlob;
      const sourceUrlNext = makeObjectUrl(sourceBlob);
      revokeObjectUrl(sourceUrlRef.current);
      sourceUrlRef.current = sourceUrlNext;
      setSourceUrl(sourceUrlNext);
      const preview = isBlur ? await makeBlurPreview(sourceBlob, maskBlob, strength) : await makeCutoutPreview(sourceBlob, maskBlob);
      if (signal.aborted) throw new DOMException("Request cancelled", "AbortError");
      if (!isBlur) baseResultBlobRef.current = preview;
      setPreview(preview);
    } else {
      if (!signed.downloadUrl) throw new ImageClientError(tx("This image is unavailable. Choose it again."), "preview_missing", 0);
      const preview = await fetchPrivateImage(signed.downloadUrl, signal);
      if (!isBlur) baseResultBlobRef.current = preview;
      setPreview(preview);
    }
    setCurrentStatus(status);
    setStage("ready");
    setStatusMessage("");
    setError("");
    setRestoreNotice("");
    if (toolContext && previewAnalyticsJobRef.current !== id) {
      previewAnalyticsJobRef.current = id;
      const taskAttemptId = taskAttemptIdRef.current ?? (taskAttemptIdRef.current = createAnalyticsId());
      const exportId = exportIdRef.current ?? (exportIdRef.current = createAnalyticsId());
      captureAnalyticsEvent("preview_ready", { ...toolContext, task_attempt_id: taskAttemptId, export_id: exportId, attempt_number: attemptNumberRef.current || undefined, output_format: "png", image_tier: "preview" });
    }
  }, [isBlur, locale, makeObjectUrl, revokeObjectUrl, setPreview, toolContext]);

  const restoreSavedJob = useCallback(async (id: string, signal: AbortSignal, strength: number) => {
    let status: ImageJobStatus;
    try {
      status = await getImageJobStatus(id, undefined, signal);
    } catch (error) {
      if (!(error instanceof ImageClientError) || error.status !== 404 || !sessionUserId) throw error;
      await claimImageJob(id, newImageOperationId(), signal);
      status = await getImageJobStatus(id, undefined, signal);
    }
    setJobId(id);
    setFromJobStatus(status);
    if (status.state === "awaiting_upload") {
      await cancelImageJob(id, newImageOperationId(), signal).catch(() => undefined);
      clearImageContext();
      setJobId(null);
      setStage("empty");
      setError(tx("The upload did not finish. Choose the photo again to start."));
      return;
    }
    if (status.state === "failed" || status.state === "expired") {
      clearImageContext();
      setJobId(null);
      setStage("empty");
      setError(status.errorCode === "cancelled" ? tx("This upload was cancelled. Choose a photo to try again.") : tx(errorText(new ImageClientError(tx("This image is no longer available. Choose it again to continue."), status.errorCode ?? "job_expired", 410))));
      return;
    }
    if (status.state === "queued" || status.state === "processing") {
      setStatusMessage(status.state === "queued" ? tx("Waiting…") : tx("Processing…"));
      status = await pollImage(id, signal, setFromJobStatus);
      if (status.state !== "ready") throw new ImageClientError(tx(errorText(new ImageClientError(tx("Image processing could not finish. Choose another photo and try again."), status.errorCode ?? "processing_failed", 0))), status.errorCode ?? "processing_failed", 0);
    }
    if (status.state === "ready") await applyReadyPreview(id, status, signal, strength);
  }, [applyReadyPreview, locale, sessionUserId, setFromJobStatus]);

  useEffect(() => {
    if (session.isPending) return;
    const saved = readImageContext();
    if (!saved || saved.action !== action || restoredJobRef.current === saved.jobId) return;
    restoredJobRef.current = saved.jobId;
    setBlurStrength(saved.strength);
    setRestoredFormat(saved.sourceFormat ?? "png");
    setJobId(saved.jobId);
    setStage("processing");
    setStatusMessage(tx("Checking your image…"));
    setRestoreNotice(sessionUserId
      ? tx("Returning to your image…")
      : tx("This saved image is available only in this browser tab. Sign in here to keep it with your account."));
    const controller = new AbortController();
    abortRef.current = controller;
    void restoreSavedJob(saved.jobId, controller.signal, saved.strength).catch((restoreError: unknown) => {
      if (controller.signal.aborted) return;
      if (restoreError instanceof ImageClientError && [401, 403, 404].includes(restoreError.status)) {
        clearImageContext();
        setJobId(null);
        setRestoreNotice("");
        setStage("empty");
        setError(tx("This saved image is unavailable for your account. Choose a photo to start again."));
      } else {
        setStage("error");
        setError(tx(errorText(restoreError)));
      }
      setStatusMessage("");
    });
    return () => {
      controller.abort();
      if (restoredJobRef.current === saved.jobId) restoredJobRef.current = null;
    };
  }, [action, locale, restoreSavedJob, sessionUserId, session.isPending]);

  const startProcessing = useCallback(async () => {
    if (!file || isBusy) return;
    setIsBusy(true);
    setError("");
    setStatusMessage(tx("Preparing upload…"));
    setStage("uploading");
    const taskAttemptId = taskAttemptIdRef.current ?? (taskAttemptIdRef.current = createAnalyticsId());
    const exportId = createAnalyticsId();
    exportIdRef.current = exportId;
    const exportStartedAt = performance.now();
    const exportProperties = {
      ...toolContext,
      task_attempt_id: taskAttemptId,
      export_id: exportId,
      attempt_number: attemptNumberRef.current || undefined,
      input_format: file.type || "unknown",
      input_size_bucket: getInputSizeBucket(file.size),
      output_format: "png" as const,
      image_tier: "preview" as const,
    };
    if (toolContext) captureAnalyticsEvent("export_started", exportProperties);
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      let created = createdJobRef.current;
      let activeJobId = jobId;
      if (activeJobId) {
        const existing = await getImageJobStatus(activeJobId, undefined, controller.signal);
        setFromJobStatus(existing);
        if (existing.state === "ready") {
          await applyReadyPreview(activeJobId, existing, controller.signal, blurStrength);
          if (toolContext) captureAnalyticsEvent("export_completed", { ...exportProperties, duration_ms: Math.round(performance.now() - exportStartedAt), result: "success" });
          return;
        }
        if (existing.state === "queued" || existing.state === "processing") {
          const result = await pollImage(activeJobId, controller.signal, setFromJobStatus);
          if (result.state !== "ready") throw new ImageClientError(tx("We couldn’t process this photo. Try another image."), result.errorCode ?? "processing_failed", 0);
          await applyReadyPreview(activeJobId, result, controller.signal, blurStrength);
          void refreshAccess();
          if (toolContext) captureAnalyticsEvent("export_completed", { ...exportProperties, duration_ms: Math.round(performance.now() - exportStartedAt), result: "success" });
          return;
        }
        if (existing.state === "failed" || existing.state === "expired") {
          activeJobId = null;
          created = null;
          createKeyRef.current = null;
          createdJobRef.current = null;
          submitKeyRef.current = null;
          setJobId(null);
          clearImageContext();
        } else if (existing.state === "awaiting_upload" && !created) {
          await cancelImageJob(activeJobId, newImageOperationId(), controller.signal).catch(() => undefined);
          activeJobId = null;
          createKeyRef.current = null;
          submitKeyRef.current = null;
          setJobId(null);
          clearImageContext();
        }
      }
      if (!created || !activeJobId) {
        const createKey = createKeyRef.current ?? newImageOperationId();
        createKeyRef.current = createKey;
        created = await createImageJob(action, createKey, controller.signal);
        createdJobRef.current = created;
        activeJobId = created.jobId;
        setJobId(created.jobId);
        submitKeyRef.current = newImageOperationId();
        saveContext(created.jobId, blurStrength);
      }
      setStatusMessage(tx("Uploading…"));
      await uploadImage(created, file, controller.signal);
      await submitImageJob(activeJobId, submitKeyRef.current ?? (submitKeyRef.current = newImageOperationId()), controller.signal);
      createKeyRef.current = null;
      setStage("queued");
      setStatusMessage(tx("Waiting…"));
      if (toolContext) captureAnalyticsEvent("task_state_applied", { ...exportProperties, control_key: "portrait-ai-action", control_value: action });
      const result = await pollImage(activeJobId, controller.signal, setFromJobStatus);
      if (result.state !== "ready") throw new ImageClientError(tx(errorText(new ImageClientError(tx("We couldn’t process this photo. Try another image."), result.errorCode ?? "processing_failed", 0))), result.errorCode ?? "processing_failed", 0);
      await applyReadyPreview(activeJobId, result, controller.signal, blurStrength);
      void refreshAccess();
      if (toolContext) captureAnalyticsEvent("export_completed", { ...exportProperties, duration_ms: Math.round(performance.now() - exportStartedAt), result: "success" });
    } catch (processingError) {
      if (controller.signal.aborted || (processingError instanceof DOMException && processingError.name === "AbortError")) return;
      setStage("error");
      setStatusMessage("");
      setError(tx(errorText(processingError)));
      if (toolContext) captureAnalyticsEvent("export_failed", { ...exportProperties, duration_ms: Math.round(performance.now() - exportStartedAt), result: "failure", failure_category: processingError instanceof ImageClientError && ["image_too_large", "upload_too_large"].includes(processingError.code) ? "invalid_image" : "unknown", reason_code: processingError instanceof ImageClientError ? processingError.code : "unknown" });
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
      setIsBusy(false);
    }
  }, [action, applyReadyPreview, blurStrength, file, getImageJobStatus, isBusy, jobId, locale, saveContext, setFromJobStatus, toolContext, refreshAccess]);

  const cancelPendingJob = useCallback(async () => {
    if (!jobId || (stage !== "uploading" && stage !== "queued")) return;
    const pendingId = jobId;
    abortRef.current?.abort();
    setStatusMessage(tx("Cancelling upload…"));
    try {
      await cancelImageJob(pendingId, newImageOperationId());
      clearImageContext();
      createKeyRef.current = null;
      createdJobRef.current = null;
      submitKeyRef.current = null;
      setJobId(null);
      setCurrentStatus(null);
      setStage(file ? "selected" : "empty");
      setStatusMessage("");
      setError(tx("Upload cancelled. You can choose another photo."));
    } catch (cancelError) {
      if (cancelError instanceof ImageClientError && cancelError.status === 409) {
        const status = await getImageJobStatus(pendingId).catch(() => null);
        if (status?.state === "processing" || status?.state === "ready") {
          setFromJobStatus(status);
          setError(tx("Processing has already started, so this image can no longer be cancelled."));
          if (status.state === "ready") {
            const controller = new AbortController();
            await applyReadyPreview(pendingId, status, controller.signal, blurStrength).catch((previewError) => setError(tx(errorText(previewError))));
          }
          return;
        }
      }
      setStage("error");
      setError(tx(errorText(cancelError)));
    } finally {
      setStatusMessage("");
      setIsBusy(false);
    }
  }, [applyReadyPreview, blurStrength, file, jobId, locale, setFromJobStatus, stage]);


  const startOver = useCallback(() => {
    if (stage === "uploading" || stage === "queued") { void cancelPendingJob(); return; }
    abortRef.current?.abort();
    clearImageContext();
    originalFileRef.current = null;
    setFile(null);
    setPreviewDimensions(null);
    setHdDimensions(null);
    revokeObjectUrl(sourceUrlRef.current);
    sourceUrlRef.current = null;
    setSourceUrl(null);
    revokeObjectUrl(resultUrlRef.current);
    resultUrlRef.current = null;
    setResultUrl(null);
    previewBlobRef.current = null;
    baseResultBlobRef.current = null;
    sourceBlobRef.current = null;
    maskBlobRef.current = null;
    setJobId(null);
    createdJobRef.current = null;
    setCurrentStatus(null);
    setStage("empty");
    setStatusMessage("");
    setError("");
    setRestoreNotice("");
    setBlurStrength(DEFAULT_BLUR);
    createKeyRef.current = null;
    submitKeyRef.current = null;
    restoredJobRef.current = null;
  }, [cancelPendingJob, revokeObjectUrl, stage]);


  const handleStrengthChange = useCallback((value: number) => {
    setBlurStrength(value);
    if (jobId) saveContext(jobId, value);
    if (stage !== "ready" || !sourceBlobRef.current || !maskBlobRef.current) return;
    const sequence = ++previewSequenceRef.current;
    void makeBlurPreview(sourceBlobRef.current, maskBlobRef.current, value).then((blob) => {
      if (sequence === previewSequenceRef.current) setPreview(blob);
    }).catch((previewError: unknown) => {
      if (sequence === previewSequenceRef.current) setError(tx(errorText(previewError)));
    });
    if (toolContext) captureAnalyticsEvent("control_changed", { ...toolContext, control_key: "blur-strength", control_value: value });
  }, [jobId, locale, saveContext, setPreview, stage, toolContext]);

  const handlePreviewDownload = useCallback(async () => {
    const blob = previewBlobRef.current;
    if (!blob || (!isBlur && backgroundMode === "image" && !backgroundFile)) return;
    try {
      const source = file ?? { type: `image/${restoredFormat}`, name: `image.${outputExtension(restoredFormat)}` };
      const format = preservedOutputFormat(source, !isBlur && backgroundMode === "transparent");
      const output = await preserveDownloadedFormat(blob, source, !isBlur && backgroundMode === "transparent");
      const url = makeObjectUrl(output);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `${safeBaseName(file?.name ?? "image")}-${isBlur ? "blurred-background" : backgroundMode === "transparent" ? "background-removed" : "new-background"}.${outputExtension(format)}`;
      document.body.append(anchor); anchor.click(); anchor.remove();
      window.setTimeout(() => revokeObjectUrl(url), 60_000);
      if (toolContext) captureAnalyticsEvent("download_clicked", { ...toolContext, task_attempt_id: taskAttemptIdRef.current ?? undefined, export_id: exportIdRef.current ?? undefined, attempt_number: attemptNumberRef.current || undefined, output_format: format, image_tier: "preview" });
    } catch (error) { setError(tx(errorText(error))); }
  }, [backgroundFile, backgroundMode, file, locale, restoredFormat, isBlur, makeObjectUrl, revokeObjectUrl, toolContext]);

  const performHdDownload = useCallback(async () => {
    if (!jobId || (access !== "premium" && access !== "free") || isBusy) return;
    if (!isBlur && backgroundMode === "image" && !backgroundFile) {
      setBackgroundError(tx("Choose a background photo before downloading."));
      return;
    }
    if (!saveContext(jobId, blurStrength)) {
      setError(tx("Keep this tab open while your HD image is prepared."));
    }
    const signalController = new AbortController();
    abortRef.current = signalController;
    setIsBusy(true);
    setError("");
    setStatusMessage(tx("Preparing your HD image…"));
    const taskAttemptId = taskAttemptIdRef.current ?? (taskAttemptIdRef.current = createAnalyticsId());
    const exportId = createAnalyticsId();
    exportIdRef.current = exportId;
    const downloadStartedAt = performance.now();
    try {
      const strength = isBlur ? blurStrength : 0;
      const render = await createImageRender(jobId, strength, newImageOperationId(), signalController.signal);
      await pollRender(jobId, render.renderId, signalController.signal, setFromJobStatus);
      let output: Blob;
      try {
        const signed = await getImageDownload(jobId, "hd", render.renderId, signalController.signal);
        if (!signed.downloadUrl) throw new ImageClientError(tx("This download is unavailable."), "download_failed", 0);
        output = await fetchPrivateImage(signed.downloadUrl, signalController.signal);
      } catch (downloadError) {
        if (!(downloadError instanceof ImageClientError) || downloadError.code !== "download_expired") throw downloadError;
        const renewed = await getImageDownload(jobId, "hd", render.renderId, signalController.signal);
        if (!renewed.downloadUrl) throw new ImageClientError(tx("This download is unavailable."), "download_failed", 0);
        output = await fetchPrivateImage(renewed.downloadUrl, signalController.signal);
      }
      if (!isBlur && backgroundMode === "color") {
        output = await compositePng(output, { mode: "color", color: backgroundColor });
      } else if (!isBlur && backgroundMode === "image" && backgroundFile) {
        output = await compositePng(output, { mode: "image", image: backgroundFile });
      }
      const source = file ?? { type: `image/${restoredFormat}`, name: `image.${outputExtension(restoredFormat)}` };
      const format = preservedOutputFormat(source, !isBlur && backgroundMode === "transparent");
      output = await preserveDownloadedFormat(output, source, !isBlur && backgroundMode === "transparent");
      const url = makeObjectUrl(output);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `${safeBaseName(file?.name ?? "image")}-${isBlur ? "blurred-background" : backgroundMode === "transparent" ? "background-removed" : "new-background"}-hd.${outputExtension(format)}`;
      document.body.append(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => revokeObjectUrl(url), 60_000);
      setStatusMessage(tx("Your HD image is ready."));
      void refreshAccess();
      if (toolContext) captureAnalyticsEvent("download_clicked", { ...toolContext, task_attempt_id: taskAttemptId, export_id: exportId, attempt_number: attemptNumberRef.current || undefined, output_format: format, image_tier: "hd", result: "success", duration_ms: Math.round(performance.now() - downloadStartedAt) });
    } catch (downloadError) {
      if (downloadError instanceof ImageClientError && downloadError.code === "premium_required") {
        clearBillingState();
        setAccess("free");
        setPremiumActive(false);
        setCheckoutMessage("");
        setDialogOpen(true);
      }
      setError(tx(errorText(downloadError)));
      setStatusMessage("");
      if (toolContext && !(downloadError instanceof ImageClientError && downloadError.code === "premium_required") && !signalController.signal.aborted) captureAnalyticsEvent("download_failed", { ...toolContext, task_attempt_id: taskAttemptId, export_id: exportId, attempt_number: attemptNumberRef.current || undefined, output_format: "png", image_tier: "hd", result: "failure", failure_category: "download_error", reason_code: downloadError instanceof ImageClientError ? downloadError.code : "unknown", duration_ms: Math.round(performance.now() - downloadStartedAt) });
    } finally {
      if (abortRef.current === signalController) abortRef.current = null;
      setIsBusy(false);
    }
  }, [restoredFormat, access, backgroundColor, backgroundFile, backgroundMode, blurStrength, file?.name, file?.size, file?.type, isBlur, isBusy, jobId, locale, makeObjectUrl, revokeObjectUrl, saveContext, setFromJobStatus, toolContext, refreshAccess]);

  const handleHdClick = useCallback(() => {
    if (access === "premium" || access === "free") { void performHdDownload(); return; }
    if (access === "signed-out") {
      if (jobId) saveContext(jobId, blurStrength);
      setCheckoutMessage("");
      setDialogOpen(true);
    }
  }, [access, blurStrength, jobId, performHdDownload, saveContext]);

  const startCheckout = (plan: CheckoutOffer) => {
    if (jobId) saveContext(jobId, blurStrength);
    setCheckoutMessage("");
    checkout.start(plan);
  };

  useEffect(() => { if ((billing.data?.aiCreditsRemaining ?? 0) > 0) setDialogOpen(false); }, [billing.data?.aiCreditsRemaining]);

  const [showOriginal, setShowOriginal] = useState(false);
  useEffect(() => { setShowOriginal(false); }, [sourceUrl]);
  const ready = stage === "ready" && resultUrl && previewDimensions && hdDimensions;
  const processing = stage === "uploading" || stage === "queued" || stage === "processing";
  const active = stage !== "empty" || Boolean(jobId);
  const displayUrl = ready && !showOriginal ? resultUrl : sourceUrl;
  const toolName = isBlur ? tx("Blur background") : tx(task.cardTitle);
  const resultAlt = isBlur
    ? tx("Photo with a blurred background")
    : backgroundMode === "transparent"
      ? tx("Photo preview with a transparent background")
      : backgroundMode === "image" && backgroundFile
        ? tx("Photo cutout placed over the selected background image")
        : backgroundMode === "color"
          ? tx("Photo cutout placed over a solid color background")
          : tx("Photo cutout ready for a background image");
  const help = <details className="mt-3 text-xs leading-5 text-[var(--sit-muted)]">
    <summary className="min-h-11 cursor-pointer py-3 underline underline-offset-4">{tx("Help")}</summary>
    <p>{tx("Choose a photo, select Proceed, then download your result.")}</p>
    {currentStatus?.expiresAt && <p className="mt-2">{tx(`Available until ${new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" }).format(new Date(currentStatus.expiresAt))} UTC.`)}</p>}
    <a href="/privacy" target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center underline underline-offset-4">{tx("Privacy")}</a>
  </details>;
  const notices = <>
    {continuityWarning && <p className="mt-2 text-xs leading-5 text-[var(--sit-muted)]" role="status">{continuityWarning}</p>}
    {restoreNotice && ready && <p className="mt-2 text-xs text-[#4264d8]" role="status">{restoreNotice}</p>}
  </>;
  return (
    <section className={active ? "fixed inset-0 z-[70] flex h-[100dvh] w-screen flex-col overflow-hidden bg-[var(--sit-surface)]" : "bg-[var(--sit-surface)] p-4 sm:p-6"} aria-label={toolName} data-portrait-ai-action={action} data-image-stage={stage} data-tool-active={active ? "true" : "false"}>
      {!active ? (
        <div className={`mx-auto max-w-3xl rounded-xl border-2 border-dashed bg-white px-5 py-10 text-center transition-colors sm:py-14 ${isDragging ? "border-[#4264d8]" : "border-[#c5c8bf]"}`}
          onDragOver={(event) => { event.preventDefault(); setIsDragging(true); }} onDragLeave={() => setIsDragging(false)} onDrop={(event) => { event.preventDefault(); setIsDragging(false); acceptFiles(event.dataTransfer.files, "drag_drop"); }}>
          <h2 data-upload-heading className="text-xl font-semibold text-[var(--sit-ink)]">{tx(task.uploadHeading ?? "")}</h2>
          <button type="button" onClick={() => fileInputRef.current?.click()} className="mt-6 min-h-12 rounded-lg bg-[var(--sit-accent)] px-6 text-sm font-semibold text-white hover:bg-[#343934] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8] focus-visible:ring-offset-2">{tx("Select image")}</button>
          <p className="mt-4 text-xs text-[var(--sit-muted)]"><strong>JPG, PNG, WebP</strong> · {tx("up to")} <strong>{tx("10 MB")}</strong> · {tx("8 megapixels")}</p>
          <a href="/privacy" className="mt-3 inline-flex min-h-11 items-center text-xs text-[var(--sit-muted)] underline underline-offset-4">{tx("Privacy")}</a>
          {error && <p className="mt-3 text-sm text-[#8b3528]" role="alert">{error}</p>}
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden md:flex-row" data-ai-workspace>
          <div className="relative flex min-h-0 flex-1 flex-col bg-[#e9eae5]">
            <TaskToolbar locale={locale} title={toolName} fileInputRef={fileInputRef} returnHref={locale === "fr" ? `/fr/${task.slug}` : `/${task.slug}`} openingDisabled={processing || isBusy} onBack={startOver} />
            <div className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden p-4 md:p-8" aria-busy={processing} data-image-frame data-clarity-mask="true">
              {displayUrl ? <img src={displayUrl} alt={ready && !showOriginal ? resultAlt : tx("Selected photo")} className="h-full w-full object-contain" style={ready && !showOriginal && !isBlur && backgroundMode === "transparent" ? checkerboardStyle() : undefined} /> : <p className="p-4 text-sm text-[var(--sit-muted)]" role="status">{restoreNotice || tx("Restoring your image…")}</p>}
              {processing && <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-white/80" role="status" aria-live="polite">
                <svg aria-hidden="true" viewBox="0 0 48 48" className="h-14 w-14 animate-spin motion-reduce:animate-none" fill="none"><circle cx="24" cy="24" r="20" stroke="#cfd1c9" strokeWidth="4" /><path d="M24 4a20 20 0 0 1 20 20" stroke="#4264d8" strokeWidth="4" strokeLinecap="round" /></svg>
                <span className="text-sm font-semibold text-[var(--sit-ink)]">{tx("Processing image…")}</span>
              </div>}
            </div>
            {file?.name && <p className="shrink-0 truncate px-4 pb-3 text-xs text-[var(--sit-muted)]" title={file.name} data-image-filename data-clarity-mask="true">{file.name}</p>}
          </div>
          <aside className={`flex min-h-0 w-full shrink-0 flex-col md:h-full md:max-h-none md:w-[300px] ${ready ? "max-h-[48dvh]" : "max-h-[min(34dvh,260px)]"}`} aria-label={tx("Image actions")}>
            {ready ? <div className="flex min-h-0 flex-1 flex-col border-t border-[var(--sit-line)] bg-white md:border-l md:border-t-0">
              <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-3 pb-0 md:p-4">
                <h2 className="text-sm font-semibold text-[var(--sit-ink)]">{tx("Image ready")}</h2>
                {sourceUrl && <div className="mt-2 flex gap-1" role="group" aria-label={tx("Compare image")}>
                  {[false, true].map((original) => <button key={String(original)} type="button" aria-pressed={showOriginal === original} onClick={() => setShowOriginal(original)} className={`min-h-11 flex-1 rounded-md px-3 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8] ${showOriginal === original ? "bg-[var(--sit-accent)] text-white" : "bg-[#f0f1ed] text-[var(--sit-ink)] hover:bg-[#e5e6e0]"}`}>{original ? tx("Original") : tx("Result")}</button>)}
                </div>}
                {!isBlur && <fieldset className="mt-4 rounded-lg border border-[var(--sit-line)] p-3">
                  <legend className="px-1 text-xs font-semibold text-[var(--sit-ink)]">{tx("Background")}</legend>
                  <div className="grid grid-cols-2 gap-2" role="group" aria-label={tx("Choose background type")}>
                    {([
                      ["transparent", "Transparent"],
                      ["color", "Solid color"],
                      ["image", "Photo"],
                    ] as const).map(([mode, label]) => <button key={mode} type="button" aria-pressed={backgroundMode === mode} onClick={() => { setBackgroundMode(mode); setShowOriginal(false); setBackgroundError(""); }} className={`min-h-11 rounded-md border px-2 text-xs font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8] ${backgroundMode === mode ? "border-[#4264d8] bg-[#eef1ff] text-[#2f469c]" : "border-[var(--sit-line)] bg-white text-[var(--sit-ink)] hover:bg-[var(--sit-paper)]"}`}>{tx(label)}</button>)}
                  </div>
                  {backgroundMode === "color" && <label className="mt-3 flex min-h-11 items-center justify-between gap-3 text-xs font-medium text-[var(--sit-ink)]">{tx("Background color")} <input aria-label={tx("Background color")} type="color" value={backgroundColor} onChange={(event) => { setBackgroundColor(event.currentTarget.value); setShowOriginal(false); }} className="h-10 w-14 cursor-pointer rounded border border-[var(--sit-line)] bg-white p-1" /></label>}
                  {backgroundMode === "image" && <div className="mt-3">
                    <button type="button" onClick={() => backgroundInputRef.current?.click()} className="min-h-11 w-full rounded-md border border-[#cfd1c9] px-3 text-xs font-semibold text-[var(--sit-ink)] hover:bg-[var(--sit-paper)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8]">{backgroundFile ? tx("Choose a different background photo") : tx("Choose background photo")}</button>
                    <p className="mt-2 break-words text-[11px] leading-4 text-[var(--sit-muted)]">{backgroundFile ? backgroundFile.name : tx("JPG, PNG, or WebP · up to 10 MB and 8 megapixels")}</p>
                  </div>}
                  {backgroundError && <p className="mt-2 text-xs text-[#8b3528]" role="alert">{backgroundError}</p>}
                </fieldset>}
                {isBlur && <div className="mt-3">
                  <div className="flex items-center justify-between gap-3 text-sm font-medium text-[var(--sit-ink)]"><label htmlFor={`${task.slug}-blur-strength`}>{tx("Blur strength")}</label><span className="tabular-nums">{blurStrength}</span></div>
                  <input id={`${task.slug}-blur-strength`} type="range" min={MIN_BLUR} max={MAX_BLUR} step="1" value={blurStrength} onChange={(event) => { setShowOriginal(false); handleStrengthChange(Number(event.currentTarget.value)); }} className="min-h-11 w-full accent-[#4264d8]" aria-valuetext={tx(`${blurStrength} of 40 blur strength`)} />
                </div>}
                {premiumActive && allowanceText && <p className="mt-2 text-xs leading-5 text-[var(--sit-muted)]">{allowanceText}</p>}
                {statusMessage && <p className="mt-2 text-sm text-[#4264d8]" role="status" aria-live="polite">{statusMessage}</p>}
                {error && <p className="mt-2 text-xs text-[#8b3528]" role="alert">{error}</p>}
                {notices}{help}
              </div>
              <div className="shrink-0 p-3 pt-0 md:p-4 md:pt-0 [&>section]:mt-3">
                <DownloadOptions previewDimensions={previewDimensions} hdDimensions={hdDimensions} access={access} busy={isBusy} previewReady={Boolean(resultUrl) && (isBlur || backgroundMode !== "image" || Boolean(backgroundFile))} onPreviewDownload={handlePreviewDownload} onHdDownload={handleHdClick} onRetryAccess={() => void refreshAccess()} />
              </div>
            </div> : <PanelShell action={processing ? tx("Processing…") : stage === "error" ? tx("Try again") : tx("Proceed")} onAction={() => void startProcessing()} busy={processing || isBusy || !sourceUrl} error={error}>
              <h2 className="text-sm font-semibold text-[var(--sit-ink)]">{toolName}</h2>
              <p className="mt-2 text-xs text-[var(--sit-muted)]">{tx("Output:")} <strong>{outputExtension(preservedOutputFormat(file ?? { type: `image/${restoredFormat}`, name: "image" }, !isBlur && backgroundMode === "transparent")).toUpperCase()}</strong></p>
              {(stage === "uploading" || stage === "queued") && jobId && <button type="button" onClick={() => void cancelPendingJob()} className="mt-2 min-h-11 rounded-md border border-[#cfd1c9] px-3 text-sm font-medium text-[var(--sit-ink)] hover:bg-[var(--sit-paper)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8]">{tx("Cancel upload")}</button>}
              {notices}{help}
            </PanelShell>}
          </aside>
        </div>
      )}
      <input ref={fileInputRef} type="file" multiple accept="image/jpeg,image/png,image/webp" onChange={(event) => { acceptFiles(event.currentTarget.files, "file_picker"); event.currentTarget.value = ""; }} className="sr-only" aria-label={tx("Choose a JPG, PNG, or WebP photo")} />
      <input ref={backgroundInputRef} type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => { void acceptBackgroundFile(event.currentTarget.files?.[0]); event.currentTarget.value = ""; }} className="sr-only" aria-label={tx("Choose a JPG, PNG, or WebP background photo")} />
      <PremiumDialog locale={locale} previewUrl={resultUrl} dimensions={hdDimensions} onFreePreview={handlePreviewDownload} monthlyResetAt={billing.data?.premiumActive ? billing.data.usage.resetsAt : null} subscriptionBlocked={Boolean(billing.data?.premiumActive || billing.data?.checkoutBlocked)} subscriptionNeedsAttention={Boolean(billing.data?.checkoutBlocked && !billing.data?.premiumActive)} open={dialogOpen} onOpenChange={setDialogOpen} onCheckout={(plan) => void startCheckout(plan)} busy={checkout.busy} message={checkout.message || checkoutMessage} context={{ source: "portrait_hd", toolId: task.slug }} checkoutEnabled={checkoutEnabled} />
    </section>
  );
}
