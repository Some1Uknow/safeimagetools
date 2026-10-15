import assert from 'node:assert/strict';
import {readFile,mkdir} from 'node:fs/promises';
import {chromium,webkit} from '@playwright/test';
import sharp from 'sharp';
import {prepareImagePremiumTest} from '../support/image-premium-test.mjs';
const runtime=await prepareImagePremiumTest({port:48123,autoProcessImages:true});
await mkdir('reports/image-aspect-2026-10-11',{recursive:true});
const input=await readFile('public/examples/compression/landscape-original.jpg');
const portrait=await sharp(input).rotate(90).png().toBuffer();
try {
 for(const [engine,width] of [[chromium,1365],[webkit,390]]) {
  const browser=await engine.launch();
  try {
   for(const [action,bytes,mime] of [['background-remover',input,'image/jpeg'],['blur-background',input,'image/jpeg'],['background-remover',portrait,'image/png']]) {
    const context=await browser.newContext({viewport:{width,height:900},acceptDownloads:true});
    await context.route('**/*',route=>route.request().url().startsWith(runtime.baseURL)||/^(blob:|data:)/.test(route.request().url())?route.continue():route.abort());
    const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
    await page.goto(`${runtime.baseURL}/${action}`);
    await page.locator('input[type=file]').setInputFiles({name:mime==='image/png'?'portrait.png':'landscape.jpg',mimeType:mime,buffer:bytes});
    await page.getByRole('button',{name:'Create free preview',exact:true}).click();
    await page.getByRole('heading',{name:'Your preview is ready'}).waitFor({timeout:120000});
    const images=page.locator('figure img');
    await images.last().evaluate(img=>img.decode());
    const ratios=await images.evaluateAll(imgs=>imgs.map(img=>({natural:img.naturalWidth/img.naturalHeight,frame:img.parentElement.clientWidth/img.parentElement.clientHeight})));
    const source=await sharp(bytes).metadata();const ratio=source.width/source.height;
    for(const r of ratios){assert.ok(Math.abs(r.natural-ratio)<0.01,`Natural aspect ${JSON.stringify(r)}`);assert.ok(Math.abs(r.frame-ratio)<0.03,`Frame aspect ${JSON.stringify(r)}`);}
    if(action==='blur-background') {await page.locator('input[type=range]').fill('30');await page.waitForTimeout(250);}
    const waiting=page.waitForEvent('download');await page.getByRole('button',{name:/Preview Free/}).click();
    const file=await waiting;const meta=await sharp(await readFile(await file.path())).metadata();assert.ok(Math.abs(meta.width/meta.height-ratio)<0.01,'Downloaded PNG keeps original ratio');
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
    assert.deepEqual(errors,[]);
    const label=`${engine.name()}-${width}-${action}-${mime==='image/png'?'portrait':'landscape'}`;
    await page.screenshot({path:`reports/image-aspect-2026-10-11/${label}.png`,fullPage:true});
    console.log(JSON.stringify({label,input:[source.width,source.height],output:[meta.width,meta.height],ratios}));await context.close();
   }
  } finally {await browser.close();}
 }
} finally {await runtime.close();}
