import { test, expect } from "./helpers";
import { readFile } from "node:fs/promises";
import { unzipSync } from "fflate";
import sharp from "sharp";

for (const fr of [false,true]) {
  test("check form requirements "+(fr?"fr":"en"),async({page})=>{
    await page.goto((fr?"/fr":"")+"/guides/how-to-resize-photo-for-a-form#check-photo");
    const box=page.locator("#check-photo");
    const file=box.locator('[type=file]');
    const limits=box.locator('[type=number]');
    const result=box.locator("output");
    const save=box.locator(".numbers button");
    await limits.nth(3).fill("50");
    await limits.first().fill("1200");
    await box.locator("select").selectOption("PNG");
    await file.setInputFiles("public/research/limits/form-80.jpg");
    await expect(box.locator("strong")).toContainText(fr?"format":"wrong format");
    await box.locator(".numbers summary").click();
    await expect(result).toContainText(fr?"trop lourd":"too large");
    await expect(result).toContainText(fr?"1024 octets/Ko) → conforme":"1024 bytes/KB) → matches");
    await expect(result).toContainText(fr?"PNG → non conforme":"PNG → doesn’t match");
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
    const download=page.waitForEvent("download");
    await save.click();
    const report=await readFile(await (await download).path(),"utf8");
    expect(report).toContain("50216");
    expect(report).not.toContain("form-80");
    await file.setInputFiles("public/research/limits/form-79.jpg");
    await expect(result).toContainText("47834");
    await limits.last().fill("47.834");
    await expect(result).not.toContainText(fr?"trop lourd":"too large");
    await box.locator("[type=checkbox]").check();
    await expect(result).toContainText(fr?"trop lourd":"too large");
    await limits.nth(2).fill("60");
    await expect(save).toBeHidden();
    await limits.nth(2).fill("");
    const buffer=await sharp("public/research/limits/form-79.jpg").withMetadata({orientation:6}).jpeg().toBuffer();
    await file.setInputFiles({name:"wrong.png",mimeType:"image/png",buffer});
    await expect(result).toContainText("JPG · 800 × 1200");
    for(const format of ["png","webp"] as const){
      const sample=await sharp(buffer).toFormat(format).toBuffer();
      await file.setInputFiles({name:"wrong.jpg",mimeType:"image/jpeg",buffer:sample});
      await expect(result).toContainText(format==="png"?"PNG ·":"WebP ·");
    }
    await file.setInputFiles({name:"bad.png",mimeType:"image/png",buffer:Buffer.from("invalid")});
    await expect(save).toBeHidden();
    await expect(box.locator("strong")).toContainText(fr?"illisible":"read this image");
  });
}

for (const fr of [false,true]) {
  for(const fmt of ["JPG","PNG","WebP"]) test("corrected downloads "+fmt+" "+(fr?"fr":"en"), async({page,browserName})=>{
    await page.goto((fr?"/fr":"")+"/guides/how-to-resize-photo-for-a-form#check-photo");
    const box=page.locator("#check-photo");
    const fields=box.locator('[type=number]');
    await fields.last().fill("50");
    await box.locator('[type=file]').setInputFiles("public/research/limits/form-80.jpg");
    await expect(box.locator("strong")).toContainText(fr?"risque":"may be rejected");
    await fields.nth(2).fill("49.5");
    await expect(box.locator(".advice")).toContainText(fr?"étroite":"too narrow");
    await expect(box.locator("#fix")).toBeHidden();
    await fields.nth(2).fill("");
    await fields.last().fill("40");
    await expect(box.locator("strong")).toContainText(fr?"trop lourde":"too large");
    await fields.first().fill("200");
    await fields.nth(1).fill("230");
    await expect(box.locator("strong")).toContainText(fr?"dimensions":"wrong dimensions");
    {
      await fields.last().fill(fmt==="JPG"?"40":"500");
      await box.locator("select").selectOption(fmt);
      await expect(box.locator(".copy")).toBeHidden();
      await box.locator("#fix").click();
      if(fmt==="WebP" && !await page.evaluate(()=>document.createElement("canvas").toDataURL("image/webp").startsWith("data:image/webp"))){
        await expect(box.locator("p[role=status]")).toContainText(fr?"Impossible":"Couldn’t");
        return;
      }
      await expect(box.locator(".copy")).toBeVisible();
      const zip=browserName==="firefox" && fmt==="WebP";
      const [download]=await Promise.all([page.waitForEvent("download"),box.locator(zip?".archive":".copy").click()]);
      const saved=await readFile(await download.path());
      const data=zip?Buffer.from(unzipSync(saved)["photo.webp"]):saved;
      const meta=await sharp(data).metadata();
      expect([meta.format,meta.width,meta.height]).toEqual([fmt==="JPG"?"jpeg":fmt.toLowerCase(),200,230]);
      expect(data.length).toBeLessThan(fmt==="JPG"?40000:500000);
    }
    await fields.last().fill("0.001");
    await box.locator("select").selectOption("PNG");
    await box.locator("#fix").click();
    await expect(box.locator("p[role=status]")).toContainText(fr?"Aucune":"No copy");
    await expect(box.locator(".copy")).toBeHidden();
  });
}
