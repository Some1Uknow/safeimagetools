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

  const url = URL.createObjectURL(file);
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
