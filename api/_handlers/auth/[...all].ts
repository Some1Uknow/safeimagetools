import { Readable } from "node:stream";
import type { IncomingMessage, ServerResponse } from "node:http";
import { toNodeHandler } from "better-auth/node";
import { withAuthBackgroundTasks } from "../../_lib/auth-background-tasks.ts";
import { auth, baseURL } from "../../_lib/auth.ts";
import { isEmailPasswordEnabled } from "../../_lib/email.ts";
import { trustedProxyClientIp } from "../../_lib/trusted-proxy.ts";

const nativeHandler = toNodeHandler(auth.handler);

export const config = { api: { bodyParser: false } };

const routeMethods: Array<[RegExp, ReadonlySet<string>]> = [
  [/^\/api\/auth\/capabilities$/, new Set(["GET"])],
  [/^\/api\/auth\/ok$/, new Set(["GET"])],
  [/^\/api\/auth\/get-session$/, new Set(["GET"])],
  [/^\/api\/auth\/list-accounts$/, new Set(["GET"])],
  [/^\/api\/auth\/sign-up\/email$/, new Set(["POST"])],
  [/^\/api\/auth\/sign-in\/email$/, new Set(["POST"])],
  [/^\/api\/auth\/sign-in\/social$/, new Set(["POST"])],
  [/^\/api\/auth\/sign-out$/, new Set(["POST"])],
  [/^\/api\/auth\/send-verification-email$/, new Set(["POST"])],
  [/^\/api\/auth\/request-password-reset$/, new Set(["POST"])],
  [/^\/api\/auth\/reset-password$/, new Set(["POST"])],
  [/^\/api\/auth\/reset-password\/[^/]+$/, new Set(["GET"])],
  [/^\/api\/auth\/change-password$/, new Set(["POST"])],
  [/^\/api\/auth\/change-email$/, new Set(["POST"])],
  [/^\/api\/auth\/update-user$/, new Set(["POST"])],
  [/^\/api\/auth\/link-social$/, new Set(["POST"])],
  [/^\/api\/auth\/callback\/google$/, new Set(["GET"])],
  [/^\/api\/auth\/verify-email$/, new Set(["GET"])],
];

const emailPasswordRoutes = [
  /^\/api\/auth\/sign-up\/email$/,
  /^\/api\/auth\/sign-in\/email$/,
  /^\/api\/auth\/send-verification-email$/,
  /^\/api\/auth\/request-password-reset$/,
  /^\/api\/auth\/reset-password$/,
  /^\/api\/auth\/reset-password\/[^/]+$/,
  /^\/api\/auth\/change-password$/,
  /^\/api\/auth\/change-email$/,
  /^\/api\/auth\/verify-email$/,
];

function sendError(response: ServerResponse, status: number, code: string, message: string): void {
  response.statusCode = status;
  response.setHeader("Content-Type", "application/json; charset=utf-8");
  response.setHeader("Cache-Control", "private, no-store");
  response.setHeader("X-Content-Type-Options", "nosniff");
  response.end(JSON.stringify({ message, code }));
}

function allowedRoute(method: string, pathname: string): boolean {
  return routeMethods.some(([pattern, methods]) => pattern.test(pathname) && methods.has(method));
}

function trustedIp(request: IncomingMessage): string | undefined {
  if (process.env.RAILWAY_API_ENABLED === "1") return trustedProxyClientIp(request);
  if (process.env.VERCEL === "1") {
    const value = request.headers["x-forwarded-for"];
    if (typeof value === "string" && value.length <= 64 && !value.includes(",")) return value;
    return undefined;
  }
  const address = request.socket.remoteAddress;
  return address && address.length <= 64 ? address : undefined;
}

async function readBoundedBody(request: IncomingMessage): Promise<Buffer> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request) {
    const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += bytes.length;
    if (size > 8 * 1024) throw new RangeError("request_body_too_large");
    chunks.push(bytes);
  }
  return Buffer.concat(chunks, size);
}

function replayRequest(request: IncomingMessage, body: Buffer): IncomingMessage {
  const replay = Readable.from(body.length ? [body] : []) as IncomingMessage;
  const headers = { ...request.headers };
  delete headers["transfer-encoding"];
  delete headers["x-premium-client-ip"];
  if (body.length > 0) headers["content-length"] = String(body.length);
  else delete headers["content-length"];
  const ip = trustedIp(request);
  if (ip) headers["x-premium-client-ip"] = ip;

  Object.assign(replay, {
    url: request.url,
    method: request.method,
    headers,
    rawHeaders: request.rawHeaders,
    rawTrailers: request.rawTrailers,
    trailers: request.trailers,
    httpVersion: request.httpVersion,
    httpVersionMajor: request.httpVersionMajor,
    httpVersionMinor: request.httpVersionMinor,
    socket: request.socket,
    complete: true,
  });
  return replay;
}

export default async function authRoute(request: IncomingMessage, response: ServerResponse): Promise<void> {
  const pathname = new URL(request.url ?? "/", baseURL).pathname;
  if (!request.method || !allowedRoute(request.method, pathname)) {
    sendError(response, 404, "not_found", "Authentication route not found.");
    return;
  }

  if (pathname === "/api/auth/capabilities") {
    response.statusCode = 200;
    response.setHeader("Content-Type", "application/json; charset=utf-8");
    response.setHeader("Cache-Control", "private, no-store");
    response.setHeader("X-Content-Type-Options", "nosniff");
    response.end(JSON.stringify({
      google: Boolean(process.env.GOOGLE_CLIENT_ID?.trim() && process.env.GOOGLE_CLIENT_SECRET?.trim()),
      emailPassword: isEmailPasswordEnabled(),
    }));
    return;
  }

  if (!isEmailPasswordEnabled() && emailPasswordRoutes.some((pattern) => pattern.test(pathname))) {
    sendError(response, 403, "EMAIL_PASSWORD_DISABLED", "Email and password sign-in is unavailable.");
    return;
  }

  let body: Buffer;
  try {
    body = await readBoundedBody(request);
  } catch (error) {
    if (error instanceof RangeError) {
      sendError(response, 413, "request_body_too_large", "Request body exceeds 8 KiB.");
      return;
    }
    sendError(response, 400, "invalid_request", "The request could not be read.");
    return;
  }

  const originalSetHeader = response.setHeader.bind(response);
  response.setHeader = ((name: string, value: string | number | readonly string[]) => {
    if (name.toLowerCase() === "cache-control") {
      return originalSetHeader(name, "private, no-store");
    }
    return originalSetHeader(name, value);
  }) as ServerResponse["setHeader"];
  originalSetHeader("Cache-Control", "private, no-store");
  originalSetHeader("X-Content-Type-Options", "nosniff");

  const originalEnd = response.end.bind(response);
  let deferredEnd: Parameters<ServerResponse["end"]> | undefined;
  response.end = ((...args: Parameters<ServerResponse["end"]>) => {
    deferredEnd = args;
    return response;
  }) as ServerResponse["end"];
  try {
    await withAuthBackgroundTasks(() => nativeHandler(replayRequest(request, body), response));
  } finally {
    if (deferredEnd) originalEnd(...deferredEnd);
    else if (!response.writableEnded) originalEnd();
  }
}
