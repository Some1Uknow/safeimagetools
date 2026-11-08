import {test,expect} from '@playwright/test';
test('staging inquiry submits only email and message to Formspree without loading third-party scripts',async({page})=>{
 let submitted:URLSearchParams|undefined;
 await page.route('https://formspree.io/f/myeeapjd',async route=>{
  expect(route.request().method()).toBe('POST');
  submitted=new URLSearchParams(route.request().postData()??'');
  await route.fulfill({contentType:'text/html',body:'<h1>Inquiry received</h1>'});
 });
 await page.goto('/advertise');
 const inquiry=page.getByRole('form',{name:'Sponsorship inquiry'});
 await expect(inquiry).toHaveAttribute('method','POST');
 await expect(inquiry.getByText(/does not reserve a position/)).toBeVisible();
 await expect(page.locator('script[src*="formspree"]')).toHaveCount(0);
 await inquiry.getByLabel('Your email').fill('inquiry@example.com');
 await inquiry.getByLabel('Your question').fill('Does the square banner rotate on guides?');
 await inquiry.getByRole('button',{name:'Send inquiry'}).click();
 await expect(page.getByRole('heading',{name:'Inquiry received'})).toBeVisible();
 expect(Object.fromEntries(submitted!)).toEqual({email:'inquiry@example.com',message:'Does the square banner rotate on guides?',_gotcha:''});
});
const snapshot={traffic:{available:true,total:3000,updatedAt:'2026-11-01T00:00:00Z',ageSeconds:259200,stale:true,sampled:true,days:Array.from({length:30},(_,i)=>({day:`2026-10-${String(i+1).padStart(2,'0')}`,pageviews:100})),countries:[{country:'US',pageviews:1800,share:.6}]},available:3,total:10,checkoutEnabled:true};
const httpFixture={...snapshot.traffic,maximum:160,minimum:0,start:'2026-10-01',end:'2026-10-31',countryStart:'2026-10-31T00:00:00Z',countryEnd:'2026-11-01T00:00:00Z',countryTotal:3000,days:snapshot.traffic.days.map(d=>({day:d.day,visitors:d.pageviews})),countries:[{country:'US',requests:1800,share:.6}],tier1:{countries:['US','CA','GB','AU','NZ'],requests:1800,share:.6}};
const publicSnapshot={...snapshot,httpTraffic:httpFixture};
test('advertise shows verified snapshot, stale age and exact terms without layout overflow',async({page},testInfo)=>{
 await page.route('**/api/sponsorship/public',route=>route.fulfill({json:publicSnapshot}));
 await page.goto('/advertise');await expect(page.getByText('3,000',{exact:true})).toBeVisible();await expect(page.getByText('(60.0%)',{exact:true})).toBeVisible();await expect(page.getByRole('status').filter({hasText:'Data is stale'})).toBeVisible();await expect(page.getByText('3 of 10 positions available',{exact:true})).toBeVisible();
 await expect(page.getByRole('heading',{level:1})).toHaveText('Put your product beside useful work.');await expect(page.getByText(/renews automatically until cancelled/i)).toBeVisible();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 await page.screenshot({path:testInfo.outputPath('advertise.png'),fullPage:true});
 await expect(page.locator('link[rel=canonical]')).toHaveAttribute('href',/\/advertise$/);
});
test('sold-out page directs to waitlist and never offers checkout',async({page})=>{
 await page.route('**/api/sponsorship/public',route=>route.fulfill({json:{...publicSnapshot,available:0}}));
 await page.goto('/advertise');await expect(page.getByRole('link',{name:'Join the waitlist',exact:true})).toBeVisible();await expect(page.getByText('0 of 10 positions available')).toBeVisible();await expect(page.getByRole('link',{name:'Submit your sponsorship'})).toHaveCount(0);
});
test('API outage does not fabricate a zero or traffic estimate',async({page})=>{
 await page.route('**/api/sponsorship/public',route=>route.fulfill({status:503,json:{error:{message:'Verified data unavailable'}}}));
 await page.goto('/advertise');await expect(page.getByText('Verified data unavailable')).toBeVisible();await expect(page.locator('.sponsor-metric')).toHaveText('—');
});
test('missing HTTP snapshot never substitutes browser pageviews or fabricated country shares',async({page})=>{
 await page.route('**/api/sponsorship/public',route=>route.fulfill({json:{...publicSnapshot,httpTraffic:{available:false}}}));
 await page.goto('/advertise');await expect(page.getByText('HTTP traffic statistics are not yet available. No other dataset is substituted.')).toBeVisible();await expect(page.locator('.sponsor-metric')).toHaveText('—');await expect(page.locator('.sponsor-countries li')).toHaveCount(0);
});
test('portal requires login and is noindex',async({page})=>{
 await page.goto('/advertise/portal');await expect(page.getByRole('link',{name:'Sign in',exact:true}).last()).toBeVisible();await expect(page.locator('meta[name=robots]')).toHaveAttribute('content','noindex,nofollow');await expect(page.getByText('Continue to $39/month checkout')).toHaveCount(0);
});
test('editor, billing and mobile never request a sponsorship',async({page},testInfo)=>{
 let requests=0;await page.route('**/api/sponsorship/serve',route=>{requests++;return route.fulfill({json:{ad:null}});});
 for(const path of ['/resize-image','/pricing','/advertise/portal']){await page.goto(path);await page.waitForTimeout(300);expect(requests).toBe(0);}
 if(testInfo.project.name.includes('mobile')){await page.goto('/guides/how-to-flip-an-image');await page.waitForTimeout(1500);expect(requests).toBe(0);await expect(page.locator('.sponsored-unit')).toHaveCount(0);}
});
test('desktop counts only a visible loaded unit once and suppresses Premium response',async({page},testInfo)=>{
 test.skip(testInfo.project.name.includes('mobile'),'Desktop placement only; mobile exclusion is tested separately.');
 await page.setViewportSize({width:1400,height:900});
 await page.addInitScript(()=>Object.defineProperty(navigator,'webdriver',{get:()=>false}));
 let serves=0,impressions=0,clicks=0;
 await page.route('**/api/sponsorship/serve',route=>{serves++;return route.fulfill({json:{ad:{token:'t'.repeat(43),asset:'/api/sponsorship/asset?token=test'}}});});
 await page.route('**/api/sponsorship/asset?*',route=>route.fulfill({contentType:'image/png',body:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j6xkAAAAASUVORK5CYII=','base64')}));
 await page.route('**/api/sponsorship/impression',route=>{impressions++;return route.fulfill({json:{counted:true}});});
 await page.route('**/api/sponsorship/click',route=>{clicks++;return route.fulfill({json:{url:null}});});
 await page.goto('/guides/how-to-flip-an-image');await expect(page.getByRole('complementary',{name:'Sponsored',exact:true})).toBeVisible();await expect(page.getByRole('button',{name:'Visit sponsor website'})).toBeEnabled();expect(serves).toBe(1);expect(impressions).toBe(1);
 await page.getByRole('button',{name:'Visit sponsor website'}).click();expect(clicks).toBe(1);await page.waitForTimeout(1300);expect(impressions).toBe(1);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 await page.route('**/api/sponsorship/serve',route=>route.fulfill({json:{ad:null}}));await page.reload();await page.waitForTimeout(1500);await expect(page.locator('.sponsored-unit')).toHaveCount(0);
});
test('sold-out advertisers can edit their URL without replacing the banner',async({page})=>{
 const campaign={id:'campaign',revision:1,destination:'https://good.com/',review:'approved',billing_status:'active',paid_until:'2027-01-01T00:00:00Z',cancel_at_period_end:false};
 await page.route('**/api/auth/**',route=>route.fulfill({json:{user:{id:'advertiser',name:'Advertiser',email:'advertiser@test.invalid',emailVerified:true},session:{id:'session',userId:'advertiser',token:'test',expiresAt:'2027-01-01T00:00:00Z'}}}));
 await page.route('**/api/sponsorship/me',route=>route.fulfill({json:{campaign,email:'advertiser@test.invalid',checkoutReserved:true,metrics:{impressions:'10',clicks:'1'},waitlist:null,admin:false}}));
 await page.route('**/api/sponsorship/public',route=>route.fulfill({json:{...publicSnapshot,available:0}}));
 let submitted:Record<string,unknown>|null=null;
 await page.route('**/api/sponsorship/submit',route=>{submitted=route.request().postDataJSON();return route.fulfill({json:{submitted:true}});});
 await page.goto('/advertise/portal');await expect(page.getByRole('heading',{name:'Update your creative'})).toBeVisible();await expect(page.getByText('All positions are occupied')).toHaveCount(0);
 await page.getByLabel('Destination website URL').fill('https://good.com/updated');await page.getByRole('button',{name:'Submit for review',exact:true}).click();await expect.poll(()=>submitted).toEqual({destination:'https://good.com/updated'});
 await page.route('**/api/sponsorship/me',route=>route.fulfill({json:{campaign:{...campaign,billing_status:'none'},email:'advertiser@test.invalid',checkoutReserved:true,metrics:{impressions:'0',clicks:'0'},waitlist:null,admin:false}}));
 await page.reload();await expect(page.getByRole('button',{name:'Continue to $39/month checkout'})).toBeVisible();
});
test('homepage popup keeps the offer readable and the primary action reachable',async({page},testInfo)=>{
 const mobile=testInfo.project.name.includes('mobile');
 await page.setViewportSize(mobile?{width:390,height:568}:{width:1280,height:720});
 await page.route('**/api/sponsorship/public',route=>route.fulfill({json:{...publicSnapshot,httpTraffic:{...httpFixture,tier1:{countries:['US','CA','GB','AU','NZ'],requests:1500,share:.5},countries:['US','IN','GB','CA','DE'].map((country,i)=>({country,requests:600-i*50,share:(600-i*50)/3000}))}}}));
 await page.goto('/');const strip=page.locator('[data-home-sponsors]');await expect(strip).toBeVisible();
 await expect(strip.getByRole('button',{name:/^Sponsor position /})).toHaveCount(10);
 expect(await strip.evaluate(el=>Boolean(el.compareDocumentPosition(document.querySelector('.sit-catalogue-search')!)&Node.DOCUMENT_POSITION_FOLLOWING))).toBe(true);
 await strip.getByRole('button',{name:'Sponsor position 1',exact:true}).click();
 const popup=page.getByRole('dialog');await expect(popup).toBeVisible();await expect(popup).toHaveAttribute('aria-labelledby','sponsor-popup-title');
 await expect(popup.getByRole('heading',{name:'Put your banner in rotation'})).toBeVisible();
 await expect(popup.locator('.sponsor-popup-price')).toContainText('$39');
 await expect(popup.getByText(/Your subscription renews monthly until you cancel/)).toBeVisible();
 await expect(popup.locator('.sponsor-trend')).toBeVisible();
 await expect(popup.locator('.sponsor-countries li')).toHaveCount(5);
 await expect(popup.locator('.sponsor-country-flag')).toHaveCount(5);
 await expect(popup.getByRole('img',{name:'Cloudflare',exact:true})).toBeVisible();
 await expect(popup.getByText('50.0%',{exact:true})).toBeVisible();
 await expect(popup.getByText('3 of 10 positions available',{exact:true})).toBeVisible();
 await expect(popup.getByRole('link',{name:'Apply for a spot',exact:true})).toBeVisible();
 await expect(popup.getByRole('link',{name:'Traffic notes'})).toHaveAttribute('href','/advertise#traffic-methodology');
 await expect(popup.getByRole('link',{name:'Placement rules'})).toHaveAttribute('href','/advertise#sponsorship-rules');
 await expect(popup.getByRole('link',{name:'Billing & refunds'})).toHaveAttribute('href','/advertise#billing-and-refunds');
 await expect(popup.getByText(/share of all 24-hour HTTP requests/)).toBeVisible();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 const dimensions=await popup.evaluate(el=>{const cta=el.querySelector('.sponsor-button')!.getBoundingClientRect();return {scrollHeight:el.scrollHeight,clientHeight:el.clientHeight,overflowY:getComputedStyle(el).overflowY,ctaBottom:cta.bottom,viewportHeight:innerHeight};});
 if(mobile){expect(dimensions.overflowY).toBe('auto');expect(dimensions.scrollHeight).toBeGreaterThan(dimensions.clientHeight);await popup.evaluate(el=>el.scrollTo({top:el.scrollHeight,behavior:'instant'}));const cta=await popup.locator('.sponsor-button').boundingBox();if(!cta)throw new Error('Popup CTA is missing after scrolling.');expect(cta.y).toBeGreaterThanOrEqual(0);expect(cta.y+cta.height).toBeLessThanOrEqual(568);}
 else {expect(dimensions.scrollHeight).toBeLessThanOrEqual(dimensions.clientHeight+2);expect(dimensions.ctaBottom).toBeLessThanOrEqual(dimensions.viewportHeight);}
 await page.screenshot({path:testInfo.outputPath('homepage-sponsorship-popup.png'),fullPage:false});
 await page.keyboard.press('Escape');await expect(popup).not.toBeVisible();await expect(strip.getByRole('button',{name:'Sponsor position 1',exact:true})).toBeFocused();expect(await page.evaluate(()=>document.body.style.overflow)).not.toBe('hidden');
 await page.screenshot({path:testInfo.outputPath('homepage-sponsorship-row.png'),fullPage:false});
});
test('Premium homepage suppresses the sponsor row and performs no home ad request',async({page})=>{
 const id='premium-viewer';
 await page.route('**/api/auth/**',route=>route.fulfill({json:{user:{id,name:'Premium',email:'premium@test.invalid',emailVerified:true},session:{id:'s',userId:id,token:'t',expiresAt:'2027-01-01T00:00:00Z'}}}));
 await page.route('**/api/billing/status',route=>route.fulfill({json:{data:{userId:id,premiumActive:true,plan:'monthly',purchasedCredits:0,aiCreditsRemaining:200,checkoutBlocked:true,checkoutEnabled:true,usage:{total:200,used:0,reserved:0,remaining:200,resetsAt:null}}}}));
 let requested=false;await page.route('**/api/sponsorship/home-slots',route=>{requested=true;return route.fulfill({json:{ads:[]}});});
 await page.goto('/');await expect(page.locator('a[href="/account#premium"]').filter({hasText:'Manage Premium'})).toHaveCount(1);await expect(page.locator('[data-home-sponsors]')).toHaveCount(0);expect(requested).toBe(false);
});
test('homepage paid banners count visible impressions on desktop and disappear below desktop width',async({page},testInfo)=>{
 await page.addInitScript(()=>Object.defineProperty(navigator,'webdriver',{get:()=>false}));
 let issued=0,impressions=0;
 await page.route('**/api/sponsorship/home-slots',route=>{issued++;return route.fulfill({json:{ads:[{position:1,token:'h'.repeat(43),asset:'/api/sponsorship/asset?token=home-test'}]}});});
 await page.route('**/api/sponsorship/asset?*',route=>route.fulfill({contentType:'image/png',body:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j6xkAAAAASUVORK5CYII=','base64')}));
 await page.route('**/api/sponsorship/impression',route=>{impressions++;return route.fulfill({json:{counted:true}});});
 await page.goto('/');await expect(page.locator('[data-home-sponsors]')).toBeVisible();
 if(testInfo.project.name.includes('mobile')){await page.waitForTimeout(1300);expect(issued).toBe(0);expect(impressions).toBe(0);await expect(page.getByRole('button',{name:/^Sponsor position /})).toHaveCount(10);}
 else {await expect(page.getByRole('button',{name:'Visit sponsor in position 1',exact:true})).toBeEnabled();expect(issued).toBe(1);expect(impressions).toBe(1);await page.setViewportSize({width:412,height:800});await expect(page.getByRole('button',{name:'Visit sponsor in position 1',exact:true})).toHaveCount(0);await expect(page.getByRole('button',{name:/^Sponsor position /})).toHaveCount(10);}
});

test('homepage positions are present before JavaScript and account requests',async({browser})=>{
 const context=await browser.newContext({javaScriptEnabled:false});
 const page=await context.newPage();
 await page.goto('/');
 await expect(page.locator('[data-home-sponsors]')).toBeVisible();
 await expect(page.getByRole('button',{name:/^Sponsor position /})).toHaveCount(10);
 await context.close();
});
