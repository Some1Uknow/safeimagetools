import gifenc from "gifenc";

// gifenc's package metadata exposes its ESM bundle to bundlers but its CommonJS
// entry to Node's native ESM loader, which only provides the default namespace.
const { applyPalette, GIFEncoder, quantize } = gifenc;

export type GifLoopMode = "absent" | "finite" | "infinite";
export interface GifFixture {
  name: string;
  mimeType: "image/gif";
  buffer: Buffer;
  delays: number[];
  loop: number | null;
}

function rgbaFrame(width: number, height: number, color: [number, number, number, number]) {
  const pixels = new Uint8ClampedArray(width * height * 4);
  for (let offset = 0; offset < pixels.length; offset += 4) pixels.set(color, offset);
  return pixels;
}

function setPixel(pixels: Uint8ClampedArray, width: number, x: number, y: number, color: [number, number, number, number]) {
  pixels.set(color, (y * width + x) * 4);
}

function writeFrame(
  encoder: ReturnType<typeof GIFEncoder>,
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
  delay: number,
  disposal: number,
  repeat: number,
) {
  const transparent = pixels.some((value, index) => index % 4 === 3 && value < 128);
  const palette = quantize(pixels, 16, {
    format: transparent ? "rgba4444" : "rgb565",
    clearAlpha: false,
    oneBitAlpha: transparent ? 128 : false,
  });
  let transparentIndex = 0;
  if (transparent) {
    transparentIndex = palette.findIndex((entry) => entry.length > 3 && entry[3] < 128);
    if (transparentIndex < 0) throw new Error("The GIF fixture palette lost its transparent entry.");
    if (transparentIndex !== 0) [palette[0], palette[transparentIndex]] = [palette[transparentIndex], palette[0]];
    transparentIndex = 0;
  }
  encoder.writeFrame(applyPalette(pixels, palette, transparent ? "rgba4444" : "rgb565"), width, height, {
    palette,
    delay,
    repeat,
    transparent,
    transparentIndex,
    dispose: disposal,
  });
}

function moveFrameDescriptor(bytes: Uint8Array, targetFrame: number, left: number, top: number) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let offset = 13;
  const screenFlags = bytes[10];
  if (screenFlags & 0x80) offset += 3 * (1 << ((screenFlags & 0x07) + 1));
  let frameNumber = 0;
  while (offset < bytes.length) {
    const marker = bytes[offset++];
    if (marker === 0x3b) return;
    if (marker === 0x21) {
      offset += 1;
      while (offset < bytes.length) {
        const length = bytes[offset++];
        if (length === 0) break;
        offset += length;
      }
      continue;
    }
    if (marker !== 0x2c) throw new Error("The GIF fixture contains an unexpected block.");
    frameNumber += 1;
    const descriptor = offset;
    if (frameNumber === targetFrame) {
      view.setUint16(descriptor, left, true);
      view.setUint16(descriptor + 2, top, true);
      return;
    }
    const flags = bytes[descriptor + 8];
    offset += 9;
    if (flags & 0x80) offset += 3 * (1 << ((flags & 0x07) + 1));
    offset += 1;
    while (offset < bytes.length) {
      const length = bytes[offset++];
      if (length === 0) break;
      offset += length;
    }
  }
  throw new Error(`Could not find GIF frame ${targetFrame} to position.`);
}

function makeFirstFramePaletteLocal(bytes: Uint8Array) {
  const screenFlags = bytes[10]!;
  if (!(screenFlags & 0x80)) throw new Error("The base GIF fixture is expected to have a global color table.");
  const globalTableLength = 3 * (1 << ((screenFlags & 0x07) + 1));
  let offset = 13 + globalTableLength;
  let descriptorOffset = -1;
  while (offset < bytes.length) {
    const marker = bytes[offset++];
    if (marker === 0x3b) break;
    if (marker === 0x21) {
      offset++;
      while (offset < bytes.length) {
        const length = bytes[offset++]!;
        if (length === 0) break;
        offset += length;
      }
      continue;
    }
    if (marker !== 0x2c) throw new Error("The GIF fixture contains an unexpected block.");
    descriptorOffset = offset;
    break;
  }
  if (descriptorOffset < 0) throw new Error("The GIF fixture has no image frame.");

  const localPalette = bytes.subarray(13, 13 + globalTableLength);
  const withoutGlobalPalette = new Uint8Array(bytes.length - globalTableLength);
  withoutGlobalPalette.set(bytes.subarray(0, 13));
  withoutGlobalPalette.set(bytes.subarray(13 + globalTableLength), 13);
  withoutGlobalPalette[10] = screenFlags & 0x7f;
  const localDescriptorOffset = descriptorOffset - globalTableLength;
  withoutGlobalPalette[localDescriptorOffset + 8] = 0x80 | (bytes[descriptorOffset + 8]! & 0x78) | (screenFlags & 0x07);
  return Buffer.from([
    ...withoutGlobalPalette.subarray(0, localDescriptorOffset + 9),
    ...localPalette,
    ...withoutGlobalPalette.subarray(localDescriptorOffset + 9),
  ]);
}

export function createGifSemanticsFixture(loop: GifLoopMode): GifFixture {
  const width = 4;
  const height = 3;
  const delays = [70, 130, 210, 310, 90];
  const encoder = GIFEncoder();

  const first = rgbaFrame(width, height, [220, 30, 30, 255]);
  setPixel(first, width, 0, 2, [0, 0, 0, 0]);
  writeFrame(encoder, first, width, height, delays[0], 1, loop === "absent" ? -1 : loop === "finite" ? 2 : 0);

  const transparentPatch = new Uint8ClampedArray([25, 70, 230, 255, 0, 0, 0, 0]);
  writeFrame(encoder, transparentPatch, 2, 1, delays[1], 3, -1);

  const yellowPatch = new Uint8ClampedArray([250, 210, 20, 255]);
  writeFrame(encoder, yellowPatch, 1, 1, delays[2], 1, -1);

  const bluePatch = new Uint8ClampedArray([25, 70, 230, 255]);
  writeFrame(encoder, bluePatch, 1, 1, delays[3], 2, -1);

  const greenPatch = new Uint8ClampedArray([20, 210, 70, 255]);
  writeFrame(encoder, greenPatch, 1, 1, delays[4], 1, -1);

  const bytes = encoder.bytes();
  moveFrameDescriptor(bytes, 2, 1, 1);
  moveFrameDescriptor(bytes, 3, 0, 0);
  moveFrameDescriptor(bytes, 4, 3, 2);
  moveFrameDescriptor(bytes, 5, 2, 0);
  return {
    name: `gif-semantics-${loop}.gif`,
    mimeType: "image/gif",
    buffer: Buffer.from(bytes),
    delays,
    loop: loop === "absent" ? null : loop === "finite" ? 2 : 0,
  };
}

export function createGifLocalPaletteFixture(loop: GifLoopMode): GifFixture {
  const source = createGifSemanticsFixture(loop);
  const buffer = makeFirstFramePaletteLocal(source.buffer);
  if (buffer[10]! & 0x80) throw new Error("The local-palette GIF fixture still has a global color table.");
  return { ...source, name: `gif-local-palettes-no-global-${loop}.gif`, buffer };
}

export function createGifFrameCountFixture(frameCount: number): GifFixture {
  const encoder = GIFEncoder();
  const pixels = rgbaFrame(1, 1, [80, 130, 190, 255]);
  for (let index = 0; index < frameCount; index += 1) writeFrame(encoder, pixels, 1, 1, 10, 1, -1);
  return {
    name: `gif-${frameCount}-frames.gif`,
    mimeType: "image/gif",
    buffer: Buffer.from(encoder.bytes()),
    delays: Array.from({ length: frameCount }, () => 10),
    loop: null,
  };
}
