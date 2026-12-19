import { mkdir } from "node:fs/promises";
import { test, expect, fixture, inViewport } from "./helpers";

for (const slug of ["background-remover", "blur-background"]) test(`${slug} selected workspace shows one filename and one operation`, async ({ page }) => {
  await page.goto(`/${slug}`);
  const file = await fixture("png");
  file.name = "a-very-long-landscape-filename-你好-".repeat(4) + ".png";
  await page.locator('input[aria-label="Choose a JPG, PNG, or WebP photo"]').setInputFiles(file);
  const workspace = page.locator('[data-portrait-ai-action]');
  await expect(workspace.locator('[data-image-filename]')).toHaveText(file.name);
  await expect(workspace.getByText(file.name, { exact: true })).toHaveCount(1);
  await expect(workspace.getByRole("button", { name: "Proceed", exact: true })).toBeEnabled();
  await expect(workspace.getByText("A free preview first")).toHaveCount(0);
  await expect(page.locator('[data-tool-intro]')).toBeHidden();
  await expect(page.locator('#tool-help')).toBeHidden();
  expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
  await workspace.getByText("Help", { exact: true }).click();
  await expect(workspace.getByRole("link", { name: "Privacy", exact: true })).toHaveAttribute("href", "/privacy");
  await inViewport(page, workspace.getByRole("button", { name: "Proceed", exact: true }));
  await inViewport(page, workspace.getByRole("button", { name: "Open another", exact: true }));
  const bounds = await workspace.boundingBox();
  const sidebar = page.locator("#preview-tool-sidebar");
  const desktopSidebar = page.viewportSize()!.width >= 1024 && await sidebar.count() === 1;
  if (desktopSidebar) await expect(sidebar).toBeVisible();
  const left = desktopSidebar ? (await sidebar.boundingBox())!.width : 0;
  expect(bounds?.x).toBe(left);
  expect(bounds?.width).toBe(page.viewportSize()!.width - left);
  expect(bounds?.y).toBe(0);
  expect(Math.abs(bounds!.height - page.viewportSize()!.height)).toBeLessThanOrEqual(1);
  await mkdir('/private/tmp/iluvimg-ux-matched', { recursive: true });
  await page.screenshot({ path: `/private/tmp/iluvimg-ux-matched/${page.viewportSize()!.width}-${slug}-selected.png` });
  const selecting = page.waitForEvent("filechooser");
  await workspace.getByRole("button", { name: "Open another", exact: true }).click();
  await (await selecting).setFiles(await fixture("jpeg"));
  await expect(workspace.locator('[data-image-filename]')).toHaveText("fixture.jpg");
  await expect(workspace.getByRole("button", { name: "Proceed", exact: true })).toBeEnabled();
  await workspace.getByRole("link", { name: "Go back", exact: true }).click();
  await expect(page.getByRole("button", { name: "Select image", exact: true })).toBeVisible();
});

for (const premium of [false, true]) test(`pricing is appropriate for ${premium ? "Premium" : "free"} account`, async ({ page }, info) => {
  const user = { id: "ux-pricing-user", name: "Test User", email: "ux@example.test", emailVerified: true, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
  await page.route('**/api/auth/get-session', route => route.fulfill({ json: { user, session: { id: "ux-session", userId: user.id, token: "local-test-token", expiresAt: new Date(Date.now() + 86400000).toISOString() } } }));
  await page.route('**/api/billing/status', route => route.fulfill({ json: { data: { userId: user.id, purchasedCredits: 0, aiCreditsRemaining: premium ? 198 : 0, premiumActive: premium, accessFresh: true, plan: premium ? "monthly" : null, checkoutBlocked: premium, checkoutEnabled: true, paidThrough: null, renewalAt: null, usage: { total: 200, used: 2, reserved: 0, remaining: 198, resetsAt: null } } } }));
  await page.goto('/pricing');
  if (premium) {
    await expect(page.getByText('Premium is active', { exact: true })).toBeVisible();
    await expect(page.getByRole('link', { name: /Manage Premium/ })).toBeVisible();
    await expect(page.getByText('198 monthly credits available.', { exact: true })).toBeVisible();
    await page.getByRole('tab', { name: 'Subscription', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Choose Yearly Premium' })).toHaveCount(0);
  } else {
    await expect(page.getByRole('button', { name: 'Get Max', exact: true })).toBeEnabled();
    await page.getByRole('tab', { name: 'Subscription', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Choose Yearly Premium' })).toBeEnabled();
    await expect(page.locator('.sit-subscription-purchase .sit-price')).toContainText('$19.99');
    await page.getByRole('button', { name: 'Monthly', exact: true }).click();
    await expect(page.locator('.sit-subscription-purchase .sit-price')).toContainText('$1.99');
  }
  await mkdir('/private/tmp/iluvimg-ux-review', { recursive: true });
  await page.screenshot({ path: `/private/tmp/iluvimg-ux-review/${info.project.name}-pricing-${premium ? 'premium' : 'free'}.png`, fullPage: true });
});
