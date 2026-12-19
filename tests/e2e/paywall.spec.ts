import { test, expect, type BrowserContext, type Page } from "@playwright/test";
const attempt = "12345678-1234-4234-8234-123456789abc";
const user = {id:"paywall-test",name:"Test account",email:"private@example.test",emailVerified:true,createdAt:new Date().toISOString(),updatedAt:new Date().toISOString()};
async function setup(context: BrowserContext, baseURL: string, initialSignedIn = false) {
  const state = { signedIn: initialSignedIn, premium: false, credits: 0, confirmed: false, fail: false, badUrl: false, calls: [] as {id: string | undefined;body: unknown}[], events: [] as {event:string;properties:Record<string,unknown>}[], errors: [] as string[] };
  context.on("page", page => page.on("pageerror", error => state.errors.push(error.message)));
  await context.route("**/*", async route => {
    const url = new URL(route.request().url());
    if (/mixpanel\.com$/.test(url.hostname)) {
      const raw = route.request().postData() ?? url.search.slice(1);
      try {
        const data = new URLSearchParams(raw).get("data") ?? raw;
        let parsed;
        try { parsed = JSON.parse(data); } catch { parsed = JSON.parse(Buffer.from(data,"base64").toString()); }
        state.events.push(...(Array.isArray(parsed) ? parsed : [parsed]));
      } catch { /* Ignore SDK settings requests. */ }
      return route.fulfill({body:"1",contentType:"application/json"});
    }
    if (url.origin !== baseURL && !/^(blob:|data:)/.test(url.protocol)) return route.abort();
    return route.continue();
  });
  await context.route("**/api/auth/get-session", route => route.fulfill({json: state.signedIn ? {user,session:{id:"test-session",userId:user.id,token:"test-token",expiresAt:new Date(Date.now()+86400000).toISOString()}} : null}));
  await context.route("**/api/auth/capabilities", route => route.fulfill({json:{google:true,emailPassword:false}}));
  await context.route("**/api/billing/status", route => route.fulfill({json:{data:{userId:user.id,premiumActive:state.premium,plan:state.premium?"yearly":null,checkoutBlocked:state.premium,checkoutEnabled:!state.premium,purchasedCredits:state.credits,aiCreditsRemaining:state.credits+(state.premium?200:0),usage:{total:200,used:0,reserved:0,remaining:200}}}}));
  await context.route("**/api/auth/sign-in/social", async route => {
    state.signedIn = true;
    const body = route.request().postDataJSON();
    await route.fulfill({json:{url:new URL(body.callbackURL,baseURL).href,redirect:true}});
  });
  await context.route("**/api/billing/checkout", async route => {
    state.calls.push({id:route.request().headers()["idempotency-key"],body:route.request().postDataJSON()});
    return state.fail ? route.fulfill({status:503,json:{error:{code:"checkout_unavailable"}}}) : route.fulfill({json:{data:{checkoutUrl:state.badUrl ? "https://evil.example/checkout" : "https://checkout.dodopayments.com/test"}}});
  });
  await context.route("https://checkout.dodopayments.com/test",route=>route.fulfill({contentType:"text/html",body:`<h1>Test hosted checkout</h1><a href="${baseURL}/billing/success?attemptId=${attempt}">Return after payment</a><a href="${baseURL}/pricing?checkout=cancelled">Cancel checkout</a>`}));
  await context.route("**/api/billing/checkout-status?*", route=> {
    if(state.confirmed) { const plan=(state.calls.at(-1)?.body as {plan?:string})?.plan; if (plan === "max" || plan === "starter") state.credits=plan === "max" ? 75 : 10; else state.premium=true; }
    return route.fulfill({json:{data:{state:state.confirmed?"confirmed":"pending"}}});
  });
  return state;
}
async function readyPricing(page: Page) {
  await page.goto("/pricing");
  await expect(page.getByRole("button",{name:"Get Max",exact:true})).toBeEnabled();
  await page.getByRole("tab",{name:"Subscription",exact:true}).click();
  await expect(page.getByRole("button",{name:"Choose Yearly Premium"})).toBeEnabled();
}
async function openCheckout(page: Page) {
  const pending=page.waitForEvent("popup");
  await page.getByRole("button",{name:"Choose Yearly Premium"}).click();
  return pending;
}

test("pricing highlights Max and defaults subscription to yearly on narrow screens",async({page,context,baseURL},info)=>{
  const state=await setup(context,baseURL!);await page.goto("/pricing");
  await expect(page.getByRole("button",{name:"Get Max",exact:true})).toBeEnabled();
  await expect(page.locator(".sit-price").filter({hasText:"$0.99"})).toBeVisible();await expect(page.locator(".sit-price").filter({hasText:"$3.99"})).toBeVisible();
  await expect(page.getByRole("tab",{name:"One-Time",exact:true})).toHaveAttribute("aria-selected","true");
  await page.getByRole("tab",{name:"Subscription",exact:true}).click();
  await expect(page.getByRole("button",{name:"Yearly · Save 16.3%",exact:true})).toHaveAttribute("aria-pressed","true");
  await expect(page.getByRole("heading",{name:"Everything you can do",exact:true})).toBeVisible();
  await expect(page.getByRole("heading",{name:"Compare your options",exact:true})).toBeVisible();
  await expect(page.getByRole("heading",{name:"Frequently asked questions",exact:true})).toBeVisible();
  await expect(page.getByRole("button",{name:"Choose Yearly Premium"})).toBeEnabled();
  await page.getByRole("button",{name:"Monthly",exact:true}).click();await expect(page.getByRole("button",{name:"Choose Monthly Premium"})).toBeEnabled();
  for (const width of [320, 360, 390]) {
    await page.setViewportSize({ width, height: 850 });
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth), `pricing overflow at ${width}px`).toBe(true);
    await expect(page.getByRole("button",{name:/Yearly · Save 16.3%/})).toBeVisible();
  }
  await page.screenshot({path:info.outputPath("pricing-mobile.png"),fullPage:true});expect(state.errors).toEqual([]);
});

test("signed-out batch opens paywall first, signs in inside popup and preserves files until server confirms",async({page,context,baseURL})=>{
  const state=await setup(context,baseURL!);
  await page.goto("/batch-convert");
  await page.locator('astro-island[component-url*="BatchProcessor"]:not([ssr])').waitFor();
  await page.locator('input[type="file"]').setInputFiles("tests/fixtures/batch-guides/landscape.heic");
  await expect(page.getByText("1 ready · 0 invalid · 0 selected")).toBeVisible({timeout:30000});
  await page.getByRole("button",{name:"Get credits",exact:true}).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  expect(page.url()).toContain("/batch-convert");expect(context.pages()).toHaveLength(1);
  await page.getByRole("button",{name:/Prefer a subscription\? View Premium/}).click();
  const popup=await openCheckout(page);
  await expect(popup.getByRole("button",{name:"Continue with Google"})).toBeVisible();
  await popup.getByRole("button",{name:"Continue with Google"}).click();
  await expect(popup.getByRole("heading",{name:"Test hosted checkout"})).toBeVisible();
  expect(state.calls).toHaveLength(1);expect(state.calls[0].body).toEqual({plan:"yearly"});
  expect(page.url()).toContain("/batch-convert");
  await expect(page.getByRole("dialog")).toBeVisible();
  await popup.getByRole("link",{name:"Return after payment"}).click();
  await expect(popup.getByRole("heading",{name:"Confirming your payment"})).toBeVisible();
  await expect(page.getByRole("dialog")).toBeVisible();
  state.confirmed=true;
  await expect(page.getByText("Up to 100 images per paid batch.")).toBeVisible({timeout:15000});
  await expect(page.getByRole("dialog")).not.toBeVisible();
  await expect(page.getByText("landscape.heic",{exact:true})).toBeVisible();
  expect(state.errors).toEqual([]);
});

test("signed-in checkout skips login and retries use the same idempotency key",async({page,context,baseURL})=>{
  const state=await setup(context,baseURL!,true);state.fail=true;await readyPricing(page);
  const popup=await openCheckout(page);
  await expect(popup.getByRole("button",{name:"Try again"})).toBeVisible();
  await expect.poll(()=>state.calls.length).toBe(1);
  state.fail=false;
  await popup.getByRole("button",{name:"Try again"}).click();
  await expect(popup.getByRole("heading",{name:"Test hosted checkout"})).toBeVisible();
  expect(state.calls).toHaveLength(2);expect(state.calls[0].id).toBe(state.calls[1].id);
  await popup.close();expect(state.errors).toEqual([]);
});

test("popup blocked and untrusted checkout links produce recoverable errors",async({page,context,baseURL})=>{
  const state=await setup(context,baseURL!,true);await readyPricing(page);
  await page.evaluate(()=>{window.open=()=>null;});
  await page.getByRole("button",{name:"Choose Yearly Premium"}).click();
  await expect(page.getByRole("alert")).toContainText("Allow popups");expect(state.calls).toHaveLength(0);
  await readyPricing(page);
  state.badUrl=true;const popup=await openCheckout(page);
  await expect(popup.getByRole("status")).toHaveText("We couldn’t open checkout. Try again.");
  expect(new URL(popup.url()).origin).toBe(baseURL);await popup.close();expect(state.errors).toEqual([]);
});

test("cancelled popup returns control and does not unlock Premium",async({page,context,baseURL})=>{
  const state=await setup(context,baseURL!,true);await readyPricing(page);const popup=await openCheckout(page);
  await expect(popup.getByRole("heading",{name:"Test hosted checkout"})).toBeVisible();
  await popup.getByRole("link",{name:"Cancel checkout"}).click();
  await expect(page.getByRole("alert")).toContainText("Checkout was cancelled");
  await expect(page.getByRole("button",{name:"Choose Yearly Premium"})).toBeEnabled();
  expect(state.premium).toBe(false);expect(state.errors).toEqual([]);
});

test("Mixpanel records paywall and checkout funnel without account or image details",async({page,context,baseURL})=>{
  const state=await setup(context,baseURL!,true);await readyPricing(page);
  await page.getByRole("button",{name:"Monthly",exact:true}).click();
  await page.getByRole("button",{name:/Yearly/}).click();
  const popup=await openCheckout(page);await expect(popup.getByRole("heading",{name:"Test hosted checkout"})).toBeVisible();
  await expect.poll(()=>state.events.map(event=>event.event),{timeout:15000}).toEqual(expect.arrayContaining(["paywall_opened","premium_plan_selected","subscribe_clicked","checkout_started","checkout_opened"]));
  const funnel=state.events.filter(event=>/paywall|checkout|subscribe|premium_plan/.test(event.event));
  for(const event of funnel) {
    expect(JSON.stringify(event)).not.toMatch(/private@example|landscape\.heic|test-session|dodopayments\.com|attemptId|returnTo/);
    expect(event.properties.paywall_source).toBe("pricing");
    expect(event.properties.$current_url).toBeUndefined();
  }
  await popup.close();expect(state.errors).toEqual([]);
});

test("a popup notification alone cannot grant Premium",async({page,context,baseURL})=>{
  const state=await setup(context,baseURL!,true);await readyPricing(page);const popup=await openCheckout(page);
  await expect(popup.getByRole("heading",{name:"Test hosted checkout"})).toBeVisible();
  const id=state.calls[0].id!;
  await page.evaluate(id=>{const channel=new BroadcastChannel("premium-flow");channel.postMessage({id,state:"confirmed"});channel.close();},id);
  await expect(page.getByRole("heading",{name:"Plans and pricing"})).toBeVisible();
  expect(state.premium).toBe(false);
  await expect(page.getByRole("heading",{name:"You have Premium"})).toHaveCount(0);
  await popup.close();
});

test("guest HD paywall stays on the image and restores the guest job after popup sign-in",async({page,context,baseURL})=>{
  const state=await setup(context,baseURL!);let claimed=false;
  await page.addInitScript(id=>sessionStorage.setItem("iloveimg.premium-image.v1",JSON.stringify({jobId:id,action:"remove-background",strength:0})),attempt);
  await context.route("**/api/images/status?*",route=>state.signedIn&&!claimed ? route.fulfill({status:404,json:{error:{code:"job_not_found"}}}) : route.fulfill({json:{data:{jobId:attempt,state:"ready",action:"remove-background",previewAvailable:true,previewDimensions:{width:300,height:200},hdDimensions:{width:1200,height:800},expiresAt:new Date(Date.now()+3600000).toISOString(),errorCode:null}}}));
  await context.route("**/api/images/claim",route=>{claimed=true;return route.fulfill({json:{data:{jobId:attempt,claimed:true}}});});
  await context.route("**/api/images/download",route=>route.fulfill({json:{data:{downloadUrl:`${baseURL}/examples/guides/batch/small-300x200.png`,dimensions:{width:300,height:200},expiresAt:new Date(Date.now()+3600000).toISOString()}}}));
  await page.goto("/background-remover");
  await page.getByRole("button",{name:/Download HD/}).click();
  await expect(page.getByRole("dialog")).toBeVisible();expect(page.url()).toContain("/background-remover");
  await expect(page.getByRole("dialog").getByRole("img",{name:"Your processed background removal preview"})).toBeVisible();
  await expect(page.getByRole("radio",{name:/Max/})).toBeChecked();
  await expect(page.getByRole("button",{name:"Download free preview",exact:true})).toBeVisible();
  await page.keyboard.press("Escape");await expect(page.getByRole("dialog")).not.toBeVisible();
  await expect(page.getByRole("button",{name:/Download HD/})).toBeFocused();
  await page.getByRole("button",{name:/Download HD/}).click();await expect(page.getByRole("dialog")).toBeVisible();
  await page.getByRole("dialog").screenshot({path:test.info().outputPath("paywall-dialog.png")});
  const pending=page.waitForEvent("popup");await page.getByRole("button",{name:"Get Max · $3.99",exact:true}).click();const popup=await pending;await popup.getByRole("button",{name:"Continue with Google"}).click();
  await expect(popup.getByRole("heading",{name:"Test hosted checkout"})).toBeVisible();
  await expect.poll(()=>claimed).toBe(true);
  await expect(page.getByRole("button",{name:/Download preview/})).toBeVisible();
  expect(page.url()).toContain("/background-remover");await popup.close();expect(state.errors).toEqual([]);
});


test("Max purchase grants Credits without granting a subscription",async({page,context,baseURL})=>{
  const state=await setup(context,baseURL!,true);await page.goto("/pricing");await expect(page.getByRole("button",{name:"Get Max",exact:true})).toBeEnabled();
  const pending=page.waitForEvent("popup");await page.getByRole("button",{name:"Get Max",exact:true}).click();const popup=await pending;
  await expect(popup.getByRole("heading",{name:"Test hosted checkout"})).toBeVisible();expect(state.calls[0].body).toEqual({plan:"max"});state.confirmed=true;
  await popup.getByRole("link",{name:"Return after payment"}).click();await expect(page.getByText("75 One-Time credits available",{exact:true})).toBeVisible({timeout:15000});expect(state.premium).toBe(false);expect(state.errors).toEqual([]);
});


test("pricing explains credit use and supports keyboard purchase tabs",async({page,context,baseURL})=>{
  await setup(context,baseURL!,true);await page.goto("/pricing");
  const tab=page.getByRole("tab",{name:"One-Time",exact:true});await tab.focus();await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("tab",{name:"Subscription",exact:true})).toBeFocused();
  await expect(page.getByRole("button",{name:"Yearly · Save 16.3%",exact:true})).toHaveAttribute("aria-pressed","true");
  await page.getByRole("button",{name:"Monthly",exact:true}).click();await expect(page.locator('.sit-subscription .sit-price')).toContainText("$1.99");
  await page.getByRole("tab",{name:"Subscription",exact:true}).focus();await page.keyboard.press("Home");await expect(tab).toBeFocused();
  await expect(page.getByRole("heading",{name:"Simple credit use",exact:true})).toBeVisible();
  await page.getByText("Can I process multiple images?",{exact:true}).click();
  await expect(page.locator('.sit-faq details[open]')).toContainText("The first 5 eligible JPG, PNG or WebP images per batch are free. Each additional successful ordinary image and each successful HEIC batch conversion uses one credit.");
  const tools=page.locator('.sit-tool-card');await expect(tools).toHaveCount(22);
  for(const link of await tools.all()) expect(await link.getAttribute('href')).toMatch(/^\/[a-z0-9-]+$/);
  await expect(page.locator('.sit-credit-table tbody tr')).toHaveCount(6);
});
