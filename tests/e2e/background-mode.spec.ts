import { test, expect, fixture } from "./helpers";

test("AI image tools no longer expose local Fast or Quality mode controls", async ({ page }) => {
  const crashes: string[] = [];
  page.on("crash", () => crashes.push("renderer crash"));
  await page.goto("/background-remover");
  await page.locator('input[type="file"]').setInputFiles(await fixture("jpeg"));
  await expect(page.getByRole("button", { name: "Create free preview" })).toBeVisible();
  await expect(page.getByRole("radio", { name: /Fast mode|Quality mode/ })).toHaveCount(0);
  await expect(page.locator('summary[aria-label="Processing mode"]')).toHaveCount(0);
  expect(crashes).toEqual([]);
  expect(page.workers()).toHaveLength(0);
});
