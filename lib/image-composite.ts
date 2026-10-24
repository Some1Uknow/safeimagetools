export interface CoverRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Return the centered object-fit: cover rectangle for a background image. */
export function getCoverRect(sourceWidth: number, sourceHeight: number, targetWidth: number, targetHeight: number): CoverRect {
  if (![sourceWidth, sourceHeight, targetWidth, targetHeight].every((value) => Number.isFinite(value) && value > 0)) {
    throw new RangeError("invalid_image_dimensions");
  }
  const scale = Math.max(targetWidth / sourceWidth, targetHeight / sourceHeight);
  const width = sourceWidth * scale;
  const height = sourceHeight * scale;
  return { x: (targetWidth - width) / 2, y: (targetHeight - height) / 2, width, height };
}

export type ImageBackground =
  | { mode: "transparent" }
  | { mode: "color"; color: string }
  | { mode: "image"; image: Blob };

function blobFromCanvas(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error("Could not export the image.")), "image/png");
  });
}

/** Composite a transparent foreground over a color or local photo without uploading either. */
export async function compositePng(foreground: Blob, background: ImageBackground): Promise<Blob> {
  if (background.mode === "transparent") return foreground;
  if (background.mode === "color" && !/^#[\da-f]{6}$/i.test(background.color)) {
    throw new TypeError("invalid_background_color");
  }

  let foregroundBitmap: ImageBitmap | undefined;
  let backgroundBitmap: ImageBitmap | undefined;
  try {
    foregroundBitmap = await createImageBitmap(foreground);
    const { width, height } = foregroundBitmap;
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Canvas is unavailable.");

    if (background.mode === "color") {
      context.fillStyle = background.color;
      context.fillRect(0, 0, width, height);
    } else {
      backgroundBitmap = await createImageBitmap(background.image);
      const rect = getCoverRect(backgroundBitmap.width, backgroundBitmap.height, width, height);
      context.drawImage(backgroundBitmap, rect.x, rect.y, rect.width, rect.height);
    }

    context.drawImage(foregroundBitmap, 0, 0, width, height);
    return await blobFromCanvas(canvas);
  } finally {
    foregroundBitmap?.close();
    backgroundBitmap?.close();
  }
}
