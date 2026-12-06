"use client";

/**
 * GTA 6 Wallpaper Maker — library-driven wallpaper studio.
 *
 * Pick a screen size, pick a piece of original art (or your own screenshot), frame it,
 * darken it, add an inner shadow, layer cut-outs or other art on top, and download at
 * the exact device resolution. Everything is rendered locally on a canvas.
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { editorText } from "@/lib/i18n/french-editor";
import {
  GTA_ART_CATEGORIES,
  GTA_ART_LIBRARY,
  GTA_CUTOUTS,
  cutoutDataUrl,
  gtaArtThumbnail,
  renderGtaArt,
  type ArtCategory,
  type GtaArtItem,
  type GtaCutoutItem,
} from "@/lib/gta-art";

interface Props {
  locale?: string;
}

type ExportFormat = "jpg" | "png";

interface ScreenPreset {
  id: string;
  label: string;
  group: "Phone" | "Tablet" | "Desktop" | "Custom";
  width: number;
  height: number;
}

const SCREEN_PRESETS: ScreenPreset[] = [
  { id: "iphone-18-pro-max", label: "iPhone 18 Pro Max", group: "Phone", width: 1320, height: 2868 },
  { id: "iphone-16-17", label: "iPhone 16 / 17", group: "Phone", width: 1206, height: 2622 },
  { id: "galaxy-s26-ultra", label: "Galaxy S26 Ultra", group: "Phone", width: 1440, height: 3120 },
  { id: "android-fhd", label: "Android FHD+", group: "Phone", width: 1080, height: 2400 },
  { id: "ipad-pro-13", label: "iPad Pro 13″", group: "Tablet", width: 2064, height: 2752 },
  { id: "desktop-1080", label: "1080p", group: "Desktop", width: 1920, height: 1080 },
  { id: "desktop-1440", label: "1440p", group: "Desktop", width: 2560, height: 1440 },
  { id: "desktop-4k", label: "4K", group: "Desktop", width: 3840, height: 2160 },
  { id: "macbook", label: "MacBook", group: "Desktop", width: 2560, height: 1664 },
  { id: "ultrawide", label: "Ultrawide", group: "Desktop", width: 3440, height: 1440 },
  { id: "super-ultrawide", label: "Super ultrawide", group: "Desktop", width: 5120, height: 1440 },
  { id: "steam-deck", label: "Steam Deck", group: "Desktop", width: 1280, height: 800 },
  { id: "custom", label: "Custom", group: "Custom", width: 1920, height: 1080 },
];

const SIZE_GROUPS: ScreenPreset["group"][] = ["Phone", "Tablet", "Desktop"];

const ART_LIMIT = 24;
const CUTOUT_LIMIT = 24;
const MAX_OVERLAYS = 12;

interface BackgroundArt {
  kind: "art";
  item: GtaArtItem;
}

interface BackgroundImage {
  kind: "image";
  image: HTMLImageElement;
  title: string;
}

type Background = BackgroundArt | BackgroundImage;

interface ViewState {
  zoom: number;
  panX: number;
  panY: number;
}

interface FadeState {
  on: boolean;
  hue: number | "white" | "black";
  strength: number;
  border: boolean;
}

interface OverlayLayer {
  id: number;
  title: string;
  image: HTMLImageElement;
  x: number;
  y: number;
  size: number;
  opacity: number;
  glowOn: boolean;
  glowHue: number | "white" | "black";
  glowStrength: number;
}

interface DragState {
  pointerId: number;
  kind: "background" | "overlay";
  overlayId?: number;
  startX: number;
  startY: number;
  panX: number;
  panY: number;
  overlayX: number;
  overlayY: number;
}

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.decoding = "async";
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Could not load this image."));
    image.src = src;
  });
}

export function fadeColour(hue: FadeState["hue"], alpha: number): string {
  if (hue === "white") return `rgba(255, 255, 255, ${alpha})`;
  if (hue === "black") return `rgba(0, 0, 0, ${alpha})`;
  return `hsla(${hue}, 100%, 55%, ${alpha})`;
}

function overlayBox(layer: OverlayLayer, width: number, height: number) {
  const base = Math.min(width, height) * layer.size;
  const w = base;
  const h = base * (layer.image.naturalHeight / layer.image.naturalWidth);
  return {
    x: layer.x * width - w / 2,
    y: layer.y * height - h / 2,
    w,
    h,
  };
}

interface DrawOptions {
  background: Background;
  view: ViewState;
  screenWidth: number;
  screenHeight: number;
  dim: number;
  fade: FadeState;
  overlays: OverlayLayer[];
}

export function drawWallpaper(ctx: CanvasRenderingContext2D, options: DrawOptions) {
  const { background, view, screenWidth: width, screenHeight: height, dim, fade, overlays } = options;
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = "#0d0a12";
  ctx.fillRect(0, 0, width, height);

  const sourceWidth = background.kind === "image" ? background.image.naturalWidth : width;
  const sourceHeight = background.kind === "image" ? background.image.naturalHeight : height;
  const cover = Math.max(width / sourceWidth, height / sourceHeight);
  const scale = cover * view.zoom;
  const drawWidth = sourceWidth * scale;
  const drawHeight = sourceHeight * scale;
  const drawX = (width - drawWidth) / 2 - (view.panX * (drawWidth - width)) / 2;
  const drawY = (height - drawHeight) / 2 - (view.panY * (drawHeight - height)) / 2;

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, width, height);
  ctx.clip();

  if (background.kind === "art") {
    ctx.save();
    ctx.translate(drawX, drawY);
    ctx.scale(scale, scale);
    renderGtaArt(ctx, background.item, width, height);
    ctx.restore();
  } else {
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(background.image, drawX, drawY, drawWidth, drawHeight);
  }

  if (dim > 0) {
    ctx.fillStyle = `rgba(8, 4, 14, ${dim})`;
    ctx.fillRect(0, 0, width, height);
  }

  if (fade.on && fade.strength > 0) {
    if (!fade.border) {
      const size = height * (0.2 + 0.6 * fade.strength);
      const gradient = ctx.createLinearGradient(0, height, 0, height - size);
      const stops: [number, number][] = [
        [0, 1],
        [0.2, 0.86],
        [0.45, 0.55],
        [0.7, 0.22],
        [0.88, 0.06],
        [1, 0],
      ];
      for (const [position, alpha] of stops) {
        gradient.addColorStop(position, fadeColour(fade.hue, alpha * (0.65 + 0.35 * fade.strength)));
      }
      ctx.fillStyle = gradient;
      ctx.fillRect(0, height - size, width, size);
    } else {
      const size = 0.22 * Math.min(width, height) * fade.strength;
      const padding = Math.ceil(3 * size) + 2;
      ctx.save();
      ctx.beginPath();
      ctx.rect(-padding, -padding, width + padding * 2, height + padding * 2);
      ctx.rect(0, 0, width, height);
      ctx.fillStyle = fadeColour(fade.hue, 1);
      ctx.shadowColor = fadeColour(fade.hue, 1);
      ctx.shadowBlur = size;
      const passes = 1 + Math.round(3 * fade.strength);
      for (let i = 0; i < passes; i += 1) ctx.fill("evenodd");
      ctx.restore();
    }
  }

  for (const layer of overlays) {
    const box = overlayBox(layer, width, height);
    ctx.save();
    ctx.globalAlpha = layer.opacity;
    if (layer.glowOn && layer.glowStrength > 0) {
      ctx.shadowColor = fadeColour(layer.glowHue, 1);
      ctx.shadowBlur = 0.18 * Math.min(box.w, box.h) * layer.glowStrength;
      for (let pass = 0; pass < 3; pass += 1) {
        ctx.drawImage(layer.image, box.x, box.y, box.w, box.h);
      }
      ctx.shadowColor = "transparent";
    }
    ctx.drawImage(layer.image, box.x, box.y, box.w, box.h);
    ctx.restore();
  }

  ctx.restore();
}

// --------------------------------------------------------------------------- picker cards

interface ArtThumbProps {
  item: GtaArtItem;
  selected: boolean;
  onPick: (item: GtaArtItem) => void;
}

function ArtThumb({ item, selected, onPick }: ArtThumbProps) {
  const [src, setSrc] = useState("");
  useEffect(() => {
    setSrc(gtaArtThumbnail(item));
  }, [item]);
  return (
    <button
      type="button"
      onClick={() => onPick(item)}
      title={item.title}
      aria-pressed={selected}
      className={`group relative aspect-[8/5] w-full overflow-hidden rounded-lg border-2 transition-colors ${selected ? "border-[var(--sit-accent)]" : "border-transparent hover:border-[var(--sit-accent)]/50"}`}
    >
      {src ? (
        <img src={src} alt={item.title} className="size-full object-cover" loading="lazy" />
      ) : (
        <span className="block size-full bg-[var(--sit-line)]" />
      )}
      <span className="pointer-events-none absolute inset-x-0 bottom-0 truncate bg-gradient-to-t from-black/70 to-transparent px-1.5 pb-1 pt-4 text-left text-[10px] font-medium text-white/90">
        {item.title}
      </span>
    </button>
  );
}

interface CutoutThumbProps {
  item: GtaCutoutItem;
  selected: boolean;
  onPick: (item: GtaCutoutItem) => void;
}

function CutoutThumb({ item, selected, onPick }: CutoutThumbProps) {
  return (
    <button
      type="button"
      onClick={() => onPick(item)}
      title={item.title}
      className={`relative flex aspect-square items-center justify-center overflow-hidden rounded-lg border-2 bg-[repeating-conic-gradient(#eef0f2_0_25%,#ffffff_0_50%)] bg-[length:14px_14px] transition-colors ${selected ? "border-[var(--sit-accent)]" : "border-transparent hover:border-[var(--sit-accent)]/50"}`}
    >
      <img src={cutoutDataUrl(item)} alt={item.title} className="size-full object-contain p-1" loading="lazy" />
    </button>
  );
}

// --------------------------------------------------------------------------- UI helpers

function SectionCard({
  number,
  title,
  aside,
  children,
}: {
  number: number;
  title: string;
  aside?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-[var(--sit-line)] bg-[var(--sit-surface)] p-4">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-[var(--sit-ink)]">
          <span className="flex size-6 items-center justify-center rounded-full bg-[var(--sit-accent)]/12 text-[11px] font-bold text-[var(--sit-accent)]">
            {number}
          </span>
          {title}
        </h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

function RangeRow({
  label,
  value,
  min,
  max,
  step,
  display,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  display: string;
  onChange: (value: number) => void;
}) {
  return (
    <label className="block py-1.5">
      <span className="mb-1 flex items-center justify-between text-xs font-medium text-[var(--sit-ink)]">
        {label}
        <span className="tabular-nums text-[var(--sit-muted)]">{display}</span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        className="w-full accent-[var(--sit-accent)]"
      />
    </label>
  );
}

function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: () => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={onChange}
      className="relative grid h-11 w-11 shrink-0 place-items-center"
    >
      {/* The workspace sets a 44px min tap target on buttons, so the pill
          track lives one level down and keeps its 44 × 24 switch shape. */}
      <span
        aria-hidden
        className={`relative block h-6 w-11 rounded-full transition-colors ${checked ? "bg-[var(--sit-accent)]" : "bg-[var(--sit-line)]"}`}
      >
        <span
          className={`absolute left-0.5 top-0.5 size-5 rounded-full bg-white shadow transition-transform ${checked ? "translate-x-5" : ""}`}
        />
      </span>
    </button>
  );
}

function ColourSwatches({
  value,
  onChange,
}: {
  value: FadeState["hue"];
  onChange: (value: FadeState["hue"]) => void;
}) {
  return (
    <>
      <input
        type="range"
        min={0}
        max={360}
        step={1}
        value={typeof value === "number" ? value : 0}
        aria-label="Colour"
        onChange={(event) => onChange(Number(event.target.value))}
        className="hue-range h-5 flex-1 cursor-pointer appearance-none"
        style={{
          background:
            "linear-gradient(90deg,#ff0000,#ffff00,#00ff00,#00ffff,#0000ff,#ff00ff,#ff0000)",
          borderRadius: 999,
        }}
      />
      {(["white", "black"] as const).map((colour) => (
        <button
          key={colour}
          type="button"
          onClick={() => onChange(colour)}
          aria-pressed={value === colour}
          className={`h-8 shrink-0 rounded-full px-3 text-[11px] font-semibold capitalize transition-colors ${value === colour ? "bg-[var(--sit-ink)] text-white" : "bg-[var(--sit-line)] text-[var(--sit-muted)] hover:text-[var(--sit-ink)]"}`}
        >
          {colour}
        </button>
      ))}
    </>
  );
}

// --------------------------------------------------------------------------- component

export function GtaWallpaperMaker({ locale = "en" }: Props) {
  const tx = useCallback((text: string) => editorText(locale, text), [locale]);

  const [screenId, setScreenId] = useState("desktop-1080");
  const [customWidth, setCustomWidth] = useState(1920);
  const [customHeight, setCustomHeight] = useState(1080);
  const [background, setBackground] = useState<Background>({ kind: "art", item: GTA_ART_LIBRARY[0] });
  const [view, setView] = useState<ViewState>({ zoom: 1, panX: 0, panY: 0 });
  const [dim, setDim] = useState(0);
  const [fade, setFade] = useState<FadeState>({ on: false, hue: "black", strength: 0.5, border: false });
  const [overlays, setOverlays] = useState<OverlayLayer[]>([]);
  const [selectedOverlay, setSelectedOverlay] = useState<number | null>(null);
  const [format, setFormat] = useState<ExportFormat>("jpg");
  const [exporting, setExporting] = useState(false);
  const [uploadError, setUploadError] = useState("");

  const [category, setCategory] = useState<"all" | ArtCategory>("all");
  const [artQuery, setArtQuery] = useState("");
  const [artExpanded, setArtExpanded] = useState(false);
  const [overlayMode, setOverlayMode] = useState<"cutouts" | "all">("cutouts");
  const [overlayQuery, setOverlayQuery] = useState("");
  const [overlayExpanded, setOverlayExpanded] = useState(false);

  const previewRef = useRef<HTMLCanvasElement>(null);
  const dragRef = useRef<DragState | null>(null);
  const overlayIdRef = useRef(1);
  const backgroundInputRef = useRef<HTMLInputElement>(null);
  const overlayInputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  const preset = SCREEN_PRESETS.find((item) => item.id === screenId) ?? SCREEN_PRESETS[5];
  const screenWidth = screenId === "custom" ? customWidth : preset.width;
  const screenHeight = screenId === "custom" ? customHeight : preset.height;

  const filteredArt = useMemo(() => {
    const query = artQuery.trim().toLowerCase();
    return GTA_ART_LIBRARY.filter((item) => {
      if (category !== "all" && item.category !== category) return false;
      if (!query) return true;
      return `${item.title} ${item.palette.name} ${item.motif}`.toLowerCase().includes(query);
    });
  }, [category, artQuery]);

  const visibleArt = artExpanded ? filteredArt : filteredArt.slice(0, ART_LIMIT);

  const filteredCutouts = useMemo(() => {
    const query = overlayQuery.trim().toLowerCase();
    if (!query) return GTA_CUTOUTS;
    return GTA_CUTOUTS.filter((item) => item.title.toLowerCase().includes(query));
  }, [overlayQuery]);

  const filteredOverlayArt = useMemo(() => {
    const query = overlayQuery.trim().toLowerCase();
    if (!query) return GTA_ART_LIBRARY;
    return GTA_ART_LIBRARY.filter((item) => item.title.toLowerCase().includes(query));
  }, [overlayQuery]);

  const visibleCutouts = overlayExpanded ? filteredCutouts : filteredCutouts.slice(0, CUTOUT_LIMIT);
  const visibleOverlayArt = overlayExpanded ? filteredOverlayArt : filteredOverlayArt.slice(0, CUTOUT_LIMIT);

  const preview = useMemo(() => {
    const aspect = screenWidth / screenHeight;
    const maxSide = 1100;
    if (aspect >= 1) {
      const width = maxSide;
      return { width, height: Math.max(180, Math.round(width / aspect)) };
    }
    const height = maxSide;
    return { width: Math.max(180, Math.round(height * aspect)), height };
  }, [screenWidth, screenHeight]);

  // Draw the preview whenever anything visual changes.
  useEffect(() => {
    const canvas = previewRef.current;
    if (!canvas) return;
    canvas.width = preview.width;
    canvas.height = preview.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    drawWallpaper(ctx, { background, view, screenWidth: preview.width, screenHeight: preview.height, dim, fade, overlays });
  }, [background, view, dim, fade, overlays, preview]);

  const resetView = useCallback(() => setView({ zoom: 1, panX: 0, panY: 0 }), []);

  const chooseArt = useCallback(
    (item: GtaArtItem) => {
      setBackground({ kind: "art", item });
      resetView();
    },
    [resetView],
  );

  const resetAll = useCallback(() => {
    resetView();
    setDim(0);
    setFade({ on: false, hue: "black", strength: 0.5, border: false });
    setOverlays([]);
    setSelectedOverlay(null);
    setUploadError("");
  }, [resetView]);

  const handleBackgroundUpload = useCallback(async (file: File) => {
    setUploadError("");
    if (!/^image\/(png|jpe?g|webp|avif|gif)$/i.test(file.type)) {
      setUploadError("Choose a PNG, JPG, WebP or AVIF image.");
      return;
    }
    const url = URL.createObjectURL(file);
    try {
      const image = await loadImage(url);
      setBackground({ kind: "image", image, title: file.name });
      resetView();
    } catch {
      setUploadError("Could not load this image. Try JPG, PNG or WebP.");
      URL.revokeObjectURL(url);
    }
  }, [resetView]);

  const addOverlayImage = useCallback((title: string, image: HTMLImageElement) => {
    setOverlays((current) => {
      if (current.length >= MAX_OVERLAYS) return current;
      const id = overlayIdRef.current++;
      const offset = (current.length % 5) * 0.05;
      const layer: OverlayLayer = {
        id,
        title,
        image,
        x: clamp(0.5 + offset, 0, 1),
        y: clamp(0.5 + offset, 0, 1),
        size: 0.6,
        opacity: 1,
        glowOn: true,
        glowHue: 325,
        glowStrength: 0.45,
      };
      setSelectedOverlay(id);
      return [...current, layer];
    });
  }, []);

  const addCutout = useCallback(
    (item: GtaCutoutItem) => {
      if (overlays.length >= MAX_OVERLAYS) return;
      const url = cutoutDataUrl(item);
      loadImage(url).then((image) => addOverlayImage(item.title, image)).catch(() => setUploadError("Could not add this cut-out."));
    },
    [addOverlayImage, overlays.length],
  );

  const addArtOverlay = useCallback(
    (item: GtaArtItem) => {
      if (overlays.length >= MAX_OVERLAYS) return;
      const canvas = document.createElement("canvas");
      canvas.width = 720;
      canvas.height = 450;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      renderGtaArt(ctx, item, canvas.width, canvas.height);
      loadImage(canvas.toDataURL("image/png"))
        .then((image) => addOverlayImage(item.title, image))
        .catch(() => setUploadError("Could not add this image."));
    },
    [addOverlayImage, overlays.length],
  );

  const handleOverlayUpload = useCallback(
    async (file: File) => {
      setUploadError("");
      if (!/^image\//i.test(file.type)) {
        setUploadError("Choose an image file.");
        return;
      }
      const url = URL.createObjectURL(file);
      try {
        const image = await loadImage(url);
        addOverlayImage(file.name, image);
      } catch {
        setUploadError("Could not load this image.");
        URL.revokeObjectURL(url);
      }
    },
    [addOverlayImage],
  );

  const updateOverlay = useCallback((id: number, patch: Partial<OverlayLayer>) => {
    setOverlays((current) => current.map((layer) => (layer.id === id ? { ...layer, ...patch } : layer)));
  }, []);

  const moveOverlay = useCallback((id: number, direction: 1 | -1) => {
    setOverlays((current) => {
      const index = current.findIndex((layer) => layer.id === id);
      if (index < 0) return current;
      const next = index + direction;
      if (next < 0 || next >= current.length) return current;
      const copy = [...current];
      const [item] = copy.splice(index, 1);
      copy.splice(next, 0, item);
      return copy;
    });
  }, []);

  const removeOverlay = useCallback((id: number) => {
    setOverlays((current) => current.filter((layer) => layer.id !== id));
    setSelectedOverlay((current) => (current === id ? null : current));
  }, []);

  // Pointer interactions: move overlays, otherwise pan the background.
  const pointerPosition = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * screenWidth,
      y: ((event.clientY - rect.top) / rect.height) * screenHeight,
    };
  };

  const onPointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const point = pointerPosition(event);
    event.currentTarget.setPointerCapture(event.pointerId);
    const hit = [...overlays].reverse().find((layer) => {
      const box = overlayBox(layer, screenWidth, screenHeight);
      return point.x >= box.x && point.x <= box.x + box.w && point.y >= box.y && point.y <= box.y + box.h;
    });
    if (hit) {
      setSelectedOverlay(hit.id);
      dragRef.current = {
        pointerId: event.pointerId,
        kind: "overlay",
        overlayId: hit.id,
        startX: point.x,
        startY: point.y,
        panX: view.panX,
        panY: view.panY,
        overlayX: hit.x,
        overlayY: hit.y,
      };
    } else {
      setSelectedOverlay(null);
      dragRef.current = {
        pointerId: event.pointerId,
        kind: "background",
        startX: point.x,
        startY: point.y,
        panX: view.panX,
        panY: view.panY,
        overlayX: 0,
        overlayY: 0,
      };
    }
    setDragging(true);
  };

  const onPointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const point = pointerPosition(event);
    if (drag.kind === "overlay" && drag.overlayId !== undefined) {
      updateOverlay(drag.overlayId, {
        x: clamp(drag.overlayX + (point.x - drag.startX) / screenWidth, 0, 1),
        y: clamp(drag.overlayY + (point.y - drag.startY) / screenHeight, 0, 1),
      });
      return;
    }
    const sourceWidth = background.kind === "image" ? background.image.naturalWidth : screenWidth;
    const sourceHeight = background.kind === "image" ? background.image.naturalHeight : screenHeight;
    const scale = Math.max(screenWidth / sourceWidth, screenHeight / sourceHeight) * view.zoom;
    const drawWidth = sourceWidth * scale;
    const drawHeight = sourceHeight * scale;
    const deltaX = point.x - drag.startX;
    const deltaY = point.y - drag.startY;
    setView({
      zoom: view.zoom,
      panX: drawWidth > screenWidth ? clamp(drag.panX - (2 * deltaX) / (drawWidth - screenWidth), -1, 1) : 0,
      panY: drawHeight > screenHeight ? clamp(drag.panY - (2 * deltaY) / (drawHeight - screenHeight), -1, 1) : 0,
    });
  };

  const onPointerUp = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (dragRef.current?.pointerId === event.pointerId) {
      dragRef.current = null;
      setDragging(false);
    }
  };

  // Scroll-to-zoom must use a non-passive native listener: React attaches
  // wheel events passively, so preventDefault() from onWheel cannot stop the
  // page from scrolling while the pointer is over the canvas.
  useEffect(() => {
    const canvas = previewRef.current;
    if (!canvas) return;
    const handleWheel = (event: WheelEvent) => {
      event.preventDefault();
      setView((current) => {
        const next = clamp(current.zoom * (1 - event.deltaY * 0.0015), 1, 4);
        return {
          zoom: next,
          panX: next <= 1.001 ? 0 : current.panX,
          panY: next <= 1.001 ? 0 : current.panY,
        };
      });
    };
    canvas.addEventListener("wheel", handleWheel, { passive: false });
    return () => canvas.removeEventListener("wheel", handleWheel);
  }, []);

  const handleZoom = (zoom: number) => {
    setView((current) => ({
      zoom,
      panX: zoom <= 1.001 ? 0 : current.panX,
      panY: zoom <= 1.001 ? 0 : current.panY,
    }));
  };

  const handleExport = useCallback(async () => {
    setExporting(true);
    try {
      const canvas = document.createElement("canvas");
      canvas.width = screenWidth;
      canvas.height = screenHeight;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Canvas unavailable");
      drawWallpaper(ctx, {
        background,
        view,
        screenWidth,
        screenHeight,
        dim,
        fade,
        overlays,
      });
      const mime = format === "png" ? "image/png" : "image/jpeg";
      const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob((value) => (value ? resolve(value) : reject(new Error("Could not encode the wallpaper."))), mime, 0.92);
      });
      const slug = background.kind === "art" ? background.item.id : "custom";
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `gta6-wallpaper-${slug}-${screenWidth}x${screenHeight}.${format === "png" ? "png" : "jpg"}`;
      link.rel = "noopener";
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);
    } catch {
      setUploadError("Could not export the wallpaper.");
    } finally {
      setExporting(false);
    }
  }, [background, view, screenWidth, screenHeight, dim, fade, overlays, format]);

  const selectedArt = background.kind === "art" ? background.item.id : "";
  const hasMoreArt = !artExpanded && filteredArt.length > ART_LIMIT;
  const hasMoreOverlays = !overlayExpanded && (overlayMode === "cutouts" ? filteredCutouts.length : filteredOverlayArt.length) > CUTOUT_LIMIT;
  const overlayCountLabel = `${overlays.length}/${MAX_OVERLAYS}`;

  return (
    <div className="flex min-h-0 flex-col lg:flex-row lg:items-start">
      <h2 data-upload-heading className="sr-only">
        {tx("Choose an image to make a GTA 6 wallpaper")}
      </h2>
      <div className="flex min-w-0 flex-1 flex-col gap-3 p-3 sm:p-4">
        <div className="flex min-h-[260px] items-center justify-center overscroll-contain rounded-xl bg-[#0b0810] p-3 ring-1 ring-black/20">
          <canvas
            ref={previewRef}
            role="img"
            aria-label={tx("Wallpaper preview")}
            className={`block max-h-[62vh] max-w-full touch-none select-none rounded-lg ${dragging ? "cursor-grabbing" : "cursor-grab"}`}
            style={{ width: "auto", height: "auto" }}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
          />
        </div>
        <p className="text-center text-xs text-[var(--sit-muted)]">
          {screenId === "custom" ? `${tx("Custom")} · ${screenWidth}×${screenHeight}` : `${tx(preset.group)} · ${screenWidth}×${screenHeight}`}
          {" · "}
          {tx("drag to frame, scroll to zoom")}
        </p>
        <div className="flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            onClick={handleExport}
            disabled={exporting}
            className="flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[var(--sit-accent)] px-6 py-2 text-sm font-semibold text-white hover:bg-[var(--sit-accent-hover)] disabled:opacity-50"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
              <path d="M12 3v12m0 0 4-4m-4 4-4-4M4 19h16" />
            </svg>
            {exporting ? tx("Exporting…") : `${tx("Download")} ${screenWidth}×${screenHeight}`}
          </button>
          <div className="flex overflow-hidden rounded-lg border border-[var(--sit-line)] text-xs font-semibold">
            {(["jpg", "png"] as ExportFormat[]).map((value) => (
              <button
                key={value}
                type="button"
                onClick={() => setFormat(value)}
                aria-pressed={format === value}
                className={`px-3 py-2 ${format === value ? "bg-[var(--sit-ink)] text-white" : "bg-white text-[var(--sit-muted)] hover:text-[var(--sit-ink)]"}`}
              >
                {value.toUpperCase()}
              </button>
            ))}
          </div>
        </div>
        {uploadError && <p className="text-center text-xs text-red-600">{uploadError}</p>}
        <div className="max-w-[900px]">
          <SectionCard number={1} title={tx("Background")} aside={<span className="text-[11px] text-[var(--sit-muted)]">{tx("Best fit first")}</span>}>
            <div className="mb-2 flex flex-wrap gap-1.5">
              {GTA_ART_CATEGORIES.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setCategory(item.id);
                    setArtExpanded(false);
                  }}
                  aria-pressed={category === item.id}
                  className={`rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${category === item.id ? "bg-[var(--sit-ink)] text-white" : "bg-[var(--sit-line)]/60 text-[var(--sit-muted)] hover:text-[var(--sit-ink)]"}`}
                >
                  {tx(item.label)}
                </button>
              ))}
            </div>
            <input
              type="search"
              value={artQuery}
              onChange={(event) => setArtQuery(event.target.value)}
              placeholder={tx("Search artwork")}
              aria-label={tx("Search artwork")}
              className="mb-2 h-10 w-full rounded-xl border border-[var(--sit-line)] bg-white px-3 text-sm text-[var(--sit-ink)]"
            />
            <button
              type="button"
              onClick={() => backgroundInputRef.current?.click()}
              className="mb-2 flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-[var(--sit-line)] px-3 py-2 text-xs font-semibold text-[var(--sit-muted)] hover:border-[var(--sit-accent)]/50 hover:text-[var(--sit-ink)]"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
                <path d="M12 16V4m0 0 4 4m-4-4L8 8M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3" />
              </svg>
              {background.kind === "image" ? tx("Replace your screenshot") : tx("Use your own screenshot")}
            </button>
            <input
              ref={backgroundInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) void handleBackgroundUpload(file);
                event.target.value = "";
              }}
            />
            {background.kind === "image" && (
              <p className="mb-2 truncate rounded-lg bg-[var(--sit-line)]/40 px-2 py-1.5 text-[11px] text-[var(--sit-muted)]">
                {tx("Using")} <span className="font-semibold text-[var(--sit-ink)]">{background.title}</span>
              </p>
            )}
            <div className="grid grid-cols-4 gap-1.5">
              {visibleArt.map((item) => (
                <ArtThumb key={item.id} item={item} selected={selectedArt === item.id} onPick={chooseArt} />
              ))}
            </div>
            {filteredArt.length === 0 && <p className="py-4 text-center text-xs text-[var(--sit-muted)]">{tx("Nothing matches that search.")}</p>}
            {hasMoreArt && (
              <button
                type="button"
                onClick={() => setArtExpanded(true)}
                className="mt-2 w-full rounded-xl bg-[var(--sit-line)]/60 py-2 text-xs font-semibold text-[var(--sit-muted)] hover:text-[var(--sit-ink)]"
              >
                {tx("Show more")} ({filteredArt.length})
              </button>
            )}
            <div className="mt-3 border-t border-[var(--sit-line)] pt-2">
              <RangeRow label={tx("Zoom")} value={view.zoom} min={1} max={4} step={0.01} display={`${view.zoom.toFixed(2)}×`} onChange={handleZoom} />
              <RangeRow label={tx("Darken")} value={dim} min={0} max={0.7} step={0.01} display={`${Math.round(dim * 100)}%`} onChange={setDim} />
              <div className="mt-2 rounded-xl bg-[var(--sit-line)]/35 p-3">
                <div className="flex items-center justify-between gap-3">
                  <span className="flex items-center gap-2 text-xs font-semibold text-[var(--sit-ink)]">
                    <span
                      className="size-3.5 rounded-full ring-2 ring-black/10"
                      style={{ background: fadeColour(fade.hue, 1), boxShadow: fade.on && fade.hue !== "black" ? `0 0 10px ${fadeColour(fade.hue, 1)}` : undefined }}
                    />
                    {tx("Inner shadow")}
                  </span>
                  <Toggle label={tx("Inner shadow")} checked={fade.on} onChange={() => setFade((current) => ({ ...current, on: !current.on }))} />
                </div>
                {fade.on && (
                  <div className="mt-2 space-y-1">
                    <div className="flex items-center gap-2">
                      <ColourSwatches value={fade.hue} onChange={(hue) => setFade((current) => ({ ...current, hue }))} />
                    </div>
                    <RangeRow label={tx("Strength")} value={fade.strength} min={0.05} max={1} step={0.01} display={`${Math.round(fade.strength * 100)}%`} onChange={(strength) => setFade((current) => ({ ...current, strength }))} />
                    <div className="flex items-center justify-between gap-3 pt-1">
                      <span>
                        <span className="block text-xs font-semibold text-[var(--sit-ink)]">{tx("Border")}</span>
                        <span className="block text-[11px] text-[var(--sit-muted)]">{fade.border ? tx("Fades in from every edge") : tx("Rises from the bottom")}</span>
                      </span>
                      <Toggle label={tx("Border")} checked={fade.border} onChange={() => setFade((current) => ({ ...current, border: !current.border }))} />
                    </div>
                  </div>
                )}
              </div>
            </div>
          </SectionCard>
        </div>
      </div>

      <div className="w-full shrink-0 space-y-3 border-t border-[var(--sit-line)] p-3 lg:w-[390px] lg:border-l lg:border-t-0 xl:w-[430px]">
        <SectionCard number={2} title={tx("Screen size")}>
          <div className="space-y-3">
            {SIZE_GROUPS.map((group) => (
              <div key={group}>
                <p className="mb-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--sit-muted)]">{tx(group)}</p>
                <div className="flex flex-wrap gap-1.5">
                  {SCREEN_PRESETS.filter((item) => item.group === group).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setScreenId(item.id)}
                      title={`${item.width}×${item.height}`}
                      aria-pressed={screenId === item.id}
                      className={`rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${screenId === item.id ? "bg-[var(--sit-ink)] text-white" : "bg-[var(--sit-line)]/60 text-[var(--sit-muted)] hover:text-[var(--sit-ink)]"}`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>
            ))}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setScreenId("custom")}
                aria-pressed={screenId === "custom"}
                className={`rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${screenId === "custom" ? "bg-[var(--sit-ink)] text-white" : "bg-[var(--sit-line)]/60 text-[var(--sit-muted)] hover:text-[var(--sit-ink)]"}`}
              >
                {tx("Custom")}
              </button>
              {screenId === "custom" && (
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    min={320}
                    max={7680}
                    value={customWidth}
                    aria-label={tx("Width")}
                    onChange={(event) => setCustomWidth(clamp(Math.round(Number(event.target.value) || 0), 320, 7680))}
                    className="h-9 w-20 rounded-lg border border-[var(--sit-line)] bg-white px-2 text-xs text-[var(--sit-ink)]"
                  />
                  <span className="text-xs text-[var(--sit-muted)]">×</span>
                  <input
                    type="number"
                    min={320}
                    max={7680}
                    value={customHeight}
                    aria-label={tx("Height")}
                    onChange={(event) => setCustomHeight(clamp(Math.round(Number(event.target.value) || 0), 320, 7680))}
                    className="h-9 w-20 rounded-lg border border-[var(--sit-line)] bg-white px-2 text-xs text-[var(--sit-ink)]"
                  />
                </div>
              )}
            </div>
          </div>
        </SectionCard>


        <SectionCard number={3} title={tx("Overlays")} aside={<span className="text-[11px] text-[var(--sit-muted)]">{overlayCountLabel}</span>}>
          <p className="-mt-1 mb-3 text-xs leading-5 text-[var(--sit-muted)]">
            {tx("Tap anything to add it on top: logos, character cut-outs, other screenshots. Add as many as you like.")}
          </p>

          {overlays.length > 0 && (
            <ul className="mb-3 grid gap-1.5" aria-label={tx("Layers")}>
              {[...overlays].reverse().map((layer, reverseIndex) => {
                const active = layer.id === selectedOverlay;
                return (
                  <li key={layer.id}>
                    <div className={`flex items-center gap-2 rounded-xl border p-1.5 pr-2 ${active ? "border-[var(--sit-accent)] bg-[var(--sit-accent)]/5" : "border-[var(--sit-line)] bg-white"}`}>
                      <button type="button" onClick={() => setSelectedOverlay(active ? null : layer.id)} aria-pressed={active} className="flex min-w-0 flex-1 items-center gap-2 text-left">
                        <span className="flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-[var(--sit-line)]/40">
                          <img src={layer.image.src} alt="" className="size-full object-contain p-0.5" />
                        </span>
                        <span className="min-w-0">
                          <span className="block truncate text-xs font-semibold text-[var(--sit-ink)]">{layer.title}</span>
                          <span className="block text-[10px] text-[var(--sit-muted)]">{reverseIndex === 0 ? tx("Top layer") : `${tx("Layer")} ${overlays.length - reverseIndex}`}</span>
                        </span>
                      </button>
                      <button type="button" aria-label={tx("Bring forward")} title={tx("Bring forward")} onClick={() => moveOverlay(layer.id, 1)} disabled={reverseIndex === 0} className="flex size-7 items-center justify-center rounded-lg text-[var(--sit-muted)] hover:bg-[var(--sit-line)]/60 hover:text-[var(--sit-ink)] disabled:opacity-25">
                        ↑
                      </button>
                      <button type="button" aria-label={tx("Send backward")} title={tx("Send backward")} onClick={() => moveOverlay(layer.id, -1)} disabled={reverseIndex === overlays.length - 1} className="flex size-7 items-center justify-center rounded-lg text-[var(--sit-muted)] hover:bg-[var(--sit-line)]/60 hover:text-[var(--sit-ink)] disabled:opacity-25">
                        ↓
                      </button>
                      <button type="button" aria-label={tx("Remove layer")} title={tx("Remove layer")} onClick={() => removeOverlay(layer.id)} className="flex size-7 items-center justify-center rounded-lg text-[var(--sit-muted)] hover:bg-red-50 hover:text-red-600">
                        ×
                      </button>
                    </div>
                    {active && (
                      <div className="mt-1.5 grid gap-2 rounded-xl bg-[var(--sit-line)]/30 p-3">
                        <div className="flex justify-end">
                          <button type="button" onClick={() => updateOverlay(layer.id, { x: 0.5, y: 0.5 })} className="rounded-full bg-white px-3 py-1 text-[11px] font-semibold text-[var(--sit-muted)] hover:text-[var(--sit-ink)]">
                            {tx("Centre")}
                          </button>
                        </div>
                        <RangeRow label={tx("Size")} value={layer.size} min={0.05} max={1.5} step={0.01} display={`${Math.round(layer.size * 100)}%`} onChange={(size) => updateOverlay(layer.id, { size })} />
                        <RangeRow label={tx("Opacity")} value={layer.opacity} min={0.1} max={1} step={0.01} display={`${Math.round(layer.opacity * 100)}%`} onChange={(opacity) => updateOverlay(layer.id, { opacity })} />
                        <div className="flex items-center justify-between gap-3">
                          <span className="text-xs font-semibold text-[var(--sit-ink)]">{tx("Glow")}</span>
                          <Toggle label={tx("Glow")} checked={layer.glowOn} onChange={() => updateOverlay(layer.id, { glowOn: !layer.glowOn })} />
                        </div>
                        {layer.glowOn && (
                          <div className="space-y-1">
                            <div className="flex items-center gap-2">
                              <ColourSwatches value={layer.glowHue} onChange={(glowHue) => updateOverlay(layer.id, { glowHue })} />
                            </div>
                            <RangeRow label={tx("Strength")} value={layer.glowStrength} min={0.05} max={1} step={0.01} display={`${Math.round(layer.glowStrength * 100)}%`} onChange={(glowStrength) => updateOverlay(layer.id, { glowStrength })} />
                          </div>
                        )}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}

          <div className="mb-2 flex flex-wrap gap-1.5">
            <button type="button" onClick={() => { setOverlayMode("cutouts"); setOverlayExpanded(false); }} aria-pressed={overlayMode === "cutouts"} className={`rounded-full px-3 py-1.5 text-xs font-semibold ${overlayMode === "cutouts" ? "bg-[var(--sit-ink)] text-white" : "bg-[var(--sit-line)]/60 text-[var(--sit-muted)]"}`}>
              {tx("Cut-outs")}
            </button>
            <button type="button" onClick={() => { setOverlayMode("all"); setOverlayExpanded(false); }} aria-pressed={overlayMode === "all"} className={`rounded-full px-3 py-1.5 text-xs font-semibold ${overlayMode === "all" ? "bg-[var(--sit-ink)] text-white" : "bg-[var(--sit-line)]/60 text-[var(--sit-muted)]"}`}>
              {tx("Any image")}
            </button>
            <button type="button" onClick={() => overlayInputRef.current?.click()} className="rounded-full border border-dashed border-[var(--sit-line)] px-3 py-1.5 text-xs font-semibold text-[var(--sit-muted)] hover:border-[var(--sit-accent)]/50 hover:text-[var(--sit-ink)]">
              + {tx("Upload")}
            </button>
            <input
              ref={overlayInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) void handleOverlayUpload(file);
                event.target.value = "";
              }}
            />
          </div>
          <input
            type="search"
            value={overlayQuery}
            onChange={(event) => setOverlayQuery(event.target.value)}
            placeholder={tx("Search overlays")}
            aria-label={tx("Search overlays")}
            className="mb-2 h-10 w-full rounded-xl border border-[var(--sit-line)] bg-white px-3 text-sm text-[var(--sit-ink)]"
          />
          <div className={`grid gap-1.5 ${overlayMode === "cutouts" ? "grid-cols-5" : "grid-cols-4"}`}>
            {overlayMode === "cutouts"
              ? visibleCutouts.map((item) => <CutoutThumb key={item.id} item={item} selected={false} onPick={addCutout} />)
              : visibleOverlayArt.map((item) => <ArtThumb key={item.id} item={item} selected={false} onPick={addArtOverlay} />)}
          </div>
          {hasMoreOverlays && (
            <button type="button" onClick={() => setOverlayExpanded(true)} className="mt-2 w-full rounded-xl bg-[var(--sit-line)]/60 py-2 text-xs font-semibold text-[var(--sit-muted)] hover:text-[var(--sit-ink)]">
              {tx("Show more")} ({overlayMode === "cutouts" ? filteredCutouts.length : filteredOverlayArt.length})
            </button>
          )}
          {overlays.length >= MAX_OVERLAYS && (
            <p className="mt-2 text-xs text-amber-700">{tx("That’s the maximum of 12 layers. Remove one to add another.")}</p>
          )}
          <button type="button" onClick={resetAll} className="mt-2 inline-flex items-center gap-1.5 px-1 py-2 text-xs font-semibold text-[var(--sit-muted)] hover:text-[var(--sit-ink)]">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
              <path d="M3 12a9 9 0 1 0 3-6.7M3 4v5h5" />
            </svg>
            {tx("Start over")}
          </button>
        </SectionCard>
      </div>
    </div>
  );
}
