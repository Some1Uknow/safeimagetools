import type { IncomingMessage, ServerResponse } from "node:http";
import { fromNodeHeaders } from "better-auth/node";
import { auth, baseURL } from "../../_lib/auth.ts";
import { isEmailPasswordEnabled } from "../../_lib/email.ts";

export const config = { api: { bodyParser: false } };

function sendJson(response: ServerResponse, status: number, body: Record<string, unknown>): void {
  response.statusCode = status;
  response.setHeader("Content-Type", "application/json; charset=utf-8");
  response.setHeader("Cache-Control", "private, no-store");
  response.setHeader("X-Content-Type-Options", "nosniff");
  response.end(JSON.stringify(body));
}

async function readBody(request: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request) {
    const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += bytes.length;
    if (size > 8 * 1024) throw new RangeError("body too large");
    chunks.push(bytes);
  }
  try {
    return JSON.parse(Buffer.concat(chunks, size).toString("utf8")) as unknown;
  } catch {
    return null;
  }
}

export default async function setPasswordRoute(
  request: IncomingMessage,
  response: ServerResponse,
): Promise<void> {
  if (request.method !== "POST") {
    sendJson(response, 405, { error: { code: "method_not_allowed", message: "Use POST for this request." } });
    return;
  }
  if (!isEmailPasswordEnabled()) {
    sendJson(response, 403, {
      error: { code: "email_password_disabled", message: "Email and password sign-in is unavailable." },
    });
    return;
  }
  if (request.headers.origin !== baseURL) {
    sendJson(response, 403, { error: { code: "origin_forbidden", message: "This request origin is not allowed." } });
    return;
  }

  let body: unknown;
  try {
    body = await readBody(request);
  } catch (error) {
    const tooLarge = error instanceof RangeError;
    sendJson(response, tooLarge ? 413 : 400, {
      error: {
        code: tooLarge ? "request_body_too_large" : "invalid_request",
        message: tooLarge ? "Request body exceeds 8 KiB." : "The request could not be read.",
      },
    });
    return;
  }
  const newPassword = body && typeof body === "object" && !Array.isArray(body)
    ? (body as Record<string, unknown>).newPassword
    : undefined;
  if (typeof newPassword !== "string" || newPassword.length < 12 || newPassword.length > 128) {
    sendJson(response, 400, {
      error: { code: "invalid_password", message: "Use a password between 12 and 128 characters." },
    });
    return;
  }

  const headers = fromNodeHeaders(request.headers);
  try {
    const session = await auth.api.getSession({ headers });
    if (!session) {
      sendJson(response, 401, { error: { code: "unauthorized", message: "Sign in to continue." } });
      return;
    }
    if (session.user.emailVerified !== true) {
      sendJson(response, 403, { error: { code: "email_not_verified", message: "Verify your email before setting a password." } });
      return;
    }
    await auth.api.setPassword({ body: { newPassword }, headers });
    sendJson(response, 200, { data: { updated: true } });
  } catch {
    sendJson(response, 400, { error: { code: "password_update_failed", message: "The password could not be updated. Sign in again and retry." } });
  }
}
