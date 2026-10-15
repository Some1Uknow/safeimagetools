export type ImageAction = "remove-background" | "blur-background";
export type ImageJobState = "awaiting_upload" | "queued" | "processing" | "ready" | "failed" | "expired";

export interface ImageDimensions { width: number; height: number }
export interface ImageJobStatus {
  jobId: string;
  state: ImageJobState;
  action: ImageAction;
  previewAvailable: boolean;
  clientPreview?: boolean;
  previewDimensions: ImageDimensions | null;
  hdDimensions: ImageDimensions | null;
  expiresAt: string | null;
  errorCode: string | null;
  render?: { renderId: string; state: "queued" | "processing" | "ready" | "failed"; errorCode: string | null };
}
export interface ImageCreateResponse {
  jobId: string;
  upload: { url: string; fields: Record<string, string>; expiresAt: string };
  expiresAt: string;
}
export interface ImageDownloadResponse {
  downloadUrl: string | null;
  clientPreview?: boolean;
  sourceUrl?: string;
  maskUrl?: string;
  dimensions: ImageDimensions;
  expiresAt: string;
}

export class ImageClientError extends Error {
  readonly code: string;
  readonly status: number;
  readonly retryAfterSeconds?: number;

  constructor(message: string, code = "image_request_failed", status = 0, retryAfterSeconds?: number) {
    super(message);
    this.name = "ImageClientError";
    this.code = code;
    this.status = status;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

export function newImageOperationId(): string {
  return crypto.randomUUID();
}

async function readData<T>(path: string, init: RequestInit = {}, parentSignal?: AbortSignal): Promise<T> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(new DOMException("Request timed out", "TimeoutError")), 20_000);
  const forwardAbort = () => controller.abort(parentSignal?.reason);
  parentSignal?.addEventListener("abort", forwardAbort, { once: true });
  try {
    const response = await fetch(path, {
      credentials: "same-origin",
      cache: "no-store",
      ...init,
      signal: controller.signal,
    });
    const body = await response.json().catch(() => null) as {
      data?: T;
      error?: { code?: string; message?: string; retryAfterSeconds?: number };
    } | null;
    if (!response.ok || !body || !("data" in body)) {
      throw new ImageClientError(
        body?.error?.message ?? "Could not process this image. Try again shortly.",
        body?.error?.code,
        response.status,
        body?.error?.retryAfterSeconds,
      );
    }
    return body.data as T;
  } catch (error) {
    if (error instanceof ImageClientError) throw error;
    if (controller.signal.aborted) {
      if (parentSignal?.aborted) throw new DOMException("Request cancelled", "AbortError");
      throw new ImageClientError("The request took too long. Check the image status before trying again.", "request_timeout", 0);
    }
    throw new ImageClientError("Could not reach image processing. Check your connection and try again.", "network_error", 0);
  } finally {
    window.clearTimeout(timeout);
    parentSignal?.removeEventListener("abort", forwardAbort);
  }
}

export async function createImageJob(action: ImageAction, idempotencyKey: string, signal?: AbortSignal) {
  return readData<ImageCreateResponse>("/api/images/create", {
    method: "POST",
    headers: { "Content-Type": "application/json", "Idempotency-Key": idempotencyKey },
    body: JSON.stringify({ action }),
  }, signal);
}

export async function uploadImage(job: ImageCreateResponse, file: File, signal?: AbortSignal): Promise<void> {
  const form = new FormData();
  for (const [name, value] of Object.entries(job.upload.fields)) form.append(name, value);
  form.append("Content-Type", file.type);
  form.append("file", file, file.name);
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 60_000);
  const forwardAbort = () => controller.abort();
  signal?.addEventListener("abort", forwardAbort, { once: true });
  try {
    const response = await fetch(job.upload.url, {
      method: "POST",
      body: form,
      credentials: "omit",
      cache: "no-store",
      signal: controller.signal,
    });
    if (!response.ok) throw new ImageClientError("The upload did not finish. Choose the image again and retry.", "upload_failed", response.status);
  } catch (error) {
    if (error instanceof ImageClientError) throw error;
    if (signal?.aborted || controller.signal.aborted) throw new DOMException("Upload cancelled", "AbortError");
    throw new ImageClientError("The upload did not finish. Check your connection and retry.", "upload_failed", 0);
  } finally {
    window.clearTimeout(timeout);
    signal?.removeEventListener("abort", forwardAbort);
  }
}

export function submitImageJob(jobId: string, idempotencyKey: string, signal?: AbortSignal) {
  return readData<{ jobId: string; state: "queued" }>("/api/images/submit", {
    method: "POST",
    headers: { "Content-Type": "application/json", "Idempotency-Key": idempotencyKey },
    body: JSON.stringify({ jobId }),
  }, signal);
}

export function getImageJobStatus(jobId: string, renderId?: string, signal?: AbortSignal) {
  const query = new URLSearchParams({ jobId });
  if (renderId) query.set("renderId", renderId);
  return readData<ImageJobStatus>(`/api/images/status?${query}`, { method: "GET" }, signal);
}

export function cancelImageJob(jobId: string, idempotencyKey: string, signal?: AbortSignal) {
  return readData<{ jobId: string; state: ImageJobState }>("/api/images/cancel", {
    method: "POST",
    headers: { "Content-Type": "application/json", "Idempotency-Key": idempotencyKey },
    body: JSON.stringify({ jobId }),
  }, signal);
}

export function claimImageJob(jobId: string, idempotencyKey: string, signal?: AbortSignal) {
  return readData<{ jobId: string; claimed: true }>("/api/images/claim", {
    method: "POST",
    headers: { "Content-Type": "application/json", "Idempotency-Key": idempotencyKey },
    body: JSON.stringify({ jobId }),
  }, signal);
}

export function createImageRender(jobId: string, strength: number, idempotencyKey: string, signal?: AbortSignal) {
  return readData<{ renderId: string; state: string; reused: boolean }>("/api/images/render", {
    method: "POST",
    headers: { "Content-Type": "application/json", "Idempotency-Key": idempotencyKey },
    body: JSON.stringify({ jobId, strength }),
  }, signal);
}

export function getImageDownload(jobId: string, kind: "preview" | "hd", renderId?: string, signal?: AbortSignal) {
  return readData<ImageDownloadResponse>("/api/images/download", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ jobId, kind, ...(renderId ? { renderId } : {}) }),
  }, signal);
}

export async function fetchPrivateImage(url: string, signal?: AbortSignal): Promise<Blob> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 20_000);
  const forwardAbort = () => controller.abort();
  signal?.addEventListener("abort", forwardAbort, { once: true });
  try {
    const response = await fetch(url, { credentials: "omit", cache: "no-store", signal: controller.signal });
    if (!response.ok) throw new ImageClientError("This image link expired. Request the download again.", "download_expired", response.status);
    return await response.blob();
  } catch (error) {
    if (error instanceof ImageClientError) throw error;
    if (signal?.aborted || controller.signal.aborted) throw new DOMException("Request cancelled", "AbortError");
    throw new ImageClientError("Could not download this image. Try again shortly.", "download_failed", 0);
  } finally {
    window.clearTimeout(timeout);
    signal?.removeEventListener("abort", forwardAbort);
  }
}
