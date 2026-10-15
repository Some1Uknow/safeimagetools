const MAX_BLUR_STRENGTH = 40;
const BLUR_RADIUS_FRACTION_AT_MAX = 0.03;

export function blurRadiusForStrength(strength: number, width: number, height: number): number {
  if (!Number.isInteger(strength) || strength < 0 || strength > MAX_BLUR_STRENGTH) throw new RangeError("invalid_blur_strength");
  if (strength === 0) return 0;
  return Math.max(1, Math.round(Math.max(width, height) * BLUR_RADIUS_FRACTION_AT_MAX * strength / MAX_BLUR_STRENGTH));
}

function canvas(width: number, height: number): HTMLCanvasElement {
  const value = document.createElement("canvas");
  value.width = width;
  value.height = height;
  return value;
}

function blobFromCanvas(value: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    value.toBlob((blob) => blob ? resolve(blob) : reject(new Error("Could not update the preview.")), "image/png");
  });
}

function boxBlurPass(input: Uint8ClampedArray, width: number, height: number, radius: number, horizontal: boolean): Uint8ClampedArray {
  const output = new Uint8ClampedArray(input.length);
  const lineCount = horizontal ? height : width;
  const lineLength = horizontal ? width : height;
  const windowSize = radius * 2 + 1;
  const pixelIndex = (line: number, position: number) => (horizontal ? line * width + position : position * width + line) * 4;
  const clamp = (position: number) => Math.max(0, Math.min(lineLength - 1, position));

  for (let line = 0; line < lineCount; line += 1) {
    const sums = [0, 0, 0, 0];
    for (let sample = -radius; sample <= radius; sample += 1) {
      const offset = pixelIndex(line, clamp(sample));
      sums[0] += input[offset];
      sums[1] += input[offset + 1];
      sums[2] += input[offset + 2];
      sums[3] += input[offset + 3];
    }
    for (let position = 0; position < lineLength; position += 1) {
      const outputOffset = pixelIndex(line, position);
      output[outputOffset] = sums[0] / windowSize;
      output[outputOffset + 1] = sums[1] / windowSize;
      output[outputOffset + 2] = sums[2] / windowSize;
      output[outputOffset + 3] = sums[3] / windowSize;

      const removeOffset = pixelIndex(line, clamp(position - radius));
      const addOffset = pixelIndex(line, clamp(position + radius + 1));
      sums[0] += input[addOffset] - input[removeOffset];
      sums[1] += input[addOffset + 1] - input[removeOffset + 1];
      sums[2] += input[addOffset + 2] - input[removeOffset + 2];
      sums[3] += input[addOffset + 3] - input[removeOffset + 3];
    }
  }
  return output;
}

export function boxBlurRgba(input: Uint8ClampedArray, width: number, height: number, radius: number): Uint8ClampedArray {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1 || input.length !== width * height * 4) {
    throw new RangeError("invalid_blur_pixels");
  }
  if (!Number.isInteger(radius) || radius < 0) throw new RangeError("invalid_blur_radius");
  let output: Uint8ClampedArray<ArrayBufferLike> = new Uint8ClampedArray(input);
  if (radius === 0) return output;
  for (let pass = 0; pass < 3; pass += 1) {
    output = boxBlurPass(output, width, height, radius, true);
    output = boxBlurPass(output, width, height, radius, false);
  }
  return output;
}

export async function makeBlurPreview(source: Blob, mask: Blob, strength: number): Promise<Blob> {
  const [sourceBitmap, maskBitmap] = await Promise.all([createImageBitmap(source), createImageBitmap(mask)]);
  try {
    if (sourceBitmap.width !== maskBitmap.width || sourceBitmap.height !== maskBitmap.height) throw new Error("Preview dimensions do not match.");
    const { width, height } = sourceBitmap;
    const input = canvas(width, height);
    const inputContext = input.getContext("2d");
    if (!inputContext) throw new Error("Canvas is unavailable.");
    inputContext.drawImage(sourceBitmap, 0, 0);

    const maskImage = canvas(width, height);
    const maskContext = maskImage.getContext("2d", { willReadFrequently: true });
    if (!maskContext) throw new Error("Canvas is unavailable.");
    maskContext.drawImage(maskBitmap, 0, 0);
    const maskData = maskContext.getImageData(0, 0, width, height);
    for (let offset = 0; offset < maskData.data.length; offset += 4) {
      const alpha = maskData.data[offset];
      maskData.data[offset] = 255;
      maskData.data[offset + 1] = 255;
      maskData.data[offset + 2] = 255;
      maskData.data[offset + 3] = alpha;
    }
    maskContext.putImageData(maskData, 0, 0);

    const subject = canvas(width, height);
    const subjectContext = subject.getContext("2d");
    if (!subjectContext) throw new Error("Canvas is unavailable.");
    subjectContext.drawImage(input, 0, 0);
    subjectContext.globalCompositeOperation = "destination-in";
    subjectContext.drawImage(maskImage, 0, 0);

    const radius = blurRadiusForStrength(strength, width, height);
    if (radius === 0) return await blobFromCanvas(input);
    const padding = Math.ceil(radius * 3);
    const padded = canvas(width + padding * 2, height + padding * 2);
    const paddedContext = padded.getContext("2d");
    if (!paddedContext) throw new Error("Canvas is unavailable.");
    paddedContext.drawImage(input, padding, padding);
    paddedContext.drawImage(input, 0, 0, 1, height, 0, padding, padding, height);
    paddedContext.drawImage(input, width - 1, 0, 1, height, padding + width, padding, padding, height);
    paddedContext.drawImage(input, 0, 0, width, 1, padding, 0, width, padding);
    paddedContext.drawImage(input, 0, height - 1, width, 1, padding, padding + height, width, padding);
    paddedContext.drawImage(input, 0, 0, 1, 1, 0, 0, padding, padding);
    paddedContext.drawImage(input, width - 1, 0, 1, 1, padding + width, 0, padding, padding);
    paddedContext.drawImage(input, 0, height - 1, 1, 1, 0, padding + height, padding, padding);
    paddedContext.drawImage(input, width - 1, height - 1, 1, 1, padding + width, padding + height, padding, padding);

    const blurred = canvas(padded.width, padded.height);
    const blurredContext = blurred.getContext("2d", { willReadFrequently: true });
    if (!blurredContext) throw new Error("Canvas is unavailable.");
    const filterContext = blurredContext as unknown as { filter?: string };
    if (typeof filterContext.filter === "string") {
      filterContext.filter = `blur(${radius}px)`;
      blurredContext.drawImage(padded, 0, 0);
      filterContext.filter = "none";
    } else {
      const pixels = paddedContext.getImageData(0, 0, padded.width, padded.height);
      const blurredPixels = boxBlurRgba(pixels.data, padded.width, padded.height, radius);
      pixels.data.set(blurredPixels);
      blurredContext.putImageData(pixels, 0, 0);
    }

    const result = canvas(width, height);
    const resultContext = result.getContext("2d");
    if (!resultContext) throw new Error("Canvas is unavailable.");
    resultContext.drawImage(blurred, padding, padding, width, height, 0, 0, width, height);
    resultContext.drawImage(subject, 0, 0);
    return await blobFromCanvas(result);
  } finally {
    sourceBitmap.close();
    maskBitmap.close();
  }
}


// Decode full-size paid inputs once; all interactive canvases stay at preview size.
export async function prepareLocalPreview(source: Blob, mask: Blob, dimensions: { width: number; height: number }) {
  let sourceBitmap: ImageBitmap | undefined;
  let maskBitmap: ImageBitmap | undefined;
  try {
    sourceBitmap = await createImageBitmap(source);
    maskBitmap = await createImageBitmap(mask);
    if (sourceBitmap.width !== maskBitmap.width || sourceBitmap.height !== maskBitmap.height) throw new Error("Preview dimensions do not match.");
    const resize = async (bitmap: ImageBitmap, flatten = false) => {
      const image = canvas(dimensions.width, dimensions.height);
      const context = image.getContext("2d");
      if (!context) throw new Error("Canvas is unavailable.");
      if (flatten) {
        context.fillStyle = "#ffffff";
        context.fillRect(0, 0, dimensions.width, dimensions.height);
      }
      context.drawImage(bitmap, 0, 0, dimensions.width, dimensions.height);
      return blobFromCanvas(image);
    };
    return { source: await resize(sourceBitmap, true), mask: await resize(maskBitmap) };
  } finally {
    sourceBitmap?.close();
    maskBitmap?.close();
  }
}

export async function makeCutoutPreview(source: Blob, mask: Blob): Promise<Blob> {
  let sourceBitmap: ImageBitmap | undefined;
  let maskBitmap: ImageBitmap | undefined;
  try {
    sourceBitmap = await createImageBitmap(source);
    maskBitmap = await createImageBitmap(mask);
    const { width, height } = sourceBitmap;
    if (width !== maskBitmap.width || height !== maskBitmap.height) throw new Error("Preview dimensions do not match.");
    const image = canvas(width, height);
    const context = image.getContext("2d", { willReadFrequently: true });
    if (!context) throw new Error("Canvas is unavailable.");
    context.drawImage(maskBitmap, 0, 0);
    const maskPixels = context.getImageData(0, 0, width, height);
    context.drawImage(sourceBitmap, 0, 0);
    const pixels = context.getImageData(0, 0, width, height);
    for (let offset = 0; offset < pixels.data.length; offset += 4) pixels.data[offset + 3] = maskPixels.data[offset];
    context.putImageData(pixels, 0, 0);
    return await blobFromCanvas(image);
  } finally {
    sourceBitmap?.close();
    maskBitmap?.close();
  }
}
