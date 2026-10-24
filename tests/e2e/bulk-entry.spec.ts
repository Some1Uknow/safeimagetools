import { test, expect, fixture } from "./helpers";
import { bulkTools } from "../../lib/bulk-tools";

for (const tool of bulkTools) test(`${tool.slug}: homepage navigation exposes a working upload control`, async ({ page }) => {
  // Exercise a live dev server too, without requiring a local authentication backend.
  await page.route("**/api/auth/get-session", route => route.fulfill({ json: null }));
  await page.goto("/");
  await page.locator(`[data-catalogue-tool="/${tool.slug}"]`).click();
  await expect(page).toHaveURL(new RegExp(`/${tool.slug}$`));
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  const component = tool.slug === "bulk-background-remover" ? "BulkBackgroundRemover" : "BatchProcessor";
  await page.locator(`astro-island[component-url*="${component}"]:not([ssr])`).waitFor();
  const choose = page.getByRole("button", { name: "Choose images", exact: true });
  await expect(choose).toBeVisible();
  await expect(choose).toBeEnabled();
  if (tool.slug === "batch-resize") {
    await page.getByLabel("Maximum width").fill("120");
    await page.getByLabel("Maximum height").fill("120");
  }
  const pending = page.waitForEvent("filechooser");
  await choose.click();
  await (await pending).setFiles(await fixture("jpeg"));
  await expect(page.getByText("fixture.jpg", { exact: true }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: tool.slug === "bulk-background-remover" ? "Process queued images" : /^(Resize|Compress|Convert) 1 image$/ })).toBeVisible();
});
