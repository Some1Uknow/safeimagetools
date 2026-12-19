"use client";

/**
 * GTA 6 Thumbnail Maker.
 *
 * Eight art-directed looks, YouTube and TikTok canvases, headline + second line,
 * optional badge, optional cut-out, side placement, and an on/off credit mark.
 * Everything is drawn on a canvas locally; nothing is uploaded.
 *
 * The look set, layout maths and export sizes follow the genre conventions of
 * GTA 6 thumbnail makers. The artwork is generated here from our own definitions.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { editorText } from "@/lib/i18n/french-editor";

type ThumbnailFormat = "youtube" | "tiktok";
type ThumbnailStyle =
  | "viral"
  | "wanted"
  | "neon-sunset"
  | "ocean-drive"
  | "cover-art"
  | "heist-plan"
  | "postcards"
  | "pure-logo";

interface LookPlate {
  background: string;
  ring: string;
}

interface Look {
  name: string;
  fill: string;
  stroke: string | null;
  glow: string | null;
  label: string;
  plate: LookPlate | null;
  tape?: boolean;
}

const LOOKS: Record<ThumbnailStyle, Look> = {
  viral: {
    name: "Viral",
    fill: "#ffffff",
    stroke: "#2b1240",
    glow: "#ff2d78",
    label: "#ffffff",
    plate: null,
  },
  wanted: {
    name: "Wanted",
    fill: "#ffffff",
    stroke: "#eb2832",
    glow: null,
    label: "#ffffff",
    plate: null,
    tape: true,
  },
  "neon-sunset": {
    name: "Neon Sunset",
    fill: "linear-gradient(180deg,#d640aa 15%,#ff7a6b 70%,#ffb052)",
    stroke: "#2a0b3d",
    glow: null,
    label: "#ffffff",
    plate: null,
  },
  "ocean-drive": {
    name: "Ocean Drive",
    fill: "#ffffff",
    stroke: "#2d1450",
    glow: "#ffa0b4",
    label: "#ffffff",
    plate: null,
  },
  "cover-art": {
    name: "Cover Art",
    fill: "#1b1030",
    stroke: null,
    glow: null,
    label: "#1b1030",
    plate: { background: "#ffffff", ring: "#1b1030" },
  },
  "heist-plan": {
    name: "Heist Plan",
    fill: "#151515",
    stroke: null,
    glow: null,
    label: "#151515",
    plate: { background: "#f3ead6", ring: "#d21e28" },
  },
  postcards: {
    name: "Postcards",
    fill: "#ffffff",
    stroke: "#1c1c1c",
    glow: null,
    label: "#f76a54",
    plate: null,
  },
  "pure-logo": {
    name: "Pure Logo",
    fill: "#ffffff",
    stroke: "#2a0f3d",
    glow: "#d640aa",
    label: "#ffffff",
    plate: null,
  },
};

const STYLES: ThumbnailStyle[] = [
  "viral",
  "wanted",
  "neon-sunset",
  "ocean-drive",
  "cover-art",
  "heist-plan",
  "postcards",
  "pure-logo",
];

const FORMATS: Record<ThumbnailFormat, { width: number; height: number }> = {
  youtube: { width: 1280, height: 720 },
  tiktok: { width: 1080, height: 1920 },
};

const HEADLINE_FONT = "'Anton', Impact, 'Arial Black', sans-serif";
const LABEL_FONT = 'system-ui, "Segoe UI", Arial, sans-serif';
const CREDIT_TEXT = "safeimagetools.com";
const DEFAULT_HEADLINE = "GTA 6";

interface Props {
  locale?: string;
}

interface LoadedImage {
  image: HTMLImageElement;
  url: string;
  name: string;
}

interface ColourStop {
  offset: number;
  colour: string;
}

interface TextLine {
  text: string;
  px: number;
  x: number;
  y: number;
  align: "left" | "right" | "center";
}

interface BadgeBox {
  x: number;
  y: number;
  w: number;
  h: number;
  text: string;
  px: number;
}

interface CutoutBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface ThumbnailLayout {
  width: number;
  height: number;
  lines: TextLine[];
  badge: BadgeBox | null;
  cutout: CutoutBox | null;
  shade: { from: number; to: number; vertical: boolean };
  mark: { text: string; px: number; x: number; y: number } | null;
}

function sanitizeLine(value: string, max = 22): string {
  return [...value.replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, "").replace(/\s+/g, " ")]
    .slice(0, max)
    .join("")
    .trim()
    .toUpperCase();
}

function parseStops(fill: string): ColourStop[] {
  const matches = [...fill.matchAll(/(#[0-9a-fA-F]{6})(?:\s+(\d{1,3})%)?/g)];
  if (matches.length < 2) {
    return [{ offset: 0, colour: matches[0]?.[1] ?? fill }];
  }
  return matches.map((match, index) => ({
    offset: match[2] ? Number(match[2]) / 100 : index / (matches.length - 1),
    colour: match[1],
  }));
}

function coverRect(
  sourceWidth: number,
  sourceHeight: number,
  width: number,
  height: number,
): CutoutBox {
  const scale = Math.max(width / sourceWidth, height / sourceHeight);
  const w = sourceWidth * scale;
  const h = sourceHeight * scale;
  return { x: (width - w) / 2, y: (height - h) / 2, w, h };
}

function measureText(ctx: CanvasRenderingContext2D, text: string, px: number): number {
  ctx.font = `${Math.round(px)}px ${HEADLINE_FONT}`;
  return ctx.measureText(text).width;
}

function computeLayout(
  ctx: CanvasRenderingContext2D,
  format: ThumbnailFormat,
  line1: string,
  line2: string,
  badge: string,
  side: "left" | "right",
  credit: boolean,
  cutout: HTMLImageElement | null,
): ThumbnailLayout {
  const { width, height } = FORMATS[format];
  const isTiktok = format === "tiktok";
  const margin = Math.round(0.05 * width);
  const texts = [line1 || DEFAULT_HEADLINE, line2].filter(Boolean);
  const maxTextWidth = isTiktok ? width - 2 * margin : 0.56 * width;
  const fit = (text: string, ideal: number) =>
    Math.max(24, Math.min(ideal, (ideal * maxTextWidth) / Math.max(1, measureText(ctx, text, ideal))));

  const firstSize = fit(texts[0], isTiktok ? 0.26 * width : 0.25 * height);
  const secondSize = texts[1] ? fit(texts[1], 0.6 * firstSize) : 0;
  const sizes = [firstSize, secondSize].slice(0, texts.length);
  const gap = 0.12 * firstSize;
  const blockHeight = sizes.reduce((total, size) => total + 0.95 * size, 0) + gap * (texts.length - 1);
  const align: TextLine["align"] = isTiktok ? "center" : side;
  const anchorX = isTiktok ? width / 2 : side === "left" ? margin : width - margin;
  let baseline = isTiktok ? 0.16 * height : 0.62 * height - blockHeight / 2;

  const lines: TextLine[] = texts.map((text, index) => {
    baseline += 0.82 * sizes[index];
    const line: TextLine = { text, px: sizes[index], x: anchorX, y: baseline, align };
    baseline += 0.13 * sizes[index] + gap;
    return line;
  });

  const badgePx = Math.round((isTiktok ? width : height) * 0.055);
  let badgeBox: BadgeBox | null = null;
  if (badge) {
    const w = Math.round(measureText(ctx, badge, badgePx) + 1.4 * badgePx);
    const h = Math.round(1.6 * badgePx);
    const rawY = Math.round((lines[0]?.y ?? margin) - (lines[0]?.px ?? 0) * 0.82 - h - gap);
    badgeBox = {
      x: isTiktok ? Math.round(width / 2 - w / 2) : side === "left" ? margin : width - margin - w,
      y: Math.max(margin, rawY),
      w,
      h,
      text: badge,
      px: badgePx,
    };
  }

  let cutoutBox: CutoutBox | null = null;
  if (cutout && cutout.width > 0 && cutout.height > 0) {
    const zone = isTiktok
      ? { x: 0, y: 0.45 * height, w: width, h: 0.55 * height }
      : {
          x: side === "left" ? 0.54 * width : 0,
          y: 0.04 * height,
          w: 0.46 * width,
          h: 0.96 * height,
        };
    const scale = Math.min(zone.w / cutout.width, zone.h / cutout.height);
    const w = cutout.width * scale;
    const h = cutout.height * scale;
    cutoutBox = { x: zone.x + (zone.w - w) / 2, y: zone.y + zone.h - h, w, h };
  }

  const shade = isTiktok
    ? { from: 0, to: 0.5 * height, vertical: true }
    : side === "left"
      ? { from: 0, to: 0.7 * width, vertical: false }
      : { from: width, to: 0.3 * width, vertical: false };

  const creditPx = Math.round((isTiktok ? width : height) * 0.028);
  const mark = credit
    ? {
        text: CREDIT_TEXT,
        px: creditPx,
        x: isTiktok || side === "right" ? margin : width - margin,
        y: height - Math.round(1.2 * creditPx),
      }
    : null;

  return { width, height, lines, badge: badgeBox, cutout: cutoutBox, shade, mark };
}

interface DrawOptions {
  format: ThumbnailFormat;
  style: ThumbnailStyle;
  line1: string;
  line2: string;
  badge: string;
  side: "left" | "right";
  credit: boolean;
  background: HTMLImageElement | null;
  cutout: HTMLImageElement | null;
}

export function drawThumbnail(canvas: HTMLCanvasElement, options: DrawOptions) {
  const { format, style, line1, line2, badge, side, credit, background, cutout } = options;
  const look = LOOKS[style] ?? LOOKS["neon-sunset"];
  const context = canvas.getContext("2d");
  if (!context) return;

  const measureContext = document.createElement("canvas").getContext("2d");
  if (!measureContext) return;

  const layout = computeLayout(
    measureContext,
    format,
    line1,
    line2,
    badge,
    side,
    credit,
    cutout,
  );
  const { width, height } = layout;
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;

  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.direction = "ltr";
  ctx.clearRect(0, 0, width, height);

  if (background && background.width > 0 && background.height > 0) {
    const rect = coverRect(background.width, background.height, width, height);
    ctx.drawImage(background, rect.x, rect.y, rect.w, rect.h);
  } else {
    const stops = parseStops(look.fill);
    const gradient = ctx.createLinearGradient(0, 0, width, height);
    const from = look.stroke ?? look.plate?.ring ?? "#1b1030";
    const to = stops.length > 1 ? stops[stops.length - 1].colour : (look.plate?.background ?? stops[0].colour);
    gradient.addColorStop(0, from);
    gradient.addColorStop(1, to);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, width, height);
  }

  const shade = layout.shade.vertical
    ? ctx.createLinearGradient(0, layout.shade.from, 0, layout.shade.to)
    : ctx.createLinearGradient(layout.shade.from, 0, layout.shade.to, 0);
  shade.addColorStop(0, "rgba(8,4,16,0.72)");
  shade.addColorStop(1, "rgba(8,4,16,0)");
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, width, height);

  if (cutout && layout.cutout) {
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.55)";
    ctx.shadowBlur = 0.03 * height;
    ctx.drawImage(cutout, layout.cutout.x, layout.cutout.y, layout.cutout.w, layout.cutout.h);
    ctx.restore();
  }

  if (layout.badge) {
    const box = layout.badge;
    ctx.save();
    ctx.fillStyle = look.tape ? "#ffd166" : (look.stroke ?? look.plate?.ring ?? "#ff4f9a");
    ctx.beginPath();
    ctx.roundRect(box.x, box.y, box.w, box.h, 0.2 * box.h);
    ctx.fill();
    ctx.font = `800 ${box.px}px ${LABEL_FONT}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = look.tape ? "#111111" : "#ffffff";
    ctx.fillText(box.text, box.x + box.w / 2, box.y + box.h / 2 + 0.05 * box.px);
    ctx.restore();
  }

  ctx.textBaseline = "alphabetic";
  ctx.lineJoin = "round";

  for (const line of layout.lines) {
    ctx.save();
    ctx.font = `${Math.round(line.px)}px ${HEADLINE_FONT}`;
    ctx.textAlign = line.align;

    if (look.plate) {
      const textWidth = ctx.measureText(line.text).width;
      const rectX =
        line.align === "left" ? line.x : line.align === "right" ? line.x - textWidth : line.x - textWidth / 2;
      ctx.fillStyle = look.plate.background;
      ctx.fillRect(rectX - 0.2 * line.px, line.y - 0.85 * line.px, textWidth + 0.4 * line.px, 1.05 * line.px);
    }

    if (look.stroke) {
      ctx.strokeStyle = look.stroke;
      ctx.lineWidth = 0.14 * line.px;
      ctx.shadowColor = look.glow ?? "rgba(0,0,0,0.45)";
      ctx.shadowBlur = look.glow ? 0.12 * line.px : 0;
      ctx.shadowOffsetY = look.glow ? 0 : 0.06 * line.px;
      ctx.strokeText(line.text, line.x, line.y);
      ctx.shadowBlur = 0;
      ctx.shadowOffsetY = 0;
      ctx.shadowColor = "transparent";
    }

    const stops = parseStops(look.fill);
    if (stops.length > 1) {
      const fillGradient = ctx.createLinearGradient(0, line.y - 0.82 * line.px, 0, line.y + 0.05 * line.px);
      for (const stop of stops) fillGradient.addColorStop(stop.offset, stop.colour);
      ctx.fillStyle = fillGradient;
    } else {
      ctx.fillStyle = stops[0].colour;
    }
    ctx.fillText(line.text, line.x, line.y);
    ctx.restore();
  }

  if (layout.mark) {
    ctx.save();
    ctx.globalAlpha = 0.6;
    ctx.font = `600 ${layout.mark.px}px ${LABEL_FONT}`;
    ctx.textAlign = layout.mark.x < width / 2 ? "left" : "right";
    ctx.fillStyle = "#ffffff";
    ctx.fillText(layout.mark.text, layout.mark.x, layout.mark.y);
    ctx.restore();
  }
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.rel = "noopener";
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function slugify(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40);
}

function LookDot({
  style,
  selected,
  fontReady,
  onPick,
}: {
  style: ThumbnailStyle;
  selected: boolean;
  fontReady: boolean;
  onPick: () => void;
}) {
  const look = LOOKS[style];
  const previewRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = previewRef.current;
    if (!canvas) return;
    const render = () => {
      const offscreen = document.createElement("canvas");
      drawThumbnail(offscreen, {
        format: "youtube",
        style,
        line1: "GTA 6",
        line2: "",
        badge: "",
        side: "left",
        credit: false,
        background: null,
        cutout: null,
      });
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      canvas.width = 192;
      canvas.height = 108;
      ctx.drawImage(offscreen, 0, 0, canvas.width, canvas.height);
    };
    render();
  }, [style, fontReady]);

  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      data-style={style}
      onClick={onPick}
      title={look.name}
      className={`group flex flex-col overflow-hidden rounded-lg text-start ring-1 transition-colors ${
        selected
          ? "ring-2 ring-[var(--sit-accent)]"
          : "ring-[var(--sit-line)] hover:ring-[var(--sit-accent)]/60"
      }`}
    >
      <span className="relative block aspect-video w-full overflow-hidden bg-[var(--sit-line)]">
        <canvas ref={previewRef} aria-hidden="true" className="size-full object-cover" />
        {selected && (
          <span className="absolute right-1.5 top-1.5 grid size-4 place-items-center rounded-full bg-[var(--sit-accent)] text-[9px] font-bold text-white">
            ✓
          </span>
        )}
      </span>
      <span
        className={`flex items-center justify-between gap-1 px-2 py-1.5 text-[11px] font-semibold ${
          selected ? "bg-[var(--sit-accent)]/10 text-[var(--sit-ink)]" : "bg-white text-[var(--sit-muted)]"
        }`}
      >
        <span className="truncate">{look.name}</span>
        <span
          aria-hidden="true"
          className="size-2.5 shrink-0 rounded-full"
          style={{
            background: look.plate?.background ?? look.fill,
            boxShadow: `inset 0 0 0 1px ${look.stroke ?? look.plate?.ring ?? "#ffffff"}`,
          }}
        />
      </span>
    </button>
  );
}

function RadioRow<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { key: T; label: string }[];
  onChange: (value: T) => void;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-2">
      {options.map((option) => (
        <button
          key={option.key}
          type="button"
          role="radio"
          aria-checked={value === option.key}
          onClick={() => onChange(option.key)}
          className={`min-h-11 rounded-sm px-3 text-sm font-semibold ring-1 transition-colors ${
            value === option.key
              ? "bg-[var(--sit-ink)] text-white ring-[var(--sit-ink)]"
              : "bg-white text-[var(--sit-muted)] ring-[var(--sit-line)] hover:text-[var(--sit-ink)]"
          }`}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

function useImageFile() {
  const [loaded, setLoaded] = useState<LoadedImage | null>(null);
  const currentRef = useRef<LoadedImage | null>(null);
  const tokenRef = useRef(0);

  const apply = useCallback((next: LoadedImage | null) => {
    currentRef.current = next;
    setLoaded(next);
  }, []);

  const load = useCallback(
    (file: File | null) => {
      tokenRef.current += 1;
      const token = tokenRef.current;
      if (currentRef.current) {
        URL.revokeObjectURL(currentRef.current.url);
        apply(null);
      }
      if (!file || !/^image\/(png|jpeg|webp)$/.test(file.type)) return;
      const url = URL.createObjectURL(file);
      const image = new Image();
      image.decoding = "async";
      image.onload = () => {
        if (tokenRef.current === token) apply({ image, url, name: file.name });
        else URL.revokeObjectURL(url);
      };
      image.onerror = () => URL.revokeObjectURL(url);
      image.src = url;
    },
    [apply],
  );

  const clear = useCallback(() => {
    tokenRef.current += 1;
    if (currentRef.current) URL.revokeObjectURL(currentRef.current.url);
    apply(null);
  }, [apply]);

  useEffect(
    () => () => {
      if (currentRef.current) URL.revokeObjectURL(currentRef.current.url);
    },
    [],
  );

  return { loaded, load, clear };
}

export function GtaThumbnailMaker({ locale = "en" }: Props) {
  const tx = useCallback((text: string) => editorText(locale, text), [locale]);

  const [format, setFormat] = useState<ThumbnailFormat>("youtube");
  const [style, setStyle] = useState<ThumbnailStyle>("neon-sunset");
  const [line1, setLine1] = useState("");
  const [line2, setLine2] = useState("");
  const [badge, setBadge] = useState("");
  const [side, setSide] = useState<"left" | "right">("left");
  const [credit, setCredit] = useState(true);
  const [status, setStatus] = useState<"idle" | "exporting" | "done">("idle");
  const [fontsReady, setFontsReady] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const backgroundInputRef = useRef<HTMLInputElement>(null);
  const cutoutInputRef = useRef<HTMLInputElement>(null);
  const background = useImageFile();
  const cutout = useImageFile();

  const cleanLine1 = useMemo(() => sanitizeLine(line1), [line1]);
  const cleanLine2 = useMemo(() => sanitizeLine(line2), [line2]);
  const cleanBadge = useMemo(() => sanitizeLine(badge, 12), [badge]);

  useEffect(() => {
    let active = true;
    if (!document.fonts) {
      setFontsReady(true);
      return;
    }
    document.fonts
      .load(`80px ${HEADLINE_FONT}`)
      .catch(() => [])
      .then(() => {
        if (active) setFontsReady(true);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    drawThumbnail(canvas, {
      format,
      style,
      line1: cleanLine1,
      line2: cleanLine2,
      badge: cleanBadge,
      side,
      credit,
      background: background.loaded?.image ?? null,
      cutout: cutout.loaded?.image ?? null,
    });
  }, [
    format,
    style,
    cleanLine1,
    cleanLine2,
    cleanBadge,
    side,
    credit,
    background.loaded,
    cutout.loaded,
    fontsReady,
  ]);

  const exportImage = useCallback(
    async (extension: "png" | "jpg") => {
      if (status === "exporting") return;
      setStatus("exporting");
      try {
        if (document.fonts) await document.fonts.load(`80px ${HEADLINE_FONT}`).catch(() => []);
        const canvas = document.createElement("canvas");
        drawThumbnail(canvas, {
          format,
          style,
          line1: cleanLine1,
          line2: cleanLine2,
          badge: cleanBadge,
          side,
          credit,
          background: background.loaded?.image ?? null,
          cutout: cutout.loaded?.image ?? null,
        });
        const blob = await new Promise<Blob | null>((resolve) =>
          canvas.toBlob(resolve, extension === "png" ? "image/png" : "image/jpeg", extension === "png" ? undefined : 0.92),
        );
        if (!blob) {
          setStatus("idle");
          return;
        }
        const name = slugify(cleanLine1 || "gta6") || "gta6";
        downloadBlob(blob, `${name}-gta6-thumbnail-${format}.${extension}`);
        setStatus("done");
        window.setTimeout(() => setStatus("idle"), 2200);
      } finally {
        setStatus((current) => (current === "exporting" ? "idle" : current));
      }
    },
    [status, format, style, cleanLine1, cleanLine2, cleanBadge, side, credit, background.loaded, cutout.loaded],
  );

  const activeLook = LOOKS[style];

  return (
    <div data-gta6-thumbnail-maker className="flex flex-col gap-5 lg:flex-row lg:items-start">
      <h2 data-upload-heading className="sr-only">
        {tx("Choose an image for a GTA 6 YouTube thumbnail")}
      </h2>

      <div className="flex min-w-0 flex-1 flex-col gap-3">
        <div className="flex min-h-[260px] items-center justify-center overflow-hidden rounded-xl bg-black/40 p-3 ring-1 ring-black/15">
          <canvas
            ref={canvasRef}
            role="img"
            aria-label={tx("GTA 6 thumbnail preview")}
            data-format={format}
            className={`h-auto w-auto max-w-full rounded-md ${format === "tiktok" ? "max-h-[520px]" : "max-h-[420px]"}`}
          />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => void exportImage("png")}
            disabled={status === "exporting"}
            data-cta="gta6-thumb-png"
            className="flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[var(--sit-accent)] px-6 text-sm font-bold text-white hover:bg-[var(--sit-accent-hover)] disabled:opacity-60"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
              <path d="M12 3v12m0 0 4-4m-4 4-4-4M4 19h16" />
            </svg>
            {status === "exporting" ? tx("Exporting…") : status === "done" ? tx("Downloaded") : tx("Download PNG")}
          </button>
          <button
            type="button"
            onClick={() => void exportImage("jpg")}
            disabled={status === "exporting"}
            data-cta="gta6-thumb-jpg"
            className="min-h-12 rounded-xl px-5 text-sm font-semibold text-[var(--sit-ink)] ring-1 ring-[var(--sit-line)] hover:bg-[var(--sit-line)]/40 disabled:opacity-60"
          >
            {tx("Download JPG")}
          </button>
        </div>

        <p className="text-xs leading-relaxed text-[var(--sit-muted)]">
          {tx("Font and artwork render locally in your browser. Nothing is uploaded.")}
        </p>
      </div>

      <div className="flex w-full shrink-0 flex-col gap-4 rounded-xl border border-[var(--sit-line)] bg-[var(--sit-surface)] p-4 lg:w-[380px] xl:w-[420px]">
        <div className="flex flex-col gap-2">
          <span className="text-xs font-semibold text-[var(--sit-ink)]">{tx("Format")}</span>
          <RadioRow
            label={tx("Format")}
            value={format}
            onChange={setFormat}
            options={[
              { key: "youtube", label: tx("YouTube") },
              { key: "tiktok", label: tx("TikTok") },
            ]}
          />
        </div>

        <div className="flex flex-col gap-2">
          <span className="text-xs font-semibold text-[var(--sit-ink)]">{tx("Look")}</span>
          <div
            role="radiogroup"
            aria-label={tx("Look")}
            className="grid grid-cols-2 gap-2"
          >
            {STYLES.map((item) => (
              <LookDot
                key={item}
                style={item}
                selected={style === item}
                fontReady={fontsReady}
                onPick={() => setStyle(item)}
              />
            ))}
          </div>
        </div>

        <label className="flex flex-col gap-1.5 text-xs font-semibold text-[var(--sit-muted)]">
          {tx("Title line 1")}
          <input
            type="text"
            value={line1}
            maxLength={22}
            placeholder={DEFAULT_HEADLINE}
            onChange={(event) => {
              setStatus("idle");
              setLine1(event.target.value);
            }}
            className="min-h-11 rounded-lg border border-[var(--sit-line)] bg-white px-3 text-base font-medium text-[var(--sit-ink)]"
          />
        </label>

        <label className="flex flex-col gap-1.5 text-xs font-semibold text-[var(--sit-muted)]">
          {tx("Title line 2")}
          <input
            type="text"
            value={line2}
            maxLength={22}
            onChange={(event) => {
              setStatus("idle");
              setLine2(event.target.value);
            }}
            className="min-h-11 rounded-lg border border-[var(--sit-line)] bg-white px-3 text-base font-medium text-[var(--sit-ink)]"
          />
        </label>

        <label className="flex flex-col gap-1.5 text-xs font-semibold text-[var(--sit-muted)]">
          {tx("Badge")}
          <input
            type="text"
            value={badge}
            maxLength={12}
            placeholder={tx("100% REAL")}
            onChange={(event) => {
              setStatus("idle");
              setBadge(event.target.value);
            }}
            className="min-h-11 rounded-lg border border-[var(--sit-line)] bg-white px-3 text-base font-medium text-[var(--sit-ink)]"
          />
        </label>

        <div className="flex flex-col gap-1.5">
          <span className="text-xs font-semibold text-[var(--sit-ink)]">{tx("Background")}</span>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => backgroundInputRef.current?.click()}
              className="inline-flex min-h-11 items-center rounded-lg px-4 text-sm font-semibold text-[var(--sit-ink)] ring-1 ring-[var(--sit-line)] hover:bg-[var(--sit-line)]/30"
            >
              {tx("Choose image")}
            </button>
            {background.loaded && (
              <button
                type="button"
                onClick={background.clear}
                className="min-h-11 text-sm text-[var(--sit-muted)] hover:text-[var(--sit-ink)]"
              >
                {tx("Remove")}
              </button>
            )}
            <input
              ref={backgroundInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              data-upload="background"
              aria-label={`${tx("Choose image")} · ${tx("Background")}`}
              className="sr-only"
              onChange={(event) => {
                background.load(event.target.files?.[0] ?? null);
                event.target.value = "";
              }}
            />
          </div>
          <p className="text-xs leading-relaxed text-[var(--sit-muted)]">
            {background.loaded ? background.loaded.name : tx("Use your own gameplay screenshot as the backdrop.")}
          </p>
        </div>

        <div className="flex flex-col gap-1.5">
          <span className="text-xs font-semibold text-[var(--sit-ink)]">{tx("Cut-out")}</span>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => cutoutInputRef.current?.click()}
              className="inline-flex min-h-11 items-center rounded-lg px-4 text-sm font-semibold text-[var(--sit-ink)] ring-1 ring-[var(--sit-line)] hover:bg-[var(--sit-line)]/30"
            >
              {tx("Choose image")}
            </button>
            {cutout.loaded && (
              <button
                type="button"
                onClick={cutout.clear}
                className="min-h-11 text-sm text-[var(--sit-muted)] hover:text-[var(--sit-ink)]"
              >
                {tx("Remove")}
              </button>
            )}
            <input
              ref={cutoutInputRef}
              type="file"
              accept="image/png,image/webp"
              data-upload="cutout"
              aria-label={`${tx("Choose image")} · ${tx("Cut-out")}`}
              className="sr-only"
              onChange={(event) => {
                cutout.load(event.target.files?.[0] ?? null);
                event.target.value = "";
              }}
            />
          </div>
          <p className="text-xs leading-relaxed text-[var(--sit-muted)]">
            {cutout.loaded ? cutout.loaded.name : tx("Add a transparent PNG of your character to place beside the title.")}
          </p>
        </div>

        {format === "youtube" && (
          <div className="flex flex-col gap-2">
            <span className="text-xs font-semibold text-[var(--sit-ink)]">{tx("Title side")}</span>
            <RadioRow
              label={tx("Title side")}
              value={side}
              onChange={setSide}
              options={[
                { key: "left", label: tx("Left") },
                { key: "right", label: tx("Right") },
              ]}
            />
          </div>
        )}

        <label className="flex min-h-11 items-center gap-2 text-sm text-[var(--sit-ink)]">
          <input
            type="checkbox"
            checked={credit}
            data-credit
            onChange={(event) => setCredit(event.target.checked)}
            className="size-4 accent-[var(--sit-accent)]"
          />
          {tx("Show site credit")}
        </label>

        <p className="text-xs leading-relaxed text-[var(--sit-muted)]">
          {tx("Active look:")}{" "}
          <strong className="text-[var(--sit-ink)]">{activeLook.name}</strong>{" "}
          · {FORMATS[format].width}×{FORMATS[format].height}
        </p>
      </div>
    </div>
  );
}
