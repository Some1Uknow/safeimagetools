export type DetectedImageFormat = "jpeg" | "png" | "webp" | "avif" | "gif";

/** Identify a raster image from its container signature, independent of its name and MIME. */
export async function detectImageFormat(file: Blob): Promise<DetectedImageFormat> {
  const bytes = new Uint8Array(await file.slice(0, 64).arrayBuffer());
  const text = (offset: number, length: number) => String.fromCharCode(...bytes.subarray(offset, offset + length));
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "jpeg";
  if ([137, 80, 78, 71, 13, 10, 26, 10].every((value, index) => bytes[index] === value)) return "png";
  if (text(0, 4) === "RIFF" && text(8, 4) === "WEBP") return "webp";
  if (text(0, 6) === "GIF87a" || text(0, 6) === "GIF89a") return "gif";
  if (text(4, 4) === "ftyp") {
    const brands = [text(8, 4)];
    for (let offset = 16; offset + 4 <= bytes.length; offset += 4) brands.push(text(offset, 4));
    if (brands.some((brand) => brand === "avif" || brand === "avis")) return "avif";
  }
  throw new Error("The file contents are not a supported JPG, PNG, WebP, AVIF, or GIF image. Check the file and try again.");
}

export async function detectSourceImageFormat(file: Blob): Promise<Exclude<DetectedImageFormat, "avif" | "gif">> {
  const format = await detectImageFormat(file);
  if (format === "jpeg" || format === "png" || format === "webp") return format;
  if (format === "avif") throw new Error("This editing tool preserves JPG, PNG, and WebP. Convert the AVIF to one of those formats first.");
  throw new Error("Choose a still JPG, PNG, or WebP image.");
}
