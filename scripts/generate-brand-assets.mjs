import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const publicDir = path.join(root, "public");
const brandDir = path.join(publicDir, "brand");
const iconSvgPath = path.join(brandDir, "safeimagetools-icon.svg");
const wordmarkSvgPath = path.join(brandDir, "safeimagetools-wordmark.svg");
const logoPngPath = path.join(publicDir, "safeimagetools-logo.png");
const compactLogoPath = path.join(brandDir, "safeimagetools-mark.png");
const socialSvgPath = path.join(publicDir, "og-image.svg");
const alphaThreshold = 8;
const sourcePadding = 2;
const { data: logoPixels, info: logoInfo } = await sharp(logoPngPath)
  .ensureAlpha()
  .raw()
  .toBuffer({ resolveWithObject: true });
let markLeft = logoInfo.width;
let markTop = logoInfo.height;
let markRight = -1;
let markBottom = -1;
for (let y = 0; y < logoInfo.height; y += 1) {
  for (let x = 0; x < logoInfo.width; x += 1) {
    if (logoPixels[(y * logoInfo.width + x) * logoInfo.channels + 3] <= alphaThreshold) continue;
    markLeft = Math.min(markLeft, x);
    markTop = Math.min(markTop, y);
    markRight = Math.max(markRight, x);
    markBottom = Math.max(markBottom, y);
  }
}
if (markRight < markLeft || markBottom < markTop) {
  throw new Error("public/safeimagetools-logo.png has no visible pixels.");
}
const markBounds = {
  left: Math.max(0, markLeft - sourcePadding),
  top: Math.max(0, markTop - sourcePadding),
  width: 0,
  height: 0,
};
markBounds.width = Math.min(logoInfo.width - markBounds.left, markRight - markLeft + 1 + sourcePadding * 2);
markBounds.height = Math.min(logoInfo.height - markBounds.top, markBottom - markTop + 1 + sourcePadding * 2);

async function renderIconBuffer(
  size,
  scale = 0.98,
  canvasBackground = { r: 0, g: 0, b: 0, alpha: 0 },
) {
  const markSize = Math.max(1, Math.round(size * scale));
  const offset = Math.floor((size - markSize) / 2);
  const mark = await sharp(logoPngPath)
    .extract(markBounds)
    .resize(markSize, markSize, {
      fit: "contain",
      kernel: "lanczos3",
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    })
    .png({ compressionLevel: 9 })
    .toBuffer();

  return sharp({
    create: {
      width: size,
      height: size,
      channels: 4,
      background: canvasBackground,
    },
  })
    .composite([{ input: mark, left: offset, top: offset }])
    .png({ compressionLevel: 9 })
    .toBuffer();
}

const iconSvg = await readFile(iconSvgPath);

async function renderAppIcon(size, scale = 1, background = { r: 0, g: 0, b: 0, alpha: 0 }) {
  const markSize = Math.round(size * scale);
  const offset = Math.floor((size - markSize) / 2);
  const mark = await sharp(iconSvg).resize(markSize, markSize).png().toBuffer();
  return sharp({ create: { width: size, height: size, channels: 4, background } })
    .composite([{ input: mark, left: offset, top: offset }])
    .png({ compressionLevel: 9 })
    .toBuffer();
}

async function writeIcon(size, destination, scale, background) {
  await writeFile(destination, await renderAppIcon(size, scale, background));
}

function createIco(frames) {
  const directorySize = 6 + frames.length * 16;
  const header = Buffer.alloc(directorySize);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(frames.length, 4);

  let offset = directorySize;
  frames.forEach(({ size, png }, index) => {
    const entry = 6 + index * 16;
    header[entry] = size === 256 ? 0 : size;
    header[entry + 1] = size === 256 ? 0 : size;
    header.writeUInt16LE(1, entry + 4);
    header.writeUInt16LE(32, entry + 6);
    header.writeUInt32LE(png.length, entry + 8);
    header.writeUInt32LE(offset, entry + 12);
    offset += png.length;
  });

  return Buffer.concat([header, ...frames.map(({ png }) => png)]);
}

await mkdir(path.join(publicDir, "icons"), { recursive: true });
await mkdir(path.join(root, "plugins", "safeimagetools-chatgpt", "assets"), { recursive: true });

const wordmarkPath = path.join(brandDir, "safeimagetools-wordmark.png");
await sharp(wordmarkSvgPath).png({ compressionLevel: 9 }).toFile(wordmarkPath);
await copyFile(wordmarkPath, path.join(brandDir, "iluvimage-wordmark.png"));
await writeFile(compactLogoPath, await renderAppIcon(192));

const logoForSvg = await renderIconBuffer(256);
const logoDataUri = `data:image/png;base64,${logoForSvg.toString("base64")}`;
const socialSvg = await readFile(socialSvgPath, "utf8");
const logoReference = 'href="/safeimagetools-logo.png"';
if (!socialSvg.includes(logoReference)) {
  throw new Error("Open Graph SVG must reference /safeimagetools-logo.png as its image mark.");
}
const socialSvgForRender = socialSvg.replace(logoReference, `href="${logoDataUri}"`);
await sharp(Buffer.from(socialSvgForRender)).png({ compressionLevel: 9 }).toFile(path.join(publicDir, "og-image.png"));

await Promise.all([
  writeIcon(16, path.join(publicDir, "favicon-16x16.png")),
  writeIcon(32, path.join(publicDir, "favicon-32x32.png")),
  writeIcon(180, path.join(publicDir, "apple-touch-icon.png")),
  writeIcon(192, path.join(publicDir, "icons", "pwa-192x192.png")),
  writeIcon(512, path.join(publicDir, "icons", "pwa-512x512.png")),
  writeIcon(512, path.join(publicDir, "icons", "pwa-maskable-512x512.png"), 0.62, {
    r: 246,
    g: 246,
    b: 243,
    alpha: 1,
  }),
  writeIcon(512, path.join(root, "plugins", "safeimagetools-chatgpt", "assets", "logo.png")),
  writeIcon(512, path.join(root, "plugins", "safeimagetools-chatgpt", "assets", "composer-icon.png")),
]);

const faviconFrames = await Promise.all(
  [16, 32, 48].map(async (size) => ({ size, png: await renderAppIcon(size) })),
);
await writeFile(path.join(publicDir, "favicon.ico"), createIco(faviconFrames));

console.log("Generated SafeImageTools brand assets.");
