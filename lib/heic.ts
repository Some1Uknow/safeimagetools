import { MAX_HEIC_BYTES, hasHeicHeader, validateHeicDimensions } from "./heic-validation";

export interface HeicPixels {
  width: number;
  height: number;
  imageCount: number;
  pixels: Uint8ClampedArray<ArrayBuffer>;
}

export async function decodeHeic(file: File, signal: AbortSignal): Promise<HeicPixels> {
  if (!file.size || file.size > MAX_HEIC_BYTES) throw new Error("Choose a HEIC photo under 20 MB.");
  const buffer = await file.arrayBuffer();
  if (!hasHeicHeader(new Uint8Array(buffer))) throw new Error("Choose a HEIC or HEIF photo. Renaming another file won't convert it.");
  if (signal.aborted) throw new DOMException("Cancelled", "AbortError");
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
    const timer = setTimeout(() => finish(new Error("This photo is taking too long. Try another photo or export it as JPG from your Photos app.")), 60_000);
    signal.addEventListener("abort", abort, { once: true });
    worker.onerror = event => { event.preventDefault(); finish(new Error("The photo could not be read. Try another HEIC photo.")); };
    worker.onmessage = (event: MessageEvent<HeicPixels & { error?: string }>) => {
      if (event.data.error) finish(new Error(event.data.error));
      else finish(undefined, event.data);
    };
    worker.postMessage(buffer, [buffer]);
  });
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
    return await new Promise((resolve, reject) => canvas.toBlob(blob => {
      if (blob?.size && blob.type === "image/jpeg") resolve(blob);
      else reject(new Error("Your browser could not create the JPG."));
    }, "image/jpeg", 0.9));
  } finally { canvas.width = 0; canvas.height = 0; }
}
