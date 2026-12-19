import { readFile } from "node:fs/promises";
import sharp from "sharp";
import { test, expect } from "./helpers";

for (const fr of [false, true]) {
  test(`signature size limit blocks oversized output and allows retry without selecting again (${fr ? "fr" : "en"})`, async ({ page }) => {
    await page.goto(fr ? "/fr/signature-resizer" : "/signature-resizer");
    const box = page.locator('astro-island[component-url*="UtilityWorkspace"]:not([ssr])');
    await box.locator('input[type="file"]').first().setInputFiles("public/examples/application/synthetic.jpg");
    await box.locator("summary").filter({ hasText: fr ? "Saisir un autre poids" : "Enter another size" }).click();
    const limit = box.getByLabel(fr ? "Poids maximal (Ko)" : "Maximum file size (KB)");
    const create = box.getByRole("button", { name: fr ? /^Créer le résultat/ : /^Create result/ }).first();
    const alert = box.getByRole("alert");
    const link = box.locator("a[download]");
    await limit.fill("1");
    await create.press("Enter");
    await expect(alert).toContainText(fr ? "trop lourde" : "too large");
    await expect(alert).toBeFocused();
    await expect(link).toHaveCount(0);
    await limit.fill("500");
    await expect(alert).toHaveCount(0);
    await create.press("Enter");
    const [download] = await Promise.all([page.waitForEvent("download"), link.press("Enter")]);
    const bytes = await readFile(await download.path());
    expect(bytes.length).toBeLessThanOrEqual(500_000);
    expect(await sharp(bytes).metadata()).toMatchObject({ format: "jpeg", width: 1440, height: 1440 });
    await box.getByRole("button", { name: fr ? /Modifier à nouveau/ : /Edit again/ }).click();
    await box.getByRole("button", { name: fr ? "10 Ko" : "10 KB", exact: true }).click();
    await create.click();
    await expect(alert).toBeVisible();
    await expect(link).toHaveCount(0);
  });
}

for (const size of [19_999, 20_000, 20_001]) {
  test(`signature maximum of 20 KB checks actual final size at ${size} bytes`, async ({ page }) => {
    // Pad a native PNG in the test encoder only, so one byte controls the boundary.
    await page.addInitScript((length) => {
      const native = HTMLCanvasElement.prototype.toBlob;
      HTMLCanvasElement.prototype.toBlob = function (callback, type, quality) {
        native.call(this, (blob) => {
          if (blob && type === "image/png" && blob.size < length) {
            callback(new Blob([blob, new Uint8Array(length - blob.size)], { type }));
          } else callback(blob);
        }, type, quality);
      };
    }, size);
    await page.goto("/signature-resizer");
    const box = page.locator('astro-island[component-url*="UtilityWorkspace"]:not([ssr])');
    const buffer = await sharp({ create: { width: 64, height: 32, channels: 4, background: "#224466" } }).png().toBuffer();
    await box.locator('input[type="file"]').first().setInputFiles({ name: "signature.png", mimeType: "image/png", buffer });
    await box.getByRole("button", { name: "Create result", exact: true }).click();
    const link = box.locator("a[download]");
    if (size > 20_000) {
      await expect(box.getByRole("alert")).toContainText("20,001 bytes");
      await expect(link).toHaveCount(0);
    } else {
      const [download] = await Promise.all([page.waitForEvent("download"), link.click()]);
      const bytes = await readFile(await download.path());
      expect(bytes.length).toBe(size);
      expect(await sharp(bytes).metadata()).toMatchObject({ format: "png", width: 64, height: 32 });
    }
  });
}
