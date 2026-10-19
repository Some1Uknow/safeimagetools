import type { IncomingMessage, ServerResponse } from "node:http";
import { createHash, randomBytes } from "node:crypto";
import { isIP } from "node:net";
import { trustedProxyClientIp } from "./trusted-proxy.ts";
import { fromNodeHeaders } from "better-auth/node";
import { auth } from "./auth.ts";
import { getImageRuntimeConfig, IMAGE_LIMITS } from "./image-config.ts";

import { ImageApiError, type ImageOwner } from "./image-types.ts";
export { ImageApiError, imageBodyHash, type ImageOwner } from "./image-types.ts";

export function imageJson(response: ServerResponse, status: number, body: Record<string, unknown>): void {
  response.statusCode = status;
  response.setHeader("Content-Type", "application/json; charset=utf-8");
  response.setHeader("Cache-Control", "private, no-store");
  response.setHeader("Pragma", "no-cache");
  response.setHeader("X-Content-Type-Options", "nosniff");
  response.end(JSON.stringify(body));
}

export function imageErrorResponse(error: unknown) {
  if (error instanceof ImageApiError) {
    return {
      status: error.status,
      body: { error: { code: error.code, message: error.message, ...(error.retryAfterSeconds ? { retryAfterSeconds: error.retryAfterSeconds } : {}) } },
    };
  }
  if (error instanceof Error && error.message === "image_storage_unavailable") {
    return { status: 503, body: { error: { code: "image_storage_unavailable", message: "Image storage is temporarily unavailable. Try again shortly." } } };
  }
  return { status: 503, body: { error: { code: "image_service_unavailable", message: "Image processing is temporarily unavailable. Try again shortly." } } };
}

export function handleImageError(response: ServerResponse, error: unknown): void {
  const result = imageErrorResponse(error);
  imageJson(response, result.status, result.body);
}

export function requireExactImageOrigin(request: IncomingMessage): void {
  let expected: string;
  try {
    expected = getImageRuntimeConfig().siteOrigin;
  } catch {
    throw new ImageApiError(503, "image_service_unavailable", "Image processing is temporarily unavailable. Try again shortly.");
  }
  if (typeof request.headers.origin !== "string" || request.headers.origin !== expected) {
    throw new ImageApiError(403, "origin_forbidden", "This request origin is not allowed.");
  }
}

export function imageIdempotencyKey(request: IncomingMessage): string {
  const value = request.headers["idempotency-key"];
  if (typeof value !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)) {
    throw new ImageApiError(400, "idempotency_key_required", "A UUID Idempotency-Key is required.");
  }
  return value.toLowerCase();
}

export async function imageJsonBody(request: IncomingMessage, allowEmpty = false): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request) {
    const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += bytes.byteLength;
    if (size > IMAGE_LIMITS.maxJsonBytes) {
      request.resume();
      throw new ImageApiError(413, "request_body_too_large", "Request body exceeds 8 KiB.");
    }
    chunks.push(bytes);
  }
  if (size === 0 && allowEmpty) return {};
  try {
    const parsed: unknown = JSON.parse(Buffer.concat(chunks, size).toString("utf8"));
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error();
    return parsed as Record<string, unknown>;
  } catch {
    throw new ImageApiError(400, "invalid_request", "Request body must be a JSON object.");
  }
}

function cookieValue(request: IncomingMessage, name: string): string | null {
  const cookie = request.headers.cookie;
  if (typeof cookie !== "string") return null;
  for (const part of cookie.split(";")) {
    const [key, ...value] = part.trim().split("=");
    if (key === name) return value.join("=") || null;
  }
  return null;
}

export async function resolveImageOwner(
  request: IncomingMessage,
  response: ServerResponse,
  { createGuest = false }: { createGuest?: boolean } = {},
): Promise<ImageOwner> {
  let session;
  try {
    session = await auth.api.getSession({ headers: fromNodeHeaders(request.headers) });
  } catch {
    throw new ImageApiError(503, "account_unavailable", "Your account could not be checked. Try again shortly.");
  }
  if (session) {
    if (!session.user.emailVerified) throw new ImageApiError(403, "account_unverified", "Verify your account before processing an image.");
    const candidate = cookieValue(request, IMAGE_LIMITS.guestCookieName);
    const guestProofHash = candidate && /^[A-Za-z0-9_-]{40,50}$/.test(candidate)
      ? createHash("sha256").update(candidate).digest("hex")
      : null;
    return { ownerKey: `u:${session.user.id}`, userId: session.user.id, guestOwnerHash: null, guestProofHash, emailVerified: true };
  }

  const cookieName = IMAGE_LIMITS.guestCookieName;
  let secret = cookieValue(request, cookieName);
  if (!secret && createGuest) {
    secret = randomBytes(32).toString("base64url");
    let secure = "";
    try {
      secure = getImageRuntimeConfig().siteOrigin.startsWith("https:") ? "; Secure" : "";
    } catch {
      throw new ImageApiError(503, "image_service_unavailable", "Image processing is temporarily unavailable. Try again shortly.");
    }
    response.setHeader("Set-Cookie", `${cookieName}=${secret}; Path=/; Max-Age=${IMAGE_LIMITS.guestCookieMaxAgeSeconds}; HttpOnly; SameSite=Strict${secure}`);
  }
  if (!secret || !/^[A-Za-z0-9_-]{40,50}$/.test(secret)) {
    throw new ImageApiError(401, "guest_identity_required", "Reload the page and try again.");
  }
  const guestOwnerHash = createHash("sha256").update(secret).digest("hex");
  return { ownerKey: `g:${guestOwnerHash}`, userId: null, guestOwnerHash, guestProofHash: guestOwnerHash, emailVerified: false };
}

export function trustedImageClientIp(request: IncomingMessage): string | null {
  if (process.env.RAILWAY_API_ENABLED === "1") return trustedProxyClientIp(request) ?? null;
  // Vercel overwrites this edge header. Ignore it in local and non-Vercel runtimes.
  if (process.env.VERCEL !== "1") return null;
  const value = request.headers["x-vercel-forwarded-for"];
  if (typeof value !== "string" || isIP(value) === 0) return null;
  return value;
}

export function requireImageMethod(request: IncomingMessage, expected: string): void {
  if (request.method !== expected) throw new ImageApiError(405, "method_not_allowed", "This request method is not supported.");
}
