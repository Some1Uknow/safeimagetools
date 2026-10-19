import { next } from "@vercel/functions";
import { createHash, timingSafeEqual } from "node:crypto";

type Environment = Record<string, string | undefined>;

/** A separate outer gate; normal account and webhook authorization still apply. */
export function stagingAccess(request: Request, env: Environment): Response | null {
  const url = new URL(request.url);
  const staging = env.PREMIUM_DEPLOYMENT_ENVIRONMENT === "staging"
    || url.hostname === "staging.iloveimg.fun";
  if (!staging) return null;
  if (env.STAGING_PUBLIC_HOST && url.hostname === env.STAGING_PUBLIC_HOST) return null;
  if (url.pathname === "/api/dodo-webhook" && request.method === "POST") return null;
  const username = env.STAGING_ACCESS_USERNAME;
  const password = env.STAGING_ACCESS_PASSWORD;
  const header = request.headers.get("authorization") ?? "";
  let supplied = "";
  if (header.startsWith("Basic ")) {
    try { supplied = Buffer.from(header.slice(6), "base64").toString("utf8"); }
    catch { /* Invalid authentication fails closed. */ }
  }
  if (username && password) {
    const digest = (value: string) => createHash("sha256").update(value).digest();
    if (timingSafeEqual(digest(supplied), digest(`${username}:${password}`))) return null;
  }
  return new Response("Private staging. Sign in to continue.", {
    status: 401,
    headers: {
      "WWW-Authenticate": 'Basic realm="SafeImageTools staging", charset="UTF-8"',
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex, nofollow",
    },
  });
}

export const config = { runtime: "nodejs", matcher: "/:path*" };

export default function middleware(request: Request): Response {
  return stagingAccess(request, process.env) ?? next();
}
