import sharp from "sharp";
import { test, expect, openImage, activate, downloadImage, nativeTouch, fixture } from "./helpers";

const preview = (page: Parameters<typeof openImage>[0]) => page.locator("canvas").first().evaluate(canvas => (canvas as HTMLCanvasElement).toDataURL());

test("text, undo and redo change and restore actual output pixels", async ({ page }) => {
  await openImage(page, "editor");
  const original = await preview(page);
  await activate(page, page.getByRole("button", { name: "Text (T)", exact: true }));
  await page.getByPlaceholder("Enter your text...").fill("Hello");
  await activate(page, page.getByRole("button", { name: "Add Text", exact: true }));
  await expect.poll(() => preview(page)).not.toBe(original);
  const edited = await preview(page);
  await expect(page.getByTitle("Undo (Ctrl+Z)", { exact: true })).toBeEnabled();
  await activate(page, page.getByTitle("Undo (Ctrl+Z)", { exact: true }));
  await expect.poll(() => preview(page)).toBe(original);
  await activate(page, page.getByTitle("Redo (Ctrl+Shift+Z)", { exact: true }));
  await expect.poll(() => preview(page)).toBe(edited);
  // Compare the same PNG decode path; Firefox rounds translucent RGB during encoding.
  const expected = await sharp(Buffer.from((await preview(page)).split(",")[1], "base64")).ensureAlpha().raw().toBuffer();
  await activate(page, page.getByRole("button", { name: "Download (E)", exact: true }));
  await activate(page, page.getByRole("button", { name: "Create result", exact: true }));
  const output = await downloadImage(page);
  expect(output.data.equals(expected), "Text preview/export pixel parity").toBe(true);
});

for (const mode of ["Draw (D)", "Shapes (S)"]) test(`${mode}: gesture changes image pixels and exports them`, async ({ page, browserName, isMobile }) => {
  await openImage(page, "editor");
  await activate(page, page.getByRole("button", { name: mode, exact: true }));
  const original = await preview(page);
  const canvas = page.locator("canvas").first();
  await canvas.scrollIntoViewIfNeeded();
  const box = (await canvas.boundingBox())!;
  const x = box.x + box.width * 0.25, y = box.y + box.height * 0.6;
  const dx = box.width * 0.2, dy = box.height * 0.15;
  if (isMobile && browserName === "chromium") {
    await nativeTouch(page, canvas.locator("../.."), [[[x, y]], [[x + dx / 2, y + dy / 2]], [[x + dx, y + dy]], []]);
  } else {
    // Desktop native pointer path also checks the engine's editor rendering on mobile layouts.
    // WebKit physical multi-touch/drawing compatibility remains a separate device check.
    await page.mouse.move(x, y); await page.mouse.down();
    await page.mouse.move(x + dx, y + dy, { steps: 5 }); await page.mouse.up();
  }
  await expect.poll(() => preview(page)).not.toBe(original);
  const expected = await sharp(Buffer.from((await preview(page)).split(",")[1], "base64")).ensureAlpha().raw().toBuffer();
  await activate(page, page.getByRole("button", { name: "Download (E)", exact: true }));
  await activate(page, page.getByRole("button", { name: "Create result", exact: true }));
  expect((await downloadImage(page)).data.equals(expected), "Preview/export pixel parity").toBe(true);
});

test("damaged image shows a useful error; a valid replacement still works", async ({ page }) => {
  await page.goto("/editor");
  await page.locator('astro-island[component-export="ImageEditor"]:not([ssr])').waitFor();
  await page.locator("input[type=file]").setInputFiles({ name: "broken.png", mimeType: "image/png", buffer: Buffer.from("not a PNG") });
  await expect(page.getByRole("alert")).toBeVisible();
  await page.locator("input[type=file]").setInputFiles(await fixture());
  await expect(page.locator("canvas").first()).toBeVisible();
  await activate(page, page.getByRole("button", { name: "Download (E)", exact: true }));
  await activate(page, page.getByRole("button", { name: "Create result", exact: true }));
  expect((await downloadImage(page)).info.width).toBe(240);
});

test("start over accepts a new image instead of retaining the previous result", async ({ page }) => {
  await openImage(page, "editor");
  await activate(page, page.getByRole("button", { name: "Download (E)", exact: true }));
  await activate(page, page.getByRole("button", { name: "Create result", exact: true }));
  await activate(page, page.getByRole("button", { name: "Choose another image", exact: true }));
  await expect(page.getByRole("button", { name: "Select image", exact: true })).toBeVisible();
  await page.locator("input[type=file]").setInputFiles(await fixture("jpeg"));
  await expect(page.locator("canvas").first()).toBeVisible();
  await activate(page, page.getByRole("button", { name: "Download (E)", exact: true }));
  await activate(page, page.getByRole("button", { name: "Create result", exact: true }));
  expect((await downloadImage(page)).info.width).toBe(240);
});

test("encoder format fallback is rejected visibly, then retry produces correctly labeled JPEG", async ({ page }) => {
  await openImage(page, "editor", await fixture("jpeg"));
  await activate(page, page.getByRole("button", { name: "Download (E)", exact: true }));
  await expect(page.getByRole("combobox", { name: "Output format" })).toHaveValue("jpeg");
  await expect(page.getByRole("combobox", { name: "Output format" })).toBeDisabled();
  await page.evaluate(() => {
    const original = HTMLCanvasElement.prototype.toBlob;
    HTMLCanvasElement.prototype.toBlob = function (callback, _mimeType, quality) {
      HTMLCanvasElement.prototype.toBlob = original;
      original.call(this, callback, "image/png", quality);
    };
  });
  const action = page.getByRole("button", { name: "Create result", exact: true });
  await activate(page, action);
  await expect(page.getByRole("alert")).toBeVisible();
  await expect(action).toBeEnabled();
  await activate(page, action);
  const output = await downloadImage(page);
  expect(output.metadata.format).toBe("jpeg");
  expect(output.filename).toMatch(/\.jpg$/);
});

test("top toolbar keeps navigation visible and resizing preserves edits", async ({ page }) => {
  await openImage(page, "editor");
  const nav = await page.getByRole("navigation", {name:"Primary"}).boundingBox();
  const toolbar = await page.locator("[data-editor-toolbar]").boundingBox();
  const original = await preview(page);
  expect(toolbar!.y).toBeGreaterThanOrEqual(nav!.y + nav!.height - 1);
  await activate(page, page.getByRole("button", {name:"Text (T)",exact:true}));
  await page.getByPlaceholder("Enter your text...").fill("Resize keeps this");
  await activate(page, page.getByRole("button", {name:"Add Text",exact:true}));
  await expect.poll(() => preview(page)).not.toBe(original);
  const expected = await sharp(Buffer.from((await preview(page)).split(",")[1], "base64")).ensureAlpha().raw().toBuffer();
  await activate(page, page.getByRole("button", {name:"Resize",exact:true}));
  await page.getByRole("combobox", {name:"Image fit"}).selectOption("fit");
  await page.getByText("More options", {exact:true}).click();
  await expect(page.getByRole("combobox", {name:"Output format"})).toHaveValue("png");
  await expect(page.getByRole("combobox", {name:"Output format"})).toBeDisabled();
  await page.getByRole("combobox", {name:"Padding background"}).selectOption("transparent");
  await activate(page, page.getByRole("button", {name:"Resize image",exact:true}));
  const output = await downloadImage(page);
  expect(output.info.width).toBe(240);
  expect(output.data.equals(expected), "Resize preserves the composed edits at unchanged dimensions").toBe(true);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});
