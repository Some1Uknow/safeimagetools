// Run from repository root with the locked Sharp version.
import sharp from "sharp";
import { writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";

const root = "public/research/limits/";
const rows = ["sample,sharp,quality,width,height,bytes,max_50000,max_51200,sha256"];
for (const sample of ["synthetic.jpg","landscape-original.jpg"]) {
  const source = sample === "synthetic.jpg" ? root + sample : "public/examples/compression/" + sample;
  for (let quality = 60; quality <= 95; quality++) {
    const {data,info} = await sharp(source).jpeg({quality}).toBuffer({resolveWithObject:true});
    rows.push([sample,sharp.versions.sharp,quality,info.width,info.height,data.length,data.length<=50000,data.length<=51200,createHash("sha256").update(data).digest("hex")].join(","));
    if (sample === "synthetic.jpg" && [79,80].includes(quality)) {
      assert.equal(data.length, quality === 80 ? 50216 : 47834);
      await writeFile(root + "form-" + quality + ".jpg",data);
    }
  }
}
await writeFile(root+"form.csv",rows.join("\n")+"\n");
