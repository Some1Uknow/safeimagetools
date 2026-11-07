import type { IncomingMessage, ServerResponse } from "node:http";
export const config = { api: { bodyParser: false } };
const routes = {
  "/api/images/status": () => import("./_handlers/images/status.ts"),
  "/api/images/claim": () => import("./_handlers/images/claim.ts"),
  "/api/images/download": () => import("./_handlers/images/download.ts"),
  "/api/images/render": () => import("./_handlers/images/render.ts"),
  "/api/images/cancel": () => import("./_handlers/images/cancel.ts"),
  "/api/images/create": () => import("./_handlers/images/create.ts"),
  "/api/images/submit": () => import("./_handlers/images/submit.ts"),
  "/api/batch/credits": () => import("./_handlers/batch/credits.ts"),
  "/api/account/set-password": () => import("./_handlers/account/set-password.ts"),
  "/api/billing/status": () => import("./_handlers/billing/status.ts"),
  "/api/billing/plans": () => import("./_handlers/billing/plans.ts"),
  "/api/billing/checkout": () => import("./_handlers/billing/checkout.ts"),
  "/api/billing/portal": () => import("./_handlers/billing/portal.ts"),
  "/api/billing/checkout-status": () => import("./_handlers/billing/checkout-status.ts"),
};
export function normalizeRewrittenUrl(rawUrl: string): string {
  const url = new URL(rawUrl, "http://localhost");
  const path = url.pathname;
  // Vercel adds the named rewrite capture to the query string.
  if (url.searchParams.getAll("path").length === 1 && url.searchParams.get("path") === path.split("/").slice(3).join("/")) {
    url.searchParams.delete("path");
  }
  return url.pathname + url.search;
}
export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  req.url = process.env.RAILWAY_API_ENABLED === "1" ? req.url ?? "/" : normalizeRewrittenUrl(req.url ?? "/");
  const path = new URL(req.url, "http://localhost").pathname;
  const load = path.startsWith("/api/sponsorship/")
    ? () => import("./_handlers/sponsorship/index.ts")
    : path.startsWith("/api/auth/")
    ? () => import("./_handlers/auth/[...all].ts")
    : routes[path as keyof typeof routes];
  if (!load) {
    res.statusCode = 404;
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.end(JSON.stringify({ error: { code: "not_found", message: "API endpoint not found.", hint: "Public pages are described at /openapi.json, /llms.txt, and /developers. This site has no public image-processing API." } }));
    return;
  }
  await (await load()).default(req, res);
}
