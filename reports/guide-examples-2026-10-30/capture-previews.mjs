import { chromium } from '@playwright/test';
import { spawn } from 'node:child_process';
const server=spawn(process.execPath,['tests/e2e/serve.mjs'],{env:{...process.env,E2E_PORT:'4347'},stdio:'ignore'});
let browser;
try {
 browser=await chromium.launch();const page=await browser.newPage();
 await page.route('**/*',r=>r.request().url().startsWith('http://127.0.0.1:4347')?r.continue():r.abort());
 for(let n=0;n<30;n++){try{await page.goto('http://127.0.0.1:4347/guides/crop-vs-resize');break;}catch{await new Promise(r=>setTimeout(r,100));}}
 for(const slug of ['crop-vs-resize','how-to-resize-photo-for-a-form','how-to-compress-an-image-to-100kb']) {
  for(const width of [390,1440]) {
   await page.setViewportSize({width,height:900});await page.goto(`http://127.0.0.1:4347/guides/${slug}`);
   for(const image of await page.locator('[data-guide-worked-example] img').all()){await image.scrollIntoViewIfNeeded();await image.evaluate(i=>i.decode());}
   await page.locator('[data-guide-worked-example]').screenshot({path:`reports/guide-examples-2026-10-30/screenshots/${slug}-${width}.png`});
  }
 }
}finally{await browser?.close();server.kill();}
