"use client";

import { checkoutErrorMessage } from "@/lib/premium-messages";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ToolDefinition, PortraitAIAction } from "@/lib/tools";
import { captureAnalyticsEvent, getToolAnalyticsContext } from "@/lib/analytics";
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
import { clearImageContext, imageToolPath, readImageContext, saveImageContext } from "@/lib/image-session";
import { makeBlurPreview, makeCutoutPreview, prepareLocalPreview } from "@/lib/image-preview";
import { useBillingState, clearBillingState } from "@/lib/billing-state";
import type { PremiumPlan } from "@/lib/premium-pricing";
import DownloadOptions from "./DownloadOptions";
import PremiumDialog from "./PremiumDialog";

const MAX_FILE_BYTES = 10 * 1024 * 1024;
const MAX_SOURCE_PIXELS = 8_000_000;
const MAX_SOURCE_EDGE = 8_192;
const MIN_BLUR = 0;
const MAX_BLUR = 40;
const DEFAULT_BLUR = 20;

type Stage = "empty" | "selected" | "uploading" | "queued" | "processing" | "ready" | "error";
type AccessState = "checking" | "signed-out" | "free" | "premium" | "unavailable";

interface Props { task: ToolDefinition; action: PortraitAIAction }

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
    if (error.code === "premium_required") return "Get Premium to download at the original size. Your free preview is still available.";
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

export function PortraitAIImageTool({ task, action }: Props) {
  const toolContext = useMemo(() => getToolAnalyticsContext(task), [task]);
  const isBlur = action === "blur-background";
  const billing = useBillingState();
  const session = billing.session;
  const checkoutEnabled = billing.data?.checkoutEnabled === true;
  const sessionUserId = session.data?.user.id ?? null;
  const [file, setFile] = useState<File | null>(null);
  const [sourceUrl, setSourceUrl] = useState<string | null>(null);
  const [previewDimensions, setPreviewDimensions] = useState<ImageDimensions | null>(null);
  const [hdDimensions, setHdDimensions] = useState<ImageDimensions | null>(null);
  const [resultUrl, setResultUrl] = useState<string | null>(null);
  const [stage, setStage] = useState<Stage>("empty");
  const [jobId, setJobId] = useState<string | null>(null);
  const [blurStrength, setBlurStrength] = useState(DEFAULT_BLUR);
  const [statusMessage, setStatusMessage] = useState("");
  const [error, setError] = useState("");
  const [continuityWarning, setContinuityWarning] = useState("");
  const [access, setAccess] = useState<AccessState>("checking");
  const [premiumActive, setPremiumActive] = useState(false);
  const [allowanceText, setAllowanceText] = useState("");
  const [isBusy, setIsBusy] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [checkoutBusy, setCheckoutBusy] = useState(false);
  const [checkoutMessage, setCheckoutMessage] = useState("");
  const [isDragging, setIsDragging] = useState(false);
  const [currentStatus, setCurrentStatus] = useState<ImageJobStatus | null>(null);
  const [restoreNotice, setRestoreNotice] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const createKeyRef = useRef<string | null>(null);
  const restoredJobRef = useRef<string | null>(null);
  const previewSequenceRef = useRef(0);
  const sourceUrlRef = useRef<string | null>(null);
  const resultUrlRef = useRef<string | null>(null);
  const originalFileRef = useRef<File | null>(null);
  const sourceBlobRef = useRef<Blob | null>(null);
  const maskBlobRef = useRef<Blob | null>(null);
  const previewBlobRef = useRef<Blob | null>(null);
  const objectUrlsRef = useRef(new Set<string>());
  const premiumConfirmedRef = useRef(false);
  const previewAnalyticsJobRef = useRef<string | null>(null);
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
    const saved = saveImageContext({ jobId: id, action, strength });
    setContinuityWarning(saved ? "" : "Keep this tab open. Your browser couldn’t save the image for your return from sign-in or checkout.");
    return saved;
  }, [action, blurStrength]);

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
    setAccess(billing.error ? "unavailable" : status.premiumActive ? "premium" : "free");
    setPremiumActive(status.premiumActive && !billing.error);
    setAllowanceText(status.premiumActive ? `${status.usage.remaining} of ${status.usage.total} AI jobs remain this billing month.` : "");
    if (status.premiumActive && !premiumConfirmedRef.current) {
      premiumConfirmedRef.current = true;
      if (toolContext) captureAnalyticsEvent("subscription_confirmed", { ...toolContext, ...(status.plan ? { plan: status.plan } : {}) });
    }
  }, [billing.data, billing.error, session.data?.user.id, session.isPending, toolContext]);

  const acceptFile = useCallback(async (selected: File) => {
    setError("");
    setStatusMessage("");
    if (!selected.type || !["image/jpeg", "image/png", "image/webp"].includes(selected.type.toLowerCase())) {
      setError("Choose a static JPG, PNG, or WebP photo.");
      return;
    }
    if (selected.size > MAX_FILE_BYTES) {
      setError("Choose a photo smaller than 10 MB.");
      return;
    }
    let bitmap: ImageBitmap;
    try { bitmap = await createImageBitmap(selected); }
    catch { setError("This photo could not be opened. Try a JPG, PNG, or WebP image."); return; }
    const width = bitmap.width;
    const height = bitmap.height;
    bitmap.close();
    if (!width || !height || width * height > MAX_SOURCE_PIXELS || Math.max(width, height) > MAX_SOURCE_EDGE) {
      setError("Choose an image up to 8 megapixels with an edge no longer than 8,192 pixels.");
      return;
    }
    revokeObjectUrl(sourceUrlRef.current);
    const url = makeObjectUrl(selected);
    sourceUrlRef.current = url;
    originalFileRef.current = selected;
    setFile(selected);
    setSourceUrl(url);
    setPreviewDimensions(null);
    setHdDimensions(null);
    revokeObjectUrl(resultUrlRef.current);
    resultUrlRef.current = null;
    setResultUrl(null);
    previewBlobRef.current = null;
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
    if (toolContext) {
      captureAnalyticsEvent("upload_started", toolContext);
      captureAnalyticsEvent("image_loaded", toolContext);
    }
  }, [makeObjectUrl, revokeObjectUrl, toolContext]);

  const acceptFiles = useCallback((files: FileList | null) => {
    if (!files?.length) return;
    if (files.length > 1) {
      setError("Choose one image at a time.");
      return;
    }
    void acceptFile(files[0]);
  }, [acceptFile]);

  const setFromJobStatus = useCallback((status: ImageJobStatus) => {
    setCurrentStatus(status);
    if (status.previewDimensions) setPreviewDimensions(status.previewDimensions);
    if (status.hdDimensions) setHdDimensions(status.hdDimensions);
    if (status.state === "queued") { setStage("queued"); setStatusMessage("Waiting…"); }
    else if (status.state === "processing") { setStage("processing"); setStatusMessage("Processing…"); }
  }, []);

  const applyReadyPreview = useCallback(async (id: string, status: ImageJobStatus, signal: AbortSignal, strength: number) => {
    if (!status.previewDimensions || !status.hdDimensions) throw new ImageClientError("This image result is incomplete. Choose it again.", "preview_missing", 0);
    const signed = await getImageDownload(id, "preview", undefined, signal);
    setPreviewDimensions(signed.dimensions);
    setHdDimensions(status.hdDimensions);
    if (isBlur || signed.clientPreview) {
      if (!signed.sourceUrl || !signed.maskUrl) throw new ImageClientError("This blur preview is unavailable. Choose the image again.", "preview_missing", 0);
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
      setPreview(preview);
    } else {
      if (!signed.downloadUrl) throw new ImageClientError("This image is unavailable. Choose it again.", "preview_missing", 0);
      const preview = await fetchPrivateImage(signed.downloadUrl, signal);
      setPreview(preview);
    }
    setCurrentStatus(status);
    setStage("ready");
    setStatusMessage("");
    setError("");
    setRestoreNotice("");
    if (toolContext && previewAnalyticsJobRef.current !== id) {
      previewAnalyticsJobRef.current = id;
      captureAnalyticsEvent("preview_ready", { ...toolContext, output_format: "png", image_tier: "preview" });
    }
  }, [isBlur, makeObjectUrl, revokeObjectUrl, setPreview, toolContext]);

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
      setError("The upload did not finish. Choose the photo again to start.");
      return;
    }
    if (status.state === "failed" || status.state === "expired") {
      clearImageContext();
      setJobId(null);
      setStage("empty");
      setError(status.errorCode === "cancelled" ? "This upload was cancelled. Choose a photo to try again." : errorText(new ImageClientError("This image is no longer available. Choose it again to continue.", status.errorCode ?? "job_expired", 410)));
      return;
    }
    if (status.state === "queued" || status.state === "processing") {
      setStatusMessage(status.state === "queued" ? "Waiting…" : "Processing…");
      status = await pollImage(id, signal, setFromJobStatus);
      if (status.state !== "ready") throw new ImageClientError(errorText(new ImageClientError("Image processing could not finish. Choose another photo and try again.", status.errorCode ?? "processing_failed", 0)), status.errorCode ?? "processing_failed", 0);
    }
    if (status.state === "ready") await applyReadyPreview(id, status, signal, strength);
  }, [applyReadyPreview, sessionUserId, setFromJobStatus]);

  useEffect(() => {
    if (session.isPending) return;
    const saved = readImageContext();
    if (!saved || saved.action !== action || restoredJobRef.current === saved.jobId) return;
    restoredJobRef.current = saved.jobId;
    setBlurStrength(saved.strength);
    setJobId(saved.jobId);
    setStage("processing");
    setStatusMessage("Checking your image…");
    setRestoreNotice(sessionUserId
      ? "Returning to your image…"
      : "This saved image is available only in this browser tab. Sign in here to keep it with your account.");
    const controller = new AbortController();
    abortRef.current = controller;
    void restoreSavedJob(saved.jobId, controller.signal, saved.strength).catch((restoreError: unknown) => {
      if (controller.signal.aborted) return;
      if (restoreError instanceof ImageClientError && [401, 403, 404].includes(restoreError.status)) {
        clearImageContext();
        setJobId(null);
        setRestoreNotice("");
        setStage("empty");
        setError("This saved image is unavailable for your account. Choose a photo to start again.");
      } else {
        setStage("error");
        setError(errorText(restoreError));
      }
      setStatusMessage("");
    });
    return () => {
      controller.abort();
      if (restoredJobRef.current === saved.jobId) restoredJobRef.current = null;
    };
  }, [action, restoreSavedJob, sessionUserId, session.isPending]);

  const startProcessing = useCallback(async () => {
    if (!file || isBusy) return;
    setIsBusy(true);
    setError("");
    setStatusMessage("Preparing upload…");
    setStage("uploading");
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
          return;
        }
        if (existing.state === "queued" || existing.state === "processing") {
          const result = await pollImage(activeJobId, controller.signal, setFromJobStatus);
          if (result.state !== "ready") throw new ImageClientError("We couldn’t process this photo. Try another image.", result.errorCode ?? "processing_failed", 0);
          await applyReadyPreview(activeJobId, result, controller.signal, blurStrength);
      void refreshAccess();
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
      setStatusMessage("Uploading…");
      await uploadImage(created, file, controller.signal);
      await submitImageJob(activeJobId, submitKeyRef.current ?? (submitKeyRef.current = newImageOperationId()), controller.signal);
      createKeyRef.current = null;
      setStage("queued");
      setStatusMessage("Waiting…");
      if (toolContext) captureAnalyticsEvent("task_state_applied", { ...toolContext, control_key: "portrait-ai-action", control_value: action });
      const result = await pollImage(activeJobId, controller.signal, setFromJobStatus);
      if (result.state !== "ready") throw new ImageClientError(errorText(new ImageClientError("We couldn’t process this photo. Try another image.", result.errorCode ?? "processing_failed", 0)), result.errorCode ?? "processing_failed", 0);
      await applyReadyPreview(activeJobId, result, controller.signal, blurStrength);
      void refreshAccess();
      if (toolContext) captureAnalyticsEvent("export_completed", { ...toolContext, output_format: "png", result: "success" });
    } catch (processingError) {
      if (controller.signal.aborted || (processingError instanceof DOMException && processingError.name === "AbortError")) return;
      setStage("error");
      setStatusMessage("");
      setError(errorText(processingError));
      if (toolContext) captureAnalyticsEvent("export_failed", { ...toolContext, output_format: "png", result: "failure", failure_category: "unknown" });
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
      setIsBusy(false);
    }
  }, [action, applyReadyPreview, blurStrength, file, getImageJobStatus, isBusy, jobId, saveContext, setFromJobStatus, toolContext, refreshAccess]);

  const cancelPendingJob = useCallback(async () => {
    if (!jobId || (stage !== "uploading" && stage !== "queued")) return;
    const pendingId = jobId;
    abortRef.current?.abort();
    setStatusMessage("Cancelling upload…");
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
      setError("Upload cancelled. You can choose another photo.");
    } catch (cancelError) {
      if (cancelError instanceof ImageClientError && cancelError.status === 409) {
        const status = await getImageJobStatus(pendingId).catch(() => null);
        if (status?.state === "processing" || status?.state === "ready") {
          setFromJobStatus(status);
          setError("Processing has already started, so this image can no longer be cancelled.");
          if (status.state === "ready") {
            const controller = new AbortController();
            await applyReadyPreview(pendingId, status, controller.signal, blurStrength).catch((previewError) => setError(errorText(previewError)));
          }
          return;
        }
      }
      setStage("error");
      setError(errorText(cancelError));
    } finally {
      setStatusMessage("");
      setIsBusy(false);
    }
  }, [applyReadyPreview, blurStrength, file, jobId, setFromJobStatus, stage]);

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
      if (sequence === previewSequenceRef.current) setError(errorText(previewError));
    });
    if (toolContext) captureAnalyticsEvent("control_changed", { ...toolContext, control_key: "blur-strength", control_value: value });
  }, [jobId, saveContext, setPreview, stage, toolContext]);

  const handlePreviewDownload = useCallback(() => {
    const blob = previewBlobRef.current;
    if (!blob) return;
    const url = makeObjectUrl(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${safeBaseName(file?.name ?? "image")}-${isBlur ? "blurred-background" : "background-removed"}.png`;
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => revokeObjectUrl(url), 60_000);
    if (toolContext) captureAnalyticsEvent("download_clicked", { ...toolContext, output_format: "png", image_tier: "preview" });
  }, [file?.name, isBlur, makeObjectUrl, revokeObjectUrl, toolContext]);

  const signInForImage = useCallback(() => {
    if (jobId) saveContext(jobId, blurStrength);
    const returnTo = imageToolPath(action);
    window.location.assign(`/sign-in?${new URLSearchParams({ returnTo }).toString()}`);
  }, [action, blurStrength, jobId, saveContext]);

  const performHdDownload = useCallback(async () => {
    if (!jobId || access !== "premium" || isBusy) return;
    if (!saveContext(jobId, blurStrength)) {
      setError("Keep this tab open while your HD image is prepared.");
    }
    const signalController = new AbortController();
    abortRef.current = signalController;
    setIsBusy(true);
    setError("");
    setStatusMessage("Preparing your HD image…");
    try {
      const strength = isBlur ? blurStrength : 0;
      const render = await createImageRender(jobId, strength, newImageOperationId(), signalController.signal);
      await pollRender(jobId, render.renderId, signalController.signal, setFromJobStatus);
      let output: Blob;
      try {
        const signed = await getImageDownload(jobId, "hd", render.renderId, signalController.signal);
        if (!signed.downloadUrl) throw new ImageClientError("This download is unavailable.", "download_failed", 0);
        output = await fetchPrivateImage(signed.downloadUrl, signalController.signal);
      } catch (downloadError) {
        if (!(downloadError instanceof ImageClientError) || downloadError.code !== "download_expired") throw downloadError;
        const renewed = await getImageDownload(jobId, "hd", render.renderId, signalController.signal);
        if (!renewed.downloadUrl) throw new ImageClientError("This download is unavailable.", "download_failed", 0);
        output = await fetchPrivateImage(renewed.downloadUrl, signalController.signal);
      }
      const url = makeObjectUrl(output);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `${safeBaseName(file?.name ?? "image")}-${isBlur ? "blurred-background" : "background-removed"}-hd.png`;
      document.body.append(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => revokeObjectUrl(url), 60_000);
      setStatusMessage("Your HD image is ready.");
      void refreshAccess();
      if (toolContext) captureAnalyticsEvent("download_clicked", { ...toolContext, output_format: "png", image_tier: "hd" });
    } catch (downloadError) {
      if (downloadError instanceof ImageClientError && downloadError.code === "premium_required") {
        clearBillingState();
        setAccess("free");
        setPremiumActive(false);
        setCheckoutMessage("");
        setDialogOpen(true);
      }
      setError(errorText(downloadError));
      setStatusMessage("");
    } finally {
      if (abortRef.current === signalController) abortRef.current = null;
      setIsBusy(false);
    }
  }, [access, blurStrength, file?.name, isBlur, isBusy, jobId, makeObjectUrl, revokeObjectUrl, saveContext, setFromJobStatus, toolContext, refreshAccess]);

  const handleHdClick = useCallback(() => {
    if (access === "signed-out") { signInForImage(); return; }
    if (access === "premium") { void performHdDownload(); return; }
    if (access === "free") {
      if (jobId) saveContext(jobId, blurStrength);
      setCheckoutMessage("");
      setDialogOpen(true);
    }
  }, [access, blurStrength, jobId, performHdDownload, saveContext, signInForImage]);

  const startCheckout = useCallback(async (plan: PremiumPlan) => {
    if (!session.data?.user) { signInForImage(); return; }
    setCheckoutBusy(true);
    setCheckoutMessage("");
    try {
      if (jobId && !saveContext(jobId, blurStrength)) throw new Error("Keep this tab open while you complete checkout.");
      const response = await fetch("/api/billing/checkout", {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
        headers: { "Content-Type": "application/json", "Idempotency-Key": newImageOperationId() },
        body: JSON.stringify({ plan }),
      });
      const body = await response.json();
      if (!response.ok || typeof body?.data?.checkoutUrl !== "string") throw new Error(checkoutErrorMessage(body));
      const checkout = new URL(body.data.checkoutUrl);
      if (checkout.protocol !== "https:" || !["test.checkout.dodopayments.com", "checkout.dodopayments.com"].includes(checkout.hostname)) throw new Error("The checkout link could not be verified.");
      setDialogOpen(false);
      window.location.assign(checkout.href);
    } catch (checkoutError) {
      setCheckoutMessage(checkoutError instanceof Error && !(checkoutError instanceof TypeError) ? checkoutError.message : checkoutErrorMessage());
      setCheckoutBusy(false);
    }
  }, [blurStrength, jobId, saveContext, session.data?.user, signInForImage]);

  const ready = stage === "ready" && resultUrl && previewDimensions && hdDimensions;
  const busyLabel = stage === "uploading" || stage === "queued" || stage === "processing" || isBusy;
  return (
    <section className="min-h-[500px] bg-[#f5f5f2] p-4 sm:p-8" aria-labelledby={`${task.slug}-upload-heading`} data-portrait-ai-action={action} data-image-stage={stage}>
      <div className="mx-auto max-w-5xl">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <h2 id={`${task.slug}-upload-heading`} data-upload-heading className="mt-1 text-xl font-semibold tracking-[-0.03em] text-[#1e211e]">{stage === "empty" ? task.uploadHeading : file?.name ?? "Your image"}</h2>
          {(file || jobId) && stage !== "uploading" && stage !== "queued" && stage !== "processing" && (
            <button type="button" onClick={startOver} className="min-h-11 rounded-lg border border-[#cfd1c9] bg-white px-3 text-sm font-medium text-[#343934] hover:border-[#1e211e] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8]">Choose another photo</button>
          )}
        </div>

        {stage === "empty" && !jobId ? (
          <div
            className={`rounded-xl border-2 border-dashed bg-white px-5 py-10 text-center transition-colors sm:px-10 sm:py-14 ${isDragging ? "border-[#4264d8] bg-[#f7f8ff]" : "border-[#c5c8bf]"}`}
            onDragOver={(event) => { event.preventDefault(); setIsDragging(true); }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(event) => { event.preventDefault(); setIsDragging(false); acceptFiles(event.dataTransfer.files); }}
          >
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#eff0eb] text-[#343934]" aria-hidden="true">
              <svg viewBox="0 0 24 24" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth="1.7"><path d="M12 16V4m0 0L7.5 8.5M12 4l4.5 4.5M5 14v5h14v-5" strokeLinecap="round" strokeLinejoin="round" /></svg>
            </div>
            <h3 className="mt-4 text-lg font-semibold text-[#252925]">Choose a photo</h3>
            <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-[#626760]">{isBlur ? "Create a free preview, then adjust the blur before you download." : "Remove the background and preview a transparent PNG."}</p>
            <button type="button" onClick={() => fileInputRef.current?.click()} className="mt-6 min-h-12 rounded-lg bg-[#1e211e] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#343934] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8] focus-visible:ring-offset-2">Choose photo</button>
            <p className="mt-4 text-xs text-[#73776f]"><strong className="font-semibold">JPG, PNG, WebP</strong> · up to <strong className="font-semibold">10 MB</strong> · 8 megapixels</p>
          </div>
        ) : (
          <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_300px]">
            <div className="rounded-xl border border-[#d9dad4] bg-white p-3 sm:p-4">
              {ready ? sourceUrl ? (
                <div className="grid grid-cols-2 gap-3">
                  <figure>
                    <figcaption className="mb-2 flex items-center justify-between gap-2 text-xs font-semibold text-[#626760]"><span>Original</span></figcaption>
                    <div className="flex w-full items-center justify-center overflow-hidden rounded-lg bg-[#eeefea]" style={{aspectRatio: `${hdDimensions.width} / ${hdDimensions.height}`}}><img src={sourceUrl} alt="Original photo" className="h-full w-full object-contain" /></div>
                  </figure>
                  <figure>
                    <figcaption className="mb-2 flex items-center justify-between gap-2 text-xs font-semibold text-[#626760]"><span>{isBlur ? "Blurred" : "Background removed"}</span></figcaption>
                    <div className="flex w-full items-center justify-center overflow-hidden rounded-lg" style={{...(isBlur ? { backgroundColor: "#eeefea" } : checkerboardStyle()), aspectRatio: `${previewDimensions.width} / ${previewDimensions.height}`}}><img src={resultUrl} alt={isBlur ? "Photo with a blurred background" : "Photo preview with background removed"} className="h-full w-full object-contain" /></div>
                  </figure>
                </div>
              ) : (
                <figure>
                  <figcaption className="mb-2 flex items-center justify-between gap-2 text-xs font-semibold text-[#626760]"><span>Transparent cutout</span></figcaption>
                  <div className="flex w-full items-center justify-center overflow-hidden rounded-lg" style={{...checkerboardStyle(), aspectRatio: `${previewDimensions.width} / ${previewDimensions.height}`}}><img src={resultUrl} alt="Photo preview with background removed" className="h-full w-full object-contain" /></div>
                </figure>
              ) : sourceUrl ? (
                <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(220px,0.75fr)]">
                  <div className="flex min-h-[270px] items-center justify-center overflow-hidden rounded-lg bg-[#eeefea] sm:min-h-[360px]"><img src={sourceUrl} alt="Selected photo" className="max-h-[480px] w-full object-contain" /></div>
                  <div className="flex flex-col justify-between rounded-lg bg-[#f6f6f3] p-4">
                    <div><p className="break-words text-sm font-medium text-[#252925]">{file?.name}</p><p className="mt-2 text-sm text-[#626760]">{isBlur ? "Create a preview, then adjust the blur." : "Try a free preview. Choose HD to download at original size."}</p><p className="mt-2 text-xs text-[#73776f]">{Math.max(1, Math.round((file?.size ?? 0) / 1024))} KB</p></div>
                    {(stage === "selected" || stage === "error") && <button type="button" onClick={() => void startProcessing()} disabled={busyLabel} className="mt-6 min-h-12 rounded-lg bg-[#1e211e] px-4 text-sm font-semibold text-white hover:bg-[#343934] disabled:cursor-wait disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8]">{stage === "error" && jobId ? "Try this photo again" : "Create free preview"}</button>}
                  </div>
                </div>
              ) : (
                <div className="rounded-xl bg-white p-5 text-sm leading-6 text-[#626760]" role="status">{statusMessage || restoreNotice || "Restoring your image…"}</div>
              )}
            </div>

            <aside className="rounded-xl border border-[#d9dad4] bg-white p-4 sm:p-5">
              {ready ? (
                <>
                  <h3 className="text-sm font-semibold text-[#343934]">Your preview is ready</h3>
                  <p className="mt-2 text-sm leading-6 text-[#626760]"><strong className="font-semibold">Preview</strong> is free. <strong className="font-semibold">HD</strong> keeps your photo’s original size.</p>
                  {isBlur && <div className="mt-5">
                    <div className="flex items-center justify-between gap-3 text-sm font-medium text-[#343934]"><label htmlFor={`${task.slug}-blur-strength`}>Blur strength</label><span className="tabular-nums">{blurStrength}</span></div>
                    <input id={`${task.slug}-blur-strength`} type="range" min={MIN_BLUR} max={MAX_BLUR} step="1" value={blurStrength} onChange={(event) => handleStrengthChange(Number(event.currentTarget.value))} className="mt-3 min-h-11 w-full accent-[#4264d8]" aria-valuetext={`${blurStrength} of 40 blur strength`} />
                    <div className="flex justify-between text-xs text-[#73776f]"><span>Original</span><span>Strong</span></div>
                  </div>}
                  <DownloadOptions
                    previewDimensions={previewDimensions}
                    hdDimensions={hdDimensions}
                    access={access}
                    busy={isBusy}
                    previewReady={Boolean(resultUrl)}
                    onPreviewDownload={handlePreviewDownload}
                    onHdDownload={handleHdClick}
                    onRetryAccess={() => void refreshAccess()}
                  />
                  {premiumActive && allowanceText && <p className="mt-3 text-xs leading-5 text-[#626760]">{allowanceText}</p>}
                  {currentStatus?.expiresAt && <p className="mt-3 text-xs leading-5 text-[#73776f]">This image is kept until {new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" }).format(new Date(currentStatus.expiresAt))} UTC.</p>}
                  {statusMessage && <p className="mt-3 text-sm text-[#4264d8]" role="status" aria-live="polite">{statusMessage}</p>}
                </>
              ) : (stage === "uploading" || stage === "queued" || stage === "processing" || !sourceUrl) ? (
                <>
                  <h3 className="text-sm font-semibold text-[#343934]">{stage === "uploading" ? "Uploading photo" : stage === "queued" ? "In the queue" : "Creating your preview"}</h3>
                  <p className="mt-2 text-sm leading-6 text-[#626760]" role="status" aria-live="polite">{statusMessage || restoreNotice || "Checking your image…"}</p>
                  <p className="mt-3 text-xs leading-5 text-[#73776f]">Your photo is uploaded securely for processing and automatically removed within 24 hours.</p>
                  {(stage === "uploading" || stage === "queued") && jobId && <button type="button" onClick={() => void cancelPendingJob()} className="mt-5 min-h-11 w-full rounded-lg border border-[#cfd1c9] px-4 text-sm font-medium text-[#343934] hover:bg-[#f6f6f3] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8]">Cancel upload</button>}
                </>
              ) : (
                <>
                  <h3 className="text-sm font-semibold text-[#343934]">A free preview first</h3>
                  <p className="mt-2 text-sm leading-6 text-[#626760]">Try a <strong className="font-semibold">free preview</strong>. Download at <strong className="font-semibold">original size</strong> with Premium.</p>
                  <p className="mt-4 text-xs leading-5 text-[#73776f]">Your photo uploads securely for processing and is automatically removed within 24 hours.</p>
                </>
              )}
            </aside>
          </div>
        )}

        {error && <p className="mt-4 rounded-lg border border-[#e3b9ae] bg-[#fff5f2] px-4 py-3 text-sm leading-6 text-[#8b3528]" role="alert">{error}</p>}
        {continuityWarning && <p className="mt-3 text-sm leading-5 text-[#626760]" role="status">{continuityWarning}</p>}
        {restoreNotice && ready && <p className="mt-3 text-sm text-[#4264d8]" role="status">{restoreNotice}</p>}
        <input ref={fileInputRef} type="file" multiple accept="image/jpeg,image/png,image/webp" onChange={(event) => { acceptFiles(event.currentTarget.files); event.currentTarget.value = ""; }} className="sr-only" aria-label="Choose a JPG, PNG, or WebP photo" />
      </div>
      <PremiumDialog open={dialogOpen} onOpenChange={setDialogOpen} onCheckout={(plan) => void startCheckout(plan)} busy={checkoutBusy} message={checkoutMessage} checkoutEnabled={checkoutEnabled} />
    </section>
  );
}
