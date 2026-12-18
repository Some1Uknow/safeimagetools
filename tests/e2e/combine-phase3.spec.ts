import sharp from "sharp";
import { test, expect } from "./helpers";

async function solid(name: string, width: number, height: number, background: string) {
  return {
    name, mimeType: "image/png",
    buffer: await sharp({ create: { width, height, channels: 3, background } }).png().toBuffer(),
  };
}

for (const fr of [false, true]) {
  test(`join without gaps exports both images in the chosen order (${fr ? "fr" : "en"})`, async ({ page }) => {
    await page.goto(fr ? "/fr/combine-images" : "/combine-images");
    await page.locator('astro-island[component-url*="UtilityWorkspace"]:not([ssr])').waitFor();
    const chooser = page.locator('input[type=file]').first();
    const red = await solid("red.png", 120, 60, "#ff0000");
    const blue = await solid("blue.png", 80, 80, "#0000ff");
    await chooser.setInputFiles([red, blue, red]);
    await expect(page.getByText(fr ? "Sélectionnez deux images à la fois." : "Choose two images at a time.")).toBeVisible();
    await chooser.setInputFiles(red);
    const layout = page.getByRole("combobox", { name: fr ? "Disposition" : "Layout", exact: true });
    await expect(layout).toBeVisible();
    await chooser.setInputFiles(blue);
    await page.getByRole("button", { name: fr ? "Inverser l’ordre des images" : "Swap images" }).click();
    if (fr) await layout.selectOption("stacked");
    await page.getByLabel(fr ? "Assembler sans espace" : "Join without gaps").check();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    await page.getByRole("button", { name: fr ? "Créer le résultat" : "Create result", exact: true }).click();
    const pending = page.waitForEvent("download");
    await page.getByRole("link", { name: fr ? "Télécharger l’image" : "Download image", exact: true }).click();
    const file = await pending;
    expect(file.suggestedFilename()).toMatch(/\.png$/);
    const image = sharp(await file.path());
    const [width, height] = fr ? [80, 120] : [180, 60];
    expect(await image.metadata()).toMatchObject({ format: "png", width, height });
    const pixels = await image.ensureAlpha().raw().toBuffer();
    for (let index = 0; index < width * height; index++) {
      const first = fr ? index < width * 80 : index % width < 60;
      if (pixels.readUInt32BE(index * 4) !== (first ? 0x0000ffff : 0xff0000ff)) throw new Error(`Unexpected pixel at ${index}`);
    }
  });
}
