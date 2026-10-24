import type { ImageDimensions } from "@/lib/image-client";

type AccessState = "checking" | "signed-out" | "free" | "premium" | "unavailable";
interface Props {
  previewDimensions: ImageDimensions;
  hdDimensions: ImageDimensions;
  access: AccessState;
  busy?: boolean;
  previewReady?: boolean;
  onPreviewDownload: () => void;
  onHdDownload: () => void;
  onRetryAccess?: () => void;
}
function dimensions(value: ImageDimensions) { return `${value.width.toLocaleString()} × ${value.height.toLocaleString()}`; }
function DownloadIcon({ locked = false }: { locked?: boolean }) {
  return <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" className="h-5 w-5 shrink-0">{locked ? <><rect x="4.25" y="8.5" width="11.5" height="8.5" rx="1.5" /><path d="M6.75 8.5V6a3.25 3.25 0 0 1 6.5 0v2.5" /></> : <path d="M10 2.75v9m0 0 3.5-3.5M10 11.75 6.5 8.25M3.5 13v3.5h13V13" strokeLinecap="round" strokeLinejoin="round" />}</svg>;
}
export default function DownloadOptions({ previewDimensions, hdDimensions, access, busy = false, previewReady = true, onPreviewDownload, onHdDownload, onRetryAccess }: Props) {
  const premium = access === "premium";
  const hdLabel = access === "checking" ? "Checking account…" : access === "unavailable" ? "HD temporarily unavailable" : "Download HD";
  const preview = <button type="button" onClick={onPreviewDownload} disabled={busy || !previewReady} className={`flex min-h-16 w-full items-center justify-between gap-3 rounded-xl px-4 py-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8] disabled:cursor-wait disabled:opacity-55 ${premium ? "border border-[#cfd4cc] bg-white text-[var(--sit-ink)] hover:bg-[var(--sit-paper)]" : "bg-[var(--sit-accent)] text-white hover:bg-[#343934]"}`}><span><span className="block text-sm font-semibold">Download preview</span><span className={`mt-1 block text-xs ${premium ? "text-[var(--sit-muted)]" : "text-white/85"}`}>Free · {dimensions(previewDimensions)} px</span></span><DownloadIcon /></button>;
  const hd = <button type="button" onClick={(event) => { event.currentTarget.focus(); onHdDownload(); }} disabled={busy || access === "checking" || access === "unavailable"} className={`flex min-h-16 w-full items-center justify-between gap-3 rounded-xl px-4 py-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8] disabled:cursor-wait disabled:opacity-55 ${premium ? "bg-[var(--sit-accent)] text-white hover:bg-[#343934]" : "border border-[#cfd4cc] bg-white text-[var(--sit-ink)] hover:bg-[var(--sit-paper)]"}`}><span><span className="block text-sm font-semibold">{hdLabel}{" "}{!premium && access !== "checking" && access !== "unavailable" && <span className="ml-2 text-xs font-medium text-[#4054a4]">1 credit</span>}</span><span className={`mt-1 block text-xs ${premium ? "text-white/85" : "text-[var(--sit-muted)]"}`}>Original size · {dimensions(hdDimensions)} px</span></span><DownloadIcon locked={!premium} /></button>;
  return <section className="mt-5 space-y-3" aria-label="Download options">{premium ? <>{hd}{preview}</> : <>{preview}{hd}</>}{access === "unavailable" && <div><p className="text-xs leading-5 text-[var(--sit-muted)]" role="status">You can still download the free preview.</p>{onRetryAccess && <button type="button" onClick={onRetryAccess} className="mt-2 min-h-11 rounded-lg border border-[#cfd4cc] px-4 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8]">Check again</button>}</div>}</section>;
}
