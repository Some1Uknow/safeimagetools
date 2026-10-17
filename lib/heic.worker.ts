// Pinned, eval-free upstream decoder. The public wrapper does not expose primary-image
// selection or a dimension check before allocating RGBA pixels, so use its decoder here.
import buildLibheif from "../node_modules/heic-to/src/lib/libheif-without-unsafe-eval.js";
import { validateHeicDimensions } from "./heic-validation";

interface HeifImage {
  get_width(): number;
  get_height(): number;
  is_primary(): boolean;
  display(target: { width: number; height: number; data: Uint8ClampedArray }, callback: (pixels: { data: Uint8ClampedArray } | null) => void): void;
  free(): void;
}
interface HeifModule {
  HeifDecoder: new () => { decoder?: number; decode(buffer: ArrayBuffer): HeifImage[] };
  heif_context_free(context: number): void;
}

self.onmessage = async (event: MessageEvent<ArrayBuffer>) => {
  const libheif = buildLibheif() as HeifModule;
  const decoder = new libheif.HeifDecoder();
  let images: HeifImage[] = [];
  try {
    images = decoder.decode(event.data);
    const image = images.find(candidate => candidate.is_primary()) ?? images[0];
    if (!image) throw new Error("No still photo was found in this file.");
    const width = image.get_width();
    const height = image.get_height();
    validateHeicDimensions(width, height);
    const pixels = new Uint8ClampedArray(width * height * 4);
    const displayed = await new Promise<{ data: Uint8ClampedArray }>((resolve, reject) => {
      image.display({ width, height, data: pixels }, result => result ? resolve(result) : reject(new Error("This HEIC photo could not be decoded.")));
    });
    const data = displayed.data;
    self.postMessage({ width, height, imageCount: images.length, pixels: data }, { transfer: [data.buffer] });
  } catch (error) {
    self.postMessage({ error: error instanceof Error ? error.message : "This HEIC photo could not be decoded." });
  } finally {
    for (const image of images) image.free();
    if (decoder.decoder) libheif.heif_context_free(decoder.decoder);
  }
};
