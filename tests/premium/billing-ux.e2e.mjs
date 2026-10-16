import assert from "node:assert/strict";
import { chromium, webkit } from "@playwright/test";
import { checkoutErrorMessage } from "../../lib/premium-messages.ts";
import { createVerifiedTestUser, prepareImagePremiumTest } from "../support/image-premium-test.mjs";

const test = await prepareImagePremiumTest();
try {
  const user = await createVerifiedTestUser({ baseURL: test.baseURL, runtime: test.runtime, label: "billing-ux" });
  for (const [engine, width] of [[chromium, 1365], [webkit, 320]]) {
    const browser = await engine.launch();
    try {
      const context = await browser.newContext({ viewport: { width, height: 900 } });
      await context.addCookies(user.cookie.split(/;\s*/).map(pair => {
        const i = pair.indexOf("=");
        return { name: pair.slice(0, i), value: pair.slice(i + 1), url: test.baseURL };
      }));
      const page = await context.newPage();
      await page.clock.install();
      let checks = 0;
      let state = "reconciliation_required";
      let status = 200;
      let providerRetryAfter = 30;
      await page.route("**/api/billing/checkout-status?*", route => {
        checks++;
        return route.fulfill({ status, json: { data: { state, retryAfterSeconds: providerRetryAfter } } });
      });
      const url = `${test.baseURL}/billing/success?attemptId=11111111-1111-4111-8111-111111111111`;
      await page.goto(url);
      await page.getByRole("button", { name: "Check again", exact: true }).waitFor();
      assert.ok(await page.getByText(/Don’t pay again/).isVisible());
      assert.equal(await page.getByText(/remains locked/).count(), 0);
      state = "confirmed";
      await page.clock.fastForward(31_000);
      await page.getByText("Premium is ready.", { exact: true }).waitFor();
      assert.ok(checks >= 2, "delayed confirmation keeps polling without another payment");

      // A webhook can settle while the provider's 30-second cooldown is active.
      state = "pending";
      const pendingCheck = page.waitForResponse(r=>r.url().includes("/api/billing/checkout-status"));
      await page.reload();
      await pendingCheck;
      await page.getByRole("heading", {name:"Confirming your payment",exact:true}).waitFor();
      await page.locator("[data-payment-spinner]").waitFor();
      const beforeConfirmation = checks;
      await page.screenshot({path:`/private/tmp/payment-spinner-${engine.name()}-${width}.png`});
      state = "confirmed";
      await page.clock.fastForward(2_100);
      await page.getByText("Premium is ready.", {exact:true}).waitFor();
      assert.ok(checks > beforeConfirmation, "local confirmation does not wait for provider cooldown");
      assert.equal(await page.locator("[data-payment-spinner]").count(),0);
      const settledChecks = checks;
      await page.clock.fastForward(10_000);
      assert.equal(checks,settledChecks,"polling stops after confirmation");

      state = "expired";
      await page.reload();
      await page.getByRole("link", { name: "Try checkout again" }).waitFor();
      assert.equal(await page.getByRole("button", { name: "Check again" }).count(), 0);

      state = "pending";
      status = 401;
      await page.reload();
      await page.getByRole("link", { name: "Sign in to continue" }).waitFor();

      status = 404;
      await page.reload();
      await page.getByText(/We can’t find this checkout in your account/).waitFor();
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));

      status = 200;
      state = "reconciliation_required";
      await page.reload();
      await page.getByRole("button", { name: "Check again" }).waitFor();
      state = "confirmed";
      await page.getByRole("button", { name: "Check again" }).click();
      await page.getByText("Premium is ready.", { exact: true }).waitFor();
      state = "pending";
      status = 503;
      await page.reload();
      await page.getByText(/We can’t check your payment right now/).waitFor();
      await page.clock.fastForward(301_000);
      await page.getByRole("heading", { name: "Payment still pending" }).waitFor();
      assert.ok(await page.getByRole("button", { name: "Check again" }).isVisible());
      assert.ok(await page.getByRole("link", { name: "Contact us", exact: true }).isVisible());
      assert.equal(await page.getByRole("link", { name: "Try checkout again" }).count(), 0);
      console.log(`${engine.name()} ${width}px: delayed confirmation, retry, failed checkout, sign-in and missing checkout, network failure and timeout recovery passed`);
    } finally { await browser.close(); }
  }
  assert.equal(checkoutErrorMessage({ error: { code: "unknown_provider_error", message: "secret internal error" } }), "We can’t open checkout right now. Try again shortly.");
  assert.match(checkoutErrorMessage({ error: { code: "checkout_outcome_unknown" } }), /Don’t pay again/);
} finally { await test.close(); }
