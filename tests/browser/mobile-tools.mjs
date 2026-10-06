import assert from 'node:assert/strict';
import sharp from 'sharp';
const { chromium, webkit } = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
const browser = await (process.env.BROWSER_ENGINE === "webkit" ? webkit : chromium).launch();
const routes = ['editor','compress-image','compress-image-to-50kb','resize-image','square-image','passport-size-photo','resize-image-1080x1080','resize-image-1080x1920','resize-image-1920x1080','resize-image-512x512','crop-image','crop-image-1x1','crop-image-4x5','crop-image-3x4','crop-image-4x3','crop-image-16x9','crop-image-9x16','adjust-image','brighten-image','darken-image','image-filters','grayscale-image','invert-image','sepia-filter','convert-image','jpg-to-png','png-to-jpg','jpg-to-webp','png-to-webp','webp-to-jpg','webp-to-png','rotate-image','flip-image'];
const extras=['editor','resize-image','compress-image','adjust-image','image-filters','crop-image-9x16','png-to-jpg','rotate-image','square-image'];
const filteredRoutes=process.env.TOOL_ROUTES ? process.env.TOOL_ROUTES.split(',') : routes;
const cases=(process.env.TOOL_EXTRAS_ONLY ? [] : filteredRoutes).map(slug=>({slug,width:390,height:844})).concat((process.env.TOOL_ROUTES ? [] : extras).flatMap(slug=>[{slug,width:320,height:568},{slug,width:667,height:375}]));
const png=await sharp('public/og-image.png').resize(1000).png().toBuffer();
const jpg=await sharp(png).jpeg().toBuffer(),webp=await sharp(png).webp().toBuffer();
for(const {slug,width,height} of cases){
 const page=await browser.newPage({viewport:{width,height},isMobile:true,hasTouch:true,acceptDownloads:true});
 const errors=[];page.on('pageerror',error=>errors.push(error.message));
 await page.goto(`${process.env.BASE_URL??'http://127.0.0.1:4321'}/${slug}`);
 await page.locator('astro-island:not([ssr])').waitFor();
 const format=slug.startsWith('jpg-to')?'jpeg':slug.startsWith('webp-to')?'webp':'png';
 const chooser=page.waitForEvent('filechooser');
 await page.getByRole('button',{name:/^Select /}).click();
 await (await chooser).setFiles({name:`phone.${format}`,mimeType:`image/${format}`,buffer:format==='jpeg'?jpg:format==='webp'?webp:png});
 await page.waitForTimeout(150);
 const isSeparate=slug.includes('-to-')&&!slug.includes('50kb')||['convert-image','rotate-image','flip-image'].includes(slug);
 const preview=page.locator(isSeparate?'[data-gesture-preview]':'canvas').first();await preview.waitFor();
 if(slug==='editor') await page.getByRole('button',{name:'Export (E)',exact:true}).tap();
 if(slug==='rotate-image') await page.locator('[data-transform-action=rotate-right]').tap();
 if(slug==='flip-image') await page.locator('[data-transform-action=flip-horizontal]').tap();
 if(['adjust-image','brighten-image','darken-image'].includes(slug)) await page.locator('input[type=range]:visible').first().fill('25');
 if(slug==='image-filters') await page.getByRole('button',{name:'Vivid',exact:true}).tap();
 const action=page.getByRole('button',{name:/^(Crop image|Compress image|Resize image|Resize to |Create result|Convert to |Rotate image|Flip image)/}).last();
 await action.waitFor();
 const bounds=await action.boundingBox();
 assert.ok(bounds.y>=0&&bounds.y+bounds.height<=height+1,`${slug} main action outside viewport @${width}: ${JSON.stringify(bounds)}`);
 if(await page.locator('aside').count()){
  const panel=await page.locator('aside').boundingBox();assert.ok(panel.height<=height*.34+1,`${slug} panel too large: ${panel.height}`);
 }
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,`${slug} horizontal page overflow`);
 // Trusted two-finger gesture: preview zoom is visual and must not alter output dimensions.
 const box=await preview.boundingBox();const x=box.x+box.width/2,y=isSeparate ? box.y+box.height/2 : Math.max(130,Math.min(height-180,box.y+box.height/2));
 const viewTransform=()=>preview.evaluate((el,separate)=>separate?el.firstElementChild.style.transform:el.parentElement.style.transform,isSeparate);
 const beforeZoom=await viewTransform();
 if(process.env.BROWSER_ENGINE === 'webkit') {
  // WebKit exposes tap only. Inject touch event fixtures into the real native listeners;
  // these are integration checks, not physical iOS gesture validation.
  await preview.evaluate((el,{x,y,separate})=>{
   const surface=separate?el:el.parentElement.parentElement,target=separate?el.firstElementChild:el;
   const fire=(type,points)=>{
    const touches=points.map(([identifier,clientX,clientY])=>({identifier,clientX,clientY,target}));
    const event=new Event(type,{bubbles:true,cancelable:true});
    Object.defineProperties(event,{touches:{value:touches},changedTouches:{value:touches.length?touches:[{identifier:1,clientX:x-45,clientY:y,target},{identifier:2,clientX:x+45,clientY:y,target}]}});
    surface.dispatchEvent(event);
   };
   fire('touchstart',[[1,x-25,y],[2,x+25,y]]);
   fire('touchmove',[[1,x-45,y],[2,x+45,y]]);
   fire('touchend',[]);
  },{x,y,separate:isSeparate});
 } else {
 const cdp=await page.context().newCDPSession(page);
 await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:x-25,y},{x:x+25,y}]});
 await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x-45,y},{x:x+45,y}]});
 await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
 }
 await page.waitForTimeout(30);
 assert.notEqual(await viewTransform(),beforeZoom,`${slug} native pinch must change preview transform`);
 if(['resize-image','compress-image','adjust-image','image-filters','png-to-jpg','rotate-image'].includes(slug)&&width===390) await page.screenshot({path:`/private/tmp/mobile-${slug}.png`});
 await action.tap();
 if(process.env.BROWSER_ENGINE === 'webkit') { await page.waitForTimeout(150); const alerts=await page.getByRole('alert').allTextContents(); if(alerts.length) throw new Error(`${slug}: ${alerts.join('; ')}`); }
 if(slug==='passport-size-photo'){
  await page.waitForTimeout(100);await page.getByRole('button',{name:/^Resize to /}).tap();
 }
 const download=page.getByRole('link',{name:/^Download/}).or(page.getByRole('button',{name:'Download image',exact:true}));await download.waitFor();
 const downloadBounds=await download.boundingBox(); assert.ok(downloadBounds.y>=0&&downloadBounds.y+downloadBounds.height<=height+1,`${slug} download action outside viewport @${width}: ${JSON.stringify(downloadBounds)}`);
 const downloaded=page.waitForEvent('download');await download.tap();const file=await downloaded;
 const output=await sharp(await file.path()).metadata();assert.ok(output.width>0&&output.height>0);
 if(slug.startsWith('resize-image-')){const [w,h]=slug.replace('resize-image-','').split('x').map(Number);assert.equal(output.width,w);assert.equal(output.height,h);}
 assert.deepEqual(errors,[],`${slug} page errors`);
 console.log(`PASS ${slug} ${width}x${height}: compact controls → touch → result → valid download`);
 await page.close();
}
await browser.close();
