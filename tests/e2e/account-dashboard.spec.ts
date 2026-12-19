import { mkdir } from "node:fs/promises";
import { test, expect, inViewport } from "./helpers";
import { startSessionHttpFixture } from "../support/session-http-fixture";
import { test as outageTest, type Page } from "@playwright/test";

const user = { id: "dashboard-user", name: "Alex Morgan", email: "alex.morgan.with.a.long.address@example.test", emailVerified: true, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
async function account(page: Page, emailPassword = false) {
  await page.route("**/api/auth/get-session", route => route.fulfill({ json: { user, session: { id: "dashboard-session", userId: user.id, token: "test-token", expiresAt: new Date(Date.now() + 86400000).toISOString() } } }));
  await page.route("**/api/auth/list-accounts", route => route.fulfill({ json: [{ id: "google-account", providerId: "google" }] }));
  await page.route("**/api/auth/capabilities", route => route.fulfill({ json: { google: true, emailPassword } }));
  await page.route("**/api/billing/status", route => route.fulfill({ json: { data: { userId: user.id, purchasedCredits: 12, aiCreditsRemaining: 210, premiumActive: true, accessFresh: true, plan: "monthly", checkoutBlocked: true, checkoutEnabled: false, paidThrough: null, renewalAt: null, cancelAtPeriodEnd: false, subscriptionState: "active", usage: { total: 200, used: 2, reserved: 0, remaining: 198, resetsAt: null } } } }));
}
async function screenshot(page: Page, project: string, state: string) {
  await mkdir("/private/tmp/iluvimg-account-review", { recursive: true });
  await page.screenshot({ path: `/private/tmp/iluvimg-account-review/${project}-${state}.png`, fullPage: true, animations: "disabled" });
}

test("account sections remain accessible on desktop and mobile", async ({ page }, info) => {
  await account(page);
  await page.goto("/account");
  const navigation = page.getByRole("navigation", { name: "Account settings" });
  await expect(navigation).toBeVisible();
  const dashboard = page.locator("[data-account-dashboard]");
  if ((page.viewportSize()?.width ?? 0) >= 1024) {
    const dashboardBox = await dashboard.boundingBox();
    const sidebar = page.locator("#preview-tool-sidebar");
    const sidebarBox = await sidebar.boundingBox();
    if (await sidebar.count()) {
      await expect(sidebar).toBeVisible();
      expect(sidebarBox?.x).toBe(0);
      expect(sidebarBox!.width).toBeGreaterThan(0);
    }
    const left = sidebarBox?.width ?? 0;
    expect(dashboardBox?.x).toBe(left);
    expect(dashboardBox?.width).toBe(page.viewportSize()!.width - left);
  }
  await expect(page.locator("#profile")).toContainText(user.email);
  for (const link of await navigation.getByRole("link").all()) {
    await inViewport(page, link);
    await expect(link.locator("svg")).toHaveCount(1);
  }
  await screenshot(page, info.project.name, "profile");
  await navigation.getByRole("link", { name: "Premium", exact: true }).click();
  await expect(navigation.getByRole("link", { name: "Premium", exact: true })).toHaveAttribute("aria-current", "location");
  await expect(navigation.getByRole("link", { name: "Profile", exact: true })).not.toHaveAttribute("aria-current", "location");
  await expect(page.locator("#profile")).toBeHidden();
  await expect(page.locator("#premium")).toContainText("198 of 200");
  await expect(page.locator("[data-account-credit-card]")).toContainText("210");
  await expect(page.locator("[data-account-credit-card]")).toContainText("Credits");
  await expect(page.getByRole("button", { name: "Manage subscription" })).toBeVisible();
  expect(page.url()).toContain("#premium");
  await screenshot(page, info.project.name, "premium");
  await navigation.getByRole("link", { name: "Sign-in", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Sign-in options" })).toBeVisible();
  await expect(page.locator("#security")).toContainText("Google");
  await expect(page.locator("#security")).toContainText("Connected");
  await expect(page.getByLabel("New email address")).toHaveCount(0);
  await expect(page.getByLabel("New password")).toHaveCount(0);
  await screenshot(page, info.project.name, "security");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(await page.evaluate(() => scrollY)).toBe(0);
  await page.reload();
  await expect(page.getByRole("heading", { name: "Sign-in options" })).toBeVisible();
});

test("account menu uses shared icons and opens the correct sections", async ({ page }) => {
  await account(page);
  await page.goto("/");
  const trigger = page.getByLabel("Your account", { exact: true });
  await trigger.click();
  const settings = page.getByRole("link", { name: "Account settings", exact: true });
  await expect(settings.locator("svg")).toHaveCount(1);
  const premium = page.getByRole("link", { name: "Manage Premium", exact: true });
  await expect(premium).toHaveAttribute("href", "/account#premium");
  await premium.click();
  await expect(page.getByRole("heading", { name: "Premium", exact: true })).toBeVisible();
  await trigger.click();
  await page.keyboard.press("Escape");
  await expect(trigger.locator("..")).not.toHaveAttribute("open", "");
  await expect(trigger).toBeFocused();
});

test("existing email settings remain capability-gated and functional", async ({ page }) => {
  await account(page, true);
  let submitted: unknown;
  await page.route("**/api/auth/change-email", async route => { submitted = route.request().postDataJSON(); await route.fulfill({ json: { status: true } }); });
  await page.goto("/account#security");
  await page.getByLabel("New email address").fill("new@example.test");
  await page.getByRole("button", { name: "Send confirmation" }).click();
  await expect(page.locator("[data-account-dashboard]").getByRole("status")).toContainText("Check the new email address");
  expect(submitted).toMatchObject({ newEmail: "new@example.test", callbackURL: "/account" });
});

test("existing password settings and sign-out still work", async ({ page }) => {
  // Session responses use real loopback HTTP: route.fulfill can raise a spurious
  // WebKit access-control pageerror while the old document is navigating away.
  const runtime = await startSessionHttpFixture({ user });
  // Only this synthetic server may bypass the default signed-out session mock.
  await page.route(runtime.origin + "/**", route => route.continue());
  try {
    await page.goto(`${runtime.origin}/account#security`);
    await page.getByLabel("Current password").fill("current-password-123");
    await page.getByLabel("New password").fill("new-password-456");
    await page.getByRole("button", { name: "Save password" }).click();
    await expect(page.locator("[data-account-dashboard]").getByRole("status")).toContainText("Your password has been changed");
    expect(runtime.changedPassword).toMatchObject({ currentPassword: "current-password-123", newPassword: "new-password-456", revokeOtherSessions: true });
    await page.getByRole("button", { name: "Sign out", exact: true }).filter({ visible: true }).click();
    await expect(page).toHaveURL(/\/sign-in(?:\?returnTo=%2Faccount)?$/);
    await expect(page.getByRole("heading", { name: "Sign in", exact: true })).toBeVisible();
    expect(runtime.signedOut).toBe(true);
    expect(await page.request.get(`${runtime.origin}/api/auth/get-session`).then(response=>response.json())).toBeNull();
  } finally { await page.close(); await runtime.close(); }
});

test("wordmark artwork is centered and batch tools are easy to find", async ({ page }, info) => {
  await page.goto("/");
  const nav = page.getByRole("navigation", { name: "Primary" });
  await expect(nav.getByRole("link", { name: "Login", exact: true })).toBeVisible();
  const sidebar = page.locator("#preview-tool-sidebar");
  const hasSidebar = (await sidebar.count()) === 1;
  const desktop = page.viewportSize()!.width >= 1024;
  const brand = (desktop && hasSidebar ? sidebar : nav).getByRole("link", { name: "SafeImageTools", exact: true });
  const centerOffset = await brand.locator(".brand-lockup").evaluate(lockup => {
    const icon = lockup.querySelector("svg")!.getBoundingClientRect();
    const text = lockup.querySelector("span")!.getBoundingClientRect();
    return icon.top + icon.height / 2 - (text.top + text.height / 2);
  });
  expect(Math.abs(centerOffset)).toBeLessThan(1.5);
  let catalogue = nav;
  if (hasSidebar) {
    if (!desktop) await nav.getByRole("button", { name: "Toggle tool sidebar" }).click();
    const bulk = sidebar.getByRole("link", { name: /^Bulk tools \d+$/ });
    await expect(bulk).toHaveAttribute("href", "/bulk-tools");
    await bulk.click();
    await expect(page).toHaveURL(/\/bulk-tools$/);
    catalogue = page.getByRole("region", { name: "Choose a bulk image tool" });
  } else {
    await nav.getByLabel("Browse image tools").click();
  }
  for (const route of ["batch-resize", "bulk-background-remover"]) {
    await expect(catalogue.locator(`a[href="/${route}"]`)).toBeVisible();
  }
  for (const action of ["resize", "compress", "convert"]) {
    expect((await page.request.get(`/batch-${action}`)).status()).toBe(200);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  const resizer = catalogue.locator('a[href="/batch-resize"]');
  if (hasSidebar) await expect(resizer.getByRole("heading", { name: "Bulk Image Resizer", exact: true })).toBeVisible();
  else await expect(resizer).toHaveAccessibleName("Bulk Image Resizer");
  await screenshot(page, info.project.name, "navigation");
});

outageTest('account menu remains navigable during a session service outage', async ({page}) => {
  await page.route('**/api/auth/get-session', route => route.fulfill({status:503,json:{error:'temporarily unavailable'}}));
  await page.goto('/');
  const nav=page.getByRole('navigation',{name:'Primary'});
  await nav.getByLabel('Your account',{exact:true}).click();
  await expect(nav.getByText('We couldn’t check your account. Please retry.')).toBeVisible();
  await expect(nav.getByRole('link',{name:'Account settings',exact:true})).toHaveAttribute('href','/account#profile');
  await expect(nav.getByRole('button',{name:'Retry account check'})).toBeVisible();
});
