import { mkdir, readFile, writeFile } from "node:fs/promises";
import { unzipSync } from "fflate";
import sharp from "sharp";
import { test, expect } from "./helpers";
import type { Page, Locator } from "@playwright/test";

async function premiumAccount(page: Page) {
  const creditActions: string[] = [];
  const user = { id: "heic-premium-test", name: "HEIC test", email: "heic@example.test", emailVerified: true, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
  await page.route("**/api/auth/get-session", route => route.fulfill({ json: { user, session: { id: "heic-test-session", userId: user.id, expiresAt: new Date(Date.now() + 86400000).toISOString(), token: "local-test-session" } } }));
  await page.route("**/api/billing/status", route => route.fulfill({ json: { data: { userId: user.id, purchasedCredits: 0, aiCreditsRemaining: 100, premiumActive: true, plan: "monthly", checkoutBlocked: true, checkoutEnabled: true, accessFresh: true, usage: { total: 100, used: 0, reserved: 0, remaining: 100, resetsAt: null } } } }));
  await page.route("**/api/batch/credits", async route => {
    const body = route.request().postDataJSON() as { action: string; operationId: string; itemId?: string; billableItemIds?: string[]; success?: boolean };
    creditActions.push(body.action);
    if (body.action === "reserve") return route.fulfill({ json: { data: { operationId: body.operationId, state: "reserved", maxCredits: body.billableItemIds!.length, reservedCredits: body.billableItemIds!.length, consumedCredits: 0, reused: false } } });
    if (body.action === "settle-item") return route.fulfill({ json: { data: { operationId: body.operationId, itemId: body.itemId, state: body.success ? "consumed" : "released", consumed: body.success, reused: false } } });
    return route.fulfill({ json: { data: { operationId: body.operationId, state: "settled", releasedCredits: 0, reused: false } } });
  });
  return creditActions;
}

async function download(page: Page, link: Locator) {
  const pending = page.waitForEvent("download"); await link.click();
  const result = await pending; return { name: result.suggestedFilename(), bytes: await readFile((await result.path())!) };
}
async function openBatch(page: Page, task: string) {
  await page.goto(`/batch-${task}`);
  await page.locator('astro-island[component-url*="BatchProcessor"]:not([ssr])').waitFor();
}

test("guide resize example exports mixed shapes and a ZIP with the documented dimensions", async ({ page }, info) => {
  await openBatch(page, "resize");
  await page.locator('input[aria-label="Choose images to resize"]').setInputFiles(['landscape','portrait','small','square'].map(name => `tests/fixtures/batch-guides/${name}.png`));
  await page.getByLabel("Maximum width").fill("600"); await page.getByLabel("Maximum height").fill("600");
  await expect(page.getByText("4 ready · 0 invalid · 2 selected")).toBeVisible();
  await page.getByRole("button", { name: "Resize 2 images", exact: true }).click();
  const results = page.locator('section[aria-labelledby="batch-results-heading"]');
  await expect(results.getByText("2 ready · 0 failed", { exact: true })).toBeVisible();
  const zip = await download(page, results.getByRole("button", { name: "Download ZIP (2 images)" }));
  const files: Record<string, Uint8Array> = unzipSync(zip.bytes);
  const small = await download(page, page.locator("[data-batch-item]").filter({ hasText: "small.png" }).getByRole("button", { name: "Download original" }));
  files["small-300x200.png"] = small.bytes;
  const square = await download(page, page.locator("[data-batch-item]").filter({ hasText: "square.png" }).getByRole("button", { name: "Download original" }));
  files["square-600x600.png"] = square.bytes;
  const expected = [["landscape-600x400.png",600,400],["portrait-400x600.png",400,600],["small-300x200.png",300,200],["square-600x600.png",600,600]] as const;
  for (const [name,width,height] of expected) { const meta=await sharp(Buffer.from(files[name])).metadata(); expect([meta.width,meta.height]).toEqual([width,height]); }
  if (process.env.CAPTURE_NEW_GUIDES === "1" && info.project.name === "desktop-chrome") {
    await mkdir('public/examples/guides/batch', {recursive:true});
    for (const [name] of expected) await writeFile(`public/examples/guides/batch/${name}`,files[name]);
    await mkdir('reports/new-pages-2026-10-19/browser', {recursive:true});
    await page.screenshot({path:'reports/new-pages-2026-10-19/browser/batch-resize.png',fullPage:true});
  }
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});

test("batch HEIC converts mixed files, isolates errors, names duplicates and saves JPG ZIP", async ({ page }, info) => {
  const creditActions = await premiumAccount(page);
  const uploads: string[]=[]; page.on('request',r=>{if(['POST','PUT'].includes(r.method())&&!new URL(r.url()).pathname.endsWith('/api/batch/credits')) uploads.push(r.url());});
  await openBatch(page,"convert");
  await expect(page.getByText(/Up to 100 images per batch/)).toBeVisible();
  expect(await page.evaluate(()=>performance.getEntriesByType('resource').some(x=>/heic\.worker/.test(x.name)))).toBe(false);
  const heic=await readFile('tests/fixtures/batch-guides/landscape.heic');
  await page.locator('input[type="file"]').setInputFiles([
    {name:'landscape.heic',mimeType:'image/heic',buffer:heic},
    {name:'landscape.heif',mimeType:'image/heif',buffer:heic},
    {name:'portrait.png',mimeType:'image/png',buffer:await readFile('tests/fixtures/batch-guides/portrait.png')},
    {name:'broken.heic',mimeType:'image/heic',buffer:Buffer.from('not a HEIC image')},
  ]);
  await expect(page.getByText("3 ready · 1 invalid · 3 selected")).toBeVisible({timeout:30_000});
  await page.getByLabel("Convert all selected images to").selectOption('jpeg');
  await page.getByRole('button',{name:'Convert 3 images',exact:true}).click();
  await expect(page.getByRole('alertdialog',{name:'Confirm credit use'})).toContainText('up to 2 credits');
  await page.getByRole('button',{name:'Confirm and process'}).click();
  const results=page.locator('section[aria-labelledby="batch-results-heading"]');
  await expect(results.getByText('3 ready · 0 failed',{exact:true})).toBeVisible({timeout:30_000});
  const zip=await download(page,results.getByRole('button',{name:'Download ZIP (3 images)'}));
  expect(creditActions).toEqual(['reserve','settle-item','settle-item','finish']);
  const files=unzipSync(zip.bytes); expect(Object.keys(files)).toHaveLength(3); expect(new Set(Object.keys(files)).size).toBe(3);
  for (const [name,bytes] of Object.entries(files)) { expect(name).toMatch(/\.jpg$/); const meta=await sharp(Buffer.from(bytes)).metadata(); expect(meta.format).toBe('jpeg'); expect(meta.width===1200||meta.width===800).toBe(true); }
  const reference=await sharp('tests/fixtures/batch-guides/landscape.png').resize(48,32).removeAlpha().raw().toBuffer();
  const first=Object.entries(files).find(([name])=>name.startsWith('landscape'))!;
  const actual=await sharp(Buffer.from(first[1])).resize(48,32).removeAlpha().raw().toBuffer();
  expect(actual.reduce((sum,v,i)=>sum+Math.abs(v-reference[i]),0)/actual.length).toBeLessThan(10);
  await download(page,results.getByRole('button',{name:'Save ZIP again'}));
  await download(page,results.locator('ul li').first().getByRole('button',{name:'Download',exact:true}));
  expect(creditActions).toEqual(['reserve','settle-item','settle-item','finish']);
  expect(uploads).toEqual([]);
  if(process.env.CAPTURE_NEW_GUIDES==='1'&&info.project.name==='desktop-chrome') {
    await mkdir('public/examples/guides/batch',{recursive:true});await writeFile('public/examples/guides/batch/heic-converted.jpg',first[1]);
    await mkdir('reports/new-pages-2026-10-19/browser',{recursive:true});await page.screenshot({path:'reports/new-pages-2026-10-19/browser/batch-heic.png',fullPage:true});
  }
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});

test("batch resize rejects HEIC and convert enforces the HEIC byte limit before decoding", async ({ page })=>{
  await openBatch(page,'resize');await page.locator('input[type="file"]').setInputFiles('tests/fixtures/batch-guides/landscape.heic');
  await expect(page.locator('[data-batch-item]')).toContainText('HEIC is supported in Batch Convert');
  await openBatch(page,'convert');const bytes=Buffer.alloc(20*1024*1024+1);(await readFile('tests/fixtures/batch-guides/landscape.heic')).copy(bytes,0,0,128);
  await page.locator('input[type="file"]').setInputFiles({name:'huge.heic',mimeType:'image/heic',buffer:bytes});
  await expect(page.locator('[data-batch-item]')).toContainText('under 20 MB');
});

test("Gemini tool processes a real upstream sample locally and exports the original dimensions", async ({ page }, info)=>{
  const uploads:string[]=[];page.on('request',r=>{if(['POST','PUT'].includes(r.method()))uploads.push(r.url());});
  await page.goto('/gemini-watermark-remover');await page.locator('astro-island[component-url*="GeminiWatermarkRemover"]:not([ssr])').waitFor();
  expect(await page.evaluate(()=>performance.getEntriesByType('resource').some(x=>/gemini-watermark\.worker/.test(x.name)))).toBe(false);
  await page.getByLabel('Choose Gemini image').setInputFiles('tests/fixtures/gemini/original.png');
  await page.getByRole('button',{name:'Remove visible mark',exact:true}).click();
  const link=page.getByRole('link',{name:'Download image',exact:true});await expect(link).toBeVisible({timeout:30_000});
  const result=await download(page,link);const before=await sharp('tests/fixtures/gemini/original.png').ensureAlpha().raw().toBuffer({resolveWithObject:true});
  const after=await sharp(result.bytes).ensureAlpha().raw().toBuffer({resolveWithObject:true});
  expect([after.info.width,after.info.height]).toEqual([before.info.width,before.info.height]);
  const changed=[];for(let i=0;i<after.data.length;i+=4)if(after.data[i]!==before.data[i]||after.data[i+1]!==before.data[i+1]||after.data[i+2]!==before.data[i+2])changed.push(i/4);
  expect(changed.length).toBeGreaterThan(100);expect(changed.length).toBeLessThan(20_000);
  expect(changed.every(p=>p%after.info.width>after.info.width-180&&Math.floor(p/after.info.width)>after.info.height-180)).toBe(true);
  expect(uploads).toEqual([]);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  if(info.project.name==='desktop-chrome') {await mkdir('reports/new-pages-2026-10-19/browser',{recursive:true});await page.screenshot({path:'reports/new-pages-2026-10-19/browser/gemini.png',fullPage:true});}
  await page.getByRole('button',{name:'Choose another image',exact:true}).click();await expect(page.getByRole('button',{name:'Select image',exact:true})).toBeFocused();
});

test("Gemini rejects malformed and clean inputs and recovers for another upload",async({page})=>{
  await page.goto('/gemini-watermark-remover');await page.locator('astro-island[component-url*="GeminiWatermarkRemover"]:not([ssr])').waitFor();
  await page.getByLabel('Choose Gemini image').setInputFiles({name:'fake.png',mimeType:'image/png',buffer:Buffer.from('bad image')});await expect(page.getByRole('alert')).toBeVisible();
  const clean=await sharp({create:{width:1024,height:1024,channels:3,background:'#597a9a'}}).png().toBuffer();
  await page.getByLabel('Choose Gemini image').setInputFiles({name:'clean.png',mimeType:'image/png',buffer:clean});
  await page.getByRole('button',{name:'Remove visible mark',exact:true}).click();
  await expect(page.getByRole('alert')).toContainText('could not be removed confidently',{timeout:30_000});
  await expect(page.getByRole('link',{name:'Download image',exact:true})).toHaveCount(0);
  await page.getByRole('button',{name:'Choose another image',exact:true}).click();await expect(page.getByRole('button',{name:'Select image',exact:true})).toBeEnabled();
});

test("batch converts full-size iPhone and collection photos with their main-image orientation", async ({ page }) => {
  const creditActions = await premiumAccount(page);
  await openBatch(page, "convert");
  await expect(page.getByText(/Up to 100 images per batch/)).toBeVisible();
  await page.locator('input[type="file"]').setInputFiles(['tests/fixtures/heic/iphone.heic', 'tests/fixtures/heic/collection.heic']);
  await expect(page.getByText('2 ready · 0 invalid · 2 selected')).toBeVisible({ timeout: 30_000 });
  await page.getByLabel('Convert all selected images to').selectOption('jpeg');
  await page.getByRole('button', { name: 'Convert 2 images', exact: true }).click();
  await expect(page.getByRole('alertdialog',{name:'Confirm credit use'})).toContainText('up to 2 credits');
  await page.getByRole('button',{name:'Confirm and process'}).click();
  const results = page.locator('section[aria-labelledby="batch-results-heading"]');
  await expect(results.getByText('2 ready · 0 failed', { exact: true })).toBeVisible({ timeout: 30_000 });
  const zip = await download(page, results.getByRole('button', { name: 'Download ZIP (2 images)' }));
  expect(creditActions).toEqual(['reserve','settle-item','settle-item','finish']);
  const files = unzipSync(zip.bytes);
  for (const [stem, width, height] of [['iphone', 4032, 3024], ['collection', 1440, 960]] as const) {
    const entry = Object.entries(files).find(([name]) => name.startsWith(stem))!;
    const metadata = await sharp(Buffer.from(entry[1])).metadata();
    expect([metadata.width, metadata.height]).toEqual([width, height]);
    const actual = await sharp(Buffer.from(entry[1])).resize(48, 48, { fit: 'fill' }).removeAlpha().raw().toBuffer();
    const reference = await sharp(`tests/fixtures/heic/${stem}-reference.png`).removeAlpha().raw().toBuffer();
    expect(actual.reduce((total, value, index) => total + Math.abs(value - reference[index]), 0) / actual.length).toBeLessThan(25);
  }
});


test("free users can convert ordinary images and see credit pricing for batch HEIC", async ({ page }) => {
  await openBatch(page, "convert");
  await page.locator('input[type="file"]').setInputFiles(['tests/fixtures/batch-guides/landscape.heic', 'tests/fixtures/batch-guides/portrait.png']);
  await expect(page.getByText('2 ready · 0 invalid · 1 selected')).toBeVisible({ timeout: 30_000 });
  const heic = page.locator('[data-batch-item]').filter({ hasText: 'landscape.heic' });
  await expect(heic).toContainText('Credits required for bulk HEIC conversion');
  await expect(heic.getByRole('checkbox')).toHaveCount(0);
  await expect(page.locator('section[aria-label="Credits for bulk HEIC conversion"]').getByRole('link', { name: 'Convert one HEIC photo free', exact: true })).toHaveAttribute('href', '/heic-to-jpg');
  await page.getByLabel('Convert all selected images to').selectOption('jpeg');
  await page.getByRole('button', { name: 'Convert 1 image', exact: true }).click();
  const results = page.locator('section[aria-labelledby="batch-results-heading"]');
  await expect(results.getByText('1 ready · 0 failed', { exact: true })).toBeVisible();
  await expect(results).toContainText('portrait');
  await expect(results).not.toContainText('landscape');
});

test("cancelling a Gemini export cannot complete or stop the replacement job", async ({ page }) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.toBlob;
    const pending: Array<() => void> = [];
    Object.assign(window, { releaseGeminiEncode: () => pending.shift()?.(), pendingGeminiEncodes: () => pending.length });
    HTMLCanvasElement.prototype.toBlob = function(callback, type, quality) {
      if (this.width === 1376 && this.height === 768 && type === "image/png") {
        original.call(this, blob => pending.push(() => callback(blob)), type, quality);
      } else original.call(this, callback, type, quality);
    };
  });
  await page.goto('/gemini-watermark-remover');
  await page.locator('astro-island[component-url*="GeminiWatermarkRemover"]:not([ssr])').waitFor();
  const pendingCount = () => page.evaluate(() => (window as unknown as { pendingGeminiEncodes: () => number }).pendingGeminiEncodes());
  const releaseEncode = () => page.evaluate(() => (window as unknown as { releaseGeminiEncode: () => void }).releaseGeminiEncode());
  await page.getByLabel('Choose Gemini image').setInputFiles('tests/fixtures/gemini/original.png');
  await page.getByRole('button', { name: 'Remove visible mark', exact: true }).click();
  await expect.poll(pendingCount).toBe(1);
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await page.getByLabel('Choose Gemini image').setInputFiles('tests/fixtures/gemini/original.png');
  await page.getByRole('button', { name: 'Remove visible mark', exact: true }).click();
  await expect.poll(pendingCount).toBe(2);
  await releaseEncode();
  await expect(page.getByRole('link', { name: 'Download image', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Processing…', exact: true })).toBeDisabled();
  await releaseEncode();
  await expect(page.getByRole('link', { name: 'Download image', exact: true })).toBeVisible();
});
