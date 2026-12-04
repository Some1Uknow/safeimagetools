import { test, expect } from "./helpers";

test("compact navigation links only to available tools and closes with Escape", async ({ page }) => {
  await page.setViewportSize({ width: 900, height: 900 });
  await page.goto("/");
  const nav = page.getByRole("navigation", { name: "Primary" });
  const box = await nav.boundingBox();
  expect(box!.height).toBeGreaterThanOrEqual(77);
  expect(box!.height).toBeLessThanOrEqual(79);
  const toggle = nav.getByLabel("Toggle tool sidebar");
  await toggle.click();
  const drawer = page.locator(".preview-sidebar-drawer");
  await expect(drawer).toHaveAttribute("open", "");
  for (const link of await page.locator("#preview-tool-sidebar a").all()) {
    const href = await link.getAttribute("href");
    const response = await page.request.get(href!);
    expect(response.status(), href!).toBe(200);
  }
  await page.keyboard.press("Escape");
  await expect(drawer).not.toHaveAttribute("open", "");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

const navUser = { id: "nav-test", name: "Alex", email: "alex@example.test", emailVerified: true };
const navBilling = (userId: string) => ({ data: {
  userId, purchasedCredits: 12, aiCreditsRemaining: 112,
  premiumActive: true, plan: "monthly", paidThrough: null, renewalAt: null,
  cancelAtPeriodEnd: false, accessFresh: true, checkoutBlocked: true, checkoutEnabled: false,
  subscriptionState: "active", usage: { total: 100, used: 0, reserved: 0, remaining: 100, resetsAt: null },
} });

for (const signedIn of [false, true]) test(`navigation controls do not overlap at supported widths (${signedIn ? "signed in" : "signed out"})`, async ({ page }) => {
  await page.route("**/api/auth/get-session", route => route.fulfill({ json: signedIn ? { user: navUser, session: { id: "nav-session", token: "test", userId: navUser.id, expiresAt: new Date(Date.now() + 86400000).toISOString() } } : null }));
  await page.route("**/api/billing/status", route => route.fulfill({ json: navBilling(navUser.id) }));
  for (const width of [320, 360, 375, 390, 768, 1280, 1365, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    const nav = page.getByRole("navigation", { name: "Primary" });
    const account = signedIn ? nav.getByLabel("Your account", { exact: true }) : nav.getByRole("link", { name: "Login", exact: true });
    const credits = nav.locator("[data-nav-credits]");
    await expect(account).toBeVisible();
    if (signedIn) {
      await expect(credits).toBeVisible();
      await expect(credits).toHaveAttribute("href", "/account#premium");
      await expect(credits).toHaveAttribute("aria-label", "112 Credits");
      const creditsBox = (await credits.boundingBox())!;
      const accountBox = (await account.boundingBox())!;
      expect(creditsBox.x + creditsBox.width, `credits/account overlap at ${width}px`).toBeLessThanOrEqual(accountBox.x + 1);
    } else {
      await expect(credits).toHaveCount(0);
    }
    if (width >= 1024) {
      // The persistent tool sidebar replaces the compact tools menu at desktop widths.
      await expect(page.locator("#preview-tool-sidebar")).toBeVisible();
    } else {
      await nav.getByLabel("Toggle tool sidebar").click();
      const drawer = page.locator(".preview-sidebar-drawer");
      await expect(drawer).toHaveAttribute("open", "");
      await page.keyboard.press("Escape");
      await expect(drawer).not.toHaveAttribute("open", "");
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
});

test("credits pill is absent while billing loads and when the payload is invalid", async ({ page }) => {
  let releaseBilling!: () => void;
  const billingGate = new Promise<void>(resolve => { releaseBilling = resolve; });
  await page.route("**/api/auth/get-session", route => route.fulfill({ json: { user: navUser, session: { id: "nav-session", token: "test", userId: navUser.id, expiresAt: new Date(Date.now() + 86400000).toISOString() } } }));
  await page.route("**/api/billing/status", async route => { await billingGate; await route.fulfill({ json: { data: null } }); });
  await page.goto("/");
  const nav = page.getByRole("navigation", { name: "Primary" });
  const credits = nav.locator("[data-nav-credits]");
  await expect(credits).toHaveCount(0);
  releaseBilling();
  await expect(credits).toHaveCount(0);
  await expect(nav).not.toContainText(/AI credits|Checking your credit balance/);
});

test("credits pill is absent when the billing request fails", async ({ page }) => {
  await page.route("**/api/auth/get-session", route => route.fulfill({ json: { user: navUser, session: { id: "nav-session", token: "test", userId: navUser.id, expiresAt: new Date(Date.now() + 86400000).toISOString() } } }));
  await page.route("**/api/billing/status", route => route.abort("failed"));
  await page.goto("/");
  const nav = page.getByRole("navigation", { name: "Primary" });
  await expect(nav.locator("[data-nav-credits]")).toHaveCount(0);
  await expect(nav).not.toContainText(/AI credits|Checking your credit balance/);
});

test("signed-in zero balance is shown exactly", async ({ page }) => {
  await page.route("**/api/auth/get-session", route => route.fulfill({ json: { user: navUser, session: { id: "nav-session", token: "test", userId: navUser.id, expiresAt: new Date(Date.now() + 86400000).toISOString() } } }));
  await page.route("**/api/billing/status", route => route.fulfill({ json: { data: { ...navBilling(navUser.id).data, purchasedCredits: 0, aiCreditsRemaining: 0, usage: { total: 100, used: 100, reserved: 0, remaining: 0, resetsAt: null } } } }));
  await page.goto("/");
  const credits = page.getByRole("navigation", { name: "Primary" }).locator("[data-nav-credits]");
  await expect(credits).toHaveAttribute("aria-label", "0 Credits");
  await expect(credits.locator(".sit-nav-credit-count")).toHaveText("0");
  await expect(credits.locator(".sit-nav-credit-coin")).toHaveText("🪙");
  await expect(credits.getByText("Credits", { exact: true })).toBeVisible();
});

test("pricing uses the global navigation without duplicate branding", async ({ page }) => {
  await page.goto("/pricing");
  const nav = page.getByRole("navigation", { name: "Primary" });
  await expect(nav).toBeVisible();
  const home = page.getByRole("link", { name: "SafeImageTools", exact: true });
  await expect(home).toHaveCount(1);
  await expect(home.getByText("SafeImageTools", { exact: true })).toBeVisible();
  await expect(home.locator('svg[aria-hidden="true"]')).toHaveAttribute("viewBox", "0 0 80 80");
  await expect(home.locator("img")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Back to tools" })).toBeVisible();
});

test("brand lockup keeps the icon 20% larger than the text and fits the navigation", async ({ page }) => {
  await page.route("**/api/auth/get-session", route => route.fulfill({ json: null }));
  await page.route("**/api/auth/capabilities", route => route.fulfill({ json: { google: false } }));
  for (const [path, placements] of [
    ["/", ["header", "footer"]],
    ["/sign-in", ["auth"]],
    ["/sign-up", ["auth"]],
    ["/forgot-password", ["auth"]],
    ["/reset-password", ["auth"]],
  ] as const) {
    await page.goto(path, { waitUntil: "networkidle" });
    await page.reload({ waitUntil: "networkidle" });
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    for (const width of [320, 375, 768, 1280]) {
      await page.setViewportSize({ width, height: 850 });
      for (const placement of placements) {
        const lockup = page.locator(`[data-brand-placement="${placement}"]:visible`);
        await expect(lockup).toBeVisible();
        const metrics = await lockup.evaluate(element => {
          const icon = element.querySelector("svg")!.getBoundingClientRect();
          const wordmark = element.querySelector("span")!;
          const text = wordmark.getBoundingClientRect();
          const style = getComputedStyle(wordmark);
          return {
            font: style.fontFamily,
            loaded: [...document.fonts].some(face => face.family === "Bricolage Grotesque" && face.weight === "700" && face.status === "loaded"),
            weight: style.fontWeight,
            color: style.color,
            whiteSpace: style.whiteSpace,
            size: Number.parseFloat(style.fontSize),
            iconWidth: icon.width,
            iconHeight: icon.height,
            textHeight: text.height,
            centerOffset: icon.top + icon.height / 2 - (text.top + text.height / 2),
          };
        });
        expect(metrics.font).toContain("Bricolage Grotesque");
        expect(metrics.loaded).toBe(true);
        expect(metrics.weight).toBe("700");
        expect(metrics.color).toBe("rgb(17, 24, 39)");
        expect(metrics.whiteSpace).toBe("nowrap");
        expect(Math.abs(metrics.iconWidth - metrics.size * 1.2)).toBeLessThan(0.03);
        expect(Math.abs(metrics.iconHeight - metrics.size * 1.2)).toBeLessThan(0.03);
        expect(Math.abs(metrics.textHeight - metrics.size)).toBeLessThan(0.03);
        expect(Math.abs(metrics.centerOffset)).toBeLessThan(0.03);
      }
      if (path === "/") {
        const nav = page.getByRole("navigation", { name: "Primary" });
        const brandLocator = nav.locator(".brand-lockup:visible");
        const brand = (await brandLocator.count()) > 0 ? await brandLocator.boundingBox() : null;
        const more = (await nav.locator("[data-secondary-navigation] > summary").boundingBox())!;
        if (brand) expect(brand.x + brand.width).toBeLessThanOrEqual(more.x + 1);
        if (await nav.locator("[data-tools-navigation] summary").isVisible()) {
          const tools = (await nav.locator("[data-tools-navigation] summary").boundingBox())!;
          if (brand) expect(brand.x + brand.width).toBeLessThanOrEqual(tools.x);
        }
        expect(more.x + more.width).toBeLessThanOrEqual(width);
      }
    }
  }
});
