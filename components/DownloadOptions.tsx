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

function dimensions(value: ImageDimensions) {
  return `${value.width.toLocaleString()} × ${value.height.toLocaleString()}`;
}

export default function DownloadOptions({
  previewDimensions,
  hdDimensions,
  access,
  busy = false,
  previewReady = true,
  onPreviewDownload,
  onHdDownload,
  onRetryAccess,
}: Props) {
  const hdLabel = access === "premium"
    ? "Download HD PNG"
    : access === "checking"
      ? "Checking account…"
      : access === "unavailable"
        ? "Can’t check Premium right now"
        : access === "signed-out"
          ? "Sign in for HD"
          : "Get HD with Premium";

  return (
    <section className="mt-5 space-y-3" aria-label="Download options">
      <button
        type="button"
        onClick={onPreviewDownload}
        disabled={busy || !previewReady}
        className="flex min-h-14 w-full items-center justify-between gap-3 rounded-xl border border-[#cfd4cc] bg-white px-4 text-left transition hover:border-[#4264d8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8] disabled:cursor-wait disabled:opacity-55"
      >
        <span>
          <span className="block text-sm font-semibold text-[#252925]">Preview <span className="ml-1 rounded-full bg-[#eef3ec] px-2 py-0.5 text-[11px] font-medium text-[#426044]">Free</span></span>
          <span className="mt-1 block text-xs text-[#626760]">{dimensions(previewDimensions)} px</span>
        </span>
        <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" className="h-5 w-5 shrink-0 text-[#4264d8]"><path d="M10 2.75v9m0 0 3.5-3.5M10 11.75 6.5 8.25M3.5 13v3.5h13V13" strokeLinecap="round" strokeLinejoin="round" /></svg>
      </button>
      <button
        type="button"
        onClick={(event) => { event.currentTarget.focus(); onHdDownload(); }}
        disabled={busy || access === "checking" || access === "unavailable"}
        className={`flex min-h-14 w-full items-center justify-between gap-3 rounded-xl border px-4 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8] disabled:cursor-wait disabled:opacity-55 ${access === "premium" ? "border-[#4264d8] bg-[#f6f8ff] hover:bg-[#eef2ff]" : "border-[#cfd4cc] bg-white hover:border-[#4264d8]"}`}
      >
        <span className="min-w-0 py-3">
          <span className="block text-sm font-semibold text-[#252925]">HD <span className="ml-1 rounded-full bg-[#eef1ff] px-2 py-0.5 text-[11px] font-medium text-[#4054a4]">Premium</span></span>
          <span className="mt-1 block text-xs text-[#626760]">Original size · {dimensions(hdDimensions)} px</span>
          <span className="mt-1 block text-sm font-semibold text-[#334fb2]">{hdLabel}</span>
        </span>
        <span className="flex shrink-0 items-center gap-2 text-sm font-semibold text-[#334fb2]">
          {access === "premium" ? (
            <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-4 w-4"><path d="m4 10 4 4 8-8" strokeLinecap="round" strokeLinejoin="round" /></svg>
          ) : (
            <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" className="h-4 w-4"><rect x="4.25" y="8.5" width="11.5" height="8.5" rx="1.5" /><path d="M6.75 8.5V6a3.25 3.25 0 0 1 6.5 0v2.5" strokeLinecap="round" /></svg>
          )}
        </span>
      </button>
      {access === "unavailable" && <div><p className="text-xs leading-5 text-[#626760]" role="status">We can’t check Premium right now. You can still download the free preview.</p>{onRetryAccess && <button type="button" onClick={onRetryAccess} className="mt-2 min-h-11 rounded-xl border border-[#cfd4cc] px-4 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8]">Check again</button>}</div>}
    </section>
  );
}
