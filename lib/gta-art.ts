/**
 * Original, procedurally drawn GTA-inspired wallpaper art and overlay cut-outs.
 *
 * Everything in this module is generated from gradients and shapes at runtime, so the
 * wallpaper maker can offer a large browsing library without shipping or copying any
 * third-party artwork. Rendering is deterministic: the same item always looks the same.
 */

export type ArtCategory = "artwork" | "screenshots" | "promotional";

export interface GtaPalette {
  id: string;
  name: string;
  top: string;
  mid: string;
  bottom: string;
  sun: string;
  glow: string;
  dark: string;
  accent: string;
  water: string;
}

export type ArtMotif =
  | "palms"
  | "palm-horizon"
  | "skyline"
  | "downtown"
  | "hills"
  | "sunset"
  | "retro-sun"
  | "ocean"
  | "night-drive"
  | "highway"
  | "boulevard"
  | "marina"
  | "rooftop"
  | "pool"
  | "storm"
  | "poster"
  | "badge"
  | "halftone"
  | "gradient"
  | "poster-2"
  | "neon-grid";

export interface GtaArtItem {
  id: string;
  title: string;
  category: ArtCategory;
  motif: ArtMotif;
  palette: GtaPalette;
  seed: number;
}

const PALETTES: GtaPalette[] = [
  { id: "vice-sunset", name: "Vice Sunset", top: "#170628", mid: "#7a1a63", bottom: "#ff7a4d", sun: "#ffd37a", glow: "#ff2d78", dark: "#1b0720", accent: "#ff9bb8", water: "#3a0d3d" },
  { id: "ocean-drive", name: "Ocean Drive", top: "#041428", mid: "#0b5d86", bottom: "#61d8e6", sun: "#fff1b8", glow: "#22d3ee", dark: "#031019", accent: "#ff77aa", water: "#073b52" },
  { id: "neon-nights", name: "Neon Nights", top: "#060212", mid: "#2a0b55", bottom: "#b21fd1", sun: "#ffd2ff", glow: "#f0abfc", dark: "#080314", accent: "#22d3ee", water: "#170628" },
  { id: "leonida-gold", name: "Leonida Gold", top: "#2b1404", mid: "#a34b13", bottom: "#ffc75e", sun: "#fff3c4", glow: "#ffb02e", dark: "#1c0d04", accent: "#fff0b3", water: "#4a2108" },
  { id: "palm-pink", name: "Palm Pink", top: "#2a0a27", mid: "#c13584", bottom: "#ffb1c9", sun: "#fff0f6", glow: "#ff5fa2", dark: "#22081f", accent: "#ffe3ee", water: "#50133f" },
  { id: "teal-twilight", name: "Teal Twilight", top: "#031b22", mid: "#0c6772", bottom: "#64e6cf", sun: "#edfffb", glow: "#2dd4bf", dark: "#041214", accent: "#ffcf8a", water: "#053238" },
  { id: "malibu-dusk", name: "Malibu Dusk", top: "#1c1030", mid: "#823b78", bottom: "#ffb08d", sun: "#ffe6c7", glow: "#ff8a65", dark: "#170d26", accent: "#b6f0ff", water: "#371b46" },
  { id: "coral-coast", name: "Coral Coast", top: "#12203d", mid: "#d15c62", bottom: "#ffd1a1", sun: "#fff5dc", glow: "#ff7d6e", dark: "#0f182c", accent: "#8fe3d2", water: "#3a2949" },
  { id: "midnight-chrome", name: "Midnight Chrome", top: "#03040a", mid: "#111a33", bottom: "#4d6a9a", sun: "#dfefff", glow: "#7dd3fc", dark: "#04060c", accent: "#f8b4d9", water: "#080f1c" },
  { id: "sunset-strip", name: "Sunset Strip", top: "#26092b", mid: "#a12b5a", bottom: "#ffb45e", sun: "#fff0b8", glow: "#ff6b3d", dark: "#1d0721", accent: "#ffe28a", water: "#3f1036" },
  { id: "biscayne-blue", name: "Biscayne Blue", top: "#06172e", mid: "#1767a8", bottom: "#8fd8ff", sun: "#f4fbff", glow: "#60c5ff", dark: "#061221", accent: "#ffc2d6", water: "#0a3352" },
  { id: "hibiscus", name: "Hibiscus", top: "#1f0520", mid: "#a51a5d", bottom: "#ff8e6b", sun: "#ffe6d8", glow: "#ff3d8b", dark: "#1a041a", accent: "#ffd3a1", water: "#440d36" },
  { id: "everglades", name: "Everglades", top: "#04140f", mid: "#17634a", bottom: "#a8d98a", sun: "#f6ffd9", glow: "#86efac", dark: "#03100b", accent: "#f4c66b", water: "#083126" },
  { id: "rooftop-violet", name: "Rooftop Violet", top: "#0d0520", mid: "#442172", bottom: "#c18bff", sun: "#f6e9ff", glow: "#a78bfa", dark: "#0a0418", accent: "#7ef0e3", water: "#211043" },
  { id: "key-lime", name: "Key Lime", top: "#102008", mid: "#5a9c1e", bottom: "#e6ff7a", sun: "#fbffe0", glow: "#bef264", dark: "#0b1705", accent: "#ff9f68", water: "#1d3a0c" },
  { id: "storm-front", name: "Storm Front", top: "#070a12", mid: "#263247", bottom: "#7c8da6", sun: "#dbeafe", glow: "#93c5fd", dark: "#05070d", accent: "#facc15", water: "#111a28" },
  { id: "retro-heat", name: "Retro Heat", top: "#220624", mid: "#9c1d38", bottom: "#ff8a3d", sun: "#ffe08a", glow: "#ff3300", dark: "#18041a", accent: "#4de1c1", water: "#3a0a25" },
];

interface MotifDefinition {
  id: ArtMotif;
  label: string;
  category: ArtCategory;
}

const MOTIFS: MotifDefinition[] = [
  { id: "palms", label: "Palm Grove", category: "artwork" },
  { id: "palm-horizon", label: "Palm Horizon", category: "artwork" },
  { id: "skyline", label: "Skyline", category: "artwork" },
  { id: "downtown", label: "Downtown Lights", category: "artwork" },
  { id: "hills", label: "Dusk Hills", category: "artwork" },
  { id: "sunset", label: "Sunset", category: "artwork" },
  { id: "retro-sun", label: "Retro Sun", category: "artwork" },
  { id: "ocean", label: "Open Water", category: "artwork" },
  { id: "night-drive", label: "Night Drive", category: "artwork" },
  { id: "highway", label: "Highway", category: "screenshots" },
  { id: "boulevard", label: "Boulevard", category: "screenshots" },
  { id: "marina", label: "Marina", category: "screenshots" },
  { id: "rooftop", label: "Rooftop", category: "screenshots" },
  { id: "pool", label: "Poolside", category: "screenshots" },
  { id: "storm", label: "Storm", category: "screenshots" },
  { id: "neon-grid", label: "Neon Grid", category: "screenshots" },
  { id: "poster", label: "Poster", category: "promotional" },
  { id: "poster-2", label: "Poster II", category: "promotional" },
  { id: "badge", label: "Crew Badge", category: "promotional" },
  { id: "halftone", label: "Halftone", category: "promotional" },
  { id: "gradient", label: "Gradient", category: "promotional" },
];

export const GTA_ART_CATEGORIES: { id: "all" | ArtCategory; label: string }[] = [
  { id: "all", label: "All" },
  { id: "artwork", label: "Artwork" },
  { id: "screenshots", label: "Screenshots" },
  { id: "promotional", label: "Promotional" },
];

/** 17 palettes × 21 motifs = 357 pieces — the same library size as the reference tool. */
export const GTA_ART_LIBRARY: GtaArtItem[] = PALETTES.flatMap((palette, paletteIndex) =>
  MOTIFS.map((motif, motifIndex) => ({
    id: `${palette.id}-${motif.id}`,
    title: `${palette.name} ${motif.label}`,
    category: motif.category,
    motif: motif.id,
    palette,
    seed: paletteIndex * 7919 + motifIndex * 104729 + 17,
  })),
);

export function gtaArtBySlug(slug: string): GtaArtItem | undefined {
  return GTA_ART_LIBRARY.find((item) => item.id === slug);
}

// --------------------------------------------------------------------------- math helpers

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hexToRgb(hex: string): [number, number, number] {
  const value = hex.replace("#", "");
  const full = value.length === 3 ? value.split("").map((c) => c + c).join("") : value;
  const number = Number.parseInt(full, 16);
  return [(number >> 16) & 255, (number >> 8) & 255, number & 255];
}

export function withAlpha(hex: string, alpha: number): string {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${Math.max(0, Math.min(1, alpha))})`;
}

function mix(a: string, b: string, t: number): string {
  const [r1, g1, b1] = hexToRgb(a);
  const [r2, g2, b2] = hexToRgb(b);
  const k = Math.max(0, Math.min(1, t));
  return `rgb(${Math.round(r1 + (r2 - r1) * k)}, ${Math.round(g1 + (g2 - g1) * k)}, ${Math.round(b1 + (b2 - b1) * k)})`;
}

function shade(hex: string, amount: number): string {
  return amount >= 0 ? mix(hex, "#ffffff", amount) : mix(hex, "#000000", -amount);
}

function sky(ctx: CanvasRenderingContext2D, w: number, h: number, p: GtaPalette) {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, p.top);
  g.addColorStop(0.52, p.mid);
  g.addColorStop(1, p.bottom);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
}

function glowDisc(ctx: CanvasRenderingContext2D, cx: number, cy: number, radius: number, color: string, alpha = 0.65) {
  const halo = ctx.createRadialGradient(cx, cy, radius * 0.15, cx, cy, radius * 4.2);
  halo.addColorStop(0, withAlpha(color, alpha));
  halo.addColorStop(0.42, withAlpha(color, alpha * 0.28));
  halo.addColorStop(1, withAlpha(color, 0));
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(cx, cy, radius * 4.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fill();
}

function vignette(ctx: CanvasRenderingContext2D, w: number, h: number, strength = 0.42) {
  const g = ctx.createRadialGradient(w / 2, h * 0.45, Math.min(w, h) * 0.28, w / 2, h * 0.5, Math.max(w, h) * 0.82);
  g.addColorStop(0, "rgba(0,0,0,0)");
  g.addColorStop(1, `rgba(4,2,8,${strength})`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
}

function grain(ctx: CanvasRenderingContext2D, w: number, h: number, random: () => number, amount = 0.05) {
  const count = Math.round((w * h) / 5200);
  ctx.fillStyle = `rgba(255,255,255,${amount})`;
  for (let i = 0; i < count; i += 1) {
    const size = 0.6 + random() * 1.7;
    ctx.fillRect(random() * w, random() * h, size, size);
  }
}

function water(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  horizon: number,
  p: GtaPalette,
  sunX: number,
) {
  const g = ctx.createLinearGradient(0, horizon, 0, h);
  g.addColorStop(0, shade(p.water, 0.08));
  g.addColorStop(1, shade(p.water, -0.34));
  ctx.fillStyle = g;
  ctx.fillRect(0, horizon, w, h - horizon);

  ctx.save();
  ctx.globalCompositeOperation = "screen";
  for (let i = 0; i < 26; i += 1) {
    const t = i / 26;
    const y = horizon + Math.pow(t, 1.7) * (h - horizon) + (h - horizon) * 0.012;
    const width = w * (0.015 + t * 0.12) * (0.5 + ((i * 37) % 11) / 11);
    const offset = Math.sin(i * 2.1) * w * 0.09 * (0.2 + t);
    ctx.fillStyle = withAlpha(p.sun, 0.1 + (1 - t) * 0.28);
    ctx.fillRect(sunX - width / 2 + offset, y, width, Math.max(1, (h - horizon) * 0.006));
  }
  ctx.restore();

  for (let i = 0; i < 18; i += 1) {
    const y = horizon + (i / 18) * (h - horizon);
    ctx.strokeStyle = withAlpha(p.accent, 0.07 + (i % 3) * 0.025);
    ctx.lineWidth = Math.max(1, Math.min(w, h) * 0.0015);
    ctx.beginPath();
    const offset = Math.sin(i * 5.4) * w * 0.05;
    ctx.moveTo(-w * 0.05 + offset, y);
    ctx.bezierCurveTo(w * 0.3, y - h * 0.004, w * 0.7, y + h * 0.004, w * 1.05 + offset, y);
    ctx.stroke();
  }
}

function palm(ctx: CanvasRenderingContext2D, x: number, ground: number, height: number, lean: number, color: string) {
  const topX = x + lean * height * 0.26;
  const topY = ground - height;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineCap = "round";
  ctx.lineWidth = Math.max(2, height * 0.045);
  ctx.beginPath();
  ctx.moveTo(x, ground);
  ctx.quadraticCurveTo(x + lean * height * 0.06, ground - height * 0.52, topX, topY);
  ctx.stroke();

  const frondCount = 9;
  for (let i = 0; i < frondCount; i += 1) {
    const angle = -Math.PI * 0.94 + (i / (frondCount - 1)) * Math.PI * 0.88;
    const length = height * (0.28 + ((i * 7) % 5) * 0.018);
    const endX = topX + Math.cos(angle) * length;
    const endY = topY + Math.sin(angle) * length * 0.72 + length * 0.1;
    const ctrlX = topX + Math.cos(angle) * length * 0.56;
    const ctrlY = topY + Math.sin(angle) * length * 0.72 - length * 0.16;
    ctx.lineWidth = Math.max(1.5, height * 0.012);
    ctx.beginPath();
    ctx.moveTo(topX, topY);
    ctx.quadraticCurveTo(ctrlX, ctrlY, endX, endY);
    ctx.stroke();

    for (let leaf = 1; leaf <= 5; leaf += 1) {
      const t = leaf / 6;
      const px = (1 - t) * (1 - t) * topX + 2 * (1 - t) * t * ctrlX + t * t * endX;
      const py = (1 - t) * (1 - t) * topY + 2 * (1 - t) * t * ctrlY + t * t * endY;
      const side = leaf % 2 === 0 ? 1 : -1;
      const leafLength = length * 0.14 * (1 - t * 0.5);
      ctx.lineWidth = Math.max(1, height * 0.007);
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.quadraticCurveTo(px + Math.cos(angle + side * 0.9) * leafLength * 0.7, py + Math.sin(angle + side * 0.9) * leafLength * 0.7, px + Math.cos(angle + side * 0.9) * leafLength, py + Math.sin(angle + side * 0.9) * leafLength + leafLength * 0.3);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function bird(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, color: string) {
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(1, size * 0.12);
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(x - size, y);
  ctx.quadraticCurveTo(x - size * 0.4, y - size * 0.52, x, y);
  ctx.quadraticCurveTo(x + size * 0.4, y - size * 0.52, x + size, y);
  ctx.stroke();
}

function skyline(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  baseY: number,
  p: GtaPalette,
  random: () => number,
  density = 0.7,
) {
  const count = Math.max(9, Math.round((w / 90) * density));
  const width = w / count;
  for (let i = 0; i < count; i += 1) {
    const buildingW = width * (0.52 + random() * 0.74);
    const x = i * width + width * 0.5 - buildingW / 2;
    const buildingH = h * (0.07 + random() * 0.24);
    const y = baseY - buildingH;
    ctx.fillStyle = mix(p.dark, p.mid, 0.08 + random() * 0.18);
    ctx.fillRect(x, y, buildingW, buildingH);

    if (random() > 0.55) {
      ctx.fillRect(x + buildingW * 0.42, y - h * 0.045, Math.max(2, buildingW * 0.06), h * 0.045);
    }

    const cols = Math.max(1, Math.floor(buildingW / (width * 0.19)));
    const rows = Math.max(2, Math.floor(buildingH / (h * 0.03)));
    const cellW = buildingW / cols;
    const cellH = buildingH / rows;
    for (let row = 0; row < rows; row += 1) {
      for (let col = 0; col < cols; col += 1) {
        if (random() > 0.4) continue;
        ctx.fillStyle = withAlpha(random() > 0.74 ? p.accent : p.sun, 0.18 + random() * 0.55);
        ctx.fillRect(x + col * cellW + cellW * 0.24, y + row * cellH + cellH * 0.28, cellW * 0.48, cellH * 0.32);
      }
    }
  }
}

function hills(ctx: CanvasRenderingContext2D, w: number, h: number, p: GtaPalette, random: () => number, baseY: number) {
  for (let layer = 3; layer >= 0; layer -= 1) {
    const y = baseY - layer * h * 0.045;
    const amplitude = h * (0.05 + layer * 0.018);
    ctx.fillStyle = mix(p.dark, p.mid, 0.05 + layer * 0.16);
    ctx.beginPath();
    ctx.moveTo(0, y);
    for (let x = 0; x <= w; x += Math.max(6, w / 40)) {
      const wave = Math.sin((x / w) * Math.PI * (2.2 + layer * 0.7) + random() * 0.04) * amplitude;
      ctx.lineTo(x, y + wave);
    }
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fill();
  }
}

function palmsRow(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  ground: number,
  p: GtaPalette,
  random: () => number,
  count = 3,
) {
  for (let i = 0; i < count; i += 1) {
    const size = 0.34 + random() * 0.24;
    const x = i === 0 ? w * (0.04 + random() * 0.08) : i === count - 1 ? w * (0.84 + random() * 0.1) : w * (0.2 + random() * 0.6);
    palm(ctx, x, ground, h * size, i % 2 === 0 ? -1 : 1, mix(p.dark, "#000000", 0.18));
  }
}

function road(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  horizon: number,
  p: GtaPalette,
  random: () => number,
) {
  const center = w * (0.48 + random() * 0.08);
  const roadGradient = ctx.createLinearGradient(0, horizon, 0, h);
  roadGradient.addColorStop(0, shade(p.dark, 0.06));
  roadGradient.addColorStop(1, shade(p.dark, -0.22));
  ctx.fillStyle = roadGradient;
  ctx.beginPath();
  ctx.moveTo(center - w * 0.035, horizon);
  ctx.lineTo(center + w * 0.035, horizon);
  ctx.lineTo(w * 0.92, h);
  ctx.lineTo(w * 0.08, h);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = withAlpha(p.sun, 0.78);
  ctx.lineWidth = Math.max(2, w * 0.004);
  ctx.setLineDash([Math.max(6, h * 0.02), Math.max(8, h * 0.026)]);
  ctx.beginPath();
  ctx.moveTo(center, horizon);
  ctx.lineTo(center, h);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.strokeStyle = withAlpha(p.accent, 0.5);
  ctx.lineWidth = Math.max(1, w * 0.0016);
  ctx.beginPath();
  ctx.moveTo(center - w * 0.035, horizon);
  ctx.lineTo(w * 0.08, h);
  ctx.moveTo(center + w * 0.035, horizon);
  ctx.lineTo(w * 0.92, h);
  ctx.stroke();

  for (let i = 0; i < 7; i += 1) {
    const t = Math.pow((i + 1) / 8, 1.9);
    const y = horizon + t * (h - horizon);
    const poleX = center - (w * 0.08 + t * w * 0.44);
    ctx.strokeStyle = withAlpha(p.dark, 0.92);
    ctx.lineWidth = Math.max(1, w * 0.0022);
    ctx.beginPath();
    ctx.moveTo(poleX, y);
    ctx.lineTo(poleX, y - (h - horizon) * 0.12 * t);
    ctx.stroke();
    ctx.fillStyle = withAlpha(p.sun, 0.7);
    ctx.beginPath();
    ctx.arc(poleX, y - (h - horizon) * 0.12 * t, Math.max(1.5, w * 0.0028 * (1 + t * 2)), 0, Math.PI * 2);
    ctx.fill();
  }
}

function neonGrid(ctx: CanvasRenderingContext2D, w: number, h: number, horizon: number, p: GtaPalette) {
  ctx.strokeStyle = withAlpha(p.glow, 0.55);
  ctx.lineWidth = Math.max(1, w * 0.0015);
  const lines = 14;
  for (let i = 0; i <= lines; i += 1) {
    const t = i / lines;
    const x = w * 0.5 + (t - 0.5) * w * 2.6;
    ctx.beginPath();
    ctx.moveTo(w * 0.5, horizon);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  for (let i = 1; i <= 11; i += 1) {
    const t = Math.pow(i / 11, 2.1);
    const y = horizon + t * (h - horizon);
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }
}

function sunStripes(ctx: CanvasRenderingContext2D, cx: number, cy: number, radius: number, p: GtaPalette) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.clip();
  const g = ctx.createLinearGradient(0, cy - radius, 0, cy + radius);
  g.addColorStop(0, p.sun);
  g.addColorStop(0.55, p.glow);
  g.addColorStop(1, shade(p.glow, -0.2));
  ctx.fillStyle = g;
  ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);
  ctx.fillStyle = withAlpha(p.top, 0.88);
  for (let i = 0; i < 7; i += 1) {
    const y = cy + radius * (0.02 + i * 0.14);
    const thickness = radius * (0.025 + i * 0.012);
    ctx.fillRect(cx - radius, y, radius * 2, thickness);
  }
  ctx.restore();
}

function posterBands(ctx: CanvasRenderingContext2D, w: number, h: number, p: GtaPalette, random: () => number) {
  ctx.save();
  ctx.translate(w / 2, h / 2);
  ctx.rotate(-0.28);
  const bands = 5;
  for (let i = 0; i < bands; i += 1) {
    const colors = [p.glow, p.accent, p.sun, p.mid, p.bottom];
    ctx.fillStyle = withAlpha(colors[i % colors.length], 0.45 + random() * 0.28);
    ctx.fillRect(-w, -h * 0.5 + (i / bands) * h, w * 2, h * (0.08 + random() * 0.08));
  }
  ctx.restore();
}

function halftone(ctx: CanvasRenderingContext2D, w: number, h: number, p: GtaPalette) {
  const step = Math.max(7, Math.min(w, h) * 0.023);
  ctx.fillStyle = withAlpha(p.dark, 0.3);
  for (let y = 0; y < h + step; y += step) {
    for (let x = 0; x < w + step; x += step) {
      const distance = Math.hypot(x - w * 0.5, y - h * 0.5) / Math.hypot(w * 0.5, h * 0.5);
      const radius = step * 0.34 * Math.max(0.1, 1 - distance);
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function stormClouds(ctx: CanvasRenderingContext2D, w: number, h: number, p: GtaPalette, random: () => number) {
  for (let i = 0; i < 16; i += 1) {
    const x = random() * w;
    const y = random() * h * 0.55;
    const radius = Math.min(w, h) * (0.08 + random() * 0.18);
    const g = ctx.createRadialGradient(x, y, 0, x, y, radius);
    g.addColorStop(0, withAlpha(i % 3 === 0 ? p.mid : p.dark, 0.42));
    g.addColorStop(1, withAlpha(p.dark, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
  }
}

function lightning(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, color: string) {
  ctx.strokeStyle = color;
  ctx.shadowColor = color;
  ctx.shadowBlur = size * 0.35;
  ctx.lineWidth = Math.max(2, size * 0.05);
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x - size * 0.16, y + size * 0.45);
  ctx.lineTo(x + size * 0.05, y + size * 0.4);
  ctx.lineTo(x - size * 0.1, y + size);
  ctx.stroke();
  ctx.shadowBlur = 0;
}

// --------------------------------------------------------------------------- main renderer

export function renderGtaArt(ctx: CanvasRenderingContext2D, item: GtaArtItem, width: number, height: number) {
  const w = Math.max(1, width);
  const h = Math.max(1, height);
  const p = item.palette;
  const random = mulberry32(item.seed);
  const horizon = h * (0.56 + random() * 0.1);
  const sunX = w * (0.22 + random() * 0.56);
  const sunY = horizon - h * (0.06 + random() * 0.1);
  const sunR = Math.min(w, h) * (0.09 + random() * 0.045);

  sky(ctx, w, h, p);

  switch (item.motif) {
    case "palms": {
      glowDisc(ctx, sunX, sunY, sunR * 1.125, p.sun, 0.55);
      water(ctx, w, h, horizon, p, sunX);
      palm(ctx, w * 0.1, h * 1.02, h * 0.72, 1, mix(p.dark, "#000000", 0.22));
      palm(ctx, w * 0.88, h * 1.05, h * 0.58, -1, mix(p.dark, "#000000", 0.28));
      ctx.fillStyle = withAlpha(p.dark, 0.9);
      ctx.beginPath();
      ctx.moveTo(0, h);
      ctx.quadraticCurveTo(w * 0.32, h * 0.9, w * 0.58, h);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case "palm-horizon": {
      glowDisc(ctx, w * 0.5, horizon, sunR * 1.4, p.sun, 0.7);
      water(ctx, w, h, horizon, p, w * 0.5);
      hills(ctx, w, h, p, random, horizon);
      palmsRow(ctx, w, h, horizon + h * 0.02, p, random, 5);
      break;
    }
    case "skyline": {
      glowDisc(ctx, sunX, sunY, sunR, p.sun, 0.45);
      skyline(ctx, w, h, horizon, p, random, 0.9);
      water(ctx, w, h, horizon, p, sunX);
      break;
    }
    case "downtown": {
      glowDisc(ctx, w * 0.6, h * 0.34, sunR, p.sun, 0.28);
      skyline(ctx, w, h, horizon, p, random, 1.2);
      water(ctx, w, h, horizon, p, w * 0.6);
      ctx.fillStyle = withAlpha(p.glow, 0.08);
      ctx.fillRect(0, 0, w, h);
      break;
    }
    case "hills": {
      glowDisc(ctx, w * 0.66, h * 0.32, sunR * 1.25, p.sun, 0.5);
      hills(ctx, w, h, p, random, h * 0.78);
      ctx.fillStyle = withAlpha(p.dark, 0.48);
      ctx.beginPath();
      ctx.moveTo(0, h);
      ctx.lineTo(0, h * 0.78);
      for (let x = 0; x <= w; x += w / 28) {
        ctx.lineTo(x, h * 0.78 + Math.sin(x / w * 8 + 1) * h * 0.035);
      }
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();
      for (let i = 0; i < 5; i += 1) {
        bird(ctx, w * (0.25 + random() * 0.5), h * (0.12 + random() * 0.26), Math.min(w, h) * 0.012, withAlpha(p.dark, 0.6));
      }
      break;
    }
    case "sunset": {
      glowDisc(ctx, w * 0.5, horizon - h * 0.02, sunR * 1.65, p.glow, 0.62);
      water(ctx, w, h, horizon, p, w * 0.5);
      for (let i = 0; i < 4; i += 1) {
        bird(ctx, w * (0.15 + random() * 0.7), h * (0.15 + random() * 0.3), Math.min(w, h) * 0.014, withAlpha(p.dark, 0.55));
      }
      break;
    }
    case "retro-sun": {
      sunStripes(ctx, w * 0.5, h * 0.4, Math.min(w, h) * 0.27, p);
      ctx.fillStyle = withAlpha(p.dark, 0.4);
      ctx.fillRect(0, h * 0.61, w, h * 0.39);
      neonGrid(ctx, w, h, h * 0.61, p);
      palm(ctx, w * 0.08, h * 1.02, h * 0.72, 1, mix(p.dark, "#000000", 0.3));
      break;
    }
    case "ocean": {
      glowDisc(ctx, sunX, sunY, sunR, p.sun, 0.4);
      water(ctx, w, h, horizon, p, sunX);
      ctx.strokeStyle = withAlpha(p.dark, 0.65);
      ctx.lineWidth = Math.max(1.5, w * 0.002);
      for (let i = 0; i < 4; i += 1) {
        const boatX = w * (0.12 + i * 0.24);
        const boatY = horizon + h * (0.06 + (i % 2) * 0.05);
        const size = Math.min(w, h) * 0.02;
        ctx.beginPath();
        ctx.moveTo(boatX - size, boatY);
        ctx.lineTo(boatX + size, boatY);
        ctx.lineTo(boatX + size * 0.55, boatY + size * 0.5);
        ctx.lineTo(boatX - size * 0.65, boatY + size * 0.5);
        ctx.closePath();
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(boatX, boatY);
        ctx.lineTo(boatX, boatY - size * 1.5);
        ctx.stroke();
      }
      break;
    }
    case "night-drive": {
      glowDisc(ctx, w * 0.7, h * 0.26, sunR * 0.6, p.sun, 0.3);
      skyline(ctx, w, h, horizon, p, random, 0.8);
      water(ctx, w, h, horizon, p, w * 0.7);
      road(ctx, w, h, horizon, p, random);
      break;
    }
    case "highway": {
      glowDisc(ctx, w * 0.52, h * 0.34, sunR * 1.3, p.sun, 0.55);
      hills(ctx, w, h, p, random, horizon);
      road(ctx, w, h, horizon, p, random);
      palmsRow(ctx, w, h, horizon + h * 0.02, p, random, 4);
      break;
    }
    case "boulevard": {
      glowDisc(ctx, sunX, h * 0.3, sunR, p.sun, 0.4);
      skyline(ctx, w, h, horizon, p, random, 1.1);
      road(ctx, w, h, horizon, p, random);
      ctx.fillStyle = withAlpha(p.glow, 0.16);
      for (let i = 0; i < 5; i += 1) {
        const x = w * (0.08 + i * 0.2);
        ctx.fillRect(x, h * 0.22, w * 0.03, h * 0.16);
      }
      break;
    }
    case "marina": {
      glowDisc(ctx, w * 0.72, sunY, sunR, p.sun, 0.5);
      skyline(ctx, w, h, horizon, p, random, 0.7);
      water(ctx, w, h, horizon, p, w * 0.72);
      for (let i = 0; i < 5; i += 1) {
        const x = w * (0.12 + i * 0.19);
        const y = horizon + h * (0.05 + (i % 2) * 0.07);
        ctx.strokeStyle = withAlpha(p.dark, 0.75);
        ctx.lineWidth = Math.max(1, w * 0.0018);
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x, y - h * 0.16);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(x, y - h * 0.16);
        ctx.lineTo(x + w * 0.09, y - h * 0.1);
        ctx.lineTo(x + w * 0.02, y - h * 0.06);
        ctx.stroke();
      }
      break;
    }
    case "rooftop": {
      glowDisc(ctx, sunX, sunY, sunR, p.sun, 0.48);
      skyline(ctx, w, h, h * 0.62, p, random, 1.1);
      ctx.fillStyle = mix(p.dark, p.mid, 0.18);
      ctx.fillRect(0, h * 0.72, w, h * 0.28);
      ctx.strokeStyle = withAlpha(p.accent, 0.65);
      ctx.lineWidth = Math.max(2, h * 0.006);
      for (let i = 0; i < 12; i += 1) {
        const x = w * (0.03 + i * 0.085);
        ctx.beginPath();
        ctx.moveTo(x, h * 0.76);
        ctx.lineTo(x, h * 0.9);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(0, h * 0.76);
      ctx.lineTo(w, h * 0.76);
      ctx.stroke();
      ctx.fillStyle = withAlpha(p.accent, 0.5);
      ctx.fillRect(w * 0.68, h * 0.78, w * 0.24, h * 0.05);
      break;
    }
    case "pool": {
      glowDisc(ctx, sunX, sunY, sunR, p.sun, 0.4);
      ctx.fillStyle = mix(p.water, p.glow, 0.28);
      ctx.fillRect(0, h * 0.42, w, h * 0.58);
      for (let i = 0; i < 14; i += 1) {
        const y = h * (0.46 + i * 0.04);
        ctx.strokeStyle = withAlpha(p.sun, 0.16);
        ctx.lineWidth = Math.max(1, h * 0.002);
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.bezierCurveTo(w * 0.3, y - h * 0.012, w * 0.7, y + h * 0.012, w, y);
        ctx.stroke();
      }
      ctx.fillStyle = withAlpha(p.dark, 0.35);
      ctx.fillRect(0, h * 0.9, w, h * 0.1);
      palm(ctx, w * 0.05, h * 0.98, h * 0.6, 1, withAlpha(p.dark, 0.6));
      break;
    }
    case "storm": {
      stormClouds(ctx, w, h, p, random);
      glowDisc(ctx, w * 0.68, h * 0.3, sunR * 0.9, p.glow, 0.18);
      lightning(ctx, w * 0.62, h * 0.18, Math.min(w, h) * 0.4, withAlpha(p.sun, 0.9));
      water(ctx, w, h, horizon + h * 0.04, p, w * 0.62);
      ctx.strokeStyle = withAlpha(p.sun, 0.14);
      for (let i = 0; i < 90; i += 1) {
        const x = random() * w;
        const y = random() * h;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x - w * 0.004, y + h * 0.035);
        ctx.stroke();
      }
      break;
    }
    case "neon-grid": {
      glowDisc(ctx, w * 0.5, h * 0.36, sunR * 1.1, p.glow, 0.45);
      ctx.fillStyle = withAlpha(p.top, 0.5);
      ctx.fillRect(0, h * 0.55, w, h * 0.45);
      neonGrid(ctx, w, h, h * 0.55, p);
      skyline(ctx, w, h, h * 0.55, p, random, 0.9);
      break;
    }
    case "poster": {
      glowDisc(ctx, w * 0.74, h * 0.3, sunR * 1.4, p.glow, 0.45);
      posterBands(ctx, w, h, p, random);
      halftone(ctx, w, h, p);
      ctx.fillStyle = withAlpha(p.dark, 0.72);
      ctx.fillRect(w * 0.06, h * 0.66, w * 0.42, h * 0.025);
      ctx.fillRect(w * 0.06, h * 0.72, w * 0.28, h * 0.014);
      break;
    }
    case "poster-2": {
      glowDisc(ctx, w * 0.26, h * 0.7, sunR * 1.5, p.glow, 0.5);
      posterBands(ctx, w, h, p, random);
      halftone(ctx, w, h, p);
      ctx.strokeStyle = withAlpha(p.sun, 0.7);
      ctx.lineWidth = Math.max(2, w * 0.003);
      ctx.strokeRect(w * 0.08, h * 0.1, w * 0.84, h * 0.8);
      break;
    }
    case "badge": {
      const cx = w * 0.5;
      const cy = h * 0.5;
      const radius = Math.min(w, h) * 0.34;
      const halo = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius * 2.2);
      halo.addColorStop(0, withAlpha(p.glow, 0.55));
      halo.addColorStop(1, withAlpha(p.glow, 0));
      ctx.fillStyle = halo;
      ctx.fillRect(0, 0, w, h);
      for (let i = 3; i >= 0; i -= 1) {
        ctx.beginPath();
        ctx.arc(cx, cy, radius * (0.55 + i * 0.15), 0, Math.PI * 2);
        ctx.strokeStyle = withAlpha(i % 2 === 0 ? p.sun : p.accent, 0.55 - i * 0.08);
        ctx.lineWidth = Math.max(2, radius * 0.045);
        ctx.stroke();
      }
      ctx.fillStyle = withAlpha(p.dark, 0.72);
      ctx.beginPath();
      ctx.arc(cx, cy, radius * 0.54, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = p.sun;
      ctx.beginPath();
      const spikes = 10;
      for (let i = 0; i < spikes * 2; i += 1) {
        const angle = (i / (spikes * 2)) * Math.PI * 2 - Math.PI / 2;
        const r = i % 2 === 0 ? radius * 0.32 : radius * 0.16;
        const x = cx + Math.cos(angle) * r;
        const y = cy + Math.sin(angle) * r;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.fill();
      break;
    }
    case "halftone": {
      const g = ctx.createLinearGradient(0, 0, w, h);
      g.addColorStop(0, p.glow);
      g.addColorStop(1, p.bottom);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      halftone(ctx, w, h, p);
      break;
    }
    case "gradient": {
      const g = ctx.createLinearGradient(0, 0, w, h);
      g.addColorStop(0, p.top);
      g.addColorStop(0.45, p.glow);
      g.addColorStop(1, p.bottom);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 3; i += 1) {
        const x = w * (0.2 + random() * 0.6);
        const y = h * (0.2 + random() * 0.6);
        const r = Math.min(w, h) * (0.2 + random() * 0.35);
        const blob = ctx.createRadialGradient(x, y, 0, x, y, r);
        blob.addColorStop(0, withAlpha(i === 0 ? p.sun : p.accent, 0.5));
        blob.addColorStop(1, withAlpha(p.accent, 0));
        ctx.fillStyle = blob;
        ctx.fillRect(0, 0, w, h);
      }
      break;
    }
  }

  vignette(ctx, w, h, 0.34);
  grain(ctx, w, h, random, 0.035);
}

// --------------------------------------------------------------------------- thumbnails

const thumbnailCache = new Map<string, string>();

export function gtaArtThumbnail(item: GtaArtItem): string {
  const cached = thumbnailCache.get(item.id);
  if (cached) return cached;
  const canvas = document.createElement("canvas");
  canvas.width = 240;
  canvas.height = 150;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";
  renderGtaArt(ctx, item, canvas.width, canvas.height);
  const url = canvas.toDataURL("image/jpeg", 0.8);
  thumbnailCache.set(item.id, url);
  return url;
}

// --------------------------------------------------------------------------- cut-outs

interface CutoutPalette {
  id: string;
  name: string;
  main: string;
  accent: string;
}

const CUTOUT_PALETTES: CutoutPalette[] = [
  { id: "vice", name: "Vice", main: "#ff2d78", accent: "#ffffff" },
  { id: "ocean", name: "Ocean", main: "#22d3ee", accent: "#f7fbff" },
  { id: "gold", name: "Gold", main: "#fbbf24", accent: "#2a1604" },
  { id: "violet", name: "Violet", main: "#a78bfa", accent: "#ffffff" },
  { id: "mint", name: "Mint", main: "#6ee7b7", accent: "#08251c" },
];

interface CutoutShape {
  id: string;
  label: string;
  draw: (palette: CutoutPalette) => string;
}

const CUTOUT_SHAPES: CutoutShape[] = [
  {
    id: "vi-mark",
    label: "VI Mark",
    draw: (p) => `<text x="256" y="330" text-anchor="middle" font-family="Arial Black, Arial, sans-serif" font-size="250" font-weight="900" fill="${p.main}" stroke="${p.accent}" stroke-width="16" paint-order="stroke">VI</text>`,
  },
  {
    id: "vice",
    label: "Vice",
    draw: (p) => `<text x="256" y="315" text-anchor="middle" font-family="Arial Black, Arial, sans-serif" font-size="142" font-weight="900" fill="${p.accent}" stroke="${p.main}" stroke-width="14" paint-order="stroke">VICE</text>`,
  },
  {
    id: "leonida",
    label: "Leonida",
    draw: (p) => `<text x="256" y="290" text-anchor="middle" font-family="Arial Black, Arial, sans-serif" font-size="92" font-weight="900" fill="${p.main}" stroke="${p.accent}" stroke-width="10" paint-order="stroke">LEONIDA</text><text x="256" y="360" text-anchor="middle" font-family="Arial, sans-serif" font-size="42" letter-spacing="18" fill="${p.accent}">EST. 2026</text>`,
  },
  {
    id: "palm",
    label: "Palm",
    draw: (p) => `<g fill="none" stroke="${p.main}" stroke-linecap="round"><path d="M256 470 C246 390 250 330 256 280" stroke-width="18"/><g stroke-width="13"><path d="M256 280 C196 222 142 232 112 262"/><path d="M256 280 C210 210 166 190 126 196"/><path d="M256 280 C246 202 226 170 196 152"/><path d="M256 280 C282 210 330 192 370 208"/><path d="M256 280 C300 232 352 238 388 274"/><path d="M256 280 C294 270 356 288 384 326"/></g></g><ellipse cx="248" cy="300" rx="18" ry="12" fill="${p.accent}"/>`,
  },
  {
    id: "sun",
    label: "Sun",
    draw: (p) => `<circle cx="256" cy="256" r="104" fill="${p.main}"/>${Array.from({ length: 12 }, (_, i) => { const a = (i / 12) * Math.PI * 2; const x1 = 256 + Math.cos(a) * 136; const y1 = 256 + Math.sin(a) * 136; const x2 = 256 + Math.cos(a) * 196; const y2 = 256 + Math.sin(a) * 196; return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${p.accent}" stroke-width="16" stroke-linecap="round"/>`; }).join("")}`,
  },
  {
    id: "star",
    label: "Star",
    draw: (p) => {
      const points = Array.from({ length: 20 }, (_, i) => {
        const angle = (i / 20) * Math.PI * 2 - Math.PI / 2;
        const radius = i % 2 === 0 ? 196 : 82;
        return `${256 + Math.cos(angle) * radius},${256 + Math.sin(angle) * radius}`;
      }).join(" ");
      return `<polygon points="${points}" fill="${p.main}"/><circle cx="256" cy="256" r="54" fill="${p.accent}"/>`;
    },
  },
  {
    id: "skull",
    label: "Skull",
    draw: (p) => `<path d="M152 230 C152 132 204 92 256 92 C308 92 360 132 360 230 C360 282 338 306 322 318 L322 372 L190 372 L190 318 C174 306 152 282 152 230 Z" fill="${p.accent}"/><circle cx="212" cy="234" r="30" fill="${p.main}"/><circle cx="300" cy="234" r="30" fill="${p.main}"/><path d="M232 306 L256 342 L280 306 Z" fill="${p.main}"/><rect x="226" y="372" width="60" height="58" rx="10" fill="${p.accent}"/>`,
  },
  {
    id: "car",
    label: "Sports Car",
    draw: (p) => `<path d="M58 330 L96 286 L154 274 L206 226 L306 226 L360 274 L436 290 L458 330 L446 356 L424 356 C418 390 392 390 386 356 L190 356 C184 390 158 390 152 356 L78 356 Z" fill="${p.main}"/><path d="M212 238 L292 238 L332 276 L178 276 Z" fill="${p.accent}" opacity="0.85"/><circle cx="170" cy="356" r="36" fill="${p.accent}"/><circle cx="406" cy="356" r="36" fill="${p.accent}"/><circle cx="170" cy="356" r="15" fill="${p.main}"/><circle cx="406" cy="356" r="15" fill="${p.main}"/>`,
  },
  {
    id: "duo",
    label: "Duo",
    draw: (p) => `<circle cx="196" cy="152" r="54" fill="${p.accent}"/><path d="M118 438 C118 348 146 310 196 310 C246 310 274 348 274 438 Z" fill="${p.main}"/><circle cx="326" cy="176" r="46" fill="${p.accent}"/><path d="M260 438 C260 360 284 328 326 328 C368 328 392 360 392 438 Z" fill="${p.main}" opacity="0.82"/>`,
  },
  {
    id: "flamingo",
    label: "Flamingo",
    draw: (p) => `<path d="M236 424 C232 340 250 300 300 264 C322 248 320 212 292 204 C266 196 244 220 252 246 L210 258 C192 196 242 150 300 164 C362 180 366 264 318 294 C288 312 286 350 288 424 Z" fill="${p.main}"/><path d="M288 424 L272 470 M288 424 L308 470" stroke="${p.accent}" stroke-width="14" stroke-linecap="round"/><circle cx="290" cy="194" r="10" fill="${p.accent}"/>`,
  },
  {
    id: "gator",
    label: "Gator",
    draw: (p) => `<path d="M56 300 C112 244 210 238 278 262 L382 232 L432 250 L388 278 L446 296 L390 312 L432 334 L370 334 L330 308 C250 342 140 344 56 300 Z" fill="${p.main}"/><circle cx="124" cy="286" r="10" fill="${p.accent}"/><path d="M226 262 L242 234 L258 262 M288 258 L304 230 L320 258 M200 268 L214 244 L230 270" fill="${p.accent}"/>`,
  },
  {
    id: "heart",
    label: "Heart",
    draw: (p) => `<path d="M256 412 C150 340 92 286 92 218 C92 160 136 124 188 124 C220 124 246 140 256 166 C266 140 292 124 324 124 C376 124 420 160 420 218 C420 286 362 340 256 412 Z" fill="${p.main}"/><path d="M168 226 C172 188 204 168 238 176" fill="none" stroke="${p.accent}" stroke-width="16" stroke-linecap="round"/>`,
  },
  {
    id: "crown",
    label: "Crown",
    draw: (p) => `<path d="M102 354 L126 190 L196 260 L256 160 L316 260 L386 190 L410 354 Z" fill="${p.main}"/><rect x="102" y="354" width="308" height="58" rx="10" fill="${p.accent}"/><circle cx="256" cy="188" r="16" fill="${p.accent}"/><circle cx="132" cy="214" r="12" fill="${p.accent}"/><circle cx="380" cy="214" r="12" fill="${p.accent}"/>`,
  },
  {
    id: "bolt",
    label: "Bolt",
    draw: (p) => `<path d="M292 78 L154 292 L244 292 L212 434 L362 208 L270 208 Z" fill="${p.main}" stroke="${p.accent}" stroke-width="12" stroke-linejoin="round"/>`,
  },
  {
    id: "wheel",
    label: "Wheel",
    draw: (p) => `<circle cx="256" cy="256" r="176" fill="none" stroke="${p.main}" stroke-width="42"/><circle cx="256" cy="256" r="66" fill="${p.accent}"/><path d="M256 322 L256 430 M196 288 L108 352 M316 288 L404 352" stroke="${p.main}" stroke-width="34" stroke-linecap="round"/>`,
  },
];

export interface GtaCutoutItem {
  id: string;
  title: string;
  svg: string;
}

export const GTA_CUTOUTS: GtaCutoutItem[] = CUTOUT_PALETTES.flatMap((palette) =>
  CUTOUT_SHAPES.map((shape) => {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">${shape.draw(palette)}</svg>`;
    return {
      id: `cutout-${shape.id}-${palette.id}`,
      title: `${shape.label} ${palette.name}`,
      svg,
    };
  }),
);

export function cutoutDataUrl(item: GtaCutoutItem): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(item.svg)}`;
}
