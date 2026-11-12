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
const freeHomeSlots=Array.from({length:10},(_,i)=>({position:i+1,state:'free'}));
test('advertise shows verified snapshot, stale age and exact terms without layout overflow',async({page},testInfo)=>{
 await page.route('**/api/sponsorship/public',route=>route.fulfill({json:publicSnapshot}));
 await page.goto('/advertise');await expect(page.getByText('3,000',{exact:true})).toBeVisible();await expect(page.getByText('(60.0%)',{exact:true})).toBeVisible();await expect(page.getByRole('status').filter({hasText:'Data is stale'})).toBeVisible();await expect(page.getByText('3 of 10 positions available',{exact:true})).toBeVisible();
 await expect(page.getByRole('heading',{level:1})).toHaveText('Advertise on SafeImageTools');await expect(page.getByText(/billed monthly for up to 3 years; the term then ends/i)).toBeVisible();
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
 await page.goto('/advertise/portal');await expect(page.getByRole('link',{name:'Sign in',exact:true}).last()).toBeVisible();await expect(page.locator('meta[name=robots]')).toHaveAttribute('content','noindex,nofollow');await expect(page.getByText('Continue to $39.99/month checkout')).toHaveCount(0);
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
 const campaign={id:'campaign',revision:1,destination:'https://good.com/',product_name:'Good Widget',contact_name:'Jo Lee',contact_email:'jo@good.com',review:'approved',billing_status:'active',paid_until:'2027-01-01T00:00:00Z',cancel_at_period_end:false};
 await page.route('**/api/auth/**',route=>route.fulfill({json:{user:{id:'advertiser',name:'Advertiser',email:'advertiser@test.invalid',emailVerified:true},session:{id:'session',userId:'advertiser',token:'test',expiresAt:'2027-01-01T00:00:00Z'}}}));
 await page.route('**/api/sponsorship/me',route=>route.fulfill({json:{campaign,email:'advertiser@test.invalid',checkoutReserved:true,metrics:{impressions:'10',clicks:'1'},waitlist:null,admin:false}}));
 await page.route('**/api/sponsorship/public',route=>route.fulfill({json:{...publicSnapshot,available:0}}));
 let submitted:Record<string,unknown>|null=null,submitStatus=200;
 await page.route('**/api/sponsorship/submit',route=>{submitted=route.request().postDataJSON();return submitStatus===200?route.fulfill({json:{submitted:true}}):route.fulfill({status:503,json:{error:{message:'Sponsorship is temporarily unavailable. Please try again later.'}}});});
 await page.goto('/advertise/portal');await expect(page.getByRole('heading',{name:'Update your creative'})).toBeVisible();await expect(page.getByText('All positions are occupied')).toHaveCount(0);
 await page.getByLabel('Product name').fill('Good Widget Renamed');await page.getByLabel('Destination website URL').fill('https://good.com/updated');await page.getByRole('button',{name:'Update',exact:true}).click();await expect.poll(()=>submitted).toEqual({destination:'https://good.com/updated',productName:'Good Widget Renamed'});await expect(page.getByRole('status').filter({hasText:'Update successful.'})).toContainText('if they pass');await expect(page.getByRole('status').filter({hasText:'Update successful.'})).toContainText('about 15 minutes');
 submitStatus=503;await page.getByLabel('Product name').fill('Good Widget Renamed');await page.getByLabel('Destination website URL').fill('https://good.com/updated');await page.getByRole('button',{name:'Update',exact:true}).click();await expect(page.getByRole('status').filter({hasText:'temporarily unavailable'})).toBeVisible();await expect(page.getByRole('status').filter({hasText:'Update successful.'})).toHaveCount(0);
 await page.route('**/api/sponsorship/me',route=>route.fulfill({json:{campaign:{...campaign,billing_status:'none'},email:'advertiser@test.invalid',checkoutReserved:true,metrics:{impressions:'0',clicks:'0'},waitlist:null,admin:false}}));
 await page.reload();await expect(page.getByRole('button',{name:'Continue to $39.99/month checkout'})).toBeVisible();
});
test('portal fits a non-square replacement inside a padded 300 by 300 banner before upload',async({page})=>{
 const campaign={id:'campaign',revision:1,destination:'https://good.com/',product_name:'Good Widget',review:'approved',billing_status:'active',paid_until:'2027-01-01T00:00:00Z',cancel_at_period_end:false};
 await page.route('**/api/auth/**',route=>route.fulfill({json:{user:{id:'advertiser',name:'Advertiser',email:'advertiser@test.invalid',emailVerified:true},session:{id:'session',userId:'advertiser',token:'test',expiresAt:'2027-01-01T00:00:00Z'}}}));
 await page.route('**/api/sponsorship/me',route=>route.fulfill({json:{campaign,email:'advertiser@test.invalid',checkoutReserved:true,metrics:{impressions:'0',clicks:'0'},waitlist:null,admin:false}}));
 await page.route('**/api/sponsorship/public',route=>route.fulfill({json:{...publicSnapshot,available:9}}));
 const submitted:Record<string,unknown>[]=[];
 const sharp=(await import('sharp')).default;
 await page.route('**/api/sponsorship/submit',async route=>{submitted.push(route.request().postDataJSON());await route.fulfill({json:{submitted:true}});});
 await page.goto('/advertise/portal');
 const source=Buffer.from('<svg width="600" height="400"><rect width="600" height="400" fill="#222222"/><rect width="30" height="30" fill="#ff0000"/><rect x="570" width="30" height="30" fill="#00cc00"/><rect y="370" width="30" height="30" fill="#0000ff"/><rect x="570" y="370" width="30" height="30" fill="#ffff00"/></svg>');
 const banner=await sharp(source).png().toBuffer();
 await page.locator('input[name="banner"]').setInputFiles({name:'banner.png',mimeType:'image/png',buffer:banner});
 await expect(page.getByRole('status').filter({hasText:'This image isn’t 1:1.'})).toBeVisible();
 await expect(page.locator('.sponsor-banner-preview')).toHaveJSProperty('naturalWidth',300);
 await expect(page.locator('.sponsor-banner-preview')).toHaveJSProperty('naturalHeight',300);
 await page.getByRole('button',{name:'Update',exact:true}).click();
 await expect.poll(()=>submitted.length).toBe(1);
 expect(submitted[0].mime).toBe('image/png');
 const shownPng=await page.locator('.sponsor-banner-preview').evaluate(async image=>{const response=await fetch((image as HTMLImageElement).src);let binary='';for(const byte of new Uint8Array(await response.arrayBuffer()))binary+=String.fromCharCode(byte);return btoa(binary);});
 expect(shownPng).toBe(submitted[0].banner);
 const output=Buffer.from(String(submitted[0].banner),'base64');
 expect(output.length).toBeLessThanOrEqual(512*1024);
 const metadata=await sharp(output).metadata();
 expect(metadata).toMatchObject({format:'png',width:300,height:300});
 const {data:pixels,info}=await sharp(output).raw().toBuffer({resolveWithObject:true});
 const pixel=(x:number,y:number)=>Array.from(pixels.subarray((y*info.width+x)*info.channels,(y*info.width+x)*info.channels+info.channels));
 for(const edge of [[5,150],[294,150],[150,5],[150,294]])expect(pixel(edge[0],edge[1])[3]).toBe(0);
 expect(pixel(78,103)[0]).toBeGreaterThan(220);
 expect(pixel(222,103)[1]).toBeGreaterThan(160);
 expect(pixel(78,196)[2]).toBeGreaterThan(220);
 expect(pixel(222,196)[0]).toBeGreaterThan(220);
 expect(pixel(222,196)[1]).toBeGreaterThan(220);
 await expect(page.getByRole('status').filter({hasText:'Update successful.'})).toContainText('Safety checks are processing');

 const jpegSource=Buffer.from('<svg width="600" height="400"><rect width="600" height="400" fill="#222222"/><rect width="40" height="40" fill="#ff0000"/><rect x="560" width="40" height="40" fill="#00cc00"/><rect y="360" width="40" height="40" fill="#0000ff"/><rect x="560" y="360" width="40" height="40" fill="#ffff00"/></svg>');
 const jpegBanner=await sharp(jpegSource).jpeg().toBuffer();
 await page.locator('input[name="banner"]').setInputFiles({name:'banner.jpg',mimeType:'image/jpeg',buffer:jpegBanner});
 await expect(page.getByRole('status').filter({hasText:'This image isn’t 1:1.'})).toBeVisible();
 await expect(page.locator('.sponsor-banner-preview')).toHaveJSProperty('naturalWidth',300);
 await expect(page.locator('.sponsor-banner-preview')).toHaveJSProperty('naturalHeight',300);
 await page.getByRole('button',{name:'Update',exact:true}).click();
 await expect.poll(()=>submitted.length).toBe(2);
 expect(submitted[1].mime).toBe('image/jpeg');
 const shownJpeg=await page.locator('.sponsor-banner-preview').evaluate(async image=>{const response=await fetch((image as HTMLImageElement).src);let binary='';for(const byte of new Uint8Array(await response.arrayBuffer()))binary+=String.fromCharCode(byte);return btoa(binary);});
 expect(shownJpeg).toBe(submitted[1].banner);
 const jpegOutput=Buffer.from(String(submitted[1].banner),'base64');
 expect(jpegOutput.length).toBeLessThanOrEqual(512*1024);
 expect(await sharp(jpegOutput).metadata()).toMatchObject({format:'jpeg',width:300,height:300});
 const {data:jpegPixels,info:jpegInfo}=await sharp(jpegOutput).raw().toBuffer({resolveWithObject:true});
 const jpegPixel=(x:number,y:number)=>Array.from(jpegPixels.subarray((y*jpegInfo.width+x)*jpegInfo.channels,(y*jpegInfo.width+x)*jpegInfo.channels+jpegInfo.channels));
 for(const edge of [[5,150],[294,150],[150,5],[150,294]])expect(jpegPixel(edge[0],edge[1]).every(channel=>channel>=245)).toBe(true);
 expect(jpegPixel(79,104)[0]).toBeGreaterThan(150);
 expect(jpegPixel(221,104)[1]).toBeGreaterThan(140);
 expect(jpegPixel(79,196)[2]).toBeGreaterThan(140);
 expect(jpegPixel(221,196)[0]).toBeGreaterThan(150);
 expect(jpegPixel(221,196)[1]).toBeGreaterThan(150);
});
test('homepage popup presents the ad form and keeps traffic optional',async({page},testInfo)=>{
 const mobile=testInfo.project.name.includes('mobile');
 await page.setViewportSize(mobile?{width:390,height:568}:{width:1280,height:720});
 await page.addInitScript(()=>Object.defineProperty(navigator,'webdriver',{get:()=>false}));
 await page.route('**/api/auth/**',route=>route.fulfill({json:{user:null,session:null}}));
 await page.route('**/api/sponsorship/home-slots',route=>route.fulfill({json:{ads:[],slots:freeHomeSlots}}));
 await page.route('**/api/sponsorship/public',route=>route.fulfill({json:publicSnapshot}));
 await page.goto('/');
 const trigger=page.getByRole('button',{name:'Sponsor position 1',exact:true});await trigger.click();
 const popup=page.getByRole('dialog');await expect(popup).toBeVisible();
 await expect(popup.getByRole('heading',{name:'Sponsor a position'})).toBeVisible();
 await expect(popup.getByLabel('Website link')).toBeVisible();
 await expect(popup.getByLabel('Square banner')).toBeVisible();
 await expect(popup.getByText('sign in to continue',{exact:true})).toBeVisible();
 await expect(popup.getByRole('button',{name:'Continue to payment · $39.99/month'})).toBeDisabled();
 await expect(popup.getByText('Checkout is currently unavailable.',{exact:true})).toHaveCount(0);
 await expect(popup.locator('.sponsor-trend')).not.toBeVisible();
 await popup.getByText('View traffic',{exact:true}).click();await expect(popup.locator('.sponsor-trend')).toBeVisible();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 const cta=popup.getByRole('button',{name:'Continue to payment · $39.99/month'});await cta.scrollIntoViewIfNeeded();
 const bounds=await cta.boundingBox();expect(bounds).not.toBeNull();expect(bounds!.y).toBeGreaterThanOrEqual(0);expect(bounds!.y+bounds!.height).toBeLessThanOrEqual(mobile?568:720);
 await page.screenshot({path:testInfo.outputPath('homepage-sponsorship-form.png')});
 await page.keyboard.press('Escape');await expect(popup).not.toBeVisible();await expect(trigger).toBeFocused();
});
test('sponsorship information stays open through an account outage and checkout recovers after retry',async({page})=>{
 await page.route('**/api/auth/**',route=>route.fulfill({status:503,json:{error:{message:'temporary auth outage'}}}));
 await page.route('**/api/sponsorship/public',route=>route.fulfill({status:503,json:{error:{message:'temporary sponsorship outage'}}}));
 await page.goto('/?sponsor=1');
 const popup=page.getByRole('dialog');await expect(popup).toBeVisible();
 await expect(popup.getByRole('heading',{name:'Sponsor a position'})).toBeVisible();
 await expect(popup.getByText(/could not verify your account/i)).toBeVisible();
 await expect(popup.getByRole('button',{name:'Continue to payment · $39.99/month'})).toBeDisabled();
 await expect(popup.getByText('Availability is temporarily unavailable.')).toBeVisible();
 await expect(popup.getByText(/of 10 positions available/)).toHaveCount(0);
});
test('billing and availability outages show retry states and never enable checkout',async({page})=>{
 const id='retry-advertiser';let billingRequests=0,sponsorRequests=0;
 await page.route('**/api/auth/**',route=>route.fulfill({json:{user:{id,name:'Advertiser',email:'advertiser@test.invalid',emailVerified:true},session:{id:'s',userId:id,token:'t',expiresAt:'2027-01-01T00:00:00Z'}}}));
 await page.route('**/api/billing/status',route=>{billingRequests++;return route.fulfill({status:503,json:{error:{message:'billing outage'}}});});
 await page.route('**/api/sponsorship/public',route=>{sponsorRequests++;return route.fulfill({status:503,json:{error:{message:'sponsorship outage'}}});});
 await page.goto('/?sponsor=1');const popup=page.getByRole('dialog');await expect(popup).toBeVisible();
 await expect(popup.getByText(/could not verify your billing status/i)).toBeVisible();
 await expect(popup.getByText('Availability is temporarily unavailable.')).toBeVisible();
 const checkout=popup.getByRole('button',{name:'Continue to payment · $39.99/month'});await expect(checkout).toBeDisabled();
 await popup.getByRole('button',{name:'Retry billing check'}).click();
 await expect.poll(()=>billingRequests).toBeGreaterThanOrEqual(2);await expect.poll(()=>sponsorRequests).toBeGreaterThanOrEqual(2);
 await expect(checkout).toBeDisabled();
});
test('popup handles a simulated sponsor availability request timeout',async({page})=>{
 await page.addInitScript(()=>{const timeout=AbortSignal.timeout.bind(AbortSignal);AbortSignal.timeout=milliseconds=>timeout(Math.min(milliseconds,25));});
 await page.route('**/api/sponsorship/public',async route=>{await new Promise(resolve=>setTimeout(resolve,100));try{await route.fulfill({json:publicSnapshot});}catch{/* The simulated client timeout already aborted this response. */}});
 await page.goto('/?sponsor=1');const popup=page.getByRole('dialog');await expect(popup).toBeVisible();
 await expect(popup.getByText('Availability is temporarily unavailable.')).toBeVisible();
 await expect(popup.getByRole('button',{name:'Retry availability'})).toBeVisible();
 await expect(popup.getByRole('button',{name:'Continue to payment · $39.99/month'})).toBeDisabled();
});
test('Premium homepage suppresses the sponsor row and performs no home ad request',async({page})=>{
 const id='premium-viewer';
 await page.route('**/api/auth/**',route=>route.fulfill({json:{user:{id,name:'Premium',email:'premium@test.invalid',emailVerified:true},session:{id:'s',userId:id,token:'t',expiresAt:'2027-01-01T00:00:00Z'}}}));
 await page.route('**/api/billing/status',route=>route.fulfill({json:{data:{userId:id,premiumActive:true,plan:'monthly',purchasedCredits:0,aiCreditsRemaining:200,checkoutBlocked:true,checkoutEnabled:true,usage:{total:200,used:0,reserved:0,remaining:200,resetsAt:null}}}}));
 let requested=false;await page.route('**/api/sponsorship/home-slots',route=>{requested=true;return route.fulfill({json:{ads:[]}});});
 await page.goto('/');await expect(page.locator('a[href="/account#premium"]').filter({hasText:'Manage Premium'})).toHaveCount(1);await expect(page.locator('[data-home-sponsors]')).toHaveCount(0);expect(requested).toBe(false);
});
test('homepage never presents unknown inventory as available positions',async({page})=>{
 await page.addInitScript(()=>Object.defineProperty(navigator,'webdriver',{get:()=>false}));
 await page.route('**/api/auth/**',route=>route.fulfill({json:{user:null,session:null}}));
 let requests=0;
 await page.route('**/api/sponsorship/home-slots',route=>{requests++;return route.fulfill({status:503,json:{error:{message:'temporarily unavailable'}}});});
 await page.goto('/');
 await expect(page.locator('.home-sponsor-box.is-inventory-unknown')).toHaveCount(10);
 await expect(page.getByRole('status',{name:'Sponsor position 1 availability unavailable'})).toBeVisible();
 await expect(page.locator('.home-sponsor-box.is-inventory-unknown').first()).toHaveText('Unavailable');
 await expect(page.locator('.home-sponsor-loading-spinner')).toHaveCount(0);
 await expect(page.getByRole('button',{name:/^Sponsor position /})).toHaveCount(0);
 expect(requests).toBe(1);
});
test('homepage stays neutral when the account check fails before inventory loads',async({page})=>{
 await page.route('**/api/auth/**',route=>route.fulfill({status:502,json:{error:{message:'temporary staging outage'}}}));
 let requests=0;
 await page.route('**/api/sponsorship/home-slots',route=>{requests++;return route.fulfill({json:{ads:[],slots:freeHomeSlots}});});
 await page.goto('/');
 await expect(page.locator('.home-sponsor-box.is-inventory-unknown')).toHaveCount(10);
 await expect(page.getByRole('status',{name:'Sponsor position 1 availability unavailable'})).toBeVisible();
 await expect(page.getByRole('button',{name:/^Sponsor position /})).toHaveCount(0);
 expect(requests).toBe(0);
});
test('homepage suppresses paid delivery while a subscription record is stale',async({page})=>{
 const id='stale-subscription-viewer';
 await page.route('**/api/auth/**',route=>route.fulfill({json:{user:{id,name:'Account holder',email:'account@test.invalid',emailVerified:true},session:{id:'s',userId:id,token:'t',expiresAt:'2027-01-01T00:00:00Z'}}}));
 await page.route('**/api/billing/status',route=>route.fulfill({json:{data:{userId:id,premiumActive:false,subscriptionState:'active',accessFresh:false,plan:'yearly',paidThrough:'2027-10-11T11:06:34.809Z',cancelAtPeriodEnd:true,checkoutBlocked:true,checkoutEnabled:true,purchasedCredits:0,aiCreditsRemaining:0,usage:{total:0,used:0,reserved:0,remaining:0}}}}));
 let requested=false;await page.route('**/api/sponsorship/home-slots',route=>{requested=true;return route.fulfill({json:{ads:[]}});});
 await page.goto('/');await expect(page.locator('[data-home-sponsors]')).toBeVisible();await expect(page.locator('.home-sponsor-box.is-inventory-unknown')).toHaveCount(10);await expect(page.getByRole('button',{name:/^Sponsor position /})).toHaveCount(0);expect(requested).toBe(false);
});
test('homepage paid banners stay visible and clickable across screen widths',async({page})=>{
 await page.addInitScript(()=>Object.defineProperty(navigator,'webdriver',{get:()=>false}));
 let issued=0,impressions=0;
 await page.route('**/api/sponsorship/home-slots',route=>{issued++;return route.fulfill({json:{ads:[{position:1,productName:'Acme Tools',token:'h'.repeat(43),asset:'/api/sponsorship/asset?token=home-test'}],slots:[{position:1,state:'published'},...freeHomeSlots.slice(1)]}});});
 await page.route('**/api/sponsorship/asset?*',route=>route.fulfill({contentType:'image/png',body:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j6xkAAAAASUVORK5CYII=','base64')}));
 await page.route('**/api/sponsorship/impression',route=>{impressions++;return route.fulfill({json:{counted:true}});});
 await page.route('**/api/sponsorship/click',route=>route.fulfill({json:{url:'https://example.com/sponsor'}}));
 await page.context().route('https://example.com/sponsor',route=>route.fulfill({body:'Sponsor destination'}));
 await page.goto('/');await expect(page.locator('[data-home-sponsors]')).toBeVisible();
 await expect(page.getByRole('button',{name:'Acme Tools (sponsor, opens in a new tab)',exact:true})).toBeEnabled();
 expect(issued).toBe(1);expect(impressions).toBe(1);
 const tile=page.getByRole('button',{name:'Acme Tools (sponsor, opens in a new tab)',exact:true});
 for(const width of [1440,1280,1024,768,390,320]){
  await page.setViewportSize({width,height:800});
  await expect(tile).toBeVisible();await expect(tile).toBeEnabled();
  await expect(page.getByRole('button',{name:/^Sponsor position /})).toHaveCount(9);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 }
 expect(issued).toBe(1);expect(impressions).toBe(1);
 const opened=page.waitForEvent('popup');await tile.click();const sponsor=await opened;
 await expect(sponsor).toHaveURL('https://example.com/sponsor');expect(await sponsor.evaluate(()=>window.opener)).toBeNull();
 expect(new URL(page.url()).pathname).toBe('/');await sponsor.close();
});

test('homepage distinguishes reservations, paid verification and safe published creative',async({page})=>{
 await page.addInitScript(()=>Object.defineProperty(navigator,'webdriver',{get:()=>false}));
 let assets=0;
 const slots=[{position:1,state:'reserved'},{position:2,state:'published'},{position:3,state:'verifying',productName:'Northstar Compressor'},{position:4,state:'reserved'},{position:5,state:'reserved'},...Array.from({length:5},(_,i)=>({position:i+6,state:'free'}))];
 const sharp=(await import('sharp')).default;
 const creative=await sharp({create:{width:300,height:300,channels:3,background:'#4264d8'}}).png().toBuffer();
 await page.route('**/api/sponsorship/home-slots',route=>route.fulfill({json:{ads:[{position:2,productName:'Approved Sponsor',token:'a'.repeat(43),asset:'/api/sponsorship/asset?token=approved'}],slots}}));
 await page.route('**/api/sponsorship/asset?*',route=>{assets++;return route.fulfill({contentType:'image/png',body:creative});});
 await page.route('**/api/sponsorship/impression',route=>route.fulfill({json:{counted:true}}));
 await page.goto('/');
 await expect(page.getByRole('note',{name:'Sponsor position 1 is reserved'})).toBeVisible();
 await expect(page.getByRole('button',{name:'Sponsor position 1',exact:true})).toHaveCount(0);
 const reserved=page.getByRole('note',{name:'Sponsor position 1 is reserved'});
 await expect(reserved).toHaveCSS('background-image','none');
 await expect(page.getByRole('button',{name:'Approved Sponsor (sponsor, opens in a new tab)',exact:true})).toBeEnabled();
 await expect(page.locator('.home-sponsor-box.is-published img')).toHaveJSProperty('naturalWidth',300);
 await expect(page.locator('.home-sponsor-box.is-published img')).toHaveJSProperty('naturalHeight',300);
 const verifying=page.getByRole('note',{name:'Northstar Compressor — URL verification in progress'});
 await expect(verifying).toBeVisible();
 await expect(verifying.getByText('Northstar Compressor',{exact:true})).toBeVisible();
 await expect(verifying.locator('.home-sponsor-lettermark')).toHaveText('NC');
 await expect(verifying.getByText('Verifying',{exact:true})).toBeVisible();
 await expect(verifying.locator('button, a')).toHaveCount(0);
 await expect(page.locator('.home-sponsor-box.is-verifying img')).toHaveCount(0);
 await expect(page.getByRole('note',{name:'Sponsor position 4 is reserved'})).toBeVisible();
 await expect(page.getByRole('note',{name:'Sponsor position 5 is reserved'})).toBeVisible();
 await expect(page.getByRole('button',{name:'Sponsor position 3',exact:true})).toHaveCount(0);
 expect(assets).toBe(1);
 for(const width of [1440,1024,768,390,320]){
  await page.setViewportSize({width,height:800});
  await expect(verifying).toBeVisible();
  const brandHeight=await verifying.locator('.home-sponsor-brand').evaluate(el=>el.getBoundingClientRect().height);
  expect(brandHeight).toBeGreaterThan(8);
  await expect(page.locator('.home-sponsors-row > .home-sponsor-box')).toHaveCount(10);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 }
});
test('homepage loads its ad when a background tab becomes visible',async({page})=>{
 await page.addInitScript(()=>{
  Object.defineProperty(navigator,'webdriver',{get:()=>false});
  let visibility='hidden';
  Object.defineProperty(document,'visibilityState',{get:()=>visibility});
  window.addEventListener('test-show-tab',()=>{visibility='visible';document.dispatchEvent(new Event('visibilitychange'));});
 });
 let issued=0;
 await page.route('**/api/sponsorship/home-slots',route=>{issued++;return route.fulfill({json:{ads:[{position:1,productName:'Background Sponsor',token:'b'.repeat(43),asset:'/brand/cloudflare/cloudflare-wordmark.png'}],slots:[{position:1,state:'published'},...freeHomeSlots.slice(1)]}});});
 await page.route('**/api/sponsorship/impression',route=>route.fulfill({json:{counted:true}}));
 await page.goto('/');
 await page.locator('astro-island[component-url*="HomeSponsorStrip"]:not([ssr])').waitFor();
 expect(issued).toBe(0);
 await page.evaluate(()=>window.dispatchEvent(new Event('test-show-tab')));
 await expect(page.getByRole('button',{name:'Background Sponsor (sponsor, opens in a new tab)',exact:true})).toBeEnabled();
 expect(issued).toBeGreaterThan(0);
});

test('homepage inventory remains neutral before JavaScript and account requests',async({browser})=>{
 const context=await browser.newContext({javaScriptEnabled:false});
 const page=await context.newPage();
 await page.goto('/');
 await expect(page.locator('[data-home-sponsors]')).toBeVisible();
 await expect(page.locator('.home-sponsor-box.is-inventory-unknown')).toHaveCount(10);
 await expect(page.locator('.home-sponsor-loading-spinner')).toHaveCount(10);
 await expect(page.getByRole('status',{name:'Sponsor position 1 availability loading'})).toBeVisible();
 await expect(page.getByRole('button',{name:/^Sponsor position /})).toHaveCount(0);
 await context.close();
});

test('homepage inventory loading spinner stays centered and respects reduced motion',async({page})=>{
 await page.addInitScript(()=>Object.defineProperty(navigator,'webdriver',{get:()=>false}));
 let releaseInventory!:()=>void;
 const inventoryResponse=new Promise<void>(resolve=>{releaseInventory=resolve;});
 await page.route('**/api/sponsorship/home-slots',async route=>{
  await inventoryResponse;
  await route.fulfill({json:{ads:[],slots:freeHomeSlots}});
 });
 await page.goto('/');
 try{
  const boxes=page.locator('.home-sponsor-box.is-inventory-unknown');
  await expect(boxes).toHaveCount(10);
  await expect(page.getByRole('status',{name:'Sponsor position 1 availability loading'})).toBeVisible();
  const spinner=page.locator('.home-sponsor-loading-spinner').first();
  await expect(spinner).toBeVisible();
  const geometry=await spinner.evaluate(el=>{
   const element=el as HTMLElement;
   const spinnerRect=el.getBoundingClientRect(),boxRect=el.parentElement!.getBoundingClientRect();
   return{width:element.offsetWidth,height:element.offsetHeight,centerX:Math.abs((spinnerRect.left+spinnerRect.right)/2-(boxRect.left+boxRect.right)/2),centerY:Math.abs((spinnerRect.top+spinnerRect.bottom)/2-(boxRect.top+boxRect.bottom)/2),animation:getComputedStyle(el).animationName};
  });
  expect(geometry.width).toBe(18);expect(geometry.height).toBe(18);
  expect(geometry.centerX).toBeLessThan(0.5);expect(geometry.centerY).toBeLessThan(0.5);
  expect(geometry.animation).toBe('sponsor-inventory-spin');
  await page.emulateMedia({reducedMotion:'reduce'});
  await expect.poll(()=>spinner.evaluate(el=>getComputedStyle(el).animationName)).toBe('none');
  releaseInventory();
  await expect(boxes).toHaveCount(0);
 }finally{releaseInventory();}
});

test('signed-in advertisers preserve square banner edges before hosted test checkout',async({page})=>{
 await page.addInitScript(()=>Object.defineProperty(navigator,'webdriver',{get:()=>false}));
 await page.route('**/api/auth/**',route=>route.fulfill({json:{user:{id:'popup-advertiser',name:'Test Advertiser',email:'advertiser@test.invalid',emailVerified:true},session:{id:'session',userId:'popup-advertiser',token:'test',expiresAt:'2027-01-01T00:00:00Z'}}}));
 await page.route('**/api/billing/status',route=>route.fulfill({json:{data:{userId:'popup-advertiser',premiumActive:false,plan:null,subscriptionState:null,accessFresh:true,checkoutBlocked:false,checkoutEnabled:false,aiCreditsRemaining:0,purchasedCredits:0,usage:{total:0,used:0,reserved:0,remaining:0}}}}));
 await page.route('**/api/sponsorship/home-slots',route=>route.fulfill({json:{ads:[],slots:freeHomeSlots}}));
 await page.route('**/api/sponsorship/public',route=>route.fulfill({json:{...publicSnapshot,checkoutEnabled:true}}));
 let submitted:Record<string,unknown>|null=null;
 const sharp=(await import('sharp')).default;
 await page.route('**/api/sponsorship/apply',route=>{submitted=route.request().postDataJSON();return route.fulfill({json:{checkoutUrl:'https://test.checkout.dodopayments.com/session/popup-test'}});});
 await page.route('https://test.checkout.dodopayments.com/session/popup-test',route=>route.fulfill({body:'Test hosted checkout'}));
 await page.goto('/');await page.getByRole('button',{name:'Sponsor position 1',exact:true}).click();
 const popup=page.getByRole('dialog');
 await expect(popup.getByLabel('Your name')).toHaveValue('');await expect(popup.getByLabel('Contact email')).toHaveValue('');
 await popup.getByLabel('Product name').fill('Acme Compressor');
 await popup.getByLabel('Website link').fill('https://example.com/');
 await popup.getByLabel('Your name').fill('Jordan Lee');
 await popup.getByLabel('Contact email').fill('billing@acme.test');
 await expect(popup.getByText('Billing receipts go to your signed-in account: advertiser@test.invalid.',{exact:true})).toBeVisible();
 const bannerSvg=Buffer.from('<svg width="1200" height="1200"><rect width="1200" height="1200" fill="#4264d8"/><rect width="80" height="80" fill="#ff0000"/><rect x="1120" width="80" height="80" fill="#00cc00"/><rect y="1120" width="80" height="80" fill="#0000ff"/><rect x="1120" y="1120" width="80" height="80" fill="#ffff00"/></svg>');
 const banner=await sharp(bannerSvg).jpeg().toBuffer();
 await popup.getByLabel('Square banner',{exact:true}).setInputFiles({name:'banner.jpg',mimeType:'image/jpeg',buffer:banner});
 await expect(popup.getByRole('status').filter({hasText:'This image isn’t 1:1.'})).toHaveCount(0);
 await expect(popup.locator('.sponsor-banner-preview')).toHaveJSProperty('naturalWidth',300);
 await expect(popup.locator('.sponsor-banner-preview')).toHaveJSProperty('naturalHeight',300);
 const shownSquare=await popup.locator('.sponsor-banner-preview').evaluate(async image=>{const response=await fetch((image as HTMLImageElement).src);let binary='';for(const byte of new Uint8Array(await response.arrayBuffer()))binary+=String.fromCharCode(byte);return btoa(binary);});
 await popup.getByRole('button',{name:'Continue to payment · $39.99/month'}).click();
 await expect(page).toHaveURL('https://test.checkout.dodopayments.com/session/popup-test');
 expect(submitted).toMatchObject({destination:'https://example.com/',productName:'Acme Compressor',contactName:'Jordan Lee',contactEmail:'billing@acme.test',mime:'image/jpeg'});
 expect(shownSquare).toBe(submitted!.banner);
 const output=Buffer.from(String(submitted!.banner),'base64');expect(output.length).toBeGreaterThan(0);expect(output.length).toBeLessThanOrEqual(512*1024);
 expect(await sharp(output).metadata()).toMatchObject({format:'jpeg',width:300,height:300});
 const {data:pixels,info}=await sharp(output).raw().toBuffer({resolveWithObject:true});
 const pixel=(x:number,y:number)=>Array.from(pixels.subarray((y*info.width+x)*info.channels,(y*info.width+x)*info.channels+info.channels));
 expect(pixel(5,5)[0]).toBeGreaterThan(180);
 expect(pixel(294,5)[1]).toBeGreaterThan(160);
 expect(pixel(5,294)[2]).toBeGreaterThan(160);
 expect(pixel(294,294)[0]).toBeGreaterThan(180);
 expect(pixel(294,294)[1]).toBeGreaterThan(180);
});

test('checkout return waits for server payment confirmation before showing review status',async({page})=>{
 await page.route('**/api/auth/**',route=>route.fulfill({json:{user:{id:'return-advertiser',name:'Advertiser',email:'advertiser@test.invalid',emailVerified:true},session:{id:'session',userId:'return-advertiser',token:'test',expiresAt:'2027-01-01T00:00:00Z'}}}));
 let confirmed=false;
 await page.route('**/api/sponsorship/public',route=>route.fulfill({json:{...publicSnapshot,checkoutEnabled:true}}));
 await page.route('**/api/sponsorship/me',route=>route.fulfill({json:{campaign:{id:'campaign',revision:1,destination:'https://example.com/',review:'pending',billing_status:confirmed?'active':'none',paid_until:confirmed?'2027-01-01T00:00:00Z':null,cancel_at_period_end:false},email:'advertiser@test.invalid',checkoutReserved:true,metrics:{impressions:'0',clicks:'0'},waitlist:null,admin:false}}));
 await page.goto('/advertise/portal?payment_id=untrusted-return-parameter');
 await expect(page.getByRole('status').filter({hasText:'Confirming your payment'})).toBeVisible();
 await expect(page.getByRole('button',{name:'Continue to $39.99/month checkout'})).toHaveCount(0);
 confirmed=true;
 await expect(page.getByRole('status').filter({hasText:'Payment confirmed. Automated safety checks are running; your ad publishes automatically when they pass.'})).toBeVisible();
});

test('portal explains URL screening progress, errors and safe retry timing',async({page})=>{
 await page.route('**/api/auth/**',route=>route.fulfill({json:{user:{id:'screening-advertiser',name:'Advertiser',email:'advertiser@test.invalid',emailVerified:true},session:{id:'session',userId:'screening-advertiser',token:'test',expiresAt:'2027-01-01T00:00:00Z'}}}));
 const campaign={id:'campaign',revision:2,destination:'https://example.com/',product_name:'Example Tool',review:'approved',billing_status:'active',paid_until:'2027-01-01T00:00:00Z',cancel_at_period_end:false};
 await page.route('**/api/sponsorship/public',route=>route.fulfill({json:{...publicSnapshot,available:8}}));
 await page.route('**/api/sponsorship/me',route=>route.fulfill({json:{campaign,screening:{urlSecurity:'error',error:'scanner_auth',attemptedAt:'2026-11-11T12:00:00.000Z',lastCheckedAt:null,nextAttemptAt:'2026-11-11T12:15:00.000Z',attempts:1},email:'advertiser@test.invalid',checkoutReserved:true,metrics:{impressions:'0',clicks:'0'},waitlist:null,admin:false}}));
 await page.goto('/advertise/portal');
 await expect(page.getByRole('status').filter({hasText:'Website safety checks could not complete.'})).toBeVisible();
 await expect(page.getByRole('status').filter({hasText:'We retry automatically after'})).toBeVisible();
 await expect(page.getByText('scanner_auth',{exact:true})).toHaveCount(0);
});
test('admin can restore an eligible suspended campaign to pending without changing cancelled billing',async({page})=>{
 await page.route('**/api/auth/**',route=>route.fulfill({json:{user:{id:'sponsor-admin',name:'Sponsor Admin',email:'admin@test.invalid',emailVerified:true},session:{id:'session',userId:'sponsor-admin',token:'test',expiresAt:'2027-01-01T00:00:00Z'}}}));
 let campaign={id:'qa-campaign',revision:7,destination:'https://example.com/',product_name:'Staging QA listing',contact_name:'QA Contact',contact_email:'team@example.com',email:'advertiser@test.invalid',review:'suspended',review_note:'Staging QA: verify suspension.',billing_status:'cancelled',subscription_id:'sub_cancelled_test',paid_until:null,cancel_at_period_end:false,findings:{},can_restore_pending:true};
 let restoreRequest:Record<string,unknown>|null=null;
 await page.route('**/api/sponsorship/admin',route=>route.fulfill({json:{campaigns:[campaign],settings:{delivery_enabled:true,checkout_enabled:true},waitlist:[],failures:[],attempts:[],jobs:[]}}));
 await page.route('**/api/sponsorship/preview?*',route=>route.fulfill({contentType:'image/png',body:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j6xkAAAAASUVORK5CYII=','base64')}));
 await page.route('**/api/sponsorship/admin-review',async route=>{
  const requestBody=route.request().postDataJSON() as Record<string,unknown>;
  restoreRequest=requestBody;
  campaign={...campaign,review:'pending',review_note:String(requestBody.note),findings:{},can_restore_pending:false};
  await route.fulfill({json:{updated:true}});
 });
 await page.goto('/advertise/admin');
 await expect(page.getByRole('heading',{name:'Sponsorship administration'})).toBeVisible();
 await expect(page.getByText('Billing stays unchanged; a current paid period and fresh safety checks are required before an ad can run.')).toBeVisible();
 await expect(page.getByLabel('Emergency action').locator('option[value="approved"]')).toHaveCount(0);
 await page.getByLabel('Emergency action').selectOption('pending');
 await page.getByLabel('Reason (visible to advertiser)').fill('Staging QA reset authorized; cancelled sandbox billing preserved.');
 await page.getByRole('button',{name:'Save emergency action'}).click();
 await expect(page.getByText('pending · cancelled · revision 7')).toBeVisible();
 await expect(page.getByText('sub_cancelled_test · No confirmed paid period')).toBeVisible();
 await expect(page.getByLabel('Emergency action')).toHaveValue('suspended');
 expect(restoreRequest).toMatchObject({id:'qa-campaign',revision:7,review:'pending',note:'Staging QA reset authorized; cancelled sandbox billing preserved.'});
});

test('failed checkout return shows failure and allows retry without claiming payment confirmation',async({page})=>{
 await page.route('**/api/auth/**',route=>route.fulfill({json:{user:{id:'failed-advertiser',name:'Advertiser',email:'advertiser@test.invalid',emailVerified:true},session:{id:'session',userId:'failed-advertiser',token:'test',expiresAt:'2027-01-01T00:00:00Z'}}}));
 await page.route('**/api/sponsorship/public',route=>route.fulfill({json:{...publicSnapshot,checkoutEnabled:true}}));
 await page.route('**/api/sponsorship/me',route=>route.fulfill({json:{campaign:{id:'campaign',revision:1,destination:'https://example.com/',review:'pending',billing_status:'none',paid_until:null,cancel_at_period_end:false},checkoutPaymentStatus:'failed',email:'advertiser@test.invalid',checkoutReserved:true,metrics:{impressions:'0',clicks:'0'},waitlist:null,admin:false}}));
 await page.goto('/advertise/portal?payment_id=untrusted-return-parameter');
 await expect(page.getByRole('status').filter({hasText:'Payment failed. Your ad has not been activated.'})).toBeVisible();
 await expect(page.getByText('Confirming your payment…',{exact:false})).toHaveCount(0);
 await expect(page.getByRole('button',{name:'Continue to $39.99/month checkout'})).toBeVisible();
});
