// WebKit integration check for the native touch pipeline. Physical iPhone gestures still require device validation.
import assert from 'node:assert/strict';
const { webkit } = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
const browser = await webkit.launch();
for (const slug of ['square-image-cropper', 'crop-image']) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => {
    const clear = CanvasRenderingContext2D.prototype.clearRect;
    CanvasRenderingContext2D.prototype.clearRect = function(x,y,width,height) {
      if (this.canvas === document.querySelectorAll('canvas')[1] && (x || y)) window.__crop = {x,y,width,height};
      return clear.call(this,x,y,width,height);
    };
  });
  await page.goto(`${process.env.BASE_URL ?? 'http://127.0.0.1:4321'}/${slug}?touchdebug=1`);
  await page.locator('astro-island:not([ssr])').waitFor();
  await page.locator('input[type=file]').setInputFiles(process.cwd() + '/public/og-image.png');
  await page.locator('canvas').first().waitFor();
  if(slug === 'crop-image') await page.getByRole('combobox', {name:'Aspect ratio'}).selectOption('1:1');
  const panel = await page.locator('aside').boundingBox();
  assert.ok(panel.height <= 112, `Crop panel must stay compact: ${panel.height}`);
  const original = await page.evaluate(() => window.__crop);
  await page.evaluate(() => {
    const canvas = document.querySelector('canvas'), surface = canvas.parentElement.parentElement;
    const bounds = canvas.getBoundingClientRect(), k = bounds.width/canvas.width, crop=window.__crop;
    const target=canvas;
    const fire=(type, points, ended=false)=> {
      const touches=points.map(([identifier,clientX,clientY])=>({identifier,clientX,clientY,target}));
      const event = new Event(type,{bubbles:true,cancelable:true});
      Object.defineProperties(event,{touches:{value:ended?[]:touches},changedTouches:{value:touches},targetTouches:{value:ended?[]:touches}});
      surface.dispatchEvent(event);
    };
    const x=bounds.x+(crop.x+crop.width/2)*k,y=bounds.y+(crop.y+crop.height/2)*k;
    // Deliberately dispatch start + movement before React can commit drag state.
    fire('touchstart',[[1,x,y]]);fire('touchmove',[[1,x+16,y]]);fire('touchend',[[1,x+16,y]],true);
    window.__fireTouch=fire;
  });
  await page.waitForTimeout(60);
  const moved=await page.evaluate(()=>window.__crop);
  assert.ok(moved.x > original.x, 'Immediate native touch movement must move the frame');
  assert.equal(moved.width, original.width);
  const handle=await page.locator('[data-crop-handle=se]').boundingBox();
  await page.evaluate(({x,y})=>{window.__fireTouch('touchstart',[[2,x,y]]);window.__fireTouch('touchmove',[[2,x-12,y-12]]);window.__fireTouch('touchend',[[2,x-12,y-12]],true);},{x:handle.x+handle.width/2,y:handle.y+handle.height/2});
  await page.waitForTimeout(60);
  assert.ok((await page.evaluate(()=>window.__crop)).width < moved.width, 'Native corner touch must resize');
  await page.screenshot({path: `/private/tmp/${slug}-compact-webkit.png`});
  await page.getByRole('button',{name:'Crop image',exact:true}).tap();
  await page.locator('[data-workflow-stage=result]').waitFor();
  assert.deepEqual(errors,[]);
  console.log(`PASS WebKit native touch + compact panel + crop result: ${slug}`);
  await page.close();
}
await browser.close();
