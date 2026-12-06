import { readFile } from "node:fs/promises";
import sharp from "sharp";
import { test, expect, fixture } from "./helpers";

async function saveDownload(page: Parameters<typeof fixture>[0] extends never ? never : import("@playwright/test").Page) {
  const download = page.waitForEvent("download");
  return download;
}

test.describe("GTA 6 thumbnail maker", () => {
  test("renders the default YouTube thumbnail and exports 1280 × 720", async ({ page }) => {
    await page.goto("/gta-6-thumbnail-maker");
    await page.locator("[data-gta6-thumbnail-maker]").waitFor();
    await expect(page.locator("canvas[data-format='youtube']")).toBeVisible();

    await page.getByRole("radio", { name: "Wanted" }).click();
    await page.getByLabel("Title line 1").fill("VICE CITY RETURN");
    await page.getByLabel("Title line 2").fill("FIRST LOOK");
    await page.getByLabel("Badge").fill("100% REAL");

    const download = saveDownload(page);
    await page.getByRole("button", { name: "Download PNG" }).click();
    const file = await download;
    const path = await file.path();
    expect(path).toBeTruthy();
    const bytes = await readFile(path!);
    const meta = await sharp(bytes).metadata();
    expect(meta.width).toBe(1280);
    expect(meta.height).toBe(720);
    expect(meta.format).toBe("png");
    expect(bytes.length).toBeGreaterThan(5_000);
    expect(file.suggestedFilename()).toMatch(/vice-city-return-gta6-thumbnail-youtube\.png/);
  });

  test("switches to TikTok and exports 1080 × 1920", async ({ page }) => {
    await page.goto("/gta-6-thumbnail-maker");
    await page.locator("[data-gta6-thumbnail-maker]").waitFor();
    await page.getByRole("radio", { name: "TikTok" }).click();
    await expect(page.locator("canvas[data-format='tiktok']")).toBeVisible();
    await page.getByLabel("Title line 1").fill("GTA 6 CLIP");
    await page.getByLabel("Title line 2").fill("WAIT FOR IT");

    const download = saveDownload(page);
    await page.getByRole("button", { name: "Download JPG" }).click();
    const file = await download;
    const bytes = await readFile((await file.path())!);
    const meta = await sharp(bytes).metadata();
    expect(meta.width).toBe(1080);
    expect(meta.height).toBe(1920);
    expect(meta.format).toBe("jpeg");
  });

  test("accepts a screenshot and a cut-out", async ({ page }) => {
    await page.goto("/gta-6-thumbnail-maker");
    await page.locator("[data-gta6-thumbnail-maker]").waitFor();
    const image = await fixture("png");
    await page.locator('input[data-upload="background"]').setInputFiles(image);
    await page.locator('input[data-upload="cutout"]').setInputFiles(image);
    await expect(page.getByText("fixture.png").first()).toBeVisible();
    await expect(page.getByRole("button", { name: "Download PNG" })).toBeEnabled();
  });
});

test.describe("GTA 6 wallpaper maker", () => {
  test("exports the default 1920 × 1080 wallpaper", async ({ page }) => {
    await page.goto("/gta-6-wallpaper-maker");
    await page.locator("canvas[role='img']").waitFor();
    const download = saveDownload(page);
    await page.getByRole("button", { name: /Download 1920×1080/ }).click();
    const file = await download;
    const bytes = await readFile((await file.path())!);
    const meta = await sharp(bytes).metadata();
    expect(meta.width).toBe(1920);
    expect(meta.height).toBe(1080);
    expect(meta.format).toBe("jpeg");
  });

  test("exports a phone preset at its exact resolution", async ({ page }) => {
    await page.goto("/gta-6-wallpaper-maker");
    await page.locator("canvas[role='img']").waitFor();
    await page.getByRole("button", { name: "iPhone 16 / 17" }).click();
    const download = saveDownload(page);
    await page.getByRole("button", { name: /Download 1206×2622/ }).click();
    const file = await download;
    const bytes = await readFile((await file.path())!);
    const meta = await sharp(bytes).metadata();
    expect(meta.width).toBe(1206);
    expect(meta.height).toBe(2622);
  });

  test("adds a cut-out overlay and keeps the export resolution", async ({ page }) => {
    await page.goto("/gta-6-wallpaper-maker");
    await page.locator("canvas[role='img']").waitFor();
    await page.locator('button[title="VI Mark Vice"]').click();
    await expect(page.getByText("VI Mark Vice")).toBeVisible();
    await expect(page.getByText("Top layer")).toBeVisible();
    const download = saveDownload(page);
    await page.getByRole("button", { name: /Download 1920×1080/ }).click();
    const file = await download;
    const bytes = await readFile((await file.path())!);
    const meta = await sharp(bytes).metadata();
    expect(meta.width).toBe(1920);
    expect(meta.height).toBe(1080);
    expect(bytes.length).toBeGreaterThan(1_000);
  });

  test("accepts a custom screenshot as the background", async ({ page }) => {
    await page.goto("/gta-6-wallpaper-maker");
    await page.locator("canvas[role='img']").waitFor();
    await page.locator('input[type="file"]').first().setInputFiles(await fixture("jpeg"));
    await expect(page.getByText("Using")).toBeVisible();
    await expect(page.getByText("fixture.jpg")).toBeVisible();
  });
});

test.describe("GTA Online crew emblem converter", () => {
  test("builds an SVG payload and generates Social Club console code", async ({ page }) => {
    await page.goto("/gta-online-crew-emblem-resizer");
    await page.locator('input[data-upload="emblem-source"]').setInputFiles(await fixture("png"));
    await page.getByRole("group", { name: "Source image resize" }).getByRole("button", { name: "128" }).click();
    await page.getByRole("group", { name: "Colour mode" }).getByRole("button", { name: "Low" }).click();
    await page.getByRole("group", { name: "Decimal precision" }).getByRole("button", { name: "Low" }).click();
    await page.getByRole("button", { name: "Create emblem" }).click();
    await expect(page.getByText("Within estimated limit")).toBeVisible();
    await expect(page.locator("section .aspect-square svg")).toBeVisible();

    await page.getByRole("button", { name: "Generate code" }).click();
    const textarea = page.getByRole("textbox", { name: "Social Club console code" });
    await expect(textarea).toHaveValue(/svgData/);
    await expect(textarea).toHaveValue(/\/emblems\/save/);

    const payload = await textarea.evaluate((element) => {
      const code = (element as HTMLTextAreaElement).value;
      const svgMatch = code.match(/var svgData = "([^"]+)"/);
      const layerMatch = code.match(/var layerData = "([^"]+)"/);
      if (!svgMatch || !layerMatch) return null;
      const svg = atob(svgMatch[1]);
      const layers = JSON.parse(atob(layerMatch[1])) as { slug?: string }[];
      return {
        hasGradient: svg.includes("<linearGradient"),
        layerCount: layers.length,
        firstLayer: layers[1]?.slug ?? "",
      };
    });
    expect(payload).not.toBeNull();
    expect(payload!.hasGradient).toBe(true);
    expect(payload!.layerCount).toBeGreaterThan(1);
    expect(payload!.firstLayer).toBe("rectangles/21");
  });

  test("shows the converter UI, not a 512px raster resizer", async ({ page }) => {
    await page.goto("/gta-online-crew-emblem-resizer");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("crew emblem");
    await expect(page.getByRole("button", { name: "Create emblem" })).toBeVisible();
    await expect(page.getByText("SVG preview", { exact: true })).toBeVisible();
  });
});

test.describe("GTA tool localization", () => {
  test("the three GTA tools render French editor copy", async ({ page }) => {
    for (const [slug, copy] of [
      ["gta-6-thumbnail-maker", /Télécharger le PNG/],
      ["gta-6-wallpaper-maker", /Taille d’écran/],
      ["gta-online-crew-emblem-resizer", /Importer une image/],
    ] as const) {
      await page.goto(`/fr/${slug}`);
      await expect(page).toHaveTitle(/GTA/i);
      await expect(page.getByRole("heading", { level: 1 })).toContainText(/GTA|emblème/i);
      const html = await page.content();
      expect(html).toContain('hreflang="en"');
      expect(html).toContain('hreflang="fr"');
      await expect(page.locator("main")).toContainText(copy);
    }
  });
});

test("GTA 6 thumbnail independence disclaimer and metadata are present", async ({ page }) => {
  await page.goto("/gta-6-thumbnail-maker");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("GTA 6");
  const body = await page.locator("main").innerText();
  expect(body).toContain("not affiliated");
  expect(body).toContain("Rockstar Games");
  await expect(page.locator('meta[name="description"]')).toHaveAttribute("content", /GTA 6/s);
});
