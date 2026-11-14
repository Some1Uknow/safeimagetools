import { mkdir } from "node:fs/promises";
import { test, expect } from "./helpers";
import type { Page } from "@playwright/test";

const attempt = "12345678-1234-4234-8234-123456789abc";
const user = { id: "pricing-review-user", name: "Pricing Review", email: "pricing-review@example.test", emailVerified: true, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
const screenshotDir = "reports/phase2.5-pricing-ux-20261020/screenshots";
type WindowWithLayoutShift = Window & { __sitLayoutShift?: number; __sitLayoutObserver?: PerformanceObserver };

async function mockAccount(page: Page) {
  const state = {
    allowlisted: true, subscriptionBlocked: true, premiumActive: false, purchasedCredits: 0, aiCreditsRemaining: 0,
    plan: "yearly" as "monthly" | "yearly" | null, subscriptionState: "past_due" as string | null,
    monthlyRemaining: 0, cancelAtPeriodEnd: false, checkoutCalls: 0,
  };
  await page.route("**/api/auth/get-session", (route) => route.fulfill({ json: { user, session: { id: "pricing-review-session", userId: user.id, token: "test-token", expiresAt: new Date(Date.now() + 86_400_000).toISOString() } } }));
  await page.route("**/api/auth/capabilities", (route) => route.fulfill({ json: { google: true, emailPassword: false } }));
  await page.route("**/api/billing/status", (route) => route.fulfill({ json: { data: {
    userId: user.id, purchasedCredits: state.purchasedCredits, aiCreditsRemaining: state.aiCreditsRemaining, premiumActive: state.premiumActive, plan: state.plan,
    paidThrough: null, renewalAt: null, cancelAtPeriodEnd: state.cancelAtPeriodEnd, accessFresh: true, checkoutBlocked: state.subscriptionBlocked,
    checkoutEnabled: state.allowlisted, subscriptionState: state.subscriptionState, usage: { total: 100, used: 100 - state.monthlyRemaining, reserved: 0, remaining: state.monthlyRemaining, resetsAt: null },
  } } }));
  await page.route("**/api/billing/checkout", async (route) => {
    state.checkoutCalls += 1;
    return route.fulfill({ status: 403, json: { error: { code: "checkout_not_allowed" } } });
  });
  return state;
}

test("pricing and zero-credit paywall are clear, responsive and do not start checkout", async ({ page }) => {
  await mkdir(screenshotDir, { recursive: true });
  const state = await mockAccount(page);
  await page.addInitScript(() => {
    const measuredWindow = window as WindowWithLayoutShift;
    measuredWindow.__sitLayoutShift = 0;
    const observer = new PerformanceObserver((list) => {
      for (const item of list.getEntries()) {
        const shift = item as PerformanceEntry & { hadRecentInput?: boolean; value?: number };
        if (!shift.hadRecentInput) measuredWindow.__sitLayoutShift = (measuredWindow.__sitLayoutShift ?? 0) + (shift.value ?? 0);
      }
    });
    observer.observe({ type: "layout-shift", buffered: true });
    measuredWindow.__sitLayoutObserver = observer;
  });
  await page.setViewportSize({ width: 1440, height: 960 });
  await page.goto("/pricing");

  await expect(page.getByRole("heading", { name: "Plans and pricing", level: 1 })).toBeVisible();
  await expect(page.getByText("Everyday tools are free. Credits pay for full-size AI results and large batches.")).toBeVisible();
  await expect(page.getByText("Your Premium plan needs attention")).toBeVisible();
  await expect(page.getByRole("tab", { name: "One-Time", exact: true })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("button", { name: "Get Max", exact: true })).toBeEnabled();
  await expect(page.getByRole("button", { name: "Get Starter", exact: true })).toBeEnabled();
  await expect(page.getByText("Best-value one-time pack")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Everything you can do" })).toBeVisible();
  await expect(page.locator(".sit-tool-card")).toHaveCount(22);
  await expect(page.locator(".sit-tool-card svg")).toHaveCount(22);
  await expect(page.locator(".sit-showcase")).toHaveCount(0);
  await expect(page.getByText(/No install needed\./)).toHaveCount(0);
  const offerCards = await page.locator(".sit-pack").evaluateAll(cards => cards.map(card => card.getBoundingClientRect().width));
  expect(Math.abs(offerCards[0] - offerCards[1]), "Max and Starter should have matching widths").toBeLessThan(1);
  const pricingBounds = await page.locator(".sit-purchase-section").boundingBox();
  const contentBounds = await page.locator(".sit-pricing .sit-container").boundingBox();
  expect(pricingBounds).not.toBeNull();
  expect(contentBounds).not.toBeNull();
  expect(Math.abs(pricingBounds!.x - contentBounds!.x), "offer panel should align with the page title").toBeLessThan(1);
  expect(Math.abs(pricingBounds!.width - contentBounds!.width), "offer panel should use the full content width").toBeLessThan(1);
  await expect(page.getByRole("heading", { name: "Compare your options" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Simple credit use" })).toBeVisible();
  const comparisonBeforeCreditGuide = await page.locator(".sit-compare-section").evaluate(compare => Boolean(compare.compareDocumentPosition(document.querySelector(".sit-credit-summary")!) & Node.DOCUMENT_POSITION_FOLLOWING));
  expect(comparisonBeforeCreditGuide, "credit-use guide should follow plan comparison").toBe(true);
  await expect(page.locator(".sit-credit-table tbody tr")).toHaveCount(6);
  await expect(page.locator(".sit-credit-table")).toContainText("1 credit per successful full-size result");
  await expect(page.locator(".sit-credit-table")).toContainText("First 5 eligible images free");
  const comparisonCellPadding = await page.locator(".sit-comparison thead th").first().evaluate(cell => getComputedStyle(cell).paddingTop);
  expect(Number.parseFloat(comparisonCellPadding), "comparison table cells should have comfortable vertical padding").toBeGreaterThanOrEqual(15);
  await expect(page.getByRole("heading", { name: "Credit costs by tool", exact: true })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Frequently asked questions" })).toBeVisible();
  await expect(page.locator(".sit-faq details")).toHaveCount(7);
  await expect(page.locator("meta[name='robots']")).toHaveAttribute("content", "index,follow");
  await expect(page.locator("script[src*='adsbygoogle'], script[src*='pagead']")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Get Max", exact: true })).toBeInViewport();
  await page.evaluate(async () => { await document.fonts.ready; });
  await page.waitForTimeout(150);
  expect(await page.evaluate(() => (window as WindowWithLayoutShift).__sitLayoutShift ?? 0), "initial pricing layout shift").toBeLessThan(0.1);
  await page.screenshot({ path: `${screenshotDir}/after-pricing-desktop.png`, fullPage: true, animations: "disabled" });

  await page.getByRole("tab", { name: "Subscription", exact: true }).click();
  await expect(page.locator(".sit-offer-panel")).toHaveCSS("animation-name", "sit-pricing-enter");
  await expect(page.getByRole("link", { name: /Review your plan/ })).toBeVisible();
  state.subscriptionBlocked = false;
  state.subscriptionState = null;
  await page.evaluate(() => sessionStorage.removeItem("premium-billing-display-v1"));
  await page.reload();
  await page.getByRole("tab", { name: "Subscription", exact: true }).click();
  await expect(page.getByRole("button", { name: /Yearly · Save 16.3%/ })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("button", { name: "Choose Yearly Premium" })).toBeEnabled();
  await expect(page.locator(".sit-subscription .sit-quantity")).toContainText("200 credits refreshed monthly");
  const subscriptionBounds = await page.locator(".sit-subscription").boundingBox();
  expect(subscriptionBounds).not.toBeNull();
  expect(Math.abs(subscriptionBounds!.width - pricingBounds!.width), "subscription offer should align with the full-width pack panel").toBeLessThan(1);
  await expect(page.locator(".sit-subscription .sit-fine")).toContainText("Billed $19.99 once per year");
  await page.screenshot({ path: `${screenshotDir}/after-subscription-desktop.png`, fullPage: true, animations: "disabled" });
  await page.setViewportSize({ width: 375, height: 812 });
  await page.screenshot({ path: `${screenshotDir}/after-subscription-mobile-375.png`, fullPage: true, animations: "disabled" });
  await page.setViewportSize({ width: 1440, height: 960 });
  await page.getByRole("button", { name: "Monthly", exact: true }).click();
  await expect(page.getByRole("button", { name: "Choose Monthly Premium" })).toBeEnabled();
  await expect(page.locator(".sit-subscription .sit-price")).toContainText("$1.99");
  await expect(page.locator(".sit-plan-summary")).toHaveCSS("animation-name", "sit-pricing-monthly-enter");
  await page.getByRole("button", { name: /Yearly · Save 16.3%/ }).click();

  for (const width of [320, 375, 768, 1440]) {
    await page.setViewportSize({ width, height: width === 320 ? 568 : 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `pricing overflow at ${width}px`).toBe(true);
    await expect(page.locator(".sit-credit-summary")).toBeVisible();
    await expect(page.locator(".sit-credit-table tbody tr")).toHaveCount(6);
    const billingToggle = await page.locator(".sit-billing-toggle").boundingBox();
    const purchaseColumn = await page.locator(".sit-subscription-purchase").boundingBox();
    expect(billingToggle).not.toBeNull();
    expect(purchaseColumn).not.toBeNull();
    expect(billingToggle!.width, `billing toggle should stop after Yearly at ${width}px`).toBeLessThan(purchaseColumn!.width);
    if (width <= 768) {
      await expect(page.locator(".sit-comparison")).toBeHidden();
      await expect(page.getByText("Compare all five options")).toBeVisible();
      if (width === 320) {
        await page.getByText("Compare all five options").click();
        await expect(page.locator(".sit-mobile-plan-grid article")).toHaveCount(5);
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "expanded comparison overflow at 320px").toBe(true);
        await page.getByText("Compare all five options").click();
      }
    } else {
      await expect(page.locator(".sit-comparison table")).toBeVisible();
    }
  }
  await page.getByRole("tab", { name: "One-Time", exact: true }).click();
  await page.setViewportSize({ width: 375, height: 812 });
  await expect(page.getByRole("button", { name: "Get Max", exact: true })).toBeInViewport();
  await page.screenshot({ path: `${screenshotDir}/after-pricing-mobile-375.png`, fullPage: true, animations: "disabled" });

  await page.getByRole("tab", { name: "One-Time", exact: true }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("tab", { name: "Subscription", exact: true })).toBeFocused();

  state.subscriptionBlocked = true;
  state.subscriptionState = "past_due";
  await page.evaluate(() => sessionStorage.removeItem("premium-billing-display-v1"));
  await page.addInitScript((id) => sessionStorage.setItem("iloveimg.premium-image.v1", JSON.stringify({ jobId: id, action: "remove-background", strength: 0 })), attempt);
  await page.route("**/api/images/status?*", (route) => route.fulfill({ json: { data: { jobId: attempt, state: "ready", action: "remove-background", previewAvailable: true, previewDimensions: { width: 300, height: 200 }, hdDimensions: { width: 1200, height: 800 }, expiresAt: new Date(Date.now() + 3_600_000).toISOString(), errorCode: null } } }));
  await page.route("**/api/images/download", (route) => route.fulfill({ json: { data: { downloadUrl: "/examples/guides/batch/small-300x200.png", dimensions: { width: 300, height: 200 }, expiresAt: new Date(Date.now() + 3_600_000).toISOString() } } }));
  await page.route("**/api/images/render", (route) => route.fulfill({ json: { error: { code: "premium_required", message: "Use credits for a full-size result." } } }));
  await page.setViewportSize({ width: 1440, height: 960 });
  await page.goto("/background-remover");
  await page.getByRole("button", { name: /Download HD/ }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Download your full-size result." })).toBeVisible();
  await expect(page.getByText("Your Premium plan needs attention.")).toBeVisible();
  await expect(page.getByRole("link", { name: /Review your plan/ })).toHaveAttribute("href", "/account#premium");
  await expect(page.getByRole("radio", { name: /Max/ })).toBeVisible();
  await expect(page.getByRole("radio", { name: /Starter/ })).toBeVisible();
  await expect(page.getByRole("button", { name: "Get Max · $3.99", exact: true })).toBeEnabled();
  await page.screenshot({ path: `${screenshotDir}/after-paywall-desktop.png`, fullPage: true, animations: "disabled" });
  for (const width of [320, 375, 768, 1440]) {
    await page.setViewportSize({ width, height: width === 320 ? 568 : 812 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `paywall overflow at ${width}px`).toBe(true);
  }
  await page.setViewportSize({ width: 375, height: 812 });
  await expect(page.getByRole("button", { name: "Get Max · $3.99", exact: true })).toBeInViewport();
  await page.screenshot({ path: `${screenshotDir}/after-paywall-mobile-375.png`, fullPage: true, animations: "disabled" });
  expect(state.checkoutCalls).toBe(0);

  state.allowlisted = false;
  await page.evaluate(() => sessionStorage.removeItem("premium-billing-display-v1"));
  await page.goto("/pricing");
  await expect(page.getByRole("button", { name: "Get Max", exact: true })).toBeDisabled();
  await expect(page.getByRole("button", { name: "Get Starter", exact: true })).toBeDisabled();
  await expect(page.getByText("Checkout is not enabled for this account.")).toBeVisible();
  expect(state.checkoutCalls).toBe(0);
});

test("pricing distinguishes active Premium, expired plans and One-Time credit wallets", async ({ page }) => {
  const state = await mockAccount(page);
  await page.goto("/pricing");
  await expect(page.getByText("Your Premium plan needs attention")).toBeVisible();

  state.premiumActive = true;
  state.subscriptionBlocked = true;
  state.subscriptionState = "active";
  state.plan = "monthly";
  state.monthlyRemaining = 100;
  state.purchasedCredits = 4;
  state.aiCreditsRemaining = 104;
  await page.evaluate(() => sessionStorage.removeItem("premium-billing-display-v1"));
  await page.reload();
  await expect(page.getByText("Premium is active")).toBeVisible();
  await expect(page.getByText(/100 monthly credits available · 4 One-Time credits/)).toBeVisible();
  await page.getByRole("tab", { name: "Subscription", exact: true }).click();
  await expect(page.getByRole("link", { name: "Manage your plan" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Choose Yearly Premium" })).toHaveCount(0);
  await page.getByRole("tab", { name: "One-Time", exact: true }).click();
  await expect(page.getByRole("button", { name: "Get Max", exact: true })).toBeEnabled();

  state.premiumActive = false;
  state.subscriptionBlocked = false;
  state.subscriptionState = "paused";
  state.plan = "monthly";
  state.monthlyRemaining = 0;
  state.aiCreditsRemaining = state.purchasedCredits;
  await page.evaluate(() => sessionStorage.removeItem("premium-billing-display-v1"));
  await page.reload();
  await expect(page.getByText("Your Premium plan needs attention")).toBeVisible();
  await expect(page.getByRole("link", { name: "Review Premium" })).toBeVisible();
  await page.getByRole("tab", { name: "Subscription", exact: true }).click();
  await expect(page.getByRole("button", { name: "Choose Yearly Premium" })).toBeEnabled();

  state.subscriptionState = "expired";
  state.premiumActive = false;
  state.subscriptionBlocked = false;
  state.purchasedCredits = 0;
  state.aiCreditsRemaining = 0;
  state.monthlyRemaining = 0;
  await page.evaluate(() => sessionStorage.removeItem("premium-billing-display-v1"));
  await page.reload();
  await expect(page.getByText("No active Premium plan")).toBeVisible();
  await expect(page.getByText("Your previous plan is not active. Free image tools remain available, and you can choose a plan again.")).toBeVisible();

  state.subscriptionState = null;
  state.plan = null;
  state.purchasedCredits = 5;
  state.aiCreditsRemaining = 5;
  await page.evaluate(() => sessionStorage.removeItem("premium-billing-display-v1"));
  await page.reload();
  await expect(page.getByText("5 One-Time credits available")).toBeVisible();
  expect(state.checkoutCalls).toBe(0);
});

test("anonymous pricing keeps free tools clear and does not call checkout", async ({ page }) => {
  await page.route("**/api/auth/get-session", (route) => route.fulfill({ json: null }));
  await page.route("**/api/auth/capabilities", (route) => route.fulfill({ json: { google: true, emailPassword: false } }));
  let checkoutCalls = 0;
  await page.route("**/api/billing/checkout", async (route) => {
    checkoutCalls += 1;
    return route.fulfill({ status: 403, json: { error: { code: "checkout_not_allowed" } } });
  });
  await page.goto("/pricing");
  await expect(page.getByText("Sign in before checkout. Your image stays in the tool tab.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Get Max", exact: true })).toBeEnabled();
  await expect(page.getByRole("heading", { name: "Everything you can do" })).toBeVisible();
  expect(checkoutCalls).toBe(0);
});
