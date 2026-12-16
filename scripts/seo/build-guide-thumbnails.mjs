import sharp from 'sharp';
import { mkdir, writeFile } from 'node:fs/promises';

// Editorial diagrams, not screenshots or claims of measured results.
// Reuse actual editor exports where available. Other photo treatments illustrate
// the operation using identical source pixels, never independent generated scenes.
const out = 'public/blog/thumbnails';
await mkdir(out, { recursive: true });
const source = 'public/examples/compression/landscape-original.jpg';
const data = async pipeline => 'data:image/png;base64,' + (await pipeline.png().toBuffer()).toString('base64');
const photo = await data(sharp(source).resize(600,400));
const flip = await data(sharp('public/examples/guides/flip-image.jpg').resize(600,400));
const inverted = await data(sharp('public/examples/guides/invert-image.png').resize(600,400));
const bright = await data(sharp('public/examples/guides/brighten-image.png').resize(600,400));
const dark = await data(sharp(source).resize(600,400).linear(0.45,0));
const gray = await data(sharp(source).resize(600,400).grayscale());
const sepia = await data(sharp(source).resize(600,400).recomb([[.393,.769,.189],[.349,.686,.168],[.272,.534,.131]]));
const contrast = await data(sharp(source).resize(600,400).linear(1.25,-32));
const sideways = await data(sharp(source).resize(600,400).rotate(90));
const crop = await data(sharp(source).resize(600,400).extract({left:180,top:100,width:220,height:220}));
const soft = await data(sharp(source).resize(600,400).blur(7));
// Use the existing generated portrait cover as a source, not as a photo-sheet proof.
const portraitPath = 'public/blog/sources/portrait-source.png';
await mkdir('public/blog/sources', {recursive:true});

const portrait = await data(sharp(portraitPath));
const blue='#4264d8', ink='#202735';
const rect=(x,y,w,h,fill='white',extra='')=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="14" fill="${fill}" ${extra}/>`;
const text=(label,x,y,size=30,color=ink)=>`<text x="${x}" y="${y}" text-anchor="middle" font-family="Arial,Helvetica,sans-serif" font-size="${size}" font-weight="700" fill="${color}">${label}</text>`;
const image=(uri,x,y,w,h,fit='xMidYMid slice')=>`<image href="${uri}" x="${x}" y="${y}" width="${w}" height="${h}" preserveAspectRatio="${fit}"/>`;
const arrow=(x=400,y=260)=>`<path d="M ${x-24} ${y} H ${x+21} M ${x+7} ${y-14} L ${x+22} ${y} L ${x+7} ${y+14}" fill="none" stroke="${blue}" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>`;
const handles=(x,y,w,h)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="none" stroke="${blue}" stroke-width="4"/>`+[[x,y],[x+w,y],[x,y+h],[x+w,y+h]].map(([a,b])=>`<rect x="${a-6}" y="${b-6}" width="12" height="12" fill="white" stroke="${blue}" stroke-width="3"/>`).join('');
const label=(s,x,y,w=260)=>rect(x-w/2,y-30,w,48,blue)+text(s,x,y+4,27,'white');
const pair=(a,b,left,right)=>image(a,40,125,310,245,'xMidYMid meet')+image(b,450,125,310,245,'xMidYMid meet')+arrow()+text(left,195,421)+text(right,605,421);
const tile=(format,x,uri=photo)=>rect(x,85,278,330)+image(uri,x+18,110,242,185)+label(format,x+139,347,210);
const conversion=(a,b,transparent=false)=>tile(a,55)+tile(b,467)+arrow(400,250)+(transparent?text('Transparency → solid background',400,455,24):text('Same photo. New file format.',400,455,24));
const scenes={
  flip: text('FLIP HORIZONTALLY',400,61,32)+pair(photo,flip,'Original','Mirrored'),
  iphone: text('RESIZE ON iPHONE',400,61,32)+rect(90,93,190,340,ink)+image(photo,103,127,164,265,'xMidYMid meet')+rect(126,105,118,8,ink)+arrow(340,255)+image(photo,458,179,230,153)+handles(458,179,230,153)+text('Resized photo',574,398),
  'png-jpg':text('PNG → JPG',400,61,36)+conversion('PNG','JPG'),
  'webp-jpg':text('WEBP → JPG',400,61,36)+conversion('WEBP','JPG'),
  'webp-png':text('WEBP → PNG',400,61,36)+conversion('WEBP','PNG'),
  'jpg-png':text('JPG → PNG',400,61,36)+conversion('JPG','PNG'),
  invert: text('INVERT COLORS',400,61,32)+pair(photo,inverted,'Original','Inverted'),
  brighten:text('BRIGHTEN A DARK PHOTO',400,61,32)+pair(dark,bright,'Dark','Brighter'),
  square:text('SQUARE WITHOUT CROPPING',400,61,31)+image(photo,40,171,300,200)+arrow()+rect(458,109,290,290)+image(photo,458,157,290,193,'xMidYMid meet')+text('Whole photo',190,427)+text('Padding added',604,427),
  formats:text('CHOOSE A FILE FORMAT',400,61,32)+['JPG','PNG','WEBP'].map((s,i)=>rect(34+i*260,125,212,255)+image(photo,49+i*260,148,182,121)+label(s,140+i*260,331,172)).join(''),
  contrast:text('LIGHT &amp; CONTRAST',400,61,32)+[[photo,'Original'],[bright,'Brighter'],[contrast,'More contrast']].map(([uri,s],i)=>image(uri,24+i*262,131,228,220,'xMidYMid meet')+text(s,138+i*262,410,26)).join(''),
  grayscale:text('GRAYSCALE vs SEPIA',400,61,32)+[[photo,'Color'],[gray,'Grayscale'],[sepia,'Sepia']].map(([uri,s],i)=>image(uri,24+i*262,131,228,220,'xMidYMid meet')+text(s,138+i*262,410,26)).join(''),
  rotate:text('ROTATE YOUR PHOTO',400,61,32)+pair(sideways,photo,'Sideways','Upright'),
  ratios:text('ONE PHOTO. THREE SHAPES.',400,61,30)+image(photo,72,120,150,260)+handles(72,120,150,260)+image(photo,288,150,200,200)+handles(288,150,200,200)+image(photo,550,185,218,145)+handles(550,185,218,145)+text('Portrait',147,432,26)+text('Square',388,432,26)+text('Landscape',659,432,26),
  crop:text('CROP vs RESIZE',400,61,34)+image(photo,35,151,300,200)+handles(125,196,110,110)+arrow(386,250)+image(crop,452,102,142,142)+text('Crop: keep a detail',603,277,23)+image(photo,500,311,204,136)+text('Resize: keep it all',603,479,23),
  passport:text('PREPARE A PASSPORT PHOTO',400,61,30)+image(portrait,42,126,305,220,'xMidYMid slice')+handles(119,133,134,201)+arrow()+rect(460,107,284,291)+[0,1,2,3].map(i=>image(portrait,477+(i%2)*130,124+Math.floor(i/2)*131,116,118,'xMidYMid slice')).join('')+text('Frame the portrait',194,435,26)+text('Photo sheet',602,435,26),
  form:text('PHOTO FOR AN ONLINE FORM',400,61,29)+image(photo,40,151,285,190)+arrow(377,250)+rect(441,95,320,325)+rect(471,123,260,15,'#dce2ec')+rect(471,151,180,15,'#dce2ec')+rect(471,187,145,145,'#eef2fb')+image(photo,480,211,127,85,'xMidYMid meet')+`<path d="M 647 250 l 15 15 l 32 -39" fill="none" stroke="#2f8a5f" stroke-width="8" stroke-linecap="round"/>`+text('Fits the photo box',601,391,24)+text('Keep the whole photo',182,403,23),
  'batch-resize': text('BATCH RESIZE',400,61,34)+[0,1,2].map(i=>image(photo,48+i*168,150,148,99)+text(['1200 px','800 px','600 px'][i],122+i*168,300,22)).join('')+arrow(400,360)+text('Same shape. Shared size.',400,430,28),
  'heic-jpg': text('HEIC → JPG',400,61,36)+conversion('HEIC','JPG'),
  metadata: text('REMOVE HIDDEN DETAILS',400,61,30)+image(photo,48,140,280,186)+text('GPS · camera · date',188,390,22)+arrow()+image(photo,470,140,280,186)+text('Photo only',610,390,26),
  'metadata-check': text('CHECK THE CLEAN COPY',400,61,30)+rect(70,130,280,250)+image(photo,90,150,240,160)+text('Before',210,420,26)+arrow()+rect(450,130,280,250)+text('No GPS',590,230,28)+text('No camera',590,280,28)+text('After',590,420,26),
  'pdf-jpg': text('PDF PAGES → JPG',400,61,32)+rect(70,120,220,280)+image(photo,90,160,180,120)+text('Page',180,340,24)+arrow()+image(photo,470,155,260,173)+label('JPG',600,390,140),
  'img-pdf': text('IMAGES → PDF',400,61,34)+image(photo,40,160,180,120)+image(photo,70,200,180,120)+arrow()+rect(470,110,250,300)+image(photo,490,140,210,140)+text('One page each',595,400,24),
  'phone-pdf': text('PHONE PHOTOS → PDF',400,61,30)+rect(90,110,170,300,ink)+image(photo,104,150,142,180)+arrow(330,260)+rect(430,110,250,300)+image(photo,450,150,210,140)+text('No watermark',555,400,24),
  receipts: text('RECEIPTS → ONE PDF',400,61,30)+[0,1,2].map(i=>rect(40+i*90,150,70,180,'white')+text(String(i+1),75+i*90,250,22)).join('')+arrow(360,250)+rect(430,120,280,280)+text('Page 1–3',570,270,28),
  email: text('EMAIL',400,61,35)+rect(100,120,600,300)+image(photo,142,175,234,156)+text('JPG',260,380)+rect(422,165,218,16,blue)+rect(422,208,176,16,ink)+rect(422,251,209,16,ink)+text('KB ?',509,355,36),
  kb100: text('≤ 100 KB',400,81,47)+image(photo,114,126,392,262)+rect(450,256,238,148)+text('KB',569,314,30)+label('100',569,362,170),
  mb1: text('≤ 1 MB',400,81,47)+rect(100,136,600,270)+image(photo,130,167,262,175)+text('MB',549,233,32)+text('1',549,320,82,blue)+rect(130,368,540,12,blue),
  watermark: text('WATERMARK THE SET',400,61,30)+image(photo,150,130,500,280)+text('YOUR NAME',400,280,36,'white')+text('Same mark on every photo',400,450,24),
  redact: text('COVER PRIVATE DETAILS',400,61,30)+image(photo,160,130,480,270)+rect(210,180,160,46,ink)+rect(420,250,140,40,ink)+text('Black boxes stay in the file',400,450,24),
  ironon: text('MIRROR FOR IRON-ON',400,61,30)+pair(photo,flip,'Reads normally','Mirrored'),
  private: text('?',400,278,72)+rect(45,118,292,252,ink)+image(photo,58,140,266,214)+rect(165,365,50,65,ink)+rect(102,418,176,13,ink)+[0,1,2].map(i=>rect(473,124+98*i,261,84,blue)+rect(505,152+98*i,28,28)+rect(601,157+98*i,98,16)).join(''),
  soft: text('SOFT PHOTO, BY HAND',400,61,30)+pair(soft,contrast,'Soft','Sharper edges'),
  combine: text('PUT TWO PHOTOS TOGETHER',400,61,28)+image(photo,70,150,250,166)+image(photo,480,150,250,166)+text('Side by side',400,400,26),
  'combine-iphone': text('COMBINE ON iPHONE',400,61,30)+rect(70,100,180,320,ink)+image(photo,84,150,152,180)+arrow(330,260)+image(photo,400,175,320,150)+text('Saved download',560,400,24),
  'combine-android': text('COMBINE ON ANDROID',400,61,28)+rect(70,100,180,320,'#202735')+image(photo,84,150,152,180)+arrow(330,260)+image(photo,400,175,320,150)+text('Chrome download',560,400,24),
  compare: text('COMPRESS. CONVERT. RESIZE.',400,61,26)+['TinyPNG','Squoosh','Browser'].map((s,i)=>rect(40+i*250,140,220,220)+text(s,150+i*250,270,24)).join(''),
  alt: text('SAME JOB. THIS BROWSER.',400,61,28)+tile('Compress',55)+arrow(400,250)+tile('Download',467),
  students: text('STUDENT PHOTO JOBS',400,61,30)+['ID','16:9','100 KB'].map((s,i)=>rect(40+i*250,140,220,200)+text(s,150+i*250,255,32)).join(''),
  teachers: text('CROP A WORKSHEET',400,61,30)+image(photo,50,140,280,186)+handles(90,175,180,110)+arrow()+rect(470,130,260,220)+image(photo,490,155,220,146)+text('Page only',600,400,24),
  hr: text('SHARE A CLEANER PHOTO',400,61,28)+image(portrait,60,130,220,250,'xMidYMid slice')+arrow()+rect(430,140,280,220)+text('No GPS',570,230,28)+text('Details covered',570,290,24),
  listing: text('LISTING PHOTO',400,61,32)+image(photo,40,170,300,169)+handles(40,170,300,169)+arrow()+image(photo,470,175,280,158)+text('16:9',610,400,26),
  freelance: text('PROOF, THEN FINAL',400,61,32)+image(photo,50,150,280,186)+text('YOUR NAME',190,250,22,'white')+arrow()+image(photo,470,150,280,186)+text('Clean file',610,400,26),
  signature: text('SMALLER SIGNATURE FILE',400,61,28)+text('Alex Rivera',220,230,36)+arrow()+label('Under the limit',590,230,240)+text('Same width and height',400,400,24),
  headshot: text('CV HEADSHOT',400,61,34)+image(portrait,70,120,240,280,'xMidYMid slice')+handles(110,150,160,200)+arrow()+image(portrait,500,140,180,210,'xMidYMid slice')+text('600 × 600',590,400,24),
};
for(const [id,body] of Object.entries(scenes)) {
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="800" height="500" viewBox="0 0 800 500"><rect width="800" height="500" fill="#eaf0fc"/>${body}</svg>`;
  for(const width of [800,480]) await sharp(Buffer.from(svg)).resize(width,width*5/8).webp({quality:88}).toFile(`${out}/${id}${width===480?'-480':''}.webp`);
}
await writeFile('reports/seo-only-release-2026-10-10/thumbnail-provenance.md',`# Guide covers\n\nEditorial operation diagrams rendered by scripts/seo/build-guide-thumbnails.mjs. Each cover is 800×500 and a 480-wide WebP.\n\nPhoto source: public/examples/compression/landscape-original.jpg. Flip, invert and brighten examples use previously captured editor exports in public/examples/guides. Grayscale, sepia, contrast, darkening, rotation and crop are deterministic same-source illustrative treatments. These covers are diagrams, not product screenshots or measured performance claims.\n\nThe generated portrait is preserved in public/blog/sources/portrait-source.png. Passport layout is illustrative; it does not claim official compliance. Conversion covers retain the same opaque landscape, avoiding false transparency or quality-recovery claims.\n`);
console.log(`Rendered ${Object.keys(scenes).length} guide covers at 800 and 480 pixels.`);
