import { applyPalette, GIFEncoder, quantize } from "gifenc";
import type { ParsedGif } from "gifuct-js";
import { cleanBaseName, decodeImage, detectImageFormat, drawContained, makeCanvas, output, yieldToBrowser } from "./canvas";
import type { UtilityInput, UtilityOutput } from "./types";

const MAX_GIF_BYTES = 8 * 1024 * 1024;
const MAX_GIF_CANVAS_PIXELS = 4_000_000;
const MAX_GIF_TOTAL_PATCH_PIXELS = 12_000_000;
const MAX_GIF_TOTAL_COMPOSITED_PIXELS = 12_000_000;
const MAX_GIF_OUTPUT_BYTES = 40 * 1024 * 1024;

function intSetting(input: UtilityInput, key: string, fallback: number, min: number, max: number) {
  const value = Number(input.settings[key] ?? fallback);
  if (!Number.isFinite(value)) throw new Error(`Choose a valid ${key.replace(/[A-Z]/g, (letter) => ` ${letter.toLowerCase()}`)} value.`);
  return Math.max(min, Math.min(max, Math.round(value)));
}

function repeatSetting(value: unknown) {
  if (value === "once" || value === -1) return -1;
  if (value === "infinite" || value === 0 || value === undefined) return 0;
  const totalPlays = Number(value);
  if (Number.isInteger(totalPlays) && totalPlays >= 2 && totalPlays <= 11) return totalPlays - 1;
  throw new Error("Choose once, 3 times, or continuous playback.");
}

function hasTransparency(data: Uint8ClampedArray) {
  for (let offset = 3; offset < data.length; offset += 4) if (data[offset] < 128) return true;
  return false;
}

function writeFrame(
  encoder: ReturnType<typeof GIFEncoder>,
  data: Uint8ClampedArray,
  width: number,
  height: number,
  colors: number,
  delay: number,
  repeat: number,
  first: boolean,
) {
  const transparent = hasTransparency(data);
  const palette = quantize(data, colors, {
    format: transparent ? "rgba4444" : "rgb565",
    clearAlpha: false,
    oneBitAlpha: transparent ? 128 : false,
  });
  let transparentIndex = -1;
  if (transparent) {
    transparentIndex = palette.findIndex((color) => color.length > 3 && color[3] < 128);
    if (transparentIndex < 0) {
      if (palette.length >= 256) palette[palette.length - 1] = [0, 0, 0, 0];
      else palette.push([0, 0, 0, 0]);
      transparentIndex = palette.length - 1;
    }
    if (transparentIndex !== 0) {
      [palette[0], palette[transparentIndex]] = [palette[transparentIndex], palette[0]];
      transparentIndex = 0;
    }
  }
  const indexed = applyPalette(data, palette, transparent ? "rgba4444" : "rgb565");
  encoder.writeFrame(indexed, width, height, {
    palette,
    delay,
    ...(first ? { repeat } : {}),
    transparent,
    transparentIndex: transparent ? transparentIndex : 0,
    // Every output frame represents the complete visible canvas. Reset it before
    // the next full frame so transparent pixels never reveal stale prior pixels.
    dispose: transparent ? 2 : 1,
  });
}

function finishEncoder(encoder: ReturnType<typeof GIFEncoder>) {
  encoder.finish();
  const bytes = encoder.bytes();
  if (bytes.byteLength > MAX_GIF_OUTPUT_BYTES) throw new Error("The GIF result exceeds the 40 MB output safety limit. Reduce the frame size, frame rate, or color count.");
  const buffer = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(buffer).set(bytes);
  return new Blob([buffer], { type: "image/gif" });
}

export async function processGifMaker(files: File[], input: UtilityInput): Promise<UtilityOutput> {
  if (files.length < 2 || files.length > 60) throw new Error("Choose 2 to 60 still images for an animation.");
  const width = intSetting(input, "width", 320, 96, 480);
  const height = intSetting(input, "height", 320, 96, 480);
  const delay = intSetting(input, "delay", 250, 10, 10_000);
  const colors = intSetting(input, "colors", 128, 16, 256);
  if (width * height * files.length > MAX_GIF_TOTAL_COMPOSITED_PIXELS) throw new Error("These dimensions and frames exceed the 12 megapixel animation work limit. Reduce the frame size or use fewer images.");
  const repeat = repeatSetting(input.settings.loop);
  const prepared = makeCanvas(width, height);
  const { canvas, context } = prepared;
  const encoder = GIFEncoder();
  try {
    for (let index = 0; index < files.length; index += 1) {
      input.signal?.throwIfAborted();
      const bitmap = await decodeImage(files[index], undefined, input.signal);
      try {
        context.clearRect(0, 0, width, height);
        drawContained(context, bitmap, bitmap.width, bitmap.height, 0, 0, width, height);
        const data = context.getImageData(0, 0, width, height).data;
        writeFrame(encoder, data, width, height, colors, delay, repeat, index === 0);
      } finally {
        bitmap.close();
      }
      input.onProgress?.(index + 1, files.length);
      await yieldToBrowser(input.signal);
    }
    const blob = finishEncoder(encoder);
    const loopNotice = repeat === -1 ? " Plays once." : repeat === 0 ? " Loops continuously." : ` Plays ${repeat + 1} times.`;
    return output(blob, "animated-image.gif", width, height, `${files.length} frames at ${delay} ms per frame.${loopNotice}`);
  } finally {
    canvas.width = canvas.height = 0;
  }
}

function abortError() {
  return new DOMException("Processing was canceled.", "AbortError");
}

function waitForMediaEvent(media: HTMLMediaElement, successEvent: string, failEvent: string, signal?: AbortSignal, timeoutMs = 12_000) {
  return new Promise<void>((resolve, reject) => {
    const cleanup = () => {
      clearTimeout(timeout);
      media.removeEventListener(successEvent, onSuccess);
      media.removeEventListener(failEvent, onFailure);
      signal?.removeEventListener("abort", onAbort);
    };
    const onSuccess = () => { cleanup(); resolve(); };
    const onFailure = () => { cleanup(); reject(new Error("The browser could not decode this video. Try another supported local video format.")); };
    const onAbort = () => { cleanup(); reject(abortError()); };
    const timeout = setTimeout(() => { cleanup(); reject(new Error("The browser took too long to decode or seek this video. Try a shorter clip or another format.")); }, timeoutMs);
    media.addEventListener(successEvent, onSuccess, { once: true });
    media.addEventListener(failEvent, onFailure, { once: true });
    signal?.addEventListener("abort", onAbort, { once: true });
    if (signal?.aborted) onAbort();
  });
}

async function detectVideoContainer(file: File) {
  if (file.size <= 0 || file.size > 100 * 1024 * 1024) throw new Error("Choose a non-empty video smaller than 100 MB.");
  const bytes = new Uint8Array(await file.slice(0, 16).arrayBuffer());
  const mp4 = String.fromCharCode(...bytes.subarray(4, 8)) === "ftyp";
  const webm = bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3;
  if (!mp4 && !webm) throw new Error("The file contents are not a supported MP4 or WebM video. Check the selected file and try again.");
}

export async function processVideoToGif(file: File, input: UtilityInput): Promise<UtilityOutput> {
  await detectVideoContainer(file);
  const sourceUrl = URL.createObjectURL(file);
  const video = document.createElement("video");
  video.preload = "metadata";
  video.muted = true;
  video.playsInline = true;
  const encoder = GIFEncoder();
  let canvas: HTMLCanvasElement | null = null;
  try {
    video.src = sourceUrl;
    if (video.readyState < HTMLMediaElement.HAVE_METADATA) await waitForMediaEvent(video, "loadedmetadata", "error", input.signal);
    if (video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) await waitForMediaEvent(video, "loadeddata", "error", input.signal);
    if (!Number.isFinite(video.duration) || video.duration <= 0) throw new Error("This video has no readable duration.");
    if (!video.videoWidth || !video.videoHeight) throw new Error("This video does not expose usable frame dimensions in this browser.");
    const start = Number(input.settings.start ?? 0);
    const endSetting = Number(input.settings.end ?? Math.min(video.duration, start + 5));
    if (!Number.isFinite(start) || !Number.isFinite(endSetting) || start < 0 || endSetting <= start || endSetting > video.duration) throw new Error("Choose a valid video range within the clip duration.");
    const duration = endSetting - start;
    if (duration > 10) throw new Error("Choose a video range of 10 seconds or less.");
    const fps = intSetting(input, "fps", 8, 2, 12);
    const frameCount = Math.max(2, Math.ceil(duration * fps));
    const width = intSetting(input, "width", 320, 96, 480);
    const height = Math.max(1, Math.round(width * video.videoHeight / video.videoWidth));
    if (height > 480) throw new Error("This video is too tall at the selected width. Choose a lower width.");
    if (frameCount > 60 || width * height * frameCount > MAX_GIF_TOTAL_COMPOSITED_PIXELS) throw new Error("This selection exceeds the 12 megapixel animation work limit. Shorten the clip or lower its frame width or frame rate.");
    const colors = intSetting(input, "colors", 128, 16, 256);
    const prepared = makeCanvas(width, height);
    canvas = prepared.canvas;
    const { context } = prepared;
    for (let index = 0; index < frameCount; index += 1) {
      input.signal?.throwIfAborted();
      const targetTime = Math.min(endSetting, start + index / fps);
      if (Math.abs(video.currentTime - targetTime) > 0.001) {
        const seeked = waitForMediaEvent(video, "seeked", "error", input.signal);
        video.currentTime = targetTime;
        await seeked;
      }
      context.clearRect(0, 0, width, height);
      context.drawImage(video, 0, 0, width, height);
      writeFrame(encoder, context.getImageData(0, 0, width, height).data, width, height, colors, Math.round(1000 / fps), 0, index === 0);
      input.onProgress?.(index + 1, frameCount);
      await yieldToBrowser(input.signal);
    }
    const blob = finishEncoder(encoder);
    return output(blob, `${cleanBaseName(file.name)}.gif`, width, height, `Converted ${duration.toFixed(1)} seconds at ${fps} frames per second. Loops continuously.`);
  } finally {
    video.pause();
    video.removeAttribute("src");
    video.load();
    URL.revokeObjectURL(sourceUrl);
    if (canvas) canvas.width = canvas.height = 0;
  }
}

type ParsedGifImageFrame = Extract<ParsedGif["frames"][number], { image: unknown }>;

function isImageFrame(frame: ParsedGif["frames"][number]): frame is ParsedGifImageFrame {
  return "image" in frame;
}

function readGifRepeat(parsed: ParsedGif) {
  const extension = parsed.frames.find((frame) => "application" in frame && frame.application.id === "NETSCAPE2.0");
  if (!extension || !("application" in extension)) return -1;
  const blocks = extension.application.blocks;
  if (blocks.length < 3 || blocks[0] !== 1) return -1;
  return blocks[1] + blocks[2] * 256;
}

function logicalBackgroundColor(parsed: ParsedGif) {
  // A local frame palette describes only that frame and cannot define the
  // logical screen's background color.
  if (!parsed.lsd.gct.exists || !parsed.gct?.length) return null;
  const color = parsed.gct[parsed.lsd.backgroundColorIndex];
  return color ? `rgb(${color[0]} ${color[1]} ${color[2]})` : null;
}

function frameBackground(parsed: ParsedGif, frame: ParsedGif["frames"][number]) {
  if (!parsed.lsd.gct.exists || !parsed.gct?.length) {
    // The logical-screen background index has no palette when the global
    // table is absent. Keep local tables frame-scoped; for disposal-to-
    // background, match the decoders' opaque black fallback instead of
    // misusing a frame's local palette as the screen palette.
    return isImageFrame(frame) && frame.gce?.extras.disposal === 2 ? "rgb(0 0 0)" : null;
  }
  if (!isImageFrame(frame)) return logicalBackgroundColor(parsed);
  const gce = frame.gce;
  const backgroundIsTransparent = Boolean(gce?.extras.transparentColorGiven && gce.transparentColorIndex === parsed.lsd.backgroundColorIndex);
  return backgroundIsTransparent ? null : logicalBackgroundColor(parsed);
}

export async function processGifCompression(file: File, input: UtilityInput): Promise<UtilityOutput> {
  input.signal?.throwIfAborted();
  if (await detectImageFormat(file) !== "gif") throw new Error("The file contents are not a GIF animation. Check the selected file and try again.");
  if (file.size > MAX_GIF_BYTES) throw new Error("Choose a GIF smaller than 8 MB so its decoded frames fit the browser memory limit.");
  const { parseGIF: parse, decompressFrame } = await import("gifuct-js");
  input.signal?.throwIfAborted();
  const sourceBytes = await file.arrayBuffer();
  input.signal?.throwIfAborted();
  const parsed = parse(sourceBytes);
  input.signal?.throwIfAborted();
  const rawFrames = parsed.frames.filter(isImageFrame);
  if (!rawFrames.length || rawFrames.length > 120) throw new Error("Choose a GIF with 1 to 120 frames.");
  const originalWidth = parsed.lsd.width;
  const originalHeight = parsed.lsd.height;
  if (!Number.isInteger(originalWidth) || !Number.isInteger(originalHeight) || originalWidth < 1 || originalHeight < 1 || originalWidth * originalHeight > MAX_GIF_CANVAS_PIXELS) {
    throw new Error("This GIF canvas exceeds the 4 megapixel safety limit.");
  }
  let aggregatePatchPixels = 0;
  for (const rawFrame of rawFrames) {
    const { left, top, width, height } = rawFrame.image.descriptor;
    if (!parsed.lsd.gct.exists && !rawFrame.image.descriptor.lct.exists) {
      throw new Error("This GIF has no global or frame palette and cannot be decoded safely.");
    }
    if (![left, top, width, height].every(Number.isInteger) || left < 0 || top < 0 || width < 1 || height < 1 || left + width > originalWidth || top + height > originalHeight) {
      throw new Error("This GIF contains a frame outside its declared canvas and cannot be processed safely.");
    }
    aggregatePatchPixels += width * height;
    if (aggregatePatchPixels > MAX_GIF_TOTAL_PATCH_PIXELS) throw new Error("This GIF exceeds the 12 megapixel decoded-frame budget. Choose a shorter or smaller animation.");
  }
  const scale = Number(input.settings.scale ?? 1);
  if (!Number.isFinite(scale) || scale < 0.25 || scale > 1) throw new Error("Choose a valid GIF output scale from 25% to 100%.");
  const width = Math.max(1, Math.round(originalWidth * scale));
  const height = Math.max(1, Math.round(originalHeight * scale));
  if (width * height * rawFrames.length > MAX_GIF_TOTAL_COMPOSITED_PIXELS) throw new Error("These GIF dimensions and frames exceed the 12 megapixel animation work limit. Reduce the scale or choose a shorter animation.");
  const colors = intSetting(input, "colors", 256, 16, 256);
  const initialBackground = frameBackground(parsed, rawFrames[0]);
  const sourceHasTransparency = rawFrames.some((frame) => Boolean(frame.gce?.extras.transparentColorGiven));
  const repeat = readGifRepeat(parsed);
  let main: ReturnType<typeof makeCanvas> | null = null;
  let scaled: ReturnType<typeof makeCanvas> | null = null;
  let patchCanvas: HTMLCanvasElement | null = null;
  let restore: ImageData | null = null;
  let priorFrame: { disposalType: number; dims: { left: number; top: number; width: number; height: number } } | null = null;
  let priorBackground: string | null = null;
  const encoder = GIFEncoder();
  try {
    main = makeCanvas(originalWidth, originalHeight);
    scaled = makeCanvas(width, height);
    if (initialBackground) {
      main.context.fillStyle = initialBackground;
      main.context.fillRect(0, 0, originalWidth, originalHeight);
    }
    // Let the event loop paint the Cancel control before frame decompression starts.
    await yieldToBrowser(input.signal);
    for (let index = 0; index < rawFrames.length; index += 1) {
      input.signal?.throwIfAborted();
      if (priorFrame?.disposalType === 2) {
        if (priorBackground) {
          main.context.fillStyle = priorBackground;
          main.context.fillRect(priorFrame.dims.left, priorFrame.dims.top, priorFrame.dims.width, priorFrame.dims.height);
        } else {
          main.context.clearRect(priorFrame.dims.left, priorFrame.dims.top, priorFrame.dims.width, priorFrame.dims.height);
        }
      } else if (priorFrame?.disposalType === 3 && restore) {
        main.context.putImageData(restore, 0, 0);
      }
      restore = null;
      const rawFrame = rawFrames[index];
      // gifuct-js selects a frame's local palette before consulting this
      // logical-screen palette argument. Keep it empty when the GIF has no GCT.
      const frame = decompressFrame(rawFrame, parsed.gct ?? [], true);
      if (!frame?.patch || frame.patch.length !== frame.dims.width * frame.dims.height * 4) throw new Error(`GIF frame ${index + 1} could not be decoded safely.`);
      if (!(frame.patch.buffer instanceof ArrayBuffer)) throw new Error(`GIF frame ${index + 1} uses an unsupported pixel buffer.`);
      if (frame.disposalType === 3) restore = main.context.getImageData(0, 0, originalWidth, originalHeight);
      patchCanvas = document.createElement("canvas");
      patchCanvas.width = frame.dims.width;
      patchCanvas.height = frame.dims.height;
      const patchContext = patchCanvas.getContext("2d");
      if (!patchContext) throw new Error("The browser could not prepare a GIF frame.");
      const patchPixels = new Uint8ClampedArray(frame.patch.buffer, frame.patch.byteOffset, frame.patch.byteLength);
      patchContext.putImageData(new ImageData(patchPixels, frame.dims.width, frame.dims.height), 0, 0);
      // source-over keeps prior pixels where a partial GIF frame is transparent.
      main.context.drawImage(patchCanvas, frame.dims.left, frame.dims.top);
      patchCanvas.width = patchCanvas.height = 0;
      patchCanvas = null;
      scaled.context.clearRect(0, 0, width, height);
      scaled.context.drawImage(main.canvas, 0, 0, width, height);
      const delay = Number(rawFrame.gce?.delay ?? 0) * 10;
      if (!Number.isFinite(delay) || delay < 0 || delay > 655_350) throw new Error(`GIF frame ${index + 1} has an invalid delay value.`);
      const rgba = scaled.context.getImageData(0, 0, width, height).data;
      writeFrame(encoder, rgba, width, height, colors, delay, repeat, index === 0);
      priorFrame = { disposalType: frame.disposalType, dims: { ...frame.dims } };
      input.onProgress?.(index + 1, rawFrames.length);
      await yieldToBrowser(input.signal);
      priorBackground = frameBackground(parsed, rawFrame);
    }
    const blob = finishEncoder(encoder);
    const change = file.size > 0 ? ((blob.size - file.size) / file.size) * 100 : 0;
    const notice = blob.size < file.size
      ? `Reduced the file by ${Math.round(Math.abs(change))}%. ${sourceHasTransparency ? "Transparent areas were retained. " : ""}Frame timing and loop behavior follow the source GIF.`
      : blob.size === file.size
        ? `The output is the same size as the original. ${sourceHasTransparency ? "Transparent areas were retained. " : ""}Frame timing and loop behavior follow the source GIF.`
        : `The re-encoded GIF is ${Math.round(change)}% larger. The original is available unchanged; this output did not reduce its size. ${sourceHasTransparency ? "Transparent areas were retained. " : ""}Frame timing and loop behavior follow the source GIF.`;
    return output(blob, `${cleanBaseName(file.name)}-compressed.gif`, width, height, notice);
  } finally {
    if (patchCanvas) patchCanvas.width = patchCanvas.height = 0;
    if (main) main.canvas.width = main.canvas.height = 0;
    if (scaled) scaled.canvas.width = scaled.canvas.height = 0;
    restore = null;
    priorFrame = null;
    priorBackground = null;
  }
}
