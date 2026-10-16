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

  const [showOriginal, setShowOriginal] = useState(false);
  useEffect(() => { setShowOriginal(false); }, [sourceUrl]);
  const ready = stage === "ready" && resultUrl && previewDimensions && hdDimensions;
  const processing = stage === "uploading" || stage === "queued" || stage === "processing";
  const active = stage !== "empty" || Boolean(jobId);
  const displayUrl = ready && !showOriginal ? resultUrl : sourceUrl;
  const toolName = isBlur ? "Blur background" : "Remove background";
  const help = <details className="mt-3 text-xs leading-5 text-[#626760]">
    <summary className="min-h-11 cursor-pointer py-3 underline underline-offset-4">Help</summary>
    <p>Choose a photo, select Proceed, then download your result.</p>
    {currentStatus?.expiresAt && <p className="mt-2">Available until {new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" }).format(new Date(currentStatus.expiresAt))} UTC.</p>}
    <a href="/privacy" target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center underline underline-offset-4">Privacy</a>
  </details>;
  const notices = <>
    {continuityWarning && <p className="mt-2 text-xs leading-5 text-[#626760]" role="status">{continuityWarning}</p>}
    {restoreNotice && ready && <p className="mt-2 text-xs text-[#4264d8]" role="status">{restoreNotice}</p>}
  </>;
  return (
    <section className={active ? "fixed inset-0 z-[70] flex h-[100dvh] w-screen flex-col overflow-hidden bg-[#f5f5f2]" : "bg-[#f5f5f2] p-4 sm:p-6"} aria-label={toolName} data-portrait-ai-action={action} data-image-stage={stage} data-tool-active={active ? "true" : "false"}>
      {!active ? (
        <div className={`mx-auto max-w-3xl rounded-xl border-2 border-dashed bg-white px-5 py-10 text-center transition-colors sm:py-14 ${isDragging ? "border-[#4264d8]" : "border-[#c5c8bf]"}`}
          onDragOver={(event) => { event.preventDefault(); setIsDragging(true); }} onDragLeave={() => setIsDragging(false)} onDrop={(event) => { event.preventDefault(); setIsDragging(false); acceptFiles(event.dataTransfer.files); }}>
          <h2 data-upload-heading className="text-xl font-semibold text-[#252925]">{task.uploadHeading}</h2>
          <button type="button" onClick={() => fileInputRef.current?.click()} className="mt-6 min-h-12 rounded-lg bg-[#1e211e] px-6 text-sm font-semibold text-white hover:bg-[#343934] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8] focus-visible:ring-offset-2">Select image</button>
          <p className="mt-4 text-xs text-[#626760]"><strong>JPG, PNG, WebP</strong> · up to <strong>10 MB</strong> · 8 megapixels</p>
          <a href="/privacy" className="mt-3 inline-flex min-h-11 items-center text-xs text-[#626760] underline underline-offset-4">Privacy</a>
          {error && <p className="mt-3 text-sm text-[#8b3528]" role="alert">{error}</p>}
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden md:flex-row" data-ai-workspace>
          <div className="relative flex min-h-0 flex-1 flex-col bg-[#e9eae5]">
            <TaskToolbar title={toolName} fileInputRef={fileInputRef} returnHref={`/${task.slug}`} openingDisabled={processing || isBusy} onBack={startOver} />
            <div className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden p-4 md:p-8" aria-busy={processing} data-image-frame data-clarity-mask="true">
              {displayUrl ? <img src={displayUrl} alt={ready && !showOriginal ? isBlur ? "Photo with a blurred background" : "Photo preview with background removed" : "Selected photo"} className="h-full w-full object-contain" style={ready && !showOriginal && !isBlur ? checkerboardStyle() : undefined} /> : <p className="p-4 text-sm text-[#626760]" role="status">{restoreNotice || "Restoring your image…"}</p>}
              {processing && <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-white/80" role="status" aria-live="polite">
                <svg aria-hidden="true" viewBox="0 0 48 48" className="h-14 w-14 animate-spin motion-reduce:animate-none" fill="none"><circle cx="24" cy="24" r="20" stroke="#cfd1c9" strokeWidth="4" /><path d="M24 4a20 20 0 0 1 20 20" stroke="#4264d8" strokeWidth="4" strokeLinecap="round" /></svg>
                <span className="text-sm font-semibold text-[#252925]">Processing image…</span>
              </div>}
            </div>
            {file?.name && <p className="shrink-0 truncate px-4 pb-3 text-xs text-[#626760]" title={file.name} data-image-filename data-clarity-mask="true">{file.name}</p>}
          </div>
          <aside className={`flex min-h-0 w-full shrink-0 flex-col md:h-full md:max-h-none md:w-[300px] ${ready ? "max-h-[48dvh]" : "max-h-[min(34dvh,260px)]"}`} aria-label="Image actions">
            {ready ? <div className="flex min-h-0 flex-1 flex-col border-t border-[#d9dad4] bg-white md:border-l md:border-t-0">
              <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-3 pb-0 md:p-4">
                <h2 className="text-sm font-semibold text-[#252925]">Image ready</h2>
                {sourceUrl && <div className="mt-2 flex gap-1" role="group" aria-label="Compare image">
                  {[false, true].map((original) => <button key={String(original)} type="button" aria-pressed={showOriginal === original} onClick={() => setShowOriginal(original)} className={`min-h-11 flex-1 rounded-md px-3 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8] ${showOriginal === original ? "bg-[#1e211e] text-white" : "bg-[#f0f1ed] text-[#343934] hover:bg-[#e5e6e0]"}`}>{original ? "Original" : "Result"}</button>)}
                </div>}
                {isBlur && <div className="mt-3">
                  <div className="flex items-center justify-between gap-3 text-sm font-medium text-[#343934]"><label htmlFor={`${task.slug}-blur-strength`}>Blur strength</label><span className="tabular-nums">{blurStrength}</span></div>
                  <input id={`${task.slug}-blur-strength`} type="range" min={MIN_BLUR} max={MAX_BLUR} step="1" value={blurStrength} onChange={(event) => { setShowOriginal(false); handleStrengthChange(Number(event.currentTarget.value)); }} className="min-h-11 w-full accent-[#4264d8]" aria-valuetext={`${blurStrength} of 40 blur strength`} />
                </div>}
                {premiumActive && allowanceText && <p className="mt-2 text-xs leading-5 text-[#626760]">{allowanceText}</p>}
                {statusMessage && <p className="mt-2 text-sm text-[#4264d8]" role="status" aria-live="polite">{statusMessage}</p>}
                {error && <p className="mt-2 text-xs text-[#8b3528]" role="alert">{error}</p>}
                {notices}{help}
              </div>
              <div className="shrink-0 p-3 pt-0 md:p-4 md:pt-0 [&>section]:mt-3">
                <DownloadOptions previewDimensions={previewDimensions} hdDimensions={hdDimensions} access={access} busy={isBusy} previewReady={Boolean(resultUrl)} onPreviewDownload={handlePreviewDownload} onHdDownload={handleHdClick} onRetryAccess={() => void refreshAccess()} />
              </div>
            </div> : <PanelShell action={processing ? "Processing…" : stage === "error" ? "Try again" : "Proceed"} onAction={() => void startProcessing()} busy={processing || isBusy || !sourceUrl} error={error}>
              <h2 className="text-sm font-semibold text-[#252925]">{toolName}</h2>
              <p className="mt-2 text-xs text-[#626760]">Output: <strong>PNG</strong></p>
              {(stage === "uploading" || stage === "queued") && jobId && <button type="button" onClick={() => void cancelPendingJob()} className="mt-2 min-h-11 rounded-md border border-[#cfd1c9] px-3 text-sm font-medium text-[#343934] hover:bg-[#f6f6f3] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8]">Cancel upload</button>}
              {notices}{help}
            </PanelShell>}
          </aside>
        </div>
      )}
      <input ref={fileInputRef} type="file" multiple accept="image/jpeg,image/png,image/webp" onChange={(event) => { acceptFiles(event.currentTarget.files); event.currentTarget.value = ""; }} className="sr-only" aria-label="Choose a JPG, PNG, or WebP photo" />
      <PremiumDialog open={dialogOpen} onOpenChange={setDialogOpen} onCheckout={(plan) => void startCheckout(plan)} busy={checkoutBusy} message={checkoutMessage} checkoutEnabled={checkoutEnabled} />
    </section>
  );
}
