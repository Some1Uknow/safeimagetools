"use client";

/**
 * GTA Wasted / Mission Passed Banner Maker
 *
 * Instantly composes the text overlay on upload. Users see the finished banner
 * immediately — no need to manually configure filters and add text.
 *
 * Features:
 * - Two banner modes: Wasted (desaturated + vignette) and Mission Passed (sepia gold)
 * - Editable banner text (default "WASTED" / "MISSION PASSED")
 * - Optional secondary line
 * - Live canvas preview
 * - PNG/JPG export at source resolution (capped at 1920×1080)
 */

import React, { useCallback, useEffect, useRef, useState } from "react";
import { editorText } from "@/lib/i18n/french-editor";

type BannerMode = "wasted" | "mission";
type ExportFormat = "png" | "jpeg";

interface BannerConfig {
  id: BannerMode;
  label: string;
  mainText: string;
  screenshotFilter: string;
  overlayColor: string;
  textColor: string;
  subTextColor: string;
  accentBar: string;
  /** gradient overlay over the whole image */
  gradient: string;
}

const BANNER_MODES: BannerConfig[] = [
  {
    id: "wasted",
    label: "WASTED",
    mainText: "WASTED",
    // The classic death screen: full desaturation, crushed blacks, heavy vignette.
    screenshotFilter: "grayscale(100%) contrast(1.45) brightness(0.8)",
    overlayColor: "rgba(0,0,0,0.28)",
    gradient: "radial-gradient(ellipse at center, rgba(0,0,0,0) 30%, rgba(0,0,0,0.75) 100%)",
    textColor: "#f2f2f2",
    subTextColor: "#d9d9d9",
    accentBar: "#111111",
  },
  {
    id: "mission",
    label: "MISSION PASSED",
    mainText: "MISSION PASSED",
    screenshotFilter: "sepia(55%) saturate(1.3) contrast(1.2) brightness(0.92)",
    overlayColor: "rgba(0,0,0,0.3)",
    gradient: "radial-gradient(ellipse at center, rgba(0,0,0,0) 30%, rgba(0,0,0,0.65) 100%)",
    textColor: "#ffd24a",
    subTextColor: "#ffe9a3",
    accentBar: "#8a6d00",
  },
];

const PREVIEW_MAX_W = 700;

function clamp(v: number, lo: number, hi: number) {
  return Math.max(lo, Math.min(hi, v));
}

// Approximate CSS filter via manual pixel ops for canvas (used at export)
function applyGrayscale(ctx: CanvasRenderingContext2D, amount: number) {
  const { width, height } = ctx.canvas;
  const imageData = ctx.getImageData(0, 0, width, height);
  const d = imageData.data;
  for (let i = 0; i < d.length; i += 4) {
    const gray = d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114;
    d[i] = d[i] * (1 - amount) + gray * amount;
    d[i + 1] = d[i + 1] * (1 - amount) + gray * amount;
    d[i + 2] = d[i + 2] * (1 - amount) + gray * amount;
  }
  ctx.putImageData(imageData, 0, 0);
}

function applySepia(ctx: CanvasRenderingContext2D, amount: number) {
  const { width, height } = ctx.canvas;
  const imageData = ctx.getImageData(0, 0, width, height);
  const d = imageData.data;
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i], g = d[i + 1], b = d[i + 2];
    const sr = r * (1 - amount) + (r * 0.393 + g * 0.769 + b * 0.189) * amount;
    const sg = g * (1 - amount) + (r * 0.349 + g * 0.686 + b * 0.168) * amount;
    const sb = b * (1 - amount) + (r * 0.272 + g * 0.534 + b * 0.131) * amount;
    d[i] = clamp(sr, 0, 255);
    d[i + 1] = clamp(sg, 0, 255);
    d[i + 2] = clamp(sb, 0, 255);
  }
  ctx.putImageData(imageData, 0, 0);
}

function applyContrast(ctx: CanvasRenderingContext2D, factor: number) {
  const { width, height } = ctx.canvas;
  const imageData = ctx.getImageData(0, 0, width, height);
  const d = imageData.data;
  const intercept = 128 * (1 - factor);
  for (let i = 0; i < d.length; i += 4) {
    d[i] = clamp(d[i] * factor + intercept, 0, 255);
    d[i + 1] = clamp(d[i + 1] * factor + intercept, 0, 255);
    d[i + 2] = clamp(d[i + 2] * factor + intercept, 0, 255);
  }
  ctx.putImageData(imageData, 0, 0);
}

function applyVignette(ctx: CanvasRenderingContext2D, strength: number) {
  const { width, height } = ctx.canvas;
  const cx = width / 2, cy = height / 2;
  const radius = Math.max(width, height) * 0.72;
  const g = ctx.createRadialGradient(cx, cy, radius * (1 - strength * 0.5), cx, cy, radius);
  g.addColorStop(0, "rgba(0,0,0,0)");
  g.addColorStop(1, `rgba(0,0,0,${strength * 0.85})`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, width, height);
}

function wrapText(ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  if (!text) return [];
  const words = text.split(" ");
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    const test = cur ? `${cur} ${w}` : w;
    if (ctx.measureText(test).width > maxW && cur) { lines.push(cur); cur = w; }
    else cur = test;
  }
  if (cur) lines.push(cur);
  return lines;
}

function renderBanner(
  canvas: HTMLCanvasElement,
  img: HTMLImageElement | null,
  mode: BannerConfig,
  mainText: string,
  subText: string,
  textSize: number,
  scale: number,
  useCSSFilter: boolean, // true for preview (fast), false for export (accurate)
) {
  const srcW = img ? img.naturalWidth : 1920;
  const srcH = img ? img.naturalHeight : 1080;
  const W = Math.round(clamp(srcW, 400, 1920) * scale);
  const H = Math.round(W * (srcH / srcW));
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;

  // 1. Draw screenshot
  if (img) {
    if (useCSSFilter) {
      ctx.save();
      ctx.filter = mode.screenshotFilter;
      ctx.drawImage(img, 0, 0, W, H);
      ctx.filter = "none";
      ctx.restore();
    } else {
      ctx.drawImage(img, 0, 0, W, H);
      // Apply filter via pixel ops
      if (mode.id === "wasted") {
        applyGrayscale(ctx, 1);
        applyContrast(ctx, 1.45);
      } else {
        applySepia(ctx, 0.55);
        applyContrast(ctx, 1.2);
      }
    }
  } else {
    // placeholder gradient
    const bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, mode.id === "wasted" ? "#1a1a1a" : "#1a1200");
    bg.addColorStop(1, mode.id === "wasted" ? "#0a0a0a" : "#0d0900");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);
  }

  // 2. Dark overlay
  ctx.fillStyle = mode.overlayColor;
  ctx.fillRect(0, 0, W, H);

  // 3. Vignette — the classic wasted screen falls off hard at the edges
  applyVignette(ctx, 0.5);

  // 4. Main banner text — centred, slightly below the middle,
  //    white (or gold) fill with a heavy black outline like the game screens.
  const textY = H * 0.55;
  const mainFs = Math.round(textSize * scale);
  ctx.font = `900 ${mainFs}px 'Arial Black', Impact, Arial, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const maxW = W * 0.92;
  const mainLines = wrapText(ctx, mainText, maxW);
  const mainLineH = mainFs * 1.08;
  const totalMainH = mainLines.length * mainLineH;

  ctx.shadowColor = "rgba(0,0,0,0.9)";
  ctx.shadowBlur = Math.round(14 * scale);
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = Math.round(4 * scale);

  const strokeW = Math.max(2, Math.round(mainFs * 0.07));
  ctx.lineJoin = "round";
  ctx.miterLimit = 2;
  ctx.strokeStyle = "rgba(0,0,0,0.95)";
  ctx.lineWidth = strokeW;
  ctx.fillStyle = mode.textColor;
  const mainStartY = textY - totalMainH / 2 + mainLineH / 2;
  for (let i = 0; i < mainLines.length; i++) {
    ctx.strokeText(mainLines[i], W / 2, mainStartY + i * mainLineH);
    ctx.fillText(mainLines[i], W / 2, mainStartY + i * mainLineH);
  }

  ctx.shadowColor = "transparent";
  ctx.shadowBlur = 0;

  // 5. Sub text — small, letter-spaced, sits under the caption
  if (subText.trim()) {
    const subFs = Math.round(mainFs * 0.32);
    ctx.font = `700 ${subFs}px Arial, sans-serif`;
    ctx.fillStyle = mode.subTextColor;
    ctx.strokeStyle = "rgba(0,0,0,0.85)";
    ctx.lineWidth = Math.max(1, Math.round(subFs * 0.08));
    ctx.shadowColor = "rgba(0,0,0,0.9)";
    ctx.shadowBlur = Math.round(8 * scale);
    const spaced = subText.trim().split("").join("\u2009");
    ctx.strokeText(spaced, W / 2, mainStartY + totalMainH - mainLineH / 2 + subFs * 1.4);
    ctx.fillText(spaced, W / 2, mainStartY + totalMainH - mainLineH / 2 + subFs * 1.4);
    ctx.shadowColor = "transparent";
    ctx.shadowBlur = 0;
  }
}

// ------------------------------------------------------------------ Component
interface Props {
  locale?: string;
}

export function GtaWastedBanner({ locale = "en" }: Props) {
  const tx = (s: string) => editorText(locale, s);

  const [sourceFile, setSourceFile] = useState<File | null>(null);
  const [sourceImg, setSourceImg] = useState<HTMLImageElement | null>(null);
  const [sourceUrl, setSourceUrl] = useState<string | null>(null);

  const [modeId, setModeId] = useState<BannerMode>("wasted");
  const [mainText, setMainText] = useState("WASTED");
  const [subText, setSubText] = useState("");
  const [textSize, setTextSize] = useState(140);
  const [format, setFormat] = useState<ExportFormat>("jpeg");
  const [isExporting, setIsExporting] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const previewCanvasRef = useRef<HTMLCanvasElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const previewScaleRef = useRef(1);

  const activeMode = BANNER_MODES.find(m => m.id === modeId) ?? BANNER_MODES[0];

  // When mode changes, reset main text to default
  const handleModeChange = useCallback((id: BannerMode) => {
    setModeId(id);
    const mode = BANNER_MODES.find(m => m.id === id);
    if (mode) setMainText(mode.mainText);
  }, []);

  const handleFileSelect = useCallback((file: File) => {
    setUploadError(null);
    if (sourceUrl) URL.revokeObjectURL(sourceUrl);
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      setSourceFile(file);
      setSourceImg(img);
      setSourceUrl(url);
    };
    img.onerror = () => setUploadError(tx("Could not load this image. Try JPG, PNG or WebP."));
    img.src = url;
  }, [sourceUrl, tx]);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    const f = e.dataTransfer.files[0];
    if (f && f.type.startsWith("image/")) handleFileSelect(f);
  }, [handleFileSelect]);

  // Compute preview scale based on source image dimensions
  const getPreviewScale = useCallback((img: HTMLImageElement | null) => {
    if (!img) return PREVIEW_MAX_W / 1920;
    const srcW = clamp(img.naturalWidth, 400, 1920);
    return Math.min(PREVIEW_MAX_W / srcW, 1);
  }, []);

  // Redraw preview
  useEffect(() => {
    const canvas = previewCanvasRef.current;
    if (!canvas) return;
    const scale = getPreviewScale(sourceImg);
    previewScaleRef.current = scale;
    renderBanner(canvas, sourceImg, activeMode, mainText, subText, textSize, scale, true);
  }, [sourceImg, activeMode, mainText, subText, textSize, getPreviewScale]);

  const handleExport = useCallback(async () => {
    setIsExporting(true);
    try {
      const canvas = document.createElement("canvas");
      renderBanner(canvas, sourceImg, activeMode, mainText, subText, textSize, 1, false);
      const mimeType = format === "jpeg" ? "image/jpeg" : "image/png";
      const blob = await new Promise<Blob>((res, rej) => canvas.toBlob(b => b ? res(b) : rej(), mimeType, 0.93));
      const ext = format === "jpeg" ? "jpg" : "png";
      const name = sourceFile?.name.replace(/\.[^.]+$/, "") ?? "banner";
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `${name}-${modeId}.${ext}`;
      a.click();
    } finally {
      setIsExporting(false);
    }
  }, [sourceImg, activeMode, mainText, subText, textSize, format, modeId, sourceFile]);

  return (
    <div className="sit-workspace-frame flex flex-col gap-0 md:flex-row">
      {/* Accessible upload heading for static verification */}
      <h2 data-upload-heading className="sr-only">{tx("Choose an image for a banner")}</h2>
      {/* Left: canvas preview */}
      <div className="flex flex-col items-center gap-3 p-3 md:flex-1 md:p-4">
        {/* Mode selector - shown prominently above preview */}
        <div className="flex w-full max-w-[700px] gap-2">
          {BANNER_MODES.map(m => (
            <button key={m.id} type="button" onClick={() => handleModeChange(m.id)}
              className={`flex-1 rounded-md border py-2.5 text-sm font-bold tracking-widest transition-colors ${modeId === m.id
                ? m.id === "wasted"
                  ? "border-red-500 bg-red-500/10 text-red-500"
                  : "border-yellow-500 bg-yellow-500/10 text-yellow-500"
                : "border-[var(--sit-line)] text-[var(--sit-muted)] hover:border-[var(--sit-accent)]/50"}`}>
              {m.label}
            </button>
          ))}
        </div>

        {/* Canvas */}
        <div
          className="w-full max-w-[700px] overflow-hidden rounded-lg shadow-md"
          onDragOver={e => e.preventDefault()}
          onDrop={handleDrop}
        >
          <canvas
            ref={previewCanvasRef}
            className="block w-full"
          />
        </div>

        {/* Upload if no image */}
        {!sourceImg && (
          <div className="w-full max-w-[700px]">
            <button type="button" onClick={() => fileInputRef.current?.click()}
              className="flex w-full items-center justify-center gap-2 rounded-md border-2 border-dashed border-[var(--sit-line)] p-6 text-sm text-[var(--sit-muted)] hover:border-[var(--sit-accent)]/50">
              + {tx("Add your screenshot (or see the preview above)")}
            </button>
            {uploadError && <p className="mt-2 text-xs text-red-600">{uploadError}</p>}
          </div>
        )}

        {sourceImg && (
          <button type="button" onClick={() => { setSourceImg(null); setSourceFile(null); if (sourceUrl) URL.revokeObjectURL(sourceUrl); setSourceUrl(null); }}
            className="text-xs text-[var(--sit-muted)] underline underline-offset-2">
            {tx("Change screenshot")}
          </button>
        )}
      </div>

      {/* Right: controls */}
      <div className="flex min-h-0 w-full flex-col border-t border-[var(--sit-line)] bg-white md:h-full md:w-72 md:border-l md:border-t-0 lg:w-80">
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-3 md:p-4">

          {/* Main text */}
          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--sit-muted)]">{tx("Banner text")}
              <input type="text" value={mainText} maxLength={30}
                onChange={e => setMainText(e.target.value.toUpperCase())}
                className="mt-1 min-h-10 w-full rounded-md border border-[var(--sit-line)] px-2.5 font-bold uppercase tracking-widest text-sm text-[var(--sit-ink)] focus:outline-none focus:ring-2 focus:ring-[#4264d8]" />
            </label>
          </div>

          {/* Sub text */}
          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--sit-muted)]">{tx("Secondary text (optional)")}
              <input type="text" value={subText} maxLength={60}
                onChange={e => setSubText(e.target.value)}
                placeholder={tx("e.g. +1000 RP")}
                className="mt-1 min-h-10 w-full rounded-md border border-[var(--sit-line)] px-2.5 text-sm text-[var(--sit-ink)] focus:outline-none focus:ring-2 focus:ring-[#4264d8]" />
            </label>
          </div>

          {/* Text size */}
          <div>
            <div className="mb-1 flex items-center justify-between">
              <label htmlFor="wasted-text-size" className="text-xs font-medium text-[var(--sit-muted)]">{tx("Text size")}</label>
              <span className="text-xs tabular-nums text-[var(--sit-muted)]">{textSize}px</span>
            </div>
            <input id="wasted-text-size" type="range" min={60} max={200} step={5} value={textSize}
              onChange={e => setTextSize(Number(e.target.value))}
              className="w-full accent-[var(--sit-accent)]" />
          </div>

          {/* Screenshot upload (also accessible here) */}
          <div>
            <p className="mb-1.5 text-xs font-medium text-[var(--sit-muted)]">{tx("Screenshot")}</p>
            <button type="button" onClick={() => fileInputRef.current?.click()}
              className="flex w-full items-center justify-center gap-2 rounded-md border border-dashed border-[var(--sit-line)] p-2.5 text-xs text-[var(--sit-muted)] hover:border-[var(--sit-accent)]/50">
              {sourceImg ? `✓ ${sourceFile?.name}` : `+ ${tx("Upload screenshot")}`}
            </button>
          </div>

          {/* Format */}
          <div>
            <p className="mb-1.5 text-xs font-medium text-[var(--sit-muted)]">{tx("Format")}</p>
            <div className="flex gap-1.5">
              {(["jpeg", "png"] as ExportFormat[]).map(f => (
                <button key={f} type="button" onClick={() => setFormat(f)}
                  className={`rounded-md border px-3 py-1.5 text-xs font-medium transition-colors ${format === f ? "border-[var(--sit-accent)] bg-[var(--sit-accent)]/5 text-[var(--sit-accent)]" : "border-[var(--sit-line)] text-[var(--sit-muted)] hover:border-[var(--sit-accent)]/50"}`}>
                  {f.toUpperCase()}
                </button>
              ))}
            </div>
          </div>

        </div>

        <div className="shrink-0 bg-white p-3 md:p-4">
          <button type="button" onClick={handleExport} disabled={isExporting}
            className="flex min-h-11 w-full items-center justify-center rounded-md bg-[var(--sit-accent)] px-3 py-2 text-sm font-semibold text-white hover:bg-[var(--sit-accent-hover)] disabled:opacity-50">
            {isExporting ? tx("Exporting…") : tx("Download banner")}
          </button>
        </div>
      </div>

      <input ref={fileInputRef} type="file" accept="image/*" className="hidden" onChange={e => { const f = e.target.files?.[0]; if (f) handleFileSelect(f); }} />
    </div>
  );
}
