import { hasHeicHeader } from "../heic-validation.ts";

export interface DecodedBatchImage {
  image: HTMLImageElement;
  width: number;
  height: number;
  release: () => void;
}

export async function decodeBatchImage(file: File): Promise<DecodedBatchImage> {
  if (typeof Image === "undefined" || typeof URL === "undefined") {
    throw new Error("Image processing requires a browser.");
  }

  // Decode HEIC in a disposable worker, then use a lossless PNG bridge for the
  // existing HTMLImageElement canvas operations. Never recompress through JPG.
  let source: Blob = file;
  if (hasHeicHeader(new Uint8Array(await file.slice(0, 4096).arrayBuffer()))) {
    const { decodeHeic } = await import("../heic");
    const decoded = await decodeHeic(file, new AbortController().signal);
    const canvas = document.createElement("canvas");
    canvas.width = decoded.width;
    canvas.height = decoded.height;
    try {
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Your browser could not prepare this HEIC photo.");
      context.putImageData(new ImageData(decoded.pixels, decoded.width, decoded.height), 0, 0);
      source = await new Promise<Blob>((resolve, reject) => canvas.toBlob(blob => {
        if (blob?.size && blob.type === "image/png") resolve(blob);
        else reject(new Error("Your browser could not prepare this HEIC photo."));
      }, "image/png"));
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
      image.onload = () => resolve();
      image.onerror = () => reject(new Error("This image could not be decoded by your browser."));
      image.src = url;
    });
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
