import assert from 'node:assert/strict';
import { chromium, firefox, webkit } from '@playwright/test';
import { createVerifiedTestUser, prepareImagePremiumTest, grantTestPremium } from '../support/image-premium-test.mjs';
const test = await prepareImagePremiumTest();
try {
 const paid = await createVerifiedTestUser({baseURL:test.baseURL,runtime:test.runtime,label:'cache-paid'});
 const free = await createVerifiedTestUser({baseURL:test.baseURL,runtime:test.runtime,label:'cache-free'});
 await grantTestPremium(test.pool,paid.id);
 for (const [engine,name,viewport] of [[chromium,'desktop',{width:1365,height:900}],[firefox,'firefox',{width:390,height:844}],[webkit,'mobile',{width:320,height:568}]]) {
  const browser=await engine.launch();
  try {
   const context=await browser.newContext({viewport});
   const page=await context.newPage();
   const cookies=user=>user.cookie.split('; ').map(part=>{const i=part.indexOf('=');return {name:part.slice(0,i),value:part.slice(i+1),url:test.baseURL};});
   await context.addCookies(cookies(paid));
   let requests=0; let failBilling=false;
   await page.route('**/api/auth/get-session**',async route=>{await new Promise(r=>setTimeout(r,1200));await route.continue();});
   await page.route('**/api/billing/status',async route=>{requests++;await new Promise(r=>setTimeout(r,1200));if(failBilling) await route.fulfill({status:503,json:{}}); else await route.continue();});
   await page.goto(test.baseURL+'/pricing',{waitUntil:'domcontentloaded'});
   await page.getByRole('status',{name:'Checking your plan',exact:true}).waitFor();
   assert.equal(await page.getByRole('button',{name:/Continue with .* plan/}).count(),0,'unknown account cannot purchase');
   assert.equal(await page.getByText('Sign in to continue',{exact:false}).count(),0,'no false sign-in copy');
   await page.getByRole('heading',{name:'You have Premium',exact:true}).waitFor();
   assert.equal(requests,1,'islands share one billing request');
   assert.equal(await page.getByRole('button',{name:/Continue with .* plan/}).count(),0,'subscriber has no purchase CTA');
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   await page.screenshot({path:'/private/tmp/premium-cache-'+name+'.png',fullPage:true});
   const saved=await page.evaluate(()=>sessionStorage.getItem('premium-billing-display-v1'));
   assert.ok(saved,'display snapshot saved');
   await page.reload();
   await page.getByRole('heading',{name:'You have Premium',exact:true}).waitFor();
   assert.equal(requests,1,'fresh same-account reload avoids duplicate billing fetch');
   await page.evaluate(()=>{const key='premium-billing-display-v1';const saved=JSON.parse(sessionStorage.getItem(key));saved.fetchedAt=Date.now()-31000;sessionStorage.setItem(key,JSON.stringify(saved));});
   failBilling=true;await page.reload();
   await page.getByRole('heading',{name:'You have Premium',exact:true}).waitFor();
   await page.getByRole('button',{name:'Try again',exact:true}).waitFor();
   assert.equal(requests,2,'one background refresh for stale display');
   assert.equal(await page.getByRole('button',{name:/Continue with .* plan/}).count(),0,'failed refresh does not turn paid into free');
   failBilling=false;await page.getByRole('button',{name:'Try again',exact:true}).click();
   await page.getByRole('button',{name:'Try again',exact:true}).waitFor({state:'hidden'});
   assert.equal(requests,3,'retry refreshes once');
   await context.clearCookies();await context.addCookies(cookies(free));
   await page.reload();
   await page.getByText('Signed in as',{exact:false}).waitFor();
   assert.equal(await page.getByRole('heading',{name:'You have Premium',exact:true}).count(),0,'foreign account cache ignored');
   assert.equal(requests,4);
   await page.evaluate(()=>sessionStorage.setItem('premium-billing-display-v1','broken json'));
   await page.reload();await page.getByText('Signed in as',{exact:false}).waitFor();
   assert.equal(requests,5,'malformed cache refetched');
   await context.clearCookies();await page.reload();
   await page.getByRole('button',{name:/Continue with .* plan/}).waitFor();
   assert.equal(await page.evaluate(()=>sessionStorage.getItem('premium-billing-display-v1')),null,'logout clears saved account data');
   console.log(name+': delayed identity, shared request, paid view, warm reload, account isolation, malformed cache, logout and layout pass');
  } finally {await browser.close();}
 }
} finally {await test.close();}
