import assert from "node:assert/strict";
import { chromium } from "@playwright/test";
import { createVerifiedTestUser, grantTestPremium, prepareImagePremiumTest } from "../support/image-premium-test.mjs";

const test = await prepareImagePremiumTest({ autoProcessImages: true });
let browser;
try {
  const user = await createVerifiedTestUser({ baseURL: test.baseURL, runtime: test.runtime, label: "revoked-ui" });
  await grantTestPremium(test.pool, user.id);
  browser = await chromium.launch();
  const context = await browser.newContext();
  await context.addCookies(user.cookie.split(/;\s*/).map(pair => {
    const separator = pair.indexOf("=");
    return { name: pair.slice(0, separator), value: pair.slice(separator + 1), url: test.baseURL };
  }));
  const page = await context.newPage();
  await page.goto(`${test.baseURL}/background-remover`);
  await page.locator('input[type="file"]').setInputFiles("reports/background-quality-2026-10-10/fixtures/04-shoe.jpg");
  await page.getByRole("button", { name: "Proceed" }).click();
  await page.getByRole("heading", { name: "Image ready" }).waitFor({ timeout: 120_000 });
  await page.getByRole("button", { name: /^Download HD(?! Premium)/ }).waitFor();
  // The browser still has its previous paid status when the server revokes access.
  await test.pool.query("UPDATE billing_subscriptions SET access_block_reason = 'refunded' WHERE user_id = $1", [user.id]);
  await page.route("**/api/images/render", route => route.fulfill({
    status: 403,
    json: { error: { code: "premium_required", message: "Premium access is required for an HD download." } },
  }));
  await page.getByRole("button", { name: /^Download HD(?! Premium)/ }).click();
  await page.getByRole("dialog").waitFor();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: /Download HD Premium/ }).waitFor();
  assert.ok(await page.getByRole("button", { name: /Download HD Premium/ }).isVisible());
  assert.equal(await page.getByRole("button", { name: /^Download HD(?! Premium)/ }).count(), 0);
  await test.pool.query("UPDATE billing_subscriptions SET access_block_reason = NULL WHERE user_id = $1", [user.id]);
  await page.route("**/api/billing/status", route => route.fulfill({ status: 503, json: {} }));
  await page.evaluate(() => sessionStorage.removeItem("premium-billing-display-v1"));
  await page.reload();
  await page.getByRole("button", { name: "Check again", exact: true }).waitFor();
  assert.ok(await page.getByRole("button", { name: /Download preview/ }).isEnabled());
  await test.pool.query("UPDATE billing_subscriptions SET access_block_reason = NULL WHERE user_id = $1", [user.id]);
  await page.unroute("**/api/billing/status");
  await page.getByRole("button", { name: "Check again", exact: true }).click();
  await page.getByRole("button", { name: /^Download HD(?! Premium)/ }).waitFor();
  console.log("Failed account checks recover without reuploading and keep free preview available.");
  console.log("Revoked HD access immediately restores the upgrade button and paywall; preview remains available.");
} finally {
  await browser?.close();
  await test.close();
}
