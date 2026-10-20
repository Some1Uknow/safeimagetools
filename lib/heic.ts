import { MAX_HEIC_BYTES, hasHeicHeader, validateHeicDimensions } from "./heic-validation";

export { categorizeHeicFailure } from "./heic-validation";

export interface HeicPixels {
  width: number;
  height: number;
  imageCount: number;
  pixels: Uint8ClampedArray<ArrayBuffer>;
}

export interface HeicJpegResult {
  blob: Blob;
  width: number;
  height: number;
  imageCount: number;
}

async function assertHeicFile(file: File) {
  if (!file.size || file.size > MAX_HEIC_BYTES) throw new Error("Choose a HEIC photo under 20 MB.");
  const header = new Uint8Array(await file.slice(0, 64).arrayBuffer());
  if (!hasHeicHeader(header)) {
    throw new Error("Choose a HEIC or HEIF photo. Renaming another file won't convert it.");
  }
}

async function canvasToJpeg(canvas: HTMLCanvasElement) {
  return await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob?.size && blob.type === "image/jpeg") resolve(blob);
      else reject(new Error("Your browser could not create the JPG."));
    }, "image/jpeg", 0.9);
  });
}

/**
 * Safari / iOS can decode HEIC with the platform codec. Prefer that over the
 * ~3 MB wasm2js worker, which is the main memory risk on phones.
 */
async function tryNativeHeicBitmap(file: File, signal: AbortSignal): Promise<ImageBitmap | null> {
  if (typeof createImageBitmap !== "function") return null;
  if (signal.aborted) throw new DOMException("Cancelled", "AbortError");
  try {
    const bitmap = await createImageBitmap(file);
    if (signal.aborted) {
      bitmap.close();
      throw new DOMException("Cancelled", "AbortError");
    }
    return bitmap;
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") throw error;
    return null;
  }
}

async function tryNativeHeicToJpg(file: File, signal: AbortSignal): Promise<HeicJpegResult | null> {
  const bitmap = await tryNativeHeicBitmap(file, signal);
  if (!bitmap) return null;
  const canvas = document.createElement("canvas");
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  try {
    validateHeicDimensions(bitmap.width, bitmap.height);
    const context = canvas.getContext("2d");
    if (!context) return null;
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, 0, 0);
    const blob = await canvasToJpeg(canvas);
    return { blob, width: bitmap.width, height: bitmap.height, imageCount: 1 };
  } catch (error) {
    if (error instanceof Error && /too large|no usable dimensions/i.test(error.message)) throw error;
    return null;
  } finally {
    bitmap.close();
    canvas.width = 0;
    canvas.height = 0;
  }
}

async function tryNativeHeicPixels(file: File, signal: AbortSignal): Promise<HeicPixels | null> {
  const bitmap = await tryNativeHeicBitmap(file, signal);
  if (!bitmap) return null;
  const canvas = document.createElement("canvas");
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  try {
    validateHeicDimensions(bitmap.width, bitmap.height);
    const context = canvas.getContext("2d");
    if (!context) return null;
    context.drawImage(bitmap, 0, 0);
    const imageData = context.getImageData(0, 0, bitmap.width, bitmap.height);
    return {
      width: bitmap.width,
      height: bitmap.height,
      imageCount: 1,
      pixels: imageData.data as Uint8ClampedArray<ArrayBuffer>,
    };
  } catch (error) {
    if (error instanceof Error && /too large|no usable dimensions/i.test(error.message)) throw error;
    return null;
  } finally {
    bitmap.close();
    canvas.width = 0;
    canvas.height = 0;
  }
}

function decodeHeicWithWorker(buffer: ArrayBuffer, signal: AbortSignal): Promise<HeicPixels> {
  return new Promise((resolve, reject) => {
    // A separate, disposable worker keeps decoding off the UI thread and releases its heap.
    const worker = new Worker(new URL("./heic.worker.ts", import.meta.url), { type: "module" });
    const finish = (error?: Error, result?: HeicPixels) => {
      clearTimeout(timer);
      signal.removeEventListener("abort", abort);
      worker.terminate();
      if (error) reject(error);
      else if (result) resolve(result);
    };
    const abort = () => finish(new DOMException("Cancelled", "AbortError"));
    const timer = setTimeout(
      () =>
        finish(
          new Error(
            "This photo is taking too long. Try another photo or export it as JPG from your Photos app.",
          ),
        ),
      60_000,
    );
    signal.addEventListener("abort", abort, { once: true });
    worker.onerror = (event) => {
      event.preventDefault();
      finish(new Error("The photo could not be read. Try another HEIC photo."));
    };
    worker.onmessage = (event: MessageEvent<HeicPixels & { error?: string }>) => {
      if (event.data.error) finish(new Error(event.data.error));
      else finish(undefined, event.data);
    };
    worker.postMessage(buffer, [buffer]);
  });
}

export async function decodeHeic(file: File, signal: AbortSignal): Promise<HeicPixels> {
  await assertHeicFile(file);
  const native = await tryNativeHeicPixels(file, signal);
  if (native) return native;
  if (signal.aborted) throw new DOMException("Cancelled", "AbortError");
  const buffer = await file.arrayBuffer();
  return decodeHeicWithWorker(buffer, signal);
}

/** Convert HEIC/HEIF to JPEG, preferring the browser codec when available. */
export async function convertHeicToJpg(file: File, signal: AbortSignal): Promise<HeicJpegResult> {
  await assertHeicFile(file);
  const native = await tryNativeHeicToJpg(file, signal);
  if (native) return native;
  if (signal.aborted) throw new DOMException("Cancelled", "AbortError");
  const decoded = await decodeHeicWithWorker(await file.arrayBuffer(), signal);
  const blob = await encodeHeicJpg(decoded);
  return {
    blob,
    width: decoded.width,
    height: decoded.height,
    imageCount: decoded.imageCount,
  };
}

export async function encodeHeicJpg(decoded: HeicPixels): Promise<Blob> {
  validateHeicDimensions(decoded.width, decoded.height);
  const canvas = document.createElement("canvas");
  canvas.width = decoded.width;
  canvas.height = decoded.height;
  try {
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Your browser could not create the JPG.");
    context.putImageData(new ImageData(decoded.pixels, decoded.width, decoded.height), 0, 0);
    // JPG has no alpha channel. Composite transparent pixels onto white.
    context.globalCompositeOperation = "destination-over";
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, decoded.width, decoded.height);
    return await canvasToJpeg(canvas);
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}
