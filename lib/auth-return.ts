import { UUID_PATTERN } from "./premium-flow.ts";
const paths = new Set(["/background-remover", "/blur-background", "/account", "/advertise/portal", "/advertise/admin", "/pricing", "/batch-compress", "/batch-convert", "/batch-resize"]);
export function validateAuthReturn(requested: string | null, origin: string): string {
  if (!requested || !requested.startsWith("/") || requested.startsWith("//") || requested.includes("\\") || /%(?:2f|5c|25)/i.test(requested)) return "/account";
  try {
    const url = new URL(requested, origin);
    if (url.origin !== origin || url.hash) return "/account";
    const key = url.pathname === "/subscribe" ? "flow" : url.pathname === "/billing/success" ? "attemptId" : null;
    if (key) {
      const values = url.searchParams.getAll(key);
      return values.length === 1 && UUID_PATTERN.test(values[0]) && [...url.searchParams.keys()].every(value => value === key) ? `${url.pathname}?${key}=${values[0]}` : "/account";
    }
    return !url.search && paths.has(url.pathname) && url.pathname === requested ? requested : "/account";
  } catch { return "/account"; }
}
