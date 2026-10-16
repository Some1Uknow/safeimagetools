import sharp from "sharp";

export const MAX_OUTPUT_BYTES = 12 * 1024 * 1024;

export const FORMAT_INFO = Object.freeze({
  jpeg: { mimeType: "image/jpeg", extension: "jpg" },
  png: { mimeType: "image/png", extension: "png" },
  webp: { mimeType: "image/webp", extension: "webp" },
});

const DEFAULT_ADJUSTMENTS = {
  brightness: 0,
  contrast: 0,
  saturation: 0,
  exposure: 0,
  highlights: 0,
  shadows: 0,
  temperature: 0,
  tint: 0,
  vibrance: 0,
  sharpness: 0,
  blur: 0,
  vignette: 0,
  hue: 0,
  sepia: 0,
  grayscale: 0,
  invert: 0,
};

export const WEBSITE_FILTER_PRESETS = Object.freeze({
  none: {},
  vivid: { saturation: 30, contrast: 15, vibrance: 25 },
  dramatic: { contrast: 40, shadows: -20, highlights: 20, saturation: 10 },
  mono: { grayscale: 100, contrast: 10 },
  noir: { grayscale: 100, contrast: 30, shadows: -30, highlights: 20 },
  silvertone: { grayscale: 100, contrast: 5, brightness: 10 },
  grayscale: { grayscale: 100 },
  sepia: { sepia: 80, contrast: 5 },
  vintage: { sepia: 30, contrast: -10, brightness: 5, vignette: 30 },
  fade: { contrast: -20, saturation: -15, brightness: 10 },
  cool: { temperature: -30, tint: -10, saturation: 5, hue: -10 },
  warm: { temperature: 30, tint: 10, saturation: 10, hue: 10 },
  golden: { temperature: 40, highlights: 20, saturation: 15, contrast: 10, sepia: 20 },
  cinematic: { contrast: 20, saturation: -10, temperature: -10, shadows: -15, vignette: 25 },
  matte: { contrast: -15, shadows: 20, saturation: -10 },
  punch: { contrast: 25, saturation: 20, vibrance: 30, sharpness: 20 },
  dreamy: { brightness: 15, contrast: -10, saturation: -5, blur: 5, highlights: 20 },
  retro: { sepia: 40, saturation: -20, contrast: 10, vignette: 20 },
  neon: { saturation: 50, contrast: 30, vibrance: 40, hue: 20 },
  invert: { invert: 100 },
});

const FILTER_ALIASES = Object.freeze({
  "black and white": "grayscale",
  "black-and-white": "grayscale",
  b_and_w: "grayscale",
  bw: "grayscale",
  "old photo": "vintage",
});

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function safeNumber(value, fallback = 0) {
  return Number.isFinite(value) ? value : fallback;
}

function parseRatio(value) {
  if (!value || value === "free") return null;
  const [width, height] = value.split(":").map(Number);
  if (!width || !height) return null;
  return width / height;
}

function getPositionOffset(available, position, axis) {
  if (position === "center") return Math.round(available / 2);
  if (axis === "x" && position === "right") return available;
  if (axis === "y" && position === "bottom") return available;
  return 0;
}

function calculateAspectCrop(width, height, aspectRatio, position = "center") {
  const ratio = parseRatio(aspectRatio);
  if (!ratio) return null;

  if (width / height > ratio) {
    const cropWidth = Math.max(1, Math.round(height * ratio));
    return {
      left: clamp(getPositionOffset(width - cropWidth, position, "x") - (position === "center" ? (width - cropWidth) / 2 : 0), 0, width - cropWidth),
      top: 0,
      width: cropWidth,
      height,
    };
  }

  const cropHeight = Math.max(1, Math.round(width / ratio));
  return {
    left: 0,
    top: clamp(getPositionOffset(height - cropHeight, position, "y") - (position === "center" ? (height - cropHeight) / 2 : 0), 0, height - cropHeight),
    width,
    height: cropHeight,
  };
}

function clampCropRect(rect, width, height) {
  const left = clamp(Math.round(safeNumber(rect.left)), 0, Math.max(0, width - 1));
  const top = clamp(Math.round(safeNumber(rect.top)), 0, Math.max(0, height - 1));
  const cropWidth = clamp(Math.round(safeNumber(rect.width, width)), 1, width - left);
  const cropHeight = clamp(Math.round(safeNumber(rect.height, height)), 1, height - top);
  return { left, top, width: cropWidth, height: cropHeight };
}

function normalizeBackground(background) {
  if (background === "transparent") return { r: 0, g: 0, b: 0, alpha: 0 };
  if (background === "white" || !background) return { r: 255, g: 255, b: 255, alpha: 1 };
  if (/^#[0-9a-f]{6}$/i.test(background)) return background;
  return "#ffffff";
}

function escapeXml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

function svgNumber(value) {
  return Number(safeNumber(value)).toFixed(2);
}

function shapeSvg(shape) {
  const x = safeNumber(shape.x);
  const y = safeNumber(shape.y);
  const width = safeNumber(shape.width);
  const height = safeNumber(shape.height);
  const left = Math.min(x, x + width);
  const top = Math.min(y, y + height);
  const absoluteWidth = Math.abs(width);
  const absoluteHeight = Math.abs(height);
  const fill = shape.fill ? shape.fillColor : "none";
  const stroke = shape.strokeColor;
  const strokeWidth = svgNumber(shape.strokeWidth);
  const common = `fill="${escapeXml(fill)}" stroke="${escapeXml(stroke)}" stroke-width="${strokeWidth}" stroke-linejoin="round"`;

  if (shape.type === "rectangle") {
    return `<rect x="${svgNumber(left)}" y="${svgNumber(top)}" width="${svgNumber(absoluteWidth)}" height="${svgNumber(absoluteHeight)}" ${common}/>`;
  }
  if (shape.type === "circle") {
    return `<ellipse cx="${svgNumber(left + absoluteWidth / 2)}" cy="${svgNumber(top + absoluteHeight / 2)}" rx="${svgNumber(absoluteWidth / 2)}" ry="${svgNumber(absoluteHeight / 2)}" ${common}/>`;
  }
  if (shape.type === "triangle") {
    const points = [
      [left + absoluteWidth / 2, top],
      [left + absoluteWidth, top + absoluteHeight],
      [left, top + absoluteHeight],
    ].map(([pointX, pointY]) => `${svgNumber(pointX)},${svgNumber(pointY)}`).join(" ");
    return `<polygon points="${points}" ${common}/>`;
  }

  const startX = x;
  const startY = y;
  const endX = x + width;
  const endY = y + height;
  if (shape.type === "line") {
    return `<line x1="${svgNumber(startX)}" y1="${svgNumber(startY)}" x2="${svgNumber(endX)}" y2="${svgNumber(endY)}" fill="none" stroke="${escapeXml(stroke)}" stroke-width="${strokeWidth}" stroke-linecap="round"/>`;
  }
  if (shape.type === "arrow") {
    const angle = Math.atan2(endY - startY, endX - startX);
    const headLength = Math.max(8, safeNumber(shape.strokeWidth) * 4);
    const leftHead = [
      endX - headLength * Math.cos(angle - Math.PI / 6),
      endY - headLength * Math.sin(angle - Math.PI / 6),
    ];
    const rightHead = [
      endX - headLength * Math.cos(angle + Math.PI / 6),
      endY - headLength * Math.sin(angle + Math.PI / 6),
    ];
    return `<path d="M ${svgNumber(startX)} ${svgNumber(startY)} L ${svgNumber(endX)} ${svgNumber(endY)} M ${svgNumber(leftHead[0])} ${svgNumber(leftHead[1])} L ${svgNumber(endX)} ${svgNumber(endY)} L ${svgNumber(rightHead[0])} ${svgNumber(rightHead[1])}" fill="none" stroke="${escapeXml(stroke)}" stroke-width="${strokeWidth}" stroke-linecap="round" stroke-linejoin="round"/>`;
  }
  if (shape.type === "star") {
    const centerX = left + absoluteWidth / 2;
    const centerY = top + absoluteHeight / 2;
    const outerRadius = Math.min(absoluteWidth, absoluteHeight) / 2;
    const innerRadius = outerRadius * 0.4;
    const points = Array.from({ length: 10 }, (_, index) => {
      const radius = index % 2 === 0 ? outerRadius : innerRadius;
      const angle = -Math.PI / 2 + (index * Math.PI) / 5;
      return `${svgNumber(centerX + Math.cos(angle) * radius)},${svgNumber(centerY + Math.sin(angle) * radius)}`;
    }).join(" ");
    return `<polygon points="${points}" ${common}/>`;
  }
  return "";
}

function pathSvg(path) {
  const points = path.points.map((point) => `${svgNumber(point.x)},${svgNumber(point.y)}`).join(" ");
  return `<polyline points="${points}" fill="none" stroke="${escapeXml(path.color)}" stroke-width="${svgNumber(path.size)}" stroke-linecap="round" stroke-linejoin="round"/>`;
}

function createOverlaySvgs(width, height, options) {
  const foreground = [];
  const erasers = [];

  for (const text of options.texts ?? []) {
    const anchor = text.align === "center" ? "middle" : text.align === "right" ? "end" : "start";
    const lines = String(text.text).split("\n");
    const style = `${text.italic ? "italic " : ""}${text.bold ? "bold " : ""}${text.fontSize}px ${text.fontFamily}`;
    const tspans = lines.map((line, index) => `<tspan x="${svgNumber(text.x)}" dy="${index === 0 ? 0 : text.fontSize * 1.2}">${escapeXml(line)}</tspan>`).join("");
    foreground.push(`<text x="${svgNumber(text.x)}" y="${svgNumber(text.y)}" fill="${escapeXml(text.color)}" font-family="${escapeXml(text.fontFamily)}" font-size="${svgNumber(text.fontSize)}" font-style="${text.italic ? "italic" : "normal"}" font-weight="${text.bold ? "700" : "400"}" text-anchor="${anchor}" dominant-baseline="hanging" style="font:${escapeXml(style)}">${tspans}</text>`);
  }

  for (const shape of options.shapes ?? []) foreground.push(shapeSvg(shape));
  for (const path of options.drawingPaths ?? []) {
    if (path.tool === "eraser") erasers.push(pathSvg(path));
    else foreground.push(pathSvg(path));
  }

  if (safeNumber(options.vignette) > 0) {
    const opacity = clamp(safeNumber(options.vignette) / 100 * 0.8, 0, 0.8).toFixed(3);
    foreground.unshift(`<defs><radialGradient id="vignette" cx="50%" cy="50%" r="72%"><stop offset="55%" stop-color="#000000" stop-opacity="0"/><stop offset="100%" stop-color="#000000" stop-opacity="${opacity}"/></radialGradient></defs><rect x="0" y="0" width="${width}" height="${height}" fill="url(#vignette)"/>`);
  }

  const createSvg = (content) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><rect width="100%" height="100%" fill="none"/>${content}</svg>`);
  return {
    foreground: foreground.length ? createSvg(foreground.join("")) : null,
    eraser: erasers.length ? createSvg(erasers.join("")) : null,
  };
}

function mergeAdjustments(filterId, adjustments) {
  const preset = filterId ? WEBSITE_FILTER_PRESETS[filterId] : {};
  if (filterId && !preset) throw new Error(`Unknown image filter: ${filterId}`);
  return { ...DEFAULT_ADJUSTMENTS, ...preset, ...(adjustments ?? {}) };
}

async function applyAdjustments(image, adjustments) {
  const a = adjustments;
  const brightness = clamp((1 + a.brightness / 100) * Math.pow(2, a.exposure / 100), 0.05, 4);
  const saturation = clamp(1 + a.saturation / 100 + a.vibrance / 200 - a.grayscale / 100, 0, 4);
  const hue = Math.round(clamp(a.hue + a.temperature / 5 + a.tint / 4, -360, 360));
  if (brightness !== 1 || saturation !== 1 || hue !== 0) {
    image = image.modulate({ brightness, saturation, hue });
  }

  const contrastValue = clamp(1 + (a.contrast + a.highlights - a.shadows) / 100, 0.05, 4);
  const offset = 128 * (1 - contrastValue) + (a.highlights + a.shadows) * 0.35;
  if (contrastValue !== 1 || offset !== 0) image = image.linear(contrastValue, offset);
  if (a.sharpness > 0) image = image.sharpen({ sigma: clamp(a.sharpness / 20, 0.1, 10) });
  if (a.blur > 0) image = image.blur(clamp(a.blur / 10, 0.3, 20));
  if (a.grayscale >= 100) image = image.grayscale();
  // Work in encoded sRGB so these percentages match the browser's color effects.
  // Preserve alpha explicitly rather than relying on Sharp's negate behavior.
  const sepia = clamp(a.sepia / 100, 0, 1);
  const invert = clamp(a.invert / 100, 0, 1);
  if (sepia || invert) {
    const { data, info } = await image.toColourspace("srgb").ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    for (let i = 0; i < data.length; i += 4) {
      const r = data[i], g = data[i + 1], b = data[i + 2];
      const sepiaR = .393 * r + .769 * g + .189 * b;
      const sepiaG = .349 * r + .686 * g + .168 * b;
      const sepiaB = .272 * r + .534 * g + .131 * b;
      for (let channel = 0; channel < 3; channel++) {
        const value = channel === 0 ? r : channel === 1 ? g : b;
        const sepiaValue = channel === 0 ? sepiaR : channel === 1 ? sepiaG : sepiaB;
        const toned = clamp(value * (1 - sepia) + sepiaValue * sepia, 0, 255);
        data[i + channel] = Math.round(toned * (1 - invert) + (255 - toned) * invert);
      }
    }
    image = sharp(data, { raw: { width: info.width, height: info.height, channels: info.channels } });
  }
  return image;
}

function resolveResize(resize, width, height, autoScale = 1, outputScale = 1) {
  if (!resize && autoScale === 1 && outputScale === 1) return null;

  const requestedWidth = resize?.width ?? width;
  const requestedHeight = resize?.height ?? height;
  const targetWidth = Math.max(1, Math.round(requestedWidth * autoScale * outputScale));
  const targetHeight = Math.max(1, Math.round(requestedHeight * autoScale * outputScale));
  return {
    width: targetWidth,
    height: targetHeight,
    mode: resize?.mode ?? "fit",
    background: resize?.background ?? "white",
    position: resize?.position ?? "center",
  };
}

async function encodeImage(inputBuffer, options, quality, autoScale = 1) {
  const metadata = await sharp(inputBuffer, { failOn: "none" }).metadata();
  let currentWidth = metadata.width ?? 1;
  let currentHeight = metadata.height ?? 1;
  let image = sharp(inputBuffer, { failOn: "none" });

  const requestedCrop = options.cropRect ?? calculateAspectCrop(
    currentWidth,
    currentHeight,
    options.aspectRatio,
    options.position,
  );
  if (requestedCrop) {
    const crop = clampCropRect(requestedCrop, currentWidth, currentHeight);
    image = image.extract(crop);
    currentWidth = crop.width;
    currentHeight = crop.height;
  }

  const rotation = ((Math.round(options.rotation ?? 0) % 360) + 360) % 360;
  if (rotation) {
    image = image.rotate(rotation);
    if (rotation === 90 || rotation === 270) [currentWidth, currentHeight] = [currentHeight, currentWidth];
  }
  if (options.flipVertical) image = image.flip();
  if (options.flipHorizontal) image = image.flop();

  image = await applyAdjustments(image, mergeAdjustments(options.filterId, options.adjustments));

  const resize = resolveResize(options.resize, currentWidth, currentHeight, autoScale, clamp(options.scale ?? 1, 0.1, 3));
  if (resize) {
    const background = normalizeBackground(resize.background);
    const fit = resize.mode === "crop" ? "cover" : resize.mode === "stretch" ? "fill" : "contain";
    image = image.resize({
      width: resize.width,
      height: resize.height,
      fit,
      position: resize.position,
      background,
    });
    currentWidth = resize.width;
    currentHeight = resize.height;
  }

  const overlays = createOverlaySvgs(currentWidth, currentHeight, {
    texts: options.texts,
    shapes: options.shapes,
    drawingPaths: options.drawingPaths,
    vignette: options.vignette ?? options.adjustments?.vignette ?? (options.filterId ? mergeAdjustments(options.filterId, options.adjustments).vignette : 0),
  });
  const composites = [];
  if (overlays.foreground) composites.push({ input: overlays.foreground, blend: "over" });
  if (overlays.eraser) composites.push({ input: overlays.eraser, blend: "dest-out" });
  if (composites.length) image = image.composite(composites);

  const outputFormat = options.format ?? "webp";
  if (outputFormat === "jpeg") image = image.flatten({ background: normalizeBackground(options.background) === "transparent" ? "#ffffff" : normalizeBackground(options.background) });
  if (outputFormat === "jpeg") image = image.jpeg({ quality, mozjpeg: true });
  else if (outputFormat === "png") image = image.png({ compressionLevel: 9, quality });
  else image = image.webp({ quality, effort: 4 });

  return image.toBuffer({ resolveWithObject: true });
}

export async function processImage(inputBuffer, options = {}) {
  const format = options.format ?? "webp";
  if (!FORMAT_INFO[format]) throw new Error(`Unsupported output format: ${format}`);

  const targetBytes = options.targetBytes ?? null;
  const requestedQuality = clamp(Math.round(options.quality ?? 90), 1, 100);
  const qualities = targetBytes
    ? [requestedQuality, 80, 70, 60, 50, 40, 30, 20, 10].filter((value, index, values) => values.indexOf(value) === index)
    : [requestedQuality];
  let scale = 1;
  let latest = null;

  for (let round = 0; round < (targetBytes ? 7 : 1); round += 1) {
    for (const quality of qualities) {
      latest = await encodeImage(inputBuffer, options, quality, scale);
      if (!targetBytes || latest.data.byteLength <= targetBytes) break;
    }
    if (!targetBytes || latest.data.byteLength <= targetBytes) break;
    scale *= 0.78;
  }

  if (!latest) throw new Error("The image could not be encoded.");
  if (targetBytes && latest.data.byteLength > targetBytes) {
    throw new Error("We could not reach the requested file size without making the image too small.");
  }
  if (latest.data.byteLength > MAX_OUTPUT_BYTES) {
    throw new Error("The transformed image is too large for an inline ChatGPT result.");
  }
  return latest;
}

export function getOutputBaseName(fileName = "image") {
  return fileName
    .replace(/\.[^.]+$/, "")
    .replace(/[^a-z0-9_-]+/gi, "-")
    .replace(/^-+|-+$/g, "") || "image";
}

export function getOutputFileName(fileName, format, suffix = "") {
  const extension = FORMAT_INFO[format]?.extension ?? "webp";
  return `${getOutputBaseName(fileName)}${suffix ? `-${suffix}` : ""}.${extension}`;
}

export function parseImageInstruction(instruction, inputFormat = "webp") {
  const text = instruction.toLowerCase();
  const formatPattern = "webp|png|jpe?g";
  const targetSizeMatch = text.match(/(?:to|under|below|around|at most)?\s*(\d+(?:\.\d+)?)\s*(kb|mb)\b/);
  const formatMatch = text.match(new RegExp(`\\b(?:to|as|into|format)\\s+(${formatPattern})\\b`))?.[1]
    ?? [...text.matchAll(new RegExp(`\\b(${formatPattern})\\b`, "g"))].at(-1)?.[1];
  const format = formatMatch === "jpg" || formatMatch === "jpeg"
    ? "jpeg"
    : formatMatch ?? (targetSizeMatch ? "webp" : inputFormat);
  const dimensionMatch = text.match(/(\d{2,5})\s*[x×]\s*(\d{2,5})/);
  const rotateMatch = text.match(/rotate(?:\s+by)?\s*(90|180|270|360)?/);
  const filterMatch = Object.keys(WEBSITE_FILTER_PRESETS)
    .sort((a, b) => b.length - a.length)
    .find((filter) => text.includes(filter))
    ?? Object.entries(FILTER_ALIASES).find(([alias]) => text.includes(alias))?.[1];
  const adjustments = {};
  if (/\b(brighten|brighter|lighten)\b/.test(text)) adjustments.brightness = 25;
  if (/\b(darken|darker)\b/.test(text)) adjustments.brightness = -25;
  if (/\b(sharpen|sharper)\b/.test(text)) adjustments.sharpness = 50;
  if (/\bblur\b/.test(text)) adjustments.blur = 30;
  if (/\b(grayscale|greyscale|black and white|black-and-white)\b/.test(text)) adjustments.grayscale = 100;
  if (/\binvert\b/.test(text)) adjustments.invert = 100;
  if (/\bsepia\b/.test(text)) adjustments.sepia = 80;
  const targetBytes = targetSizeMatch
    ? Math.round(Number(targetSizeMatch[1]) * (targetSizeMatch[2] === "mb" ? 1024 * 1024 : 1024))
    : null;
  const square = /\bsquare\b|\b1\s*:\s*1\b/.test(text);
  const aspectRatio = ["4:5", "16:9", "9:16", "4:3", "3:4", "3:2", "2:3"].find((ratio) => text.includes(ratio));
  const crop = /\bcrop\b/.test(text) || Boolean(aspectRatio);
  const resize = dimensionMatch ? {
    width: Number(dimensionMatch[1]),
    height: Number(dimensionMatch[2]),
    mode: /without cropping|fit|contain/.test(text) ? "fit" : /stretch/.test(text) ? "stretch" : crop ? "crop" : "fit",
    background: /transparent/.test(text) ? "transparent" : "white",
  } : square ? {
    width: 1024,
    height: 1024,
    mode: crop ? "crop" : "fit",
    background: /transparent/.test(text) ? "transparent" : "white",
  } : null;

  return {
    format: FORMAT_INFO[format] ? format : "webp",
    targetBytes,
    resize,
    aspectRatio: aspectRatio ?? (square && !resize ? "1:1" : null),
    position: /top/.test(text) ? "top" : /bottom/.test(text) ? "bottom" : /left/.test(text) ? "left" : /right/.test(text) ? "right" : "center",
    rotation: rotateMatch ? Number(rotateMatch[1] ?? 90) % 360 : 0,
    flipHorizontal: /flip horizontally|horizontal flip|mirror horizontally/.test(text),
    flipVertical: /flip vertically|vertical flip|mirror vertically/.test(text),
    filterId: filterMatch,
    adjustments,
  };
}
