import {chromium,webkit,firefox} from '@playwright/test'
import sharp from 'sharp'
import fs from 'node:fs'
import crypto from 'node:crypto'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'
import {performance} from 'node:perf_hooks'
const root=fileURLToPath(new URL('../../.seo-cache/phase3/',import.meta.url))
fs.mkdirSync(root,{recursive:true})
const hash=x=>crypto.createHash('sha256').update(x).digest('hex')
const dir='public/examples/compression/'
const files=['landscape-original.jpg','diagram.png','gradient.png','detail.png']
for (const name of files)fs.copyFileSync(dir+name,root+name)
const doc=Buffer.from('<svg width="1200" height="800" xmlns="http://www.w3.org/2000/svg"><rect width="1200" height="800" fill="#fff"/><rect width="1200" height="110" fill="#012344"/><text x="35" y="72" font-family="Arial" font-size="55" fill="#fff">Trail guide</text>'+Array.from({length:16},(_,i)=>'<text x="35" y="'+(150+i*40)+'" font-family="Arial" font-size="'+(14+(i%4)*3)+'" fill="#143444">Route '+(i+1)+'     Start at the bridge. Pass the old oak and follow the river for '+(145+i*5)+' m.</text>').join('')+'</svg>')
await sharp(doc).png().toFile(root+'text.png')
let seed=122
const rng=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)>>>24)
const data=Buffer.alloc(1200*800*4)
for (let y=0;y<800;y++)for(let x=0;x<1200;x++){
 const i=(y*1200+x)*4,r=Math.hypot(x-600,y-400)
 data[i]=Math.min(255,Math.floor(200*(x/1200))+rng()/10)
 data[i+1]=Math.min(255,Math.floor(200*(y/800))+rng()/10)
 data[i+2]=205+Math.floor(rng()/10)
 data[i+3]=Math.round(Math.min(255,Math.max(0,(348-r)*9)))
}
await sharp(data,{raw:{width:1200,height:800,channels:4}}).png().toFile(root+'alpha.png')
await sharp(root+'alpha.png').flatten({background:'white'}).jpeg({quality:97}).toFile(root+'synthetic.jpg')
files.push('text.png','alpha.png','synthetic.jpg')
const inputs={}
for(const file of files){
 const bytes=fs.readFileSync(root+file),m=await sharp(bytes).metadata()
 inputs[file]={size:bytes.length,hash:hash(bytes),width:m.width,height:m.height,format:m.format}
}
const out={date:new Date().toISOString(),versions:{sharp:sharp.versions.sharp},inputs,runs:[]}
const save=()=>fs.writeFileSync(root+'results.json',JSON.stringify(out,null,2))
for(const engine of [chromium,webkit,firefox]){
const b=await engine.launch();out.versions[engine.name()]=b.version()
try{
for(const file of files)for(const target of [20,50,100]){
const p=await b.newPage()
p.setDefaultTimeout(10000)
let sends=0,remote=0
p.on('request',r=>{if(r.method()==='POST')sends++;if(r.url().startsWith('http')&&!r.url().startsWith('http://127.0.0.1:4381/'))remote++})
const r={engine:engine.name(),file,target}
try{
const res=await p.goto('http://127.0.0.1:4381/compress-image')
assert.equal(res.status(),200)
r.html=hash(await res.body())
await p.locator('astro-island:not([ssr]):not([component-url*="NavAccount"])').first().waitFor()
const chooser=p.waitForEvent('filechooser');await p.getByRole('button',{name:/^Select /}).click();await (await chooser).setFiles(root+file)
await p.locator('#compression-target-kb').fill(String(target))
await p.getByLabel(/Stay below/).check()
const action=p.getByRole('button',{name:'Compress image',exact:true}).last()
const btn=p.getByRole('button',{name:'Download image',exact:true}).or(p.getByRole('link',{name:/^Download/})).first()
const start=performance.now()
await action.click();await btn.waitFor()
r.ms=Math.round(performance.now()-start)
const d=p.waitForEvent('download');await btn.click();const download=await d
const src=inputs[file],output=engine.name()+'-'+target+'-'+file
await download.saveAs(root+output)
const bytes=fs.readFileSync(root+output),m=await sharp(bytes).metadata()
Object.assign(r,{bytes:bytes.length,width:m.width,height:m.height,format:m.format,filename:download.suggestedFilename(),hash:hash(bytes)})
assert.equal(m.format,src.format);assert.ok(r.bytes<target*1000)
const compare=path=>sharp(path).flatten({background:'white'}).resize(src.width,src.height,{fit:'fill'}).removeAlpha().raw().toBuffer()
const a=await compare(root+file),z=await compare(root+output)
assert.equal(a.length,z.length)
let err=0;for(let i=0;i<a.length;i++)err+=(a[i]-z[i])**2
r.psnr=err?Number((10*Math.log10(255**2*a.length/err)).toFixed(1)):'identical'
if(file==='alpha.png'){
 const pix=await sharp(bytes).ensureAlpha().raw().toBuffer()
 r.cornerAlpha=pix[3];r.centerAlpha=pix[(Math.floor(m.height/2)*m.width+Math.floor(m.width/2))*4+3]
 assert.equal(r.cornerAlpha,0);assert.equal(r.centerAlpha,255)
}
} catch(e){r.error=e.message.slice(0,300)}
Object.assign(r,{sends,remote})
out.runs.push(r);save();await p.close()
console.log(r.engine,r.file,r.target,r.width,r.height,r.bytes,r.error||'')
}
}finally{await b.close()}
}
assert.ok(out.runs.every(r=>!r.error))
