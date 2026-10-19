import { test, expect } from "./helpers";

test("compact navigation links only to available tools and closes with Escape", async ({ page }) => {
  await page.goto("/");
  const nav = page.getByRole("navigation", { name: "Primary" });
  const box = await nav.boundingBox();
  const minimumHeight = page.viewportSize()!.width < 640 ? 64 : 72;
  expect(box!.height).toBeGreaterThanOrEqual(minimumHeight);
  expect(box!.height).toBeLessThanOrEqual(minimumHeight + 2);
  const summary = nav.locator("summary");
  await summary.click();
  await expect(nav.locator("details")).toHaveAttribute("open", "");
  for (const link of await nav.locator("details a").all()) {
    const href = await link.getAttribute("href");
    const response = await page.request.get(href!);
    expect(response.status(), href!).toBe(200);
  }
  await page.keyboard.press("Escape");
  await expect(nav.locator("details")).not.toHaveAttribute("open", "");
  await expect(summary).toBeFocused();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

for (const signedIn of [false, true]) test(`navigation controls do not overlap at supported widths (${signedIn ? "signed in" : "signed out"})`, async ({ page }) => {
  await page.route("**/api/auth/get-session", route => route.fulfill({ json: signedIn ? { user: { id: "nav-test", name: "Alex", email: "alex@example.test", emailVerified: true }, session: { id: "nav-session", token: "test", userId: "nav-test", expiresAt: new Date(Date.now() + 86400000).toISOString() } } : null }));
  await page.route("**/api/billing/status", route => route.fulfill({ json: { data: { premiumActive: false, checkoutBlocked: false } } }));
  for (const width of [320, 360, 390, 768, 1280, 1365, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    const nav = page.getByRole("navigation", { name: "Primary" });
    const account = signedIn ? nav.getByLabel("Your account", { exact: true }) : nav.getByRole("link", { name: "Login", exact: true });
    await expect(account).toBeVisible();
    const summary = nav.getByLabel("Browse image tools");
    const menuBox = (await summary.boundingBox())!, accountBox = (await account.boundingBox())!;
    expect(menuBox.x + menuBox.width, `menu/account overlap at ${width}px`).toBeLessThanOrEqual(accountBox.x + 1);
    await summary.click();
    await expect(nav.locator("details[data-tools-navigation]")).toHaveAttribute("open", "");
    await page.keyboard.press("Escape");
    await expect(summary).toBeFocused();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
});
