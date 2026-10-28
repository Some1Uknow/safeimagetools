declare module "gifenc" {
  export type GifPalette = number[][];
  export interface GifEncoder {
    writeFrame(indexedPixels: Uint8Array, width: number, height: number, options?: {
      palette?: GifPalette;
      delay?: number;
      repeat?: number;
      transparent?: boolean;
      transparentIndex?: number;
      dispose?: number;
    }): void;
    finish(): void;
    bytes(): Uint8Array;
  }
  export function GIFEncoder(options?: { initialCapacity?: number; auto?: boolean }): GifEncoder;
  export function quantize(rgba: Uint8Array | Uint8ClampedArray, maxColors: number, options?: { format?: string; clearAlpha?: boolean; oneBitAlpha?: boolean | number }): GifPalette;
  export function applyPalette(rgba: Uint8Array | Uint8ClampedArray, palette: GifPalette, format?: string): Uint8Array;
}
