import type { IncomingMessage, ServerResponse } from "node:http";
import { fromNodeHeaders } from "better-auth/node";
import { auth, baseURL } from "./auth.ts";
import { BillingError, type BillingUser } from "./billing.ts";

export function billingJson(response: ServerResponse, status: number, body: Record<string, unknown>): void {
  response.statusCode = status;
  response.setHeader("Content-Type", "application/json; charset=utf-8");
  response.setHeader("Cache-Control", "private, no-store");
  response.setHeader("X-Content-Type-Options", "nosniff");
  response.end(JSON.stringify(body));
}

export function billingErrorResponse(error: unknown): { status: number; body: Record<string, unknown> } {
  if (error instanceof BillingError) {
    return {
      status: error.status,
      body: {
        error: {
          code: error.code,
          message: error.message,
          ...(error.retryAfterSeconds ? { retryAfterSeconds: error.retryAfterSeconds } : {}),
        },
      },
    };
  }
  return {
    status: 503,
    body: { error: { code: "billing_unavailable", message: "Billing is temporarily unavailable. Try again shortly." } },
  };
}

function expectedOrigin(): string | null {
  const configured = process.env.PREMIUM_SITE_ORIGIN ?? baseURL;
  try {
    const url = new URL(configured);
    if ((url.protocol !== "http:" && url.protocol !== "https:") || url.pathname !== "/" || url.search || url.hash) return null;
    return url.origin;
  } catch {
    return null;
  }
}

export function requireExactOrigin(request: IncomingMessage): void {
  const expected = expectedOrigin();
  const origin = request.headers.origin;
  if (!expected || typeof origin !== "string" || origin !== expected) {
    throw new BillingError(403, "origin_forbidden", "This request origin is not allowed.");
  }
}

export async function requireVerifiedUser(request: IncomingMessage): Promise<BillingUser> {
  const session = await auth.api.getSession({ headers: fromNodeHeaders(request.headers) });
  if (!session) throw new BillingError(401, "unauthorized", "Sign in to continue.");
  return {
    id: session.user.id,
    email: session.user.email,
    name: session.user.name,
    emailVerified: session.user.emailVerified,
  };
}

export async function readJsonBody(request: IncomingMessage, allowEmptyObject = false): Promise<unknown> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request) {
    const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += bytes.byteLength;
    if (size > 8 * 1024) throw new BillingError(413, "request_body_too_large", "Request body exceeds 8 KiB.");
    chunks.push(bytes);
  }
  if (size === 0 && allowEmptyObject) return {};
  try {
    return JSON.parse(Buffer.concat(chunks, size).toString("utf8")) as unknown;
  } catch {
    throw new BillingError(400, "invalid_request", "The request body must be valid JSON.");
  }
}

export function billingBodyObject(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

export function handleBillingError(response: ServerResponse, error: unknown): void {
  const result = billingErrorResponse(error);
  billingJson(response, result.status, result.body);
}
