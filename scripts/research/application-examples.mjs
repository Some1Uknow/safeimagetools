// Run with node from the project checkout, using the repository's locked Sharp dependency.
// Geometric fixtures only. No portrait or authentic signature is represented.
import sharp from 'sharp'
import {writeFile,readFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
const path=name=>new URL('../../public/examples/application/'+name,import.meta.url)
const repeat=(n,f)=>Array.from({length:n},(_,i)=>f(i)).join('')
const svg=(w,h,body)=>Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`)
const fixture=svg(1440,1440,`
<rect width="1440" height="1440" fill="#f3efe4"/>
${repeat(37,i=>`<path d="M0 ${40*i}H1440M${40*i} 0V1440" stroke="#cbc4b4" stroke-width="1.3"/>`)}
<circle cx="720" cy="720" r="510" fill="#123b40"/>
<g transform="translate(720 720)">
${repeat(100,i=>`<path d="M0 -455 V-495" stroke="#f3efe4" stroke-width="${i%5?2:6}" transform="rotate(${i*3.6})"/>`)}
<circle r="390" fill="#ff985f"/>
${repeat(36,i=>`<circle r="${370-i*6}" fill="none" stroke="#123b40" stroke-width="2" cx="${i*4}"/>`)}
<circle r="143" fill="#f3efe4"/>
${repeat(15,i=>`<path d="M-90 ${(i-7)*12}h180" stroke="#123b40" stroke-width="${1+i*.5}"/>`)}
</g>
${repeat(6,i=>`<rect x="${445+i*94}" y="1290" width="80" height="60" fill="${['#123b40','#247878','#61b7a9','#f6c463','#ff985f','#dd5030'][i]}"/>`)}
${repeat(2,i=>`<path d="M${i?1310:130} 680v80m-40 -40h80" stroke="#dd5030" stroke-width="10"/>`)}
`)
const pen=svg(1920,600,`<g stroke="#172942" stroke-linejoin="round" stroke-linecap="round" fill="none">
${repeat(5,i=>`<g transform="translate(${245+i*298} 90)" stroke-width="${5+i*3}">
<path d="M0 100L130 0l130 100L130 200z"/>
<path d="M0 290q65 -130 130 0t130 0"/>
<path d="M0 395l65 -55 65 55 65 -55 65 55"/>
</g>`)}
</g>`)
const encode=async (source,name)=>writeFile(path(name),await source.jpeg({quality:90,chromaSubsampling:'4:4:4'}).toBuffer())
await encode(sharp(fixture),'synthetic.jpg')
await writeFile(path('stroke.png'),await sharp(pen).png().toBuffer())
const report=['source,file,width,height,bytes,minimum_bytes,maximum_bytes,sha256']
for(const [src,name,w,h,min,max] of [
 ['synthetic.jpg','jee.jpg',420,540,10240,200000],
 ['synthetic.jpg','visa.jpg',600,600,10240,1000000],
 ['stroke.png','gate.jpg',480,150,3072,300000],
 ['stroke.png','jee-sign.jpg',960,300,10240,100000]
]){
 const source=sharp(await readFile(path(src))).flatten({background:'white'}).resize(w,h,{fit:'cover',position:'centre'})
 await encode(source,name)
 const data=await readFile(path(name))
 const thumb=await sharp(data).resize({width:480,height:320,fit:'inside',withoutEnlargement:true}).webp({quality:82}).toBuffer()
 assert(thumb.length<data.length)
 await writeFile(path(name.replace('.jpg','-preview.webp')),thumb)
 const meta=await sharp(data).metadata()
 assert.deepEqual([meta.format,meta.width,meta.height,meta.hasAlpha],['jpeg',w,h,false])
 assert(data.length>=min && data.length<=max)
 await sharp(data).raw().toBuffer()
 report.push([src,name,w,h,data.length,min,max,createHash('sha256').update(data).digest('hex')].join(','))
}
await writeFile(path('measurements.csv'),report.join('\n')+'\n')
console.log(report.join('\n'))
