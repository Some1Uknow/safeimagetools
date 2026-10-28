import { hasHeicHeader } from "../heic-validation.ts";

export interface DecodedBatchImage {
  image: HTMLImageElement;
  width: number;
  height: number;
  release: () => void;
}

export async function decodeBatchImage(file: File, signal?: AbortSignal): Promise<DecodedBatchImage> {
  signal?.throwIfAborted();
  if (typeof Image === "undefined" || typeof URL === "undefined") {
    throw new Error("Image processing requires a browser.");
  }

  // Decode HEIC in a disposable worker, then use a lossless PNG bridge for the
  // existing HTMLImageElement canvas operations. Never recompress through JPG.
  let source: Blob = file;
  if (hasHeicHeader(new Uint8Array(await file.slice(0, 4096).arrayBuffer()))) {
    const { decodeHeic } = await import("../heic");
    const decoded = await decodeHeic(file, signal ?? new AbortController().signal);
    signal?.throwIfAborted();
    const canvas = document.createElement("canvas");
    canvas.width = decoded.width;
    canvas.height = decoded.height;
    try {
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Your browser could not prepare this HEIC photo.");
      context.putImageData(new ImageData(decoded.pixels, decoded.width, decoded.height), 0, 0);
      source = await new Promise<Blob>((resolve, reject) => {
        let settled = false;
        const finish = (error?: Error, blob?: Blob) => {
          if (settled) return;
          settled = true;
          clearTimeout(timeout);
          signal?.removeEventListener("abort", onAbort);
          if (error) reject(error);
          else if (blob) resolve(blob);
          else reject(new Error("Your browser could not prepare this HEIC photo."));
        };
        const onAbort = () => finish(new DOMException("Processing was canceled.", "AbortError"));
        const timeout = setTimeout(() => finish(new Error("This photo took too long to prepare. Try another image.")), 15_000);
        signal?.addEventListener("abort", onAbort, { once: true });
        canvas.toBlob(blob => {
          if (signal?.aborted) onAbort();
          else if (blob?.size && blob.type === "image/png") finish(undefined, blob);
          else finish(new Error("Your browser could not prepare this HEIC photo."));
        }, "image/png");
        if (signal?.aborted) onAbort();
      });
    } finally {
      canvas.width = 0;
      canvas.height = 0;
      decoded.pixels = new Uint8ClampedArray(0);
    }
  }
  const url = URL.createObjectURL(source);
  const image = new Image();
  image.decoding = "async";
  let released = false;
  const release = () => {
    if (released) return;
    released = true;
    image.onload = null;
    image.onerror = null;
    image.removeAttribute("src");
    URL.revokeObjectURL(url);
  };

  try {
    await new Promise<void>((resolve, reject) => {
      const cleanup = () => {
        clearTimeout(timeout);
        image.removeEventListener("load", onLoad);
        image.removeEventListener("error", onError);
        signal?.removeEventListener("abort", onAbort);
      };
      const onLoad = () => { cleanup(); resolve(); };
      const onError = () => { cleanup(); reject(new Error("This image could not be decoded by your browser.")); };
      const onAbort = () => { cleanup(); reject(new DOMException("Processing was canceled.", "AbortError")); };
      const timeout = setTimeout(() => {
        cleanup();
        reject(new Error("This image took too long to decode. Try another file or browser."));
      }, 15_000);
      image.addEventListener("load", onLoad, { once: true });
      image.addEventListener("error", onError, { once: true });
      signal?.addEventListener("abort", onAbort, { once: true });
      image.src = url;
      if (signal?.aborted) onAbort();
    });
    signal?.throwIfAborted();
    const width = image.naturalWidth || image.width;
    const height = image.naturalHeight || image.height;
    if (!Number.isFinite(width) || !Number.isFinite(height) || width < 1 || height < 1) {
      throw new Error("This image does not have usable dimensions.");
    }
    return { image, width, height, release };
  } catch (error) {
    release();
    throw error;
  }
}
