// Diagnostic harness; set PLAYWRIGHT_MODULE if Playwright is not installed locally.
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
import fs from 'node:fs/promises';
const browser=await chromium.launch({headless:true});const rows=[];
for(const origin of [process.env.BASE_URL ?? 'http://127.0.0.1:4321'])for(const [width,height] of [[390,844],[375,667],[320,568],[667,375]])for(const slug of ['resize-image','square-image','compress-image','crop-image-1x1']){
 const p=await browser.newPage({viewport:{width,height},isMobile:true,hasTouch:true});await p.goto(`${origin}/${slug}`);await p.locator('astro-island:not([ssr])').first().waitFor({state:'attached',timeout:20000});await p.locator('input[type=file]').first().setInputFiles(`${process.cwd()}/public/og-image.png`);await p.locator('[data-workflow-stage=edit]').waitFor({timeout:10000});
 if(slug==='square-image')await p.getByRole('button',{name:'Fit without cropping',exact:true}).click();
 const name=slug.includes('resize')||slug==='square-image'?'Resize image':slug.includes('compress')?'Compress image':'Apply';const button=p.getByRole('button',{name,exact:true});const before=await button.boundingBox();
 // A normal user scroll: never use locator.click(), scrollIntoView(), or DOM scrollTop to expose the action.
 await p.mouse.move(width/2,height-80);await p.mouse.wheel(0,1800);await p.waitForTimeout(100);const afterWheel=await button.boundingBox();
 const cdp=await p.context().newCDPSession(p);await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:width/2,y:height-90}]});for(let i=1;i<=6;i++)await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:width/2,y:height-90-i*((height-160)/6)}]});await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await p.waitForTimeout(150);const afterTouch=await button.boundingBox();
 const canvas=await p.locator('canvas').first().boundingBox();const reachable=afterTouch.y>=0&&afterTouch.y+afterTouch.height<=height;
 const row={origin,slug,width,height,before,afterWheel,afterTouch,canvas,reachable};rows.push(row);console.log(JSON.stringify(row));
 if(!reachable)await p.screenshot({path:`/private/tmp/blocked-${origin.startsWith('https')?'live':'local'}-${slug}-${width}x${height}.png`});await p.close();
}
await fs.writeFile('/private/tmp/iloveimg-live-reachability.json',JSON.stringify(rows,null,2));await browser.close();const failed=rows.filter(x=>!x.reachable);console.error(`FAIL: ${failed.length}/${rows.length} primary actions remain offscreen after wheel and touch swipe`);process.exitCode=failed.length?1:0;
