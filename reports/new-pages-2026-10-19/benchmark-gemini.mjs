import sharp from 'sharp';
import fs from 'node:fs/promises';
import { performance } from 'node:perf_hooks';
import { removeWatermarkFromImageDataSync } from '../../lib/vendor/gemini-engine.js';
globalThis.ImageData = class { constructor(data,width,height) { if(typeof data==='number') {this.width=data;this.height=width;this.data=new Uint8ClampedArray(data*width*4);} else {this.data=data;this.width=width;this.height=height ?? data.length/(width*4);} } };
const root=process.argv[2] ?? '/tmp/iluvimg-gemini-source';
const samples=['1-1.png','16-9.png','2-3.png','20260520-1.png','20260607.png'];
const rows=[];
for(const name of samples) {
 const {data,info}=await sharp(`${root}/src/assets/samples/${name}`).ensureAlpha().raw().toBuffer({resolveWithObject:true});
 const original=new Uint8ClampedArray(data);const start=performance.now();
 const result=removeWatermarkFromImageDataSync(new ImageData(new Uint8ClampedArray(original),info.width,info.height));
 let changed=0;for(let i=0;i<original.length;i+=4) if(original[i]!==result.imageData.data[i]||original[i+1]!==result.imageData.data[i+1]||original[i+2]!==result.imageData.data[i+2])changed++;
 rows.push({name,width:info.width,height:info.height,ms:Math.round(performance.now()-start),changedPixels:changed,meta:result.meta});
 await sharp(Buffer.from(result.imageData.data),{raw:{width:info.width,height:info.height,channels:4}}).png().toFile(`/tmp/iluvimg-gemini-${name}`);
}
for(const colour of ['#597a9a','#ffffff','#111111']) {
 const {data,info}=await sharp({create:{width:1024,height:1024,channels:4,background:colour}}).raw().toBuffer({resolveWithObject:true});
 const start=performance.now(); const result=removeWatermarkFromImageDataSync(new ImageData(new Uint8ClampedArray(data),info.width,info.height));
 rows.push({name:`clean-${colour}`,ms:Math.round(performance.now()-start),changed:Buffer.compare(data,Buffer.from(result.imageData.data))!==0,meta:result.meta});
}
await fs.writeFile(new URL('./gemini-benchmark.json',import.meta.url),JSON.stringify(rows.map(row => ({ ...row, meta: Object.fromEntries(['applied','skipReason','qualityStatus','position','detection'].map(key => [key,row.meta[key]])) })),null,2)+'\n');
console.log(rows.map(({name,ms,changedPixels,changed,meta})=>({name,ms,changedPixels,changed,applied:meta.applied,reason:meta.reason,qualityStatus:meta.qualityStatus})));
