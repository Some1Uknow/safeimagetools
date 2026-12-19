import {
  addJpegResolution,
  addPngResolution,
  addSuffix,
  arrayBufferToBase64,
  canvasBlob,
  cleanBaseName,
  detectImageFormat,
  decodeImage,
  drawContained,
  drawCovered,
  encodeImageCanvas,
  makeCanvas,
  output,
  requireSourceImageFormat,
  yieldToBrowser,
  zipOutputs,
} from "./canvas";
import { outputExtension, outputMime } from "../output-format";
import type { UtilityImageFormat, UtilityInput, UtilityOutput } from "./types";
import { drawBatchWatermark } from "../batch/watermark";
import { getPhysicalResizeSize } from "./physical-resize";
import { toBatchWatermarkSettings } from "./watermark-settings";
import {
  drawCircleCrop,
  getCircleCropOutputSize,
  getCircleCropValues,
} from "../circle-crop";

function numberSetting(settings: UtilityInput["settings"], key: string, fallback: number) {
  const raw = settings[key];
  if (raw === undefined) return fallback;
  const value = Number(raw);
  if (!Number.isFinite(value)) throw new Error(`Enter a valid ${key.replace(/[A-Z]/g, (letter) => ` ${letter.toLowerCase()}`)} value.`);
  return value;
}

function stringSetting(settings: UtilityInput["settings"], key: string, fallback: string) {
  const value = settings[key];
  return typeof value === "string" ? value : fallback;
}

async function encodeSourceWithinLimit(file: File, width: number, height: number, maximumBytes: number, minimumBytes = 0, signal?: AbortSignal, requestedFormat?: UtilityImageFormat) {
  signal?.throwIfAborted();
  const sourceFormat = await requireSourceImageFormat(file);
  const format = requestedFormat ?? sourceFormat;
  const bitmap = await decodeImage(file, undefined, signal);
  let canvas: HTMLCanvasElement | null = null;
  try {
    const prepared = makeCanvas(width, height);
    canvas = prepared.canvas;
    const { context } = prepared;
    if (format === "jpeg") {
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, width, height);
    }
    drawContained(context, bitmap, bitmap.width, bitmap.height, 0, 0, width, height);
    let best: Blob;
    let metMaximum = false;
    if (format === "png") {
      best = await encodeImageCanvas(canvas, format);
      signal?.throwIfAborted();
      metMaximum = best.size <= maximumBytes;
    } else {
      let lower = 0.12;
      let upper = 0.98;
      const encodeAt = (quality: number) => new Promise<Blob>((resolve, reject) => canvas!.toBlob((blob) => {
        if (blob?.size && blob.type.toLowerCase() === outputMime(format)) resolve(blob);
        else reject(new Error(`Your browser cannot encode ${format.toUpperCase()} output. Try another browser.`));
      }, outputMime(format), quality));
      best = await encodeAt(lower);
      signal?.throwIfAborted();
      metMaximum = best.size <= maximumBytes;
      const highQuality = await encodeAt(upper);
      signal?.throwIfAborted();
      if (highQuality.size <= maximumBytes) {
        best = highQuality;
        metMaximum = true;
      }
      for (let attempt = 0; attempt < 10; attempt += 1) {
        await yieldToBrowser(signal);
        const quality = (lower + upper) / 2;
        const candidate = await encodeAt(quality);
        signal?.throwIfAborted();
        if (candidate.size <= maximumBytes) {
          best = candidate;
          metMaximum = true;
          lower = quality;
        } else {
          upper = quality;
        }
      }
    }
    const minMet = minimumBytes === 0 || best.size >= minimumBytes;
    return { blob: best, format, metMaximum, minMet };
  } finally {
    bitmap.close();
    if (canvas) canvas.width = canvas.height = 0;
  }
}

export async function processImageToAvif(file: File, input: UtilityInput): Promise<UtilityOutput> {
  const bitmap = await decodeImage(file, ["jpeg", "png", "webp", "avif"], input.signal);
  let canvas: HTMLCanvasElement | null = null;
  try {
    const prepared = makeCanvas(bitmap.width, bitmap.height);
    canvas = prepared.canvas;
    const { context } = prepared;
    context.drawImage(bitmap, 0, 0);
    input.signal?.throwIfAborted();
    const blob = await canvasBlob(canvas, "image/avif", 0.86);
    input.signal?.throwIfAborted();
    return output(blob, addSuffix(file.name, "converted", "avif"), bitmap.width, bitmap.height);
  } finally {
    bitmap.close();
    if (canvas) canvas.width = canvas.height = 0;
  }
}

export async function processFaceBlur(file: File, input: UtilityInput): Promise<UtilityOutput> {
  const format = await requireSourceImageFormat(file);
  const bitmap = await decodeImage(file, [format], input.signal);
  let canvas: HTMLCanvasElement | null = null;
  try {
    const prepared = makeCanvas(bitmap.width, bitmap.height);
    canvas = prepared.canvas;
    const { context } = prepared;
    context.drawImage(bitmap, 0, 0);
    const xPercent = Math.max(0, Math.min(100, numberSetting(input.settings, "x", 25)));
    const yPercent = Math.max(0, Math.min(100, numberSetting(input.settings, "y", 20)));
    const widthPercent = Math.max(1, Math.min(100 - xPercent, numberSetting(input.settings, "width", 30)));
    const heightPercent = Math.max(1, Math.min(100 - yPercent, numberSetting(input.settings, "height", 35)));
    const x = Math.round(bitmap.width * xPercent / 100);
    const y = Math.round(bitmap.height * yPercent / 100);
    const width = Math.max(1, Math.round(bitmap.width * widthPercent / 100));
    const height = Math.max(1, Math.round(bitmap.height * heightPercent / 100));
    const rectWidth = Math.min(width, bitmap.width - x);
    const rectHeight = Math.min(height, bitmap.height - y);
    if (stringSetting(input.settings, "mode", "pixelate") === "blur") {
      const amount = Math.max(4, Math.min(48, numberSetting(input.settings, "strength", 18)));
      context.save();
      context.beginPath();
      context.rect(x, y, rectWidth, rectHeight);
      context.clip();
      context.filter = `blur(${amount}px)`;
      context.drawImage(bitmap, 0, 0);
      context.restore();
    } else {
      const scale = Math.max(2, Math.min(24, numberSetting(input.settings, "strength", 12)));
      const tinyWidth = Math.max(1, Math.ceil(rectWidth / scale));
      const tinyHeight = Math.max(1, Math.ceil(rectHeight / scale));
      const { canvas: tiny, context: tinyContext } = makeCanvas(tinyWidth, tinyHeight);
      try {
        tinyContext.drawImage(bitmap, x, y, rectWidth, rectHeight, 0, 0, tinyWidth, tinyHeight);
        context.imageSmoothingEnabled = false;
        context.drawImage(tiny, 0, 0, tinyWidth, tinyHeight, x, y, rectWidth, rectHeight);
      } finally {
        tiny.width = tiny.height = 0;
      }
    }
    const blob = await encodeImageCanvas(canvas, format);
    input.signal?.throwIfAborted();
    const notice = format === "png" || format === "webp"
      ? `${format.toUpperCase()} output keeps transparency from the original image.`
      : "The edited copy keeps the original JPG format and dimensions.";
    return output(blob, addSuffix(file.name, "blurred", outputExtension(format)), bitmap.width, bitmap.height, notice);
  } finally {
    bitmap.close();
    if (canvas) canvas.width = canvas.height = 0;
  }
}

export async function processWatermark(file: File, input: UtilityInput): Promise<UtilityOutput> {
  const settings = toBatchWatermarkSettings(input.settings, Boolean(input.asset));
  if (!settings.text && !input.asset) throw new Error("Enter watermark text or choose a logo image.");
  const format = await requireSourceImageFormat(file);
  const bitmap = await decodeImage(file, undefined, input.signal);
  let logo: ImageBitmap | null = null;
  let canvas: HTMLCanvasElement | null = null;
  try {
    if (input.asset) {
      await requireSourceImageFormat(input.asset);
      logo = await decodeImage(input.asset, undefined, input.signal);
    }
    input.signal?.throwIfAborted();
    const prepared = makeCanvas(bitmap.width, bitmap.height);
    canvas = prepared.canvas;
    prepared.context.drawImage(bitmap, 0, 0);
    drawBatchWatermark(prepared.context, bitmap.width, bitmap.height, settings, logo);
    input.signal?.throwIfAborted();
    const blob = await encodeImageCanvas(canvas, format);
    input.signal?.throwIfAborted();
    return output(blob, addSuffix(file.name, "watermarked", outputExtension(format)), bitmap.width, bitmap.height);
  } finally {
    logo?.close();
    bitmap.close();
    if (canvas) canvas.width = canvas.height = 0;
  }
}

export async function processPhysicalResize(file: File, input: UtilityInput): Promise<UtilityOutput> {
  const size = getPhysicalResizeSize(input.settings);
  if ("error" in size) throw new Error(size.error);
  const { width, height, dpi, units, widthValue, heightValue } = size;
  const format = await requireSourceImageFormat(file);
  const bitmap = await decodeImage(file, undefined, input.signal);
  let canvas: HTMLCanvasElement | null = null;
  try {
    const prepared = makeCanvas(width, height);
    canvas = prepared.canvas;
    const { context } = prepared;
    if (format === "jpeg") {
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, width, height);
    }
    const fit = stringSetting(input.settings, "fit", "contain");
    const draw = fit === "cover" ? drawCovered : drawContained;
    draw(context, bitmap, bitmap.width, bitmap.height, 0, 0, width, height);
    let blob = await encodeImageCanvas(canvas, format);
    if (format === "png") blob = await addPngResolution(blob, dpi);
    else if (format === "jpeg") blob = await addJpegResolution(blob, dpi);
    const framing = fit === "cover" ? "Fill and crop" : "Show whole photo";
    const density = format === "webp" ? `WebP export has no embedded DPI. ${dpi} DPI was used to calculate the pixels.` : `${dpi} DPI embedded.`;
    const notice = `Requested print size ${widthValue} × ${heightValue} ${units} · ${framing}. ${density}`;
    input.signal?.throwIfAborted();
    return output(blob, addSuffix(file.name, `print-${width}x${height}`, outputExtension(format)), width, height, notice);
  } finally {
    bitmap.close();
    if (canvas) canvas.width = canvas.height = 0;
  }
}

export async function processCircleCrop(file: File, input: UtilityInput): Promise<UtilityOutput> {
  const sourceFormat = await requireSourceImageFormat(file);
  const format = sourceFormat === "jpeg" ? "png" : sourceFormat;
  const bitmap = await decodeImage(file, undefined, input.signal);
  let canvas: HTMLCanvasElement | null = null;
  try {
    const values = getCircleCropValues(input.settings, bitmap.width, bitmap.height);
    const size = getCircleCropOutputSize(values, bitmap.width, bitmap.height);
    const prepared = makeCanvas(size, size);
    canvas = prepared.canvas;
    drawCircleCrop(prepared.context, bitmap, values, bitmap.width, bitmap.height, size);
    const blob = await encodeImageCanvas(canvas, format);
    input.signal?.throwIfAborted();
    return output(blob, addSuffix(file.name, "circle", outputExtension(format)), size, size,
      sourceFormat === "jpeg" ? "JPEG has no transparency, so this circle crop downloads as PNG with transparent corners." : undefined);
  } finally {
    bitmap.close();
    if (canvas) canvas.width = canvas.height = 0;
  }
}

export async function processCollage(files: File[], input: UtilityInput): Promise<UtilityOutput> {
  if (files.length < 2 || files.length > 9) throw new Error("Choose between 2 and 9 photos for a collage.");
  const { format } = await compositionOutputFormat(files, input.settings);
  input.signal?.throwIfAborted();
  const template = stringSetting(input.settings, "template", "grid");
  const columns = template === "row" ? files.length : template === "column" ? 1 : template === "three-across" ? 3 : files.length <= 4 ? 2 : 3;
  const cell = 400;
  const gutter = 12;
  const rows = Math.ceil(files.length / columns);
  const prepared = makeCanvas(columns * cell + (columns + 1) * gutter, rows * cell + (rows + 1) * gutter);
  const { canvas, context } = prepared;
  try {
    const backgroundMode = stringSetting(input.settings, "backgroundMode", "transparent");
    if (format === "jpeg" || backgroundMode === "solid") {
      context.fillStyle = stringSetting(input.settings, "background", "#ffffff");
      context.fillRect(0, 0, canvas.width, canvas.height);
    }
    for (let index = 0; index < files.length; index += 1) {
      input.signal?.throwIfAborted();
      const bitmap = await decodeImage(files[index], undefined, input.signal);
      try {
        const col = index % columns;
        const row = Math.floor(index / columns);
        const x = gutter + col * (cell + gutter);
        const y = gutter + row * (cell + gutter);
        if (stringSetting(input.settings, "fit", "crop") === "fit") {
          drawContained(context, bitmap, bitmap.width, bitmap.height, x, y, cell, cell);
        } else {
          context.save();
          context.beginPath();
          context.rect(x, y, cell, cell);
          context.clip();
          const scale = Math.max(cell / bitmap.width, cell / bitmap.height);
          const w = bitmap.width * scale;
          const h = bitmap.height * scale;
          context.drawImage(bitmap, x + (cell - w) / 2, y + (cell - h) / 2, w, h);
          context.restore();
        }
      } finally {
        bitmap.close();
      }
      input.onProgress?.(index + 1, files.length);
      await yieldToBrowser(input.signal);
    }
    const blob = await encodeImageCanvas(canvas, format);
    const background = stringSetting(input.settings, "background", "#ffffff");
    const notice = format === "jpeg"
      ? `The collage is JPG. Its spacing and transparent photo areas use the selected solid background (${background}).`
      : backgroundMode === "transparent"
        ? `The collage is ${format.toUpperCase()}; transparent canvas areas remain transparent.`
        : `The collage is ${format.toUpperCase()} with the selected solid background (${background}).`;
    return output(blob, `photo-collage.${outputExtension(format)}`, canvas.width, canvas.height, notice);
  } finally {
    canvas.width = canvas.height = 0;
  }
}

async function compositionOutputFormat(files: File[], settings: UtilityInput["settings"]): Promise<{ format: UtilityImageFormat; sourceFormats: UtilityImageFormat[] }> {
  const sourceFormats = await Promise.all(files.map(requireSourceImageFormat));
  const requested = stringSetting(settings, "outputFormat", "auto");
  if (requested === "jpeg" || requested === "png" || requested === "webp") return { format: requested, sourceFormats };
  if (requested !== "auto") throw new Error("Choose JPG, PNG, WebP, or keep a matching input format.");
  if (sourceFormats.every(format => format === sourceFormats[0])) return { format: sourceFormats[0], sourceFormats };
  throw new Error("These inputs use different formats. Choose a JPG, PNG, or WebP output format in Settings.");
}

export class SignatureSizeError extends Error {
  constructor(readonly limitKb: number, readonly actualBytes?: number) {
    super(actualBytes === undefined
      ? "Enter a whole number from 1 to 10,000 KB."
      : `Your signature is too large. The file is ${actualBytes.toLocaleString("en-US")} bytes. The limit is ${limitKb} KB. Crop extra space around the signature if the form allows smaller dimensions. Only raise the limit if the form permits it.`);
  }
}

export async function processSignature(file: File, input: UtilityInput): Promise<UtilityOutput> {
  const source = await decodeImage(file, undefined, input.signal);
  const sourceWidth = source.width;
  const sourceHeight = source.height;
  let width: number;
  let height: number;
  try {
    const widthSetting = numberSetting(input.settings, "width", sourceWidth);
    const heightSetting = numberSetting(input.settings, "height", sourceHeight);
    if (!Number.isInteger(widthSetting) || widthSetting < 1 || widthSetting > 4000 || !Number.isInteger(heightSetting) || heightSetting < 1 || heightSetting > 4000) {
      throw new Error("Choose whole-number output dimensions from 1 to 4,000 pixels.");
    }
    width = widthSetting;
    height = heightSetting;
  } finally {
    source.close();
  }
  if (width * height > 24_000_000) throw new Error("The selected output dimensions exceed 24 megapixels.");
  const minimumKb = numberSetting(input.settings, "minKb", 0);
  const maximumKb = numberSetting(input.settings, "maxKb", 20);
  if (!Number.isInteger(maximumKb) || maximumKb < 1 || maximumKb > 10_000) throw new SignatureSizeError(maximumKb);
  if (minimumKb < 0 || minimumKb > maximumKb) throw new Error("Choose a minimum no larger than the maximum.");
  const maximumBytes = maximumKb * 1000;
  const { blob, format, minMet } = await encodeSourceWithinLimit(file, width, height, maximumBytes, Math.round(minimumKb * 1000), input.signal);
  if (blob.size > maximumBytes) throw new SignatureSizeError(maximumKb, blob.size);
  const notice = minMet
    ? `${format.toUpperCase()} output is ${blob.size.toLocaleString("en-US")} bytes and ${width} × ${height} pixels.`
    : `The output is ${blob.size.toLocaleString("en-US")} bytes, below the selected ${minimumKb} KB minimum. Check the receiving service's rules.`;
  return output(
    blob,
    addSuffix(file.name, "signature", outputExtension(format)),
    width,
    height,
    notice,
  );
}

export async function processPixelSizeResize(file: File, input: UtilityInput): Promise<UtilityOutput> {
  const widthSetting = numberSetting(input.settings, "width", 600);
  const heightSetting = numberSetting(input.settings, "height", 600);
  if (!Number.isInteger(widthSetting) || widthSetting < 1 || widthSetting > 4000 || !Number.isInteger(heightSetting) || heightSetting < 1 || heightSetting > 4000) {
    throw new Error("Choose whole-number dimensions from 1 to 4,000 pixels.");
  }
  const width = widthSetting;
  const height = heightSetting;
  if (width * height > 24_000_000) throw new Error("The selected dimensions exceed 24 megapixels. Choose a smaller size.");
  const maxBytes = numberSetting(input.settings, "maxBytes", 0);
  if (!Number.isInteger(maxBytes) || maxBytes < 0 || maxBytes > 10_240_000) {
    throw new Error("Enter a whole-number byte limit from 1 to 10,240,000 bytes, or clear the field to use KB.");
  }
  const minKb = numberSetting(input.settings, "minKb", 1);
  const maxKb = numberSetting(input.settings, "maxKb", 500);
  if (maxBytes === 0) {
    if (minKb < 1 || minKb > 10_000 || maxKb < 1 || maxKb > 10_000) throw new Error("Choose minimum and maximum file sizes from 1 to 10,000 KB.");
    if (minKb > maxKb) throw new Error("The minimum file size cannot be larger than the maximum.");
  }
  const requestedFormat = input.settings.outputFormat === "jpeg" ? "jpeg" : undefined;
  const { blob, format, metMaximum, minMet } = await encodeSourceWithinLimit(
    file, width, height, maxBytes || maxKb * 1024, maxBytes ? 0 : minKb * 1024, input.signal, requestedFormat,
  );
  if (maxBytes) {
    const result = metMaximum ? `Within the ${maxBytes.toLocaleString()}-byte limit.` : `Could not meet the ${maxBytes.toLocaleString()}-byte limit at these dimensions.`;
    return output(blob, addSuffix(file.name, "resized", outputExtension(format)), width, height,
      `${result} Output: ${width} × ${height} px ${format === "jpeg" ? "JPG" : format.toUpperCase()} · ${blob.size.toLocaleString()} bytes.`);
  }
  const notices: string[] = [];
  if (!metMaximum) notices.push(`The ${maxKb} KB maximum could not be reached at the required ${width} × ${height} pixels in ${format.toUpperCase()}. The output is ${Math.ceil(blob.size / 1024)} KB.`);
  if (!minMet) notices.push(`The output is below your ${minKb} KB minimum (${Math.ceil(blob.size / 1024)} KB). Output: ${width} × ${height} px ${format.toUpperCase()}; bytes are not added to force a larger file.`);
  return output(
    blob,
    addSuffix(file.name, "resized", outputExtension(format)),
    width,
    height,
    notices.join(" ") || `Within your selected ${minKb}–${maxKb} KB range (${Math.ceil(blob.size / 1024)} KB). Output: ${width} × ${height} px ${format.toUpperCase()}.`,
  );
}

export async function processCombineImages(files: File[], input: UtilityInput): Promise<UtilityOutput> {
  if (files.length !== 2) throw new Error("Choose two images to combine.");
  const { format, sourceFormats } = await compositionOutputFormat(files, input.settings);
  input.signal?.throwIfAborted();
  const first = await decodeImage(files[0], undefined, input.signal);
  let second: ImageBitmap | null = null;
  try {
    second = await decodeImage(files[1], undefined, input.signal);
    const layout = stringSetting(input.settings, "layout", "side-by-side");
    const stacked = layout === "stacked";
    const join = input.settings.joinEdges === true;
    const shared = stacked ? Math.min(first.width, second.width) : Math.min(first.height, second.height);
    const length = (image: ImageBitmap) => Math.max(1, Math.round(shared * (stacked
      ? image.height / image.width
      : image.width / image.height)));
    const split = length(first);
    const total = split + length(second);
    const width = join ? (stacked ? shared : total) : 600;
    const height = join ? (stacked ? total : shared) : (stacked ? 600 : 230);
    const prepared = makeCanvas(width, height);
    const { canvas, context } = prepared;
    try {
      if (format === "jpeg" || stringSetting(input.settings, "backgroundMode", "transparent") === "solid") {
        context.fillStyle = stringSetting(input.settings, "background", "#ffffff");
        context.fillRect(0, 0, width, height);
      }
      if (join) {
        context.drawImage(first, 0, 0, stacked ? width : split, stacked ? split : height);
        context.drawImage(second, stacked ? 0 : split, stacked ? split : 0,
          stacked ? width : width - split, stacked ? height - split : height);
      } else if (stacked) {
        drawContained(context, first, first.width, first.height, 20, 20, width - 40, 360);
        drawContained(context, second, second.width, second.height, 20, 400, width - 40, 180);
      } else {
        drawContained(context, first, first.width, first.height, 20, 20, 240, height - 40);
        drawContained(context, second, second.width, second.height, 280, 20, width - 300, height - 40);
      }
      const blob = await encodeImageCanvas(canvas, format);
      const notice = format === "jpeg" && sourceFormats.some(source => source === "png" || source === "webp")
        ? "JPG has no transparency, so any transparent areas are filled with the selected background color."
        : undefined;
      return output(blob, `combined-images.${outputExtension(format)}`, width, height, notice);
    } finally {
      canvas.width = canvas.height = 0;
    }
  } finally {
    first.close();
    second?.close();
  }
}

export async function processFavicon(file: File, input: UtilityInput): Promise<UtilityOutput[]> {
  const bitmap = await decodeImage(file, undefined, input.signal);
  try {
    const sizes = [16, 32, 48, 180, 192, 512];
    const pngOutputs: UtilityOutput[] = [];
    const icoEntries: Array<{ size: number; bytes: Uint8Array }> = [];
    const padding = Math.max(0, Math.min(35, numberSetting(input.settings, "padding", 12)));
    for (const size of sizes) {
      input.signal?.throwIfAborted();
      const { canvas, context } = makeCanvas(size, size);
      try {
        context.clearRect(0, 0, size, size);
        const inset = size * padding / 100;
        drawContained(context, bitmap, bitmap.width, bitmap.height, inset, inset, size - inset * 2, size - inset * 2);
        const blob = await canvasBlob(canvas, "image/png");
        const bytes = new Uint8Array(await blob.arrayBuffer());
        pngOutputs.push(output(blob, size === 180 ? "apple-touch-icon.png" : `favicon-${size}x${size}.png`, size, size));
        if (size <= 48) icoEntries.push({ size, bytes });
      } finally {
        canvas.width = canvas.height = 0;
      }
      input.onProgress?.(pngOutputs.length, sizes.length);
      await yieldToBrowser(input.signal);
    }
    const icoHeaderBytes = 6 + icoEntries.length * 16;
    const totalBytes = icoHeaderBytes + icoEntries.reduce((total, item) => total + item.bytes.length, 0);
    const ico = new Uint8Array(totalBytes);
    const view = new DataView(ico.buffer);
    view.setUint16(0, 0, true);
    view.setUint16(2, 1, true);
    view.setUint16(4, icoEntries.length, true);
    let offset = icoHeaderBytes;
    icoEntries.forEach((item, index) => {
      const entry = 6 + index * 16;
      ico[entry] = item.size === 256 ? 0 : item.size;
      ico[entry + 1] = item.size === 256 ? 0 : item.size;
      ico[entry + 2] = 0;
      ico[entry + 3] = 0;
      view.setUint16(entry + 4, 1, true);
      view.setUint16(entry + 6, 32, true);
      view.setUint32(entry + 8, item.bytes.length, true);
      view.setUint32(entry + 12, offset, true);
      ico.set(item.bytes, offset);
      offset += item.bytes.length;
    });
    pngOutputs.push(output(new Blob([ico], { type: "image/x-icon" }), "favicon.ico"));
    const manifest = new Blob([JSON.stringify({ name: "", short_name: "", icons: [192, 512].map((size) => ({ src: `/favicon-${size}x${size}.png`, sizes: `${size}x${size}`, type: "image/png" })) }, null, 2)], { type: "application/manifest+json" });
    pngOutputs.push(output(manifest, "site.webmanifest"));
    const snippet = new Blob(["<link rel=\"icon\" href=\"/favicon.ico\" sizes=\"any\">\n<link rel=\"icon\" type=\"image/png\" sizes=\"32x32\" href=\"/favicon-32x32.png\">\n<link rel=\"apple-touch-icon\" href=\"/apple-touch-icon.png\">\n<link rel=\"manifest\" href=\"/site.webmanifest\">\n"], { type: "text/html" });
    pngOutputs.push(output(snippet, "favicon-snippet.html"));
    const archive = await zipOutputs(pngOutputs, "favicon-kit.zip");
    return [output(archive.blob, "favicon-kit.zip"), ...pngOutputs];
  } finally {
    bitmap.close();
  }
}

function wrapLines(context: CanvasRenderingContext2D, text: string, maxWidth: number) {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const pieces: string[] = [];
    let piece = "";
    for (const character of word) {
      if (piece && context.measureText(piece + character).width > maxWidth) {
        pieces.push(piece);
        piece = character;
      } else piece += character;
    }
    if (piece) pieces.push(piece);
    for (const part of pieces) {
      const candidate = line ? `${line} ${part}` : part;
      if (line && context.measureText(candidate).width > maxWidth) {
        lines.push(line);
        line = part;
      } else line = candidate;
    }
  }
  if (line) lines.push(line);
  return lines;
}

export async function processOgImage(file: File | undefined, input: UtilityInput): Promise<UtilityOutput> {
  input.signal?.throwIfAborted();
  const width = 1200;
  const height = 630;
  const prepared = makeCanvas(width, height);
  const { canvas, context } = prepared;
  try {
    context.fillStyle = stringSetting(input.settings, "background", "#253746");
    context.fillRect(0, 0, width, height);
    if (file) {
      const bitmap = await decodeImage(file, ["jpeg", "png", "webp", "avif"], input.signal);
      try {
        context.globalAlpha = 0.35;
        drawCovered(context, bitmap, bitmap.width, bitmap.height, 0, 0, width, height);
        context.globalAlpha = 1;
      } finally {
        bitmap.close();
      }
    }
  context.fillStyle = "rgba(10, 18, 26, 0.42)";
  context.fillRect(0, 0, width, height);
  const title = stringSetting(input.settings, "title", "A clear title for your page").trim().slice(0, 120);
  const subtitle = stringSetting(input.settings, "subtitle", "").trim().slice(0, 180);
  const inset = 88;
  const safeWidth = width - inset * 2;
  const safeHeight = height - inset * 2;
  let titleSize = 62;
  let subtitleSize = 30;
  let titleLines: string[] = [];
  let subtitleLines: string[] = [];
  let titleLineHeight = 0;
  let subtitleLineHeight = 0;
  let gap = 0;
  let totalHeight = 0;
  const calculateLayout = () => {
    context.font = `700 ${titleSize}px system-ui, sans-serif`;
    titleLines = wrapLines(context, title, safeWidth);
    titleLineHeight = Math.ceil(titleSize * 1.18);
    context.font = `400 ${subtitleSize}px system-ui, sans-serif`;
    subtitleLines = wrapLines(context, subtitle, safeWidth);
    subtitleLineHeight = Math.ceil(subtitleSize * 1.35);
    gap = titleLines.length && subtitleLines.length ? Math.ceil(titleSize * 0.38) : 0;
    totalHeight = titleLines.length * titleLineHeight + gap + subtitleLines.length * subtitleLineHeight;
  };
  calculateLayout();
  while (totalHeight > safeHeight && (titleSize > 28 || subtitleSize > 18)) {
    if (titleLines.length * titleLineHeight >= subtitleLines.length * subtitleLineHeight && titleSize > 28) titleSize -= 2;
    else if (subtitleSize > 18) subtitleSize -= 1;
    else titleSize -= 2;
    calculateLayout();
  }
  if (totalHeight > safeHeight) throw new Error("This text cannot fit inside the Open Graph image safe margins. Shorten the title or supporting line.");
  context.fillStyle = "#ffffff";
  context.textAlign = "left";
  context.textBaseline = "top";
  let y = (height - totalHeight) / 2;
  context.font = `700 ${titleSize}px system-ui, sans-serif`;
  for (const line of titleLines) {
    context.fillText(line, inset, y, safeWidth);
    y += titleLineHeight;
  }
  if (subtitleLines.length) {
    y += gap;
    context.fillStyle = "rgba(255,255,255,.84)";
    context.font = `400 ${subtitleSize}px system-ui, sans-serif`;
    for (const line of subtitleLines) {
      context.fillText(line, inset, y, safeWidth);
      y += subtitleLineHeight;
    }
  }
    const blob = await canvasBlob(canvas, "image/png");
    input.signal?.throwIfAborted();
    const notice = titleSize < 62 || subtitleSize < 30 ? "Text was fitted to keep all entered copy inside the safe margins." : undefined;
    return output(blob, "social-preview-1200x630.png", width, height, notice);
  } finally {
    canvas.width = canvas.height = 0;
  }
}

export async function processBase64(file: File, input: UtilityInput): Promise<UtilityOutput> {
  input.signal?.throwIfAborted();
  if (file.size > 10 * 1024 * 1024) throw new Error("Choose an image smaller than 10 MB to keep the data URI manageable.");
  const format = await detectImageFormat(file);
  const mimeType = format === "avif" ? "image/avif" : format === "gif" ? "image/gif" : outputMime(format);
  const bytes = await file.arrayBuffer();
  input.signal?.throwIfAborted();
  const data = `data:${mimeType};base64,${arrayBufferToBase64(bytes)}`;
  const blob = new Blob([data], { type: "text/plain;charset=utf-8" });
    return output(blob, `${cleanBaseName(file.name)}-data-uri.txt`, undefined, undefined, undefined, data);
}

export async function processSignatureResizer(file: File, input: UtilityInput) {
  const target = numberSetting(input.settings, "targetKb", 20);
  return processSignature(file, { ...input, settings: { ...input.settings, maxKb: target } });
}

export function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(bytes < 10 * 1024 ? 1 : 0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
