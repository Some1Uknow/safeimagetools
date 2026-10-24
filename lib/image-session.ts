import type { ImageAction } from "./image-client";

const IMAGE_SESSION_KEY = "iloveimg.premium-image.v1";
export interface SavedImageContext { jobId: string; action: ImageAction; strength: number; sourceFormat?: "jpeg" | "png" | "webp" }

const jobIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function saveImageContext(context: SavedImageContext): boolean {
  if (!jobIdPattern.test(context.jobId) || !["remove-background", "blur-background"].includes(context.action) || !Number.isInteger(context.strength) || context.strength < 0 || context.strength > 40) return false;
  try {
    sessionStorage.setItem(IMAGE_SESSION_KEY, JSON.stringify(context));
    return true;
  } catch {
    return false;
  }
}

export function readImageContext(): SavedImageContext | null {
  try {
    const raw = sessionStorage.getItem(IMAGE_SESSION_KEY);
    if (!raw) return null;
    const value: unknown = JSON.parse(raw);
    if (!value || typeof value !== "object" || Array.isArray(value)) return null;
    const row = value as Record<string, unknown>;
    if (typeof row.jobId !== "string" || !jobIdPattern.test(row.jobId) ||
      (row.action !== "remove-background" && row.action !== "blur-background") ||
      !Number.isInteger(row.strength) || Number(row.strength) < 0 || Number(row.strength) > 40) return null;
    if (row.sourceFormat !== undefined && !["jpeg", "png", "webp"].includes(String(row.sourceFormat))) return null;
    return { jobId: row.jobId, action: row.action, strength: Number(row.strength), ...(row.sourceFormat ? { sourceFormat: row.sourceFormat as SavedImageContext["sourceFormat"] } : {}) };
  } catch {
    return null;
  }
}

export function clearImageContext(): void {
  try { sessionStorage.removeItem(IMAGE_SESSION_KEY); } catch { /* storage can be disabled */ }
}

export function imageToolPath(action: ImageAction): string {
  return action === "blur-background" ? "/blur-background" : "/background-remover";
}
