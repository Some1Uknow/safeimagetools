import assert from 'node:assert/strict';
import { test } from 'node:test';
import sharp from 'sharp';
import { processImage, WEBSITE_FILTER_PRESETS } from './lib/image-pipeline.mjs';
const width=120,height=80,raw=Buffer.alloc(width*height*4);
for(let y=0;y<height;y++) for(let x=0;x<width;x++) raw.set([x<60?200:20,y<40?40:180,x<60?60:200,x<10&&y<10?128:255],(y*width+x)*4);
const input=await sharp(raw,{raw:{width,height,channels:4}}).png().toBuffer();
async function output(options={}) {
  const result=await processImage(input,{format:'png',quality:100,...options});
  const decoded=await sharp(result.data).ensureAlpha().raw().toBuffer({resolveWithObject:true});
  return {...result,...decoded,metadata:await sharp(result.data).metadata()};
}
const at=(o,x=20,y=20)=>Array.from(o.data.subarray((y*o.info.width+x)*4,(y*o.info.width+x)*4+4));
const original=await output();
for(const filterId of Object.keys(WEBSITE_FILTER_PRESETS)) test(`filter ${filterId}: actual pixels`,async()=>{
 const result=await output({filterId});
 if(filterId==='none') assert.deepEqual(result.data,original.data);
 else assert.notDeepEqual(result.data,original.data,`${filterId} must change pixels`);
 if(['mono','noir','silvertone','grayscale'].includes(filterId)) {const p=at(result);assert.equal(p[0],p[1]);assert.equal(p[1],p[2]);}
});
for(const amount of [25,50,75,100]) test(`invert ${amount}% has correct intensity`,async()=>{
 const p=at(await output({adjustments:{invert:amount}}));
 [200,40,60].forEach((v,i)=>assert.ok(Math.abs(p[i]-Math.round(v*(1-amount/100)+(255-v)*amount/100))<=1,`channel ${i}: got ${p[i]}`));
 assert.equal(p[3],255);
});
test('sepia intensity is proportional rather than an on/off tint',async()=>{
 const full=at(await output({adjustments:{sepia:100}})),quarter=at(await output({adjustments:{sepia:25}}));
 assert.notDeepEqual(quarter,full);
 [200,40,60].forEach((v,i)=>assert.ok(Math.abs(quarter[i]-Math.round(v*.75+full[i]*.25))<=1));
});
for(const format of ['png','jpeg','webp']) test(`encode ${format}: actual format and dimensions`,async()=>{
 const result=await output({format});assert.equal(result.metadata.format,format);assert.equal(result.info.width,width);assert.equal(result.info.height,height);
});
test('transparent PNG alpha survives',async()=>assert.equal(at(await output(),2,2)[3],128));
test('resize has requested dimensions',async()=>{const o=await output({resize:{width:60,height:40,mode:'stretch'}});assert.deepEqual([o.info.width,o.info.height],[60,40]);});
test('square crop has expected source pixels',async()=>{const o=await output({aspectRatio:'1:1',position:'center'});assert.deepEqual([o.info.width,o.info.height],[80,80]);assert.deepEqual(at(o,10,20),at(original,30,20));});
test('90 degree rotation maps actual pixels',async()=>{const o=await output({rotation:90});assert.deepEqual([o.info.width,o.info.height],[80,120]);assert.deepEqual(at(o,59,20),at(original,20,20));});
test('horizontal flip maps actual pixels',async()=>assert.deepEqual(at(await output({flipHorizontal:true}),99,20),at(original,20,20)));
test('compression respects requested byte limit',async()=>{const o=await processImage(input,{format:'jpeg',targetBytes:2048,quality:90});assert.ok(o.data.length<=2048);assert.equal((await sharp(o.data).metadata()).format,'jpeg');});
test('damaged input is rejected',async()=>assert.rejects(()=>processImage(Buffer.from('broken image'),{format:'png'})));
test('unknown filter is rejected',async()=>assert.rejects(()=>processImage(input,{filterId:'does-not-exist'}),/Unknown image filter/));

test('invert and sepia preserve translucent alpha',async()=>{
 for(const adjustments of [{invert:100},{sepia:50},{sepia:30,invert:25}]) assert.equal(at(await output({adjustments}),2,2)[3],128);
});
test('12 megapixel input produces a filtered, correctly sized output',async()=>{
 const large=await sharp(input).resize(4032,3024).png().toBuffer();
 const result=await processImage(large,{format:'jpeg',quality:85,adjustments:{sepia:25,invert:25},resize:{width:1200,height:900,mode:'stretch'}});
 const metadata=await sharp(result.data).metadata();assert.deepEqual([metadata.width,metadata.height,metadata.format],[1200,900,'jpeg']);
});
