import assert from 'node:assert/strict';
import {chromium, webkit} from '@playwright/test';
import {createVerifiedTestUser, prepareImagePremiumTest} from '../support/image-premium-test.mjs';

const runtime=await prepareImagePremiumTest();
try {
 for(const [engine,name] of [[chromium,'chromium'],[webkit,'webkit']]) {
  const user=await createVerifiedTestUser({baseURL:runtime.baseURL,runtime:runtime.runtime,label:`navbar-${name}`});
  const browser=await engine.launch();
  try {
   const context=await browser.newContext({viewport:{width:1365,height:900}});
   const page=await context.newPage();const errors=[];page.on('pageerror',error=>errors.push(error.message));
   await page.goto(`${runtime.baseURL}/resize-image`);
   const nav=page.getByRole('navigation',{name:'Primary',exact:true});
   await nav.getByRole('link',{name:'Login',exact:true}).waitFor();
   assert.equal(await nav.getByRole('link',{name:'Open editor',exact:true}).count(),0);
   const links=nav.locator('a');let visible=[];for(const link of await links.all()){if(await link.isVisible())visible.push(await link.getAttribute('href'));}
   assert.deepEqual(visible.slice(1,5),['/editor','/resize-image','/compress-image','/crop-image']);
   assert.equal(await nav.getByRole('link',{name:'Resize image',exact:true}).getAttribute('aria-current'),'page');
   const tools=nav.locator('[data-tools-navigation]');
   await tools.locator('summary').focus();await page.keyboard.press('Enter');
   assert.equal(await tools.getAttribute('open'),'');
   await tools.getByRole('link',{name:'Background Remover',exact:true}).waitFor();
   await page.keyboard.press('Escape');assert.equal(await tools.getAttribute('open'),null);
   assert.equal(await tools.locator('summary').evaluate(el=>el===document.activeElement),true);
   for(const width of [1365,1024,768,390,320]) {
    await page.setViewportSize({width,height:900});
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,`${name} navbar fits ${width}px`);
    await tools.locator('summary').click();
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,`${name} tools menu fits ${width}px`);
    await page.keyboard.press('Escape');
   }
   for(const [width,layout] of [[1365,'desktop'],[320,'mobile']]){await page.setViewportSize({width,height:900});await page.screenshot({path:`reports/navbar-2026-10-10/guest-${name}-${layout}.png`});}
   await context.addCookies(user.cookie.split('; ').map(part=>{const index=part.indexOf('=');return {name:part.slice(0,index),value:part.slice(index+1),url:runtime.baseURL};}));
   await page.goto(`${runtime.baseURL}/resize-image`);
   const account=nav.getByLabel('Your account',{exact:true});await account.waitFor();
   for(const [width,layout] of [[1365,'desktop'],[320,'mobile']]) {
    await page.setViewportSize({width,height:900});await account.click();
    await nav.getByText(user.email,{exact:true}).waitFor();
    assert.equal(await nav.getByRole('link',{name:'Account settings',exact:true}).getAttribute('href'),'/account');
    assert.equal(await nav.getByRole('link',{name:'Premium plans',exact:true}).getAttribute('href'),'/pricing');
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
    await page.screenshot({path:`reports/navbar-2026-10-10/account-${name}-${layout}.png`});
    await page.keyboard.press('Escape');assert.equal(await account.locator('..').getAttribute('open'),null);
   }
   await account.click();await page.mouse.click(5,450);assert.equal(await account.locator('..').getAttribute('open'),null,'outside click closes account');
   // Sign out this test account only; no navigation should discard a user's editor state.
   await account.click();await nav.getByRole('button',{name:'Log out',exact:true}).click();
   await nav.getByRole('link',{name:'Login',exact:true}).waitFor();
   assert.equal(new URL(page.url()).pathname,'/resize-image');
   assert.deepEqual(errors,[]);
   console.log(`${name}: ordering, active link, menus, five widths, account and real sign-out pass`);
   await context.close();
  } finally {await browser.close();}
 }
} finally {await runtime.close();}
