import assert from 'node:assert/strict';
import { chromium, webkit } from '@playwright/test';
import { createVerifiedTestUser, prepareImagePremiumTest } from '../support/image-premium-test.mjs';

const test = await prepareImagePremiumTest();
try {
  const user = await createVerifiedTestUser({baseURL:test.baseURL,runtime:test.runtime,label:"ui-audit"});
  for (const [engine, name, viewport] of [[chromium, 'desktop', {width:1365,height:900}], [webkit, 'mobile', {width:320,height:568}]]) {
    const browser = await engine.launch();
    try {
      const page = await browser.newPage({viewport});
      await page.route('**/api/billing/plans', route => route.fulfill({json:{data:{checkoutEnabled:true}}}));
      await page.goto(`${test.baseURL}/pricing`);
      const yearly = page.getByRole('button',{name:'Yearly Save 16.3%',exact:true});
      await yearly.waitFor();
      await yearly.click();
      assert.equal(await yearly.getAttribute('aria-pressed'),'true');
      assert.ok(await page.getByText('Billed annually at $19.99',{exact:true}).isVisible());
      assert.ok(await page.getByText('$1.67',{exact:false}).isVisible());
      assert.equal(await page.getByRole('dialog').count(),0,'pricing has no popup step');
      await page.getByRole('button',{name:'Monthly',exact:true}).click();
      assert.ok(await page.getByRole('button',{name:'Subscribe to monthly plan',exact:true}).isVisible());
      assert.ok(await page.getByText('$1.99',{exact:false}).first().isVisible());
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'pricing fits viewport');
      await page.reload();
      await page.getByRole('button',{name:'Subscribe to monthly plan',exact:true}).waitFor();
      await yearly.click();
      await page.screenshot({path:`reports/premium-ui-audit-2026-10-10/pricing-${name}.png`,fullPage:true});
      await page.goto(`${test.baseURL}/sign-in`);
      await page.getByRole('heading',{name:'Sign in',exact:true}).waitFor();
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'login fits viewport');
      await page.screenshot({path:`reports/premium-ui-audit-2026-10-10/login-${name}.png`,fullPage:true});
      await page.context().addCookies(user.cookie.split('; ').map(part => {const index = part.indexOf('='); return {name:part.slice(0,index),value:part.slice(index+1),url:test.baseURL};}));
      await page.goto(`${test.baseURL}/pricing`);
      await page.getByText('Signed in as', {exact:false}).waitFor();
      await page.screenshot({path:`reports/premium-ui-audit-2026-10-10/pricing-signed-in-${name}.png`,fullPage:true});
      await page.unroute('**/api/billing/plans');
      await page.goto(`${test.baseURL}/pricing`);
      await page.getByText('Checkout is temporarily unavailable.',{exact:false}).waitFor();
      assert.equal(await page.getByRole('button',{name:'Subscribe to yearly plan',exact:true}).isDisabled(),true,'real disabled catalog blocks purchase');
      console.log(`${name}: pricing fits; inline cadence, saved selection, no popup and disabled checkout pass`);
    } finally {await browser.close();}
  }
} finally {await test.close();}
