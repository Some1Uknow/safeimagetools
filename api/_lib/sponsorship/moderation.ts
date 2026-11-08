import { resolve4 } from 'node:dns/promises';
import { request } from 'node:https';
import sharp from 'sharp';
import { consumeRateLimits } from '../rate-limits.ts';
import { BANNER_SIZE, MAX_BANNER_BYTES, destinationUrl } from './policy.ts';
// Shared PostgreSQL counters bound provider usage across processes and retries.
const screeningLimits = {webrisk:100,'scanner-submit':20,'scanner-result':100} as const;
export async function screeningRequest<T>(kind:keyof typeof screeningLimits,work:()=>Promise<T>,limiter=consumeRateLimits):Promise<T>{
  const budget=await limiter([{scope:`sponsor-screening-${kind}`,identity:'all',limit:screeningLimits[kind],windowSeconds:86400}]);
  if(!budget.allowed)throw new Error('screening_daily_limit');
  return work();
}
export function publicIPv4(address: string): boolean {
  const p = address.split('.').map(Number);
  if(p.length!==4 || p.some(n=>!Number.isInteger(n)||n<0||n>255)) return false;
  const [a,b,c] = p;
  return !(a===0||a===10||a===127||a>=224|| (a===100&&b>=64&&b<=127)||
    (a===169&&b===254)||(a===172&&b>=16&&b<=31)||(a===192&&(b===168||b===0||b===2))||
    (a===198&&(b===18||b===19||(b===51&&c===100)))||(a===203&&b===0&&c===113));
}
async function head(url: string): Promise<{status:number;location?:string}> {
  const u = new URL(destinationUrl(url));
  const addresses = await resolve4(u.hostname);
  if(!addresses.length || addresses.some(ip=>!publicIPv4(ip))) throw new Error('unsafe_dns');
  // Pin the checked address for this TLS request; a second DNS resolution cannot rebind it.
  return new Promise((resolve,reject)=>{
    const r=request(u,{method:'HEAD',family:4,lookup:(_host,_opts,cb)=>cb(null,addresses[0],4),timeout:5000,headers:{'User-Agent':'SafeImageTools-SponsorReview/1.0'}},res=>{
      resolve({status:res.statusCode??0,location:res.headers.location}); res.destroy();
    });
    r.on('timeout',()=>r.destroy(new Error('destination_timeout')));r.on('error',()=>reject(new Error('destination_unavailable')));r.end();
  });
}
export async function redirectChain(input: string, probe=head): Promise<string[]> {
  const chain:string[]=[]; let url=destinationUrl(input);
  for(let i=0;i<6;i++) {
    if(chain.includes(url)) throw new Error('redirect_loop');
    chain.push(url); const response=await probe(url);
    if([301,302,303,307,308].includes(response.status)) {
      if(!response.location) throw new Error('unsafe_redirect');
      url=destinationUrl(new URL(response.location,url).href); continue;
    }
    if(response.status<200||response.status>=300) throw new Error('destination_unavailable');
    return chain;
  }
  throw new Error('redirect_limit');
}
export async function optimizeBanner(bytes: Buffer, mime: unknown): Promise<Buffer> {
  if(bytes.length<1||bytes.length>MAX_BANNER_BYTES||!['image/png','image/jpeg'].includes(String(mime))) throw new Error('invalid_banner');
  const image=sharp(bytes,{limitInputPixels:BANNER_SIZE*BANNER_SIZE,failOn:'warning',animated:true});
  const m=await image.metadata();
  if((mime==='image/png'&&m.format!=='png')||(mime==='image/jpeg'&&m.format!=='jpeg')||m.width!==BANNER_SIZE||m.height!==BANNER_SIZE||(m.pages??1)!==1) throw new Error('invalid_banner');
  // Decode and re-encode; removes EXIF, trailing data and embedded metadata. Never serve originals.
  return image.rotate().png({compressionLevel:9}).toBuffer();
}
async function jsonResponse(r: Response) {
  if(!r.ok) throw new Error('screening_unavailable');
  return r.json();
}
export async function webRisk(url: string, env=process.env, fetcher=fetch, limiter=consumeRateLimits): Promise<boolean> {
  if(!env.SPONSOR_WEB_RISK_KEY) throw new Error('webrisk_not_configured');
  const u=new URL('https://webrisk.googleapis.com/v1/uris:search');
  u.searchParams.set('uri',url);
  for(const threat of ['MALWARE','SOCIAL_ENGINEERING','UNWANTED_SOFTWARE'])u.searchParams.append('threatTypes',threat);
  const body=await jsonResponse(await screeningRequest('webrisk',()=>fetcher(u,{headers:{'X-Goog-Api-Key':env.SPONSOR_WEB_RISK_KEY!},signal:AbortSignal.timeout(8000)}),limiter));
  return !body.threat;
}
export async function scanner(url: string, scanId?: string, env=process.env, fetcher=fetch, limiter=consumeRateLimits) {
  if(!env.SPONSOR_CF_SCANNER_TOKEN || !env.SPONSOR_CF_ACCOUNT_ID)throw new Error('scanner_not_configured');
  const root=`https://api.cloudflare.com/client/v4/accounts/${env.SPONSOR_CF_ACCOUNT_ID}/urlscanner/scan`;
  const body=await jsonResponse(await screeningRequest(scanId?'scanner-result':'scanner-submit',()=>fetcher(scanId?`${root}/${encodeURIComponent(scanId)}`:root,{
    method:scanId?'GET':'POST',headers:{Authorization:`Bearer ${env.SPONSOR_CF_SCANNER_TOKEN}`,'Content-Type':'application/json'},
    ...(!scanId?{body:JSON.stringify({url,visibility:'Unlisted'})}:{}),signal:AbortSignal.timeout(10000),
  }),limiter));
  if(body.success!==true)throw new Error('scanner_failed');
  if(!scanId) {
    const id=body.result?.uuid;
    if(typeof id!=='string')throw new Error('scanner_invalid');
    return {scanId:id,ready:false,blocked:false,categories:[] as string[],effectiveUrl:null as string|null};
  }
  const scan=body.result?.scan;
  if(!scan || scan.task?.status!=='Finished')return {scanId,ready:false,blocked:false,categories:[] as string[],effectiveUrl:null as string|null};
  const verdict=scan.verdicts?.overall;
  if(!scan.task.success || typeof verdict?.malicious!=='boolean' || !Array.isArray(verdict.categories) || !Array.isArray(verdict.phishing))throw new Error('scanner_incomplete');
  const categories:string[]=verdict.categories.map((c:{name:string})=>String(c.name));
  const prohibited=/adult|porn|nudity|gambl|malware|phish|weapons|illegal|drugs|hate|violence|fraud|scam/i;
  return {scanId,ready:true,blocked:verdict.malicious||verdict.phishing.length>0||categories.some(c=>prohibited.test(c)),categories,effectiveUrl:destinationUrl(scan.task.effectiveUrl)};
}
export interface Findings { scanId?:string; chain?:string[]; webRisk?:'clear'|'blocked'; scanner?:'clear'|'blocked'|'pending'; categories?:string[]; error?:string; contentReview?:string }
export async function screen(url: string, previous: Findings={}, deps={chain:redirectChain,risk:webRisk,scan:scanner}):Promise<{findings:Findings;blocked:boolean;ready:boolean}> {
  try {
    const chain=await deps.chain(url);
    for(const target of chain) if(!await deps.risk(target))return {findings:{chain,webRisk:'blocked'},blocked:true,ready:false};
    const result=await deps.scan(url,previous.scanId);
    const mismatch=result.ready&&!chain.includes(result.effectiveUrl!);
    const blocked=result.blocked||mismatch;
    return {findings:{chain,webRisk:'clear',scanId:result.scanId,scanner:blocked?'blocked':result.ready?'clear':'pending',categories:result.categories,contentReview:'Manual website and banner review required'},blocked,ready:result.ready&&!blocked};
  }catch(error){return {findings:{...previous,error:error instanceof Error&&error.message==='screening_daily_limit'?'screening_daily_limit':'screening_unavailable'},blocked:false,ready:false};}
}
export function screeningClear(f: Findings):boolean {return f.webRisk==='clear'&&f.scanner==='clear'&&!f.error&&Boolean(f.chain?.length);}
