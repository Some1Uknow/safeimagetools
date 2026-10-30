import { chromium } from '@playwright/test';
import sharp from 'sharp';
import { mkdir, copyFile, writeFile, stat, readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';

const baseURL = process.env.GUIDE_EXAMPLE_BASE_URL ?? 'https://safeimagetools.com';
const directory = 'public/examples/worked';
await mkdir(directory, { recursive: true });
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
// Do not send sample preparation events to analytics providers.
await page.route('**/*', route => {
  const url = route.request().url();
  return url.startsWith(baseURL) || /^(blob:|data:)/.test(url) ? route.continue() : route.abort();
});
const files = [];
async function record(name, settings, route) {
  const path = `${directory}/${name}`;
  const { width, height, format } = await sharp(path).metadata();
  const buffer = await readFile(path);
  const item = { name, width, height, format, bytes: (await stat(path)).size, sha256: createHash('sha256').update(buffer).digest('hex'), settings, route };
  files.push(item);
  if (name !== 'source.jpg') await sharp(path).resize({ width: 480, withoutEnlargement: true }).webp({ quality: 82 }).toFile(`${directory}/${name.replace(/\.[^.]+$/, '')}-preview.webp`);
  return item;
}
async function open(route, input = `${directory}/source.jpg`) {
  await page.goto(`${baseURL}/${route}`, { waitUntil: 'domcontentloaded' });
  await page.locator('astro-island:not([ssr]):not([component-url*="NavAccount"])').waitFor();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: /^Select / }).click();
  await (await chooser).setFiles(input);
  await page.locator('canvas, [data-gesture-preview]').first().waitFor({state:'visible'});
}
async function save(name, action, settings, route) {
  await page.getByRole('button', {name: action, exact:true}).last().click();
  const pending = page.waitForEvent('download');
  await page.getByRole('button', {name:'Download image',exact:true}).or(page.getByRole('link',{name:/^Download/})).click();
  await (await pending).saveAs(`${directory}/${name}`);
  console.log(await record(name,settings,route));
}
async function resize(name,width,height,mode,input) {
  await open('resize-image',input);
  await page.getByLabel('Keep aspect ratio').uncheck();
  await page.locator('#resize-width').fill(String(width));
  await page.locator('#resize-height').fill(String(height));
  await page.getByLabel('Image fit',{exact:true}).selectOption(mode);
  await page.locator('details').filter({has:page.locator('summary',{hasText:'More options'})}).last().locator('summary').click();
  const format = page.getByLabel('Output format',{exact:true});
  if (await format.isEnabled()) await format.selectOption('jpeg');
  else if (await format.inputValue() !== 'jpeg') throw new Error('Expected source-preserving JPEG export');
  await save(name,'Resize image',{width,height,mode,format:'jpeg',background:'white'},'resize-image');
}
try {
  await copyFile('public/examples/compression/landscape-original.jpg',`${directory}/source.jpg`);
  await record('source.jpg',{source:'Existing landscape comparison sample',attribution:'Unsplash',sourceURL:'https://images.unsplash.com/photo-1470770841072-f978cf4d019e'},null);
  await sharp(`${directory}/source.jpg`).resize({width:480}).webp({quality:82}).toFile(`${directory}/source-preview.webp`);
  await open('compress-image');
  await page.locator('#compression-target-kb').fill('100');
  await save('compressed-100kb.jpg','Compress image',{targetKB:100,format:'original'},'compress-image');
  await resize('form-fit.jpg',600,800,'fit');
  await open('compress-image-to-50kb',`${directory}/form-fit.jpg`);
  await save('form-final.jpg','Compress image',{targetBytes:50000,format:'original',input:'form-fit.jpg'},'compress-image-to-50kb');
  await open('square-image-cropper');
  await save('cropped.jpg','Crop image',{frame:'Default centered square crop; no frame adjustment',format:'original'},'square-image-cropper');
  await resize('resized.jpg',600,400,'fit');
  await resize('stretched.jpg',600,800,'stretch');
  const manifest = { capturedAt:new Date().toISOString(),baseURL,browser:await browser.version(),viewport:{width:1440,height:1000},method:'Real browser uploads, controls and downloaded exports. Preview WebP files are display derivatives; downloadable JPEGs are untouched exports.',files };
  await writeFile(`${directory}/results.json`,JSON.stringify(manifest,null,2)+'\n');
} finally { await browser.close(); }
