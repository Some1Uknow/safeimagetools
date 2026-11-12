import { useEffect, useRef, useState, type SubmitEvent } from 'react';
import { authClient } from '../lib/auth-client';
import { useSponsorBanner } from './sponsor-banner';
export async function sponsorApi<T extends object=Record<string,unknown>>(action:string,body?:unknown):Promise<T>{
 let r:Response;
 try{
  r=await fetch(`/api/sponsorship/${action}`,{method:body===undefined?'GET':'POST',headers:body===undefined?{}:{'Content-Type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)}),credentials:'same-origin',signal:AbortSignal.timeout(12_000)});
 }catch{throw new Error('Sponsorship is temporarily unavailable. Please retry.');}
 let value:unknown;
 try{value=await r.json();}catch{throw new Error('Sponsorship returned an unreadable response. Please retry.');}
 if(!value||typeof value!=='object'||Array.isArray(value))throw new Error('Sponsorship returned an unreadable response. Please retry.');
 const payload=value as Record<string,unknown>,error=payload.error&&typeof payload.error==='object'?payload.error as Record<string,unknown>:null;
 if(!r.ok)throw new Error(typeof error?.message==='string'?error.message:'Sponsorship is temporarily unavailable. Please retry.');return payload as T;
}
interface Traffic {available:boolean;total?:number;updatedAt?:string;ageSeconds?:number;stale?:boolean;sampled?:boolean;days?:Array<{day:string;pageviews:number}>;countries?:Array<{country:string;pageviews:number;share:number}>}
interface HttpTraffic {available:boolean;total?:number;maximum?:number;minimum?:number;updatedAt?:string;ageSeconds?:number;stale?:boolean;start?:string;end?:string;countryStart?:string;countryEnd?:string;countryTotal?:number;days?:Array<{day:string;visitors:number}>;countries?:Array<{country:string;requests:number;share:number}>;tier1?:{countries:string[];requests:number;share:number}}
interface SponsorshipPublic {traffic:Traffic;httpTraffic?:HttpTraffic;available:number;total:number;checkoutEnabled:boolean}
export function SponsorshipTraffic({advertiseLabel,compact=false,showAction=true}:{advertiseLabel?:string;compact?:boolean;showAction?:boolean}={}){
 const [data,setData]=useState<{traffic:Traffic;httpTraffic?:HttpTraffic;available:number;checkoutEnabled:boolean}|null>(null);
 const [error,setError]=useState('');
 const [loading,setLoading]=useState(true);
 const [unsubscribe,setUnsubscribe]=useState<string|null>(null);
 async function load(){setLoading(true);setError('');try{setData(await sponsorApi<SponsorshipPublic>('public'));}catch(e){setError(e instanceof Error?e.message:'Sponsorship data is unavailable. Please retry.');}finally{setLoading(false);}}
 useEffect(()=>{void load();setUnsubscribe(new URLSearchParams(location.search).get('unsubscribe'));},[]);
 const traffic=data?.httpTraffic;
 return <section className="sponsor-surface" aria-label="Verified audience">
  {!compact&&<div className="sponsor-cf-credit"><span>Analytics by</span><img src="/brand/cloudflare/cloudflare-wordmark.png" alt="Cloudflare" width="64" height="22"/></div>}
  {unsubscribe&&<p><button onClick={()=>sponsorApi('unsubscribe',{token:unsubscribe}).then(()=>{setError('You have been unsubscribed from availability emails.');setUnsubscribe(null);history.replaceState({},'',location.pathname);}).catch(e=>setError(e.message))}>Unsubscribe from availability emails</button></p>}
  <p className="sponsor-eyebrow">Cloudflare HTTP traffic · safeimagetools.com</p>
  <div className="sponsor-http-metrics"><div><span>Total unique visitors</span><p className="sponsor-metric">{traffic?.available?traffic.total?.toLocaleString():'—'}</p><small>Previous 30 complete UTC days</small></div>
  <div><span>Maximum per day</span><strong>{traffic?.available?traffic.maximum?.toLocaleString():'—'}</strong></div><div><span>Minimum per day</span><strong>{traffic?.available?traffic.minimum?.toLocaleString():'—'}</strong></div></div>
  {traffic?.available?<>
   <p className="sponsor-small">{traffic.start} – {traffic.end} (end exclusive). Unique IP estimates, including automated traffic; not browser pageviews or ad impressions.</p>
   <div className="sponsor-audience-breakdown"><div className="sponsor-traffic-plot"><TrafficLine days={(traffic.days??[]).map(d=>({day:d.day,pageviews:d.visitors}))} metric="unique visitors" />
   {!compact&&<details><summary>Daily unique visitors</summary><ul>{traffic.days?.map(d=><li key={d.day}>{d.day}: {d.visitors.toLocaleString()}</li>)}</ul></details>}
   </div><div className="sponsor-geography"><h3>Top 5 countries</h3><p className="sponsor-small">HTTP requests · previous 24 hours</p><ul className="sponsor-countries">{traffic.countries?.slice(0,5).map(c=><li key={c.country}><span className="sponsor-country-name"><span className="sponsor-country-flag" aria-hidden="true">{countryFlag(c.country)}</span>{countryLabel(c.country)}</span><span>{c.requests.toLocaleString()} <small>({(c.share*100).toFixed(1)}%)</small></span></li>)}</ul>
   {traffic.tier1&&<div className="sponsor-tier"><div><span>Tier 1 traffic</span><strong>{(traffic.tier1.share*100).toFixed(1)}%</strong></div><p className="sponsor-small">US, Canada, UK, Australia &amp; New Zealand · share of all 24-hour HTTP requests.</p></div>}
   </div></div><p role="status" className="sponsor-small">{traffic.stale?'Data is stale. ':''}Updated: <time dateTime={traffic.updatedAt}>{new Date(traffic.updatedAt!).toLocaleString()}</time> ({Math.floor((traffic.ageSeconds??0)/3600)} hours ago). Refreshed daily.</p>
  </>:<p role="status">{error||'HTTP traffic statistics are not yet available. No other dataset is substituted.'}</p>}
  <p className="sponsor-small">Availability includes reserved and paid positions, even when their banners are not displayed.</p>
  <p className="sponsor-availability" role="status">{data?`${data.available} of 10 positions available`:loading?'Checking availability…':'Availability is unavailable.'}</p>
  {!loading&&!data&&<button type="button" onClick={()=>void load()}>Retry sponsorship data</button>}
  {showAction&&<a className="sponsor-button" href={data?.available===0?"/advertise/portal":"/?sponsor=1"}>{data?.available===0?'Join the waitlist':advertiseLabel??(data?.checkoutEnabled?'Submit your sponsorship':'Submit for automated checks')}</a>}
  {data?.available===0&&<WaitlistForm />}
  {!compact&&<p className="sponsor-small">Your ad starts after payment and automated safety checks. {data&&!data.checkoutEnabled?'Checkout is currently unavailable.':''}</p>}
  {showAction&&compact&&data&&!data.checkoutEnabled&&<p className="sponsor-small">Checkout is currently unavailable.</p>}
  {error&&data?.traffic.available&&<p role="status">{error}</p>}
 </section>;
}
function TrafficLine({days,metric="pageviews"}:{days:Array<{day:string;pageviews:number}>;metric?:string}){
 const width=400,height=180,left=44,right=8,top=14,bottom=28;
 const peak=Math.max(1,...days.map(d=>d.pageviews));
 const ceiling=Math.max(4,Math.ceil(peak/4)*4);
 const x=(i:number)=>left+i/Math.max(1,days.length-1)*(width-left-right);
 const y=(n:number)=>height-bottom-n/ceiling*(height-top-bottom);
 const points=days.map((d,i)=>`${x(i)},${y(d.pageviews)}`).join(' ');
 return <svg className="sponsor-trend" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`Daily ${metric} trend`}>
  <title>{metric} per day, UTC</title>
  {[0,1,2,3,4].map(i=>{const value=ceiling*i/4;return <g key={i}><line className="sponsor-chart-grid" x1={left} x2={width-right} y1={y(value)} y2={y(value)}/><text x={left-7} y={y(value)+3} textAnchor="end">{value.toLocaleString()}</text></g>;})}
  <polyline className="sponsor-chart-line" points={points} fill="none" strokeWidth="1.8" vectorEffect="non-scaling-stroke"/>
  {days.map((d,i)=><circle key={d.day} cx={x(i)} cy={y(d.pageviews)} r="5" fill="transparent"><title>{d.day}: {d.pageviews.toLocaleString()} {metric}</title></circle>)}
  {days.filter((_,i)=>i===0||i===Math.floor((days.length-1)/2)||i===days.length-1).map(d=>{const i=days.indexOf(d);return <text key={d.day} x={x(i)} y={height-5} textAnchor={i===0?'start':i===days.length-1?'end':'middle'}>{new Date(`${d.day}T00:00:00Z`).toLocaleDateString('en',{month:'short',day:'numeric',timeZone:'UTC'})}</text>;})}
 </svg>;
}
function WaitlistForm(){
 const {data:session,isPending}=authClient.useSession();const [message,setMessage]=useState(''),[busy,setBusy]=useState(false);
 if(isPending)return <p>Checking your account…</p>;
 if(!session)return <p className="sponsor-small">Sign in with a verified email to join the waitlist. We will never automatically charge you.</p>;
 return <form onSubmit={async e=>{e.preventDefault();setBusy(true);try{await sponsorApi('waitlist',{optedIn:true});setMessage('You are on the waitlist. You can unsubscribe in your portal.');}catch(error){setMessage(error instanceof Error?error.message:'Unable to join.');}finally{setBusy(false);}}}>
 <label>Email <input type="email" value={session.user.email} readOnly className="w-full border p-2"/></label>
 <label className="block"><input type="checkbox" required/> Email me when a sponsorship position is available</label><button disabled={busy}>Join waitlist</button><p role="status">{message}</p></form>;
}
function countryFlag(code:string){return /^[A-Z]{2}$/.test(code)?String.fromCodePoint(...Array.from(code,c=>127397+c.charCodeAt(0))):'—';}
function countryLabel(code:string){try{return new Intl.DisplayNames(['en'],{type:'region'}).of(code)??code;}catch{return code;}}
interface Campaign {id:string;revision:number;destination:string;product_name?:string|null;contact_name?:string|null;contact_email?:string|null;review:string;review_note:string|null;billing_status:string;paid_until:string|null;cancel_at_period_end:boolean;email?:string;findings?:unknown;subscription_id?:string;can_restore_pending?:boolean}
interface PortalScreening {urlSecurity:'clear'|'blocked'|'pending'|'error';error:string|null;attemptedAt:string|null;lastCheckedAt:string|null;nextAttemptAt:string|null;attempts:number}
function screeningMessage(s:PortalScreening){
 if(s.urlSecurity==='clear')return 'Website safety checks passed.';
 if(s.urlSecurity==='blocked')return 'This destination did not pass website safety checks. Update the destination to continue.';
 if(s.urlSecurity==='pending')return s.attemptedAt?`Website safety checks are in progress (started ${new Date(s.attemptedAt).toLocaleString()}).`:'Website safety checks are in progress.';
 return `Website safety checks could not complete.${s.nextAttemptAt?` We retry automatically after ${new Date(s.nextAttemptAt).toLocaleString()}.`:' We retry automatically.'} Your ad stays out of rotation until checks pass.`;
}
interface PortalData {campaign:Campaign|null;screening?:PortalScreening|null;checkoutReserved:boolean;checkoutPaymentStatus?:string|null;email:string;admin:boolean;metrics:{impressions:string;clicks:string};waitlist:{opted_in:boolean}|null}
interface WaitlistEntry {email:string;opted_in:boolean;notified_at:string|null}
interface AdminData {campaigns:Campaign[];settings:{delivery_enabled:boolean;checkout_enabled:boolean};waitlist:WaitlistEntry[];failures:unknown[];attempts:unknown[];jobs:unknown[]}
export function SponsorPortal(){
 const {data:session,isPending}=authClient.useSession();
 const [data,setData]=useState<PortalData|null>(null),[inventory,setInventory]=useState<{available:number;checkoutEnabled:boolean}|null>(null),[message,setMessage]=useState(''),[busy,setBusy]=useState(false);
 const [destination,setDestination]=useState(''),[productName,setProductName]=useState('');
 const banner=useSponsorBanner();
 const bannerInput=useRef<HTMLInputElement>(null);
 const [checkoutReturn]=useState(()=>typeof window!=='undefined'&&new URLSearchParams(window.location.search).has('payment_id'));
 const paymentFailed=data?.checkoutPaymentStatus==='failed';
 const confirming=!paymentFailed&&checkoutReturn&&(!data?.campaign||['none','pending'].includes(data.campaign.billing_status));
 useEffect(()=>{if(!session||!confirming)return;const timer=setInterval(()=>{void load().catch(()=>setMessage('Payment confirmation is taking longer than usual. Please refresh shortly.'));},3000);const stop=setTimeout(()=>{clearInterval(timer);setMessage('Payment is still being confirmed. Please refresh shortly.');},120000);return()=>{clearInterval(timer);clearTimeout(stop);};},[session,confirming]);

 const load=()=>Promise.all([sponsorApi<PortalData>('me'),sponsorApi<SponsorshipPublic>('public')]).then(([me,inv])=>{setData(me);setInventory(inv);setDestination(me.campaign?.destination??'');setProductName(me.campaign?.product_name??'');});
 useEffect(()=>{if(session)load().catch(e=>setMessage(e.message));},[session]);
 async function act(action:string,body:unknown={}){setBusy(true);setMessage('');try{const result=await sponsorApi<Record<string,unknown>>(action,body);const checkoutUrl=typeof result.checkoutUrl==='string'?result.checkoutUrl:null,portalUrl=typeof result.portalUrl==='string'?result.portalUrl:null;if(checkoutUrl||portalUrl){location.assign(checkoutUrl??portalUrl!);return;}const successMessage=action==='submit'?(data?.campaign?'Update successful. Safety checks are processing; if they pass, your banner should usually be live within about 15 minutes. Delays and retries will appear here.':'Sponsorship details saved successfully. Complete payment to start the safety checks.'):'Saved.';setMessage(successMessage);try{await load();}catch{setMessage(`${successMessage} We could not refresh the latest status; reload this page shortly.`);}}catch(e){setMessage(e instanceof Error?e.message:'Unable to save.');}finally{setBusy(false);}}
 async function submit(e:SubmitEvent<HTMLFormElement>){
  e.preventDefault();
  if(banner.processing||(banner.selected&&!banner.file))return;
  if(!banner.file&&data?.campaign){await act('submit',{destination,productName});return;}
  if(!banner.file){setMessage('Choose a PNG or JPEG banner.');return;}
  const bytes=new Uint8Array(await banner.file.arrayBuffer());let binary='';for(const b of bytes)binary+=String.fromCharCode(b);
  await act('submit',{destination,productName,banner:btoa(binary),mime:banner.file.type});
 }
 if(isPending)return <p role="status">Loading your account…</p>;
 if(!session)return <div><p>Use your verified SafeImageTools account to submit a sponsorship or join the waitlist.</p><p><a className="sponsor-button" href="/sign-in?returnTo=%2Fadvertise%2Fportal">Sign in</a> <a href="/sign-up?returnTo=%2Fadvertise%2Fportal">Create an account</a></p></div>;
 return <div className="sponsor-portal">
  <p>Signed in as {data?.email??session.user.email}. <a href="/advertise">Sponsorship details</a>{data?.admin&&<> · <a href="/advertise/admin">Administration</a></>}</p>
  <p role="status">{message||(paymentFailed?"Payment failed. Your ad has not been activated. You can try checkout again.":confirming?"Confirming your payment… Your ad will stay unpublished until payment and automated safety checks are complete.":"")}</p>
  {data?.campaign&&<section><h2>Your campaign</h2><img src={`/api/sponsorship/preview?id=${data.campaign.id}&v=${data.campaign.revision}`} alt="Your submitted banner" width="220" height="220"/><dl><dt>Product</dt><dd>{data.campaign.product_name??'—'}</dd><dt>Publication</dt><dd>{data.campaign.review==='approved'?'Eligible':data.campaign.review==='pending'?'Safety checks pending':data.campaign.review}</dd><dt>Subscription</dt><dd>{data.campaign.billing_status}{data.campaign.cancel_at_period_end?' · renewal cancelled':''}</dd><dt>Paid through</dt><dd>{data.campaign.paid_until?new Date(data.campaign.paid_until).toLocaleDateString():'Not yet confirmed'}</dd><dt>Measured impressions / clicks</dt><dd>{data.metrics.impressions} / {data.metrics.clicks}</dd></dl>{data.campaign.review_note&&<p>Review: {data.campaign.review_note}</p>}{data.screening&&<p role="status">{screeningMessage(data.screening)}</p>}{data.campaign.billing_status==='active'&&data.campaign.review==='pending'&&<p role="status">Payment confirmed. Automated safety checks are running; your ad publishes automatically when they pass.</p>}
   {['pending','approved'].includes(data.campaign.review)&&!confirming&&['none','cancelled','expired','failed'].includes(data.campaign.billing_status)&&inventory&&(inventory.available>0||data.checkoutReserved)&&inventory.checkoutEnabled&&<div><p>$39.99 USD per month for up to 3 years, plus applicable tax. Cancel renewal anytime; the term then ends. Rotating inventory; no guaranteed impressions or clicks.</p><button disabled={busy} onClick={()=>act('checkout')}>Continue to $39.99/month checkout</button></div>}
   {data.campaign.billing_status!=='none'&&<p><button disabled={busy} onClick={()=>act('portal')}>Manage billing</button> <button disabled={busy||data.campaign.cancel_at_period_end} onClick={()=>act('cancel')}>Cancel renewal</button></p>}
  </section>}
  {inventory?.available===0&&!data?.campaign?<section><h2>All positions are occupied</h2><p>Join with {data?.email??session.user.email} for a one-time availability notification. This does not reserve a position or enroll you in billing.</p><label><input type="checkbox" checked={data?.waitlist?.opted_in??false} disabled={busy} onChange={e=>act('waitlist',{optedIn:e.target.checked})}/> Email me when a position becomes available</label></section>:<section><h2>{data?.campaign?'Update your creative':'Submit a sponsorship'}</h2><p>Choose a PNG or JPEG banner. Images are fitted into a 300 × 300 square without cropping, with at least 25% padding on each side (512 KB maximum). Changes stay out of rotation until automated safety checks pass. Billing continues until you cancel renewal.</p>
  <form onSubmit={submit}><label>Product name<input value={productName} onChange={e=>setProductName(e.target.value)} placeholder="e.g. Acme Photo Compressor" maxLength={80} required disabled={busy}/></label><label>Destination website URL<input type="url" required value={destination} onChange={e=>setDestination(e.target.value)} placeholder="https://your-website.com" maxLength={2048}/></label><label>Square banner{data?.campaign?" (optional; keep the current banner if unchanged)":""}<input ref={bannerInput} name="banner" type="file" accept="image/png,image/jpeg" required={!data?.campaign} disabled={busy||banner.processing} onChange={event=>void banner.select(event.currentTarget.files?.[0]??null)}/>
   {banner.processing&&<small role="status">Preparing your banner…</small>}
   {banner.needsSquareFit&&<small className="sponsor-banner-warning" role="status">This image isn’t 1:1. It will be fitted inside a square without cropping, with at least 25% padding on each side, then resized to 300 × 300.</small>}
   {banner.error&&<small className="sponsor-banner-warning" role="alert">{banner.error}</small>}
   {banner.previewUrl&&<img className="sponsor-banner-preview" src={banner.previewUrl} alt="Prepared 300 × 300 banner preview" width="72" height="72"/>}
   <small>PNG or JPEG · prepared to 300 × 300 · up to 512 KB after resizing</small>
  </label><p className="sponsor-small">After confirmed payment, we check your website with Google Web Risk and Cloudflare URL Scanner v2. Your banner is checked for PNG/JPEG format, size and image integrity; its visual content is not moderated. Your ad publishes automatically when payment and URL checks pass.</p>{banner.selected&&data?.campaign&&<button type="button" onClick={()=>{if(bannerInput.current)bannerInput.current.value='';void banner.select(null);}}>Clear selected file</button>}<button disabled={busy||banner.processing||(banner.selected&&!banner.file)}>{busy?(data?.campaign?'Updating…':'Submitting…'):data?.campaign?'Update':'Submit sponsorship'}</button></form></section>}
  {data?.waitlist?.opted_in&&inventory?.available!==0&&<button disabled={busy} onClick={()=>act('waitlist',{optedIn:false})}>Unsubscribe from availability emails</button>}
 </div>;
}
export function SponsorAdmin({deploymentEnvironment='unknown'}:{deploymentEnvironment?:string}){
 const [data,setData]=useState<AdminData|null>(null),[message,setMessage]=useState(''),[busy,setBusy]=useState(false);
 const load=()=>sponsorApi<AdminData>('admin').then(setData);
 useEffect(()=>{load().catch(e=>setMessage(e.message));},[]);
 const act=async(action:string,body:unknown={})=>{setBusy(true);try{await sponsorApi(action,body);await load();setMessage('Saved.');}catch(e){setMessage(e instanceof Error?e.message:'Unable to save.');}finally{setBusy(false);}};
 if(!data)return <p role="status">{message||'Checking administrator access…'}</p>;
 const environment=deploymentEnvironment==='production'?'production':deploymentEnvironment==='staging'?'staging':'this environment';
 return <div className="sponsor-portal"><p role="status">{message}</p><section><h2>Operations</h2><p>Changes affect {environment}. Disabling delivery stops all units. Suspending an advertisement retains its paid inventory position.</p>
 <label><input type="checkbox" checked={data.settings.delivery_enabled} disabled={busy} onChange={e=>act('admin-settings',{deliveryEnabled:e.target.checked,checkoutEnabled:data.settings.checkout_enabled})}/> Deliver advertisements</label>
 <label><input type="checkbox" checked={data.settings.checkout_enabled} disabled={busy} onChange={e=>act('admin-settings',{deliveryEnabled:data.settings.delivery_enabled,checkoutEnabled:e.target.checked})}/> Allow checkout (also requires server configuration)</label></section>
 <section><h2>Campaigns</h2>{data.campaigns.length===0&&<p>No submissions.</p>}{data.campaigns.map((c:Campaign)=><article key={c.id} className="sponsor-review"><h3>{c.email}</h3><p>{c.product_name??'No product name'} · {c.contact_name??'No contact name'} · {c.contact_email??'No contact email'}</p><p>{c.review} · {c.billing_status} · revision {c.revision}</p><a href={c.destination} rel="noopener noreferrer" target="_blank">Inspect destination website ↗</a><img src={`/api/sponsorship/preview?id=${c.id}&v=${c.revision}`} alt="Banner for review" width="220" height="220"/><pre>{JSON.stringify(c.findings,null,2)}</pre><p>{c.subscription_id??'No subscription'} · {c.paid_until??'No confirmed paid period'}</p>
 {c.can_restore_pending&&<p>A restore returns this suspended campaign to automated screening. Billing stays unchanged; a current paid period and fresh safety checks are required before an ad can run.</p>}
 <form onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);act('admin-review',{id:c.id,revision:c.revision,review:f.get('review'),note:f.get('note')});}}><label>Emergency action<select name="review"><option value="suspended">Suspend immediately</option><option value="rejected">Reject campaign</option>{c.can_restore_pending&&<option value="pending">Restore to automated screening</option>}</select></label><label>Reason (visible to advertiser)<textarea name="note" minLength={5} maxLength={1000} required/></label><button disabled={busy}>Save emergency action</button></form></article>)}</section>
 <section><h2>Waitlist</h2><p>{data.waitlist.filter((w:WaitlistEntry)=>w.opted_in).length} opted-in entries in this page (up to 200).</p><button disabled={busy} onClick={()=>act('admin-notify')}>Notify up to 10 opted-in advertisers</button><ul>{data.waitlist.map((w:WaitlistEntry)=><li key={w.email}>{w.email} · {w.opted_in?'opted in':'unsubscribed'} · {w.notified_at?'notified':'not notified'}</li>)}</ul></section>
 <section><h2>Billing and job failures</h2><p>Unknown checkout outcomes retain inventory and require provider reconciliation before retrying.</p><pre>{JSON.stringify({events:data.failures,checkouts:data.attempts,jobs:data.jobs},null,2)}</pre></section></div>;
}
export function SponsorBanner({ad,label='Visit sponsor website',desktopOnly=true}:{ad:{token:string;asset:string;productName:string};label?:string;desktopOnly?:boolean}){
 const [impressed,setImpressed]=useState(false);
 const ref=useRef<HTMLButtonElement>(null);
 useEffect(()=>{
  if(!ad||!ref.current)return;const element=ref.current;let timer:ReturnType<typeof setTimeout>|undefined;let visible=false,done=false;
  const stop=()=>{if(timer)clearTimeout(timer);timer=undefined;};
  const check=()=>{stop();if(!visible||done||document.visibilityState!=='visible'||(desktopOnly&&!matchMedia('(min-width: 1280px)').matches))return;timer=setTimeout(()=>{
   const image=element.querySelector('img');if(!image?.complete||!image.naturalWidth)return;
   sponsorApi<{counted:boolean}>('impression',{token:ad.token}).then(r=>{if(r.counted){done=true;setImpressed(true);}}).catch(()=>{});
  },1100);};
  const io=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting&&entry.intersectionRatio>=0.5;check();},{threshold:[0,0.5]});
  const image=element.querySelector('img');image?.addEventListener('load',check);
  io.observe(element);document.addEventListener('visibilitychange',check);window.addEventListener('resize',check);
  return()=>{stop();image?.removeEventListener('load',check);io.disconnect();document.removeEventListener('visibilitychange',check);window.removeEventListener('resize',check);};
 },[ad,desktopOnly]);
 return <button ref={ref} className="sponsor-creative" aria-label={`${ad.productName || label} (sponsor, opens in a new tab)`} disabled={!impressed} onClick={async e=>{
  if(!e.isTrusted||document.visibilityState!=='visible'||(desktopOnly&&!matchMedia('(min-width: 1280px)').matches))return;
  // Reserve the tab during the trusted gesture so async tracking does not trigger a popup blocker.
  const tab=window.open('about:blank','_blank');if(!tab)return;tab.opener=null;
  try{const r=await sponsorApi<{url:string|null}>('click',{token:ad.token});if(r.url&&new URL(r.url).protocol==='https:')tab.location.replace(r.url);else tab.close();}catch{tab.close();/* Fail closed. */}
 }}><img src={ad.asset} width="32" height="32" alt="" decoding="async"/><span className="sponsor-product-name" title={ad.productName}>{ad.productName || 'Sponsor'}</span></button>;
}
export function SponsoredUnit(){
 const [ad,setAd]=useState<{token:string;asset:string;productName:string}|null>(null);
 useEffect(()=>{
  if(!matchMedia('(min-width: 1280px)').matches||document.visibilityState!=='visible'||navigator.webdriver)return;
  let live=true;
  sponsorApi<{ad:{token:string;asset:string;productName:string}|null}>('serve',{path:location.pathname,desktop:true}).then(r=>{if(live)setAd(r.ad);}).catch(()=>{});
  return()=>{live=false;};
 },[]);

 if(!ad)return null;
 return <aside className="sponsored-unit" aria-label="Sponsored"><p>Sponsored</p><SponsorBanner ad={ad}/><a href="/advertise">Advertise here</a></aside>;
}
