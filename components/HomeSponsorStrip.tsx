import { useEffect, useRef, useState } from 'react';
import { useBillingState } from '../lib/billing-state';
import SponsorCheckoutForm from './SponsorCheckoutForm';
import { SponsorBanner, SponsorshipTraffic, sponsorApi } from './Sponsorship';
interface HomeAd {position:number;token:string;asset:string;productName:string}
type HomeSlot=
 |{position:number;state:'free'|'reserved'|'published'}
 |{position:number;state:'verifying';productName:string}
type InventoryState='loading'|'available'|'unavailable';
function sponsorLettermark(name:string){
 const words=name.trim().split(/\s+/).filter(Boolean);
 const initials=words.map(word=>Array.from(word).find(char=>/[\p{L}\p{N}]/u.test(char))).filter((char):char is string=>Boolean(char));
 if(initials.length>1)return initials.slice(0,2).join('').toUpperCase();
 const characters=Array.from(name).filter(char=>/[\p{L}\p{N}]/u.test(char));
 return characters.slice(0,2).join('').toUpperCase();
}
function SponsorTrafficDisclosure(){
 const [expanded,setExpanded]=useState(false);
 return <div className="sponsor-traffic-toggle">
  <button type="button" className="sponsor-traffic-toggle-button" aria-expanded={expanded} aria-controls="sponsor-traffic-panel" onClick={()=>setExpanded(value=>!value)}>View traffic
   <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" focusable="false"><path d="M3 6l5 5 5-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg>
  </button>
  <div id="sponsor-traffic-panel" className="sponsor-traffic-panel" data-open={expanded}>
   <div className="sponsor-traffic-panel-inner"><SponsorshipTraffic compact showAction={false}/></div>
  </div>
 </div>;
}
export default function HomeSponsorStrip({ railLabels }: { railLabels?: { heading: string; advertise: string; empty: string } }){
 const billing=useBillingState();
 const [ads,setAds]=useState<HomeAd[]>([]),[slots,setSlots]=useState<HomeSlot[]>([]),[inventoryState,setInventoryState]=useState<InventoryState>('loading'),[open,setOpen]=useState(false);
 const dialog=useRef<HTMLDialogElement>(null),trigger=useRef<HTMLButtonElement|null>(null);
 const signedIn=Boolean(billing.session.data?.user);
 const sessionReady=!billing.session.isPending&&!billing.session.error;
 const knownPremium=Boolean(signedIn&&billing.data?.userId===billing.session.data?.user.id&&billing.data?.premiumActive===true);
 const paidEligibilityKnown=!signedIn||Boolean(billing.data&&billing.data.userId===billing.session.data?.user.id&&!billing.error&&(billing.data.subscriptionState===null||billing.data.accessFresh===true));
 const canDeliverAds=sessionReady&&!billing.error&&paidEligibilityKnown&&(!signedIn||!billing.data?.premiumActive);
 useEffect(()=>{if(new URLSearchParams(location.search).get('sponsor')==='1'){setOpen(true);const url=new URL(location.href);url.searchParams.delete('sponsor');history.replaceState({},'',url.pathname+url.search+url.hash);}},[]);
 useEffect(()=>{
  if(!canDeliverAds){
   if(billing.session.error||billing.error||(sessionReady&&!billing.loading&&!paidEligibilityKnown))setInventoryState('unavailable');
   return;
  }
  let live=true,requested=false;
  const load=()=>{
   if(!live||requested||document.visibilityState!=='visible'||navigator.webdriver)return;
   requested=true;
   sponsorApi<{ads?:HomeAd[];slots?:HomeSlot[]}>('home-slots',{path:'/'}).then(r=>{
    if(!live)return;
    const candidateAds=Array.isArray(r.ads)?r.ads:null;
    const confirmedSlots=Array.isArray(r.slots)&&r.slots.length===6&&r.slots.every((slot,index)=>slot.position===index+1&&['free','reserved','verifying','published'].includes(slot.state)&&(slot.state!=='verifying'||typeof slot.productName==='string'&&slot.productName.trim().length>0))&&
     candidateAds!==null&&candidateAds.every(ad=>Number.isInteger(ad.position)&&ad.position>=1&&ad.position<=6&&typeof ad.productName==='string'&&ad.productName.length>0&&typeof ad.token==='string'&&ad.token.length===43&&typeof ad.asset==='string'&&ad.asset.length>0)&&
     r.slots.filter(slot=>slot.state==='published').length===candidateAds.length&&candidateAds.every(ad=>r.slots!.some(slot=>slot.position===ad.position&&slot.state==='published'));
    if(!confirmedSlots){setAds([]);setSlots([]);setInventoryState('unavailable');requested=false;return;}
    setAds(candidateAds!);setSlots(r.slots!);setInventoryState('available');
   }).catch(()=>{requested=false;if(live)setInventoryState('unavailable');});
  };
  load();document.addEventListener('visibilitychange',load);window.addEventListener('focus',load);
  return()=>{live=false;document.removeEventListener('visibilitychange',load);window.removeEventListener('focus',load);};
 },[canDeliverAds,billing.error,billing.loading,billing.session.error,paidEligibilityKnown,sessionReady]);
 useEffect(()=>{
  const modal=dialog.current;
  if(!open||!modal)return;
  const previous=document.body.style.overflow;
  modal.showModal();document.body.style.overflow='hidden';
  return()=>{modal.close();document.body.style.overflow=previous;trigger.current?.focus();};
 },[open]);
 // Unknown inventory is never presented as available; paid delivery still waits for eligibility.
 if(knownPremium)return null;
 const openSponsor=(button:HTMLButtonElement)=>{
  trigger.current=button;
  setOpen(true);
 };
 return <section className="home-sponsors" aria-label="Sponsorship positions" data-home-sponsors>
  {railLabels ? <div className="preview-sponsors-heading">
   <h2>{railLabels.heading}</h2>
   <button type="button" aria-haspopup="dialog" onClick={event=>openSponsor(event.currentTarget)}>{railLabels.advertise} <span aria-hidden="true">↗</span></button>
  </div> : <div className="home-sponsors-heading"><p>Support useful, everyday tools <span>Sponsored</span></p><span>6 founding positions · $29.00/month</span></div>}
  <div className={railLabels ? "home-sponsors-row preview-sponsor-row" : "home-sponsors-row"} aria-label="Six sponsor positions">{Array.from({length:6},(_,i)=>{
   const position=i+1,ad=ads.find(a=>a.position===position),slot=slots.find(s=>s.position===position);
   if(inventoryState!=='available')return <div className="home-sponsor-box is-inventory-unknown" key={position} role="status" aria-label={`Sponsor position ${position} availability ${inventoryState}`}>
    {inventoryState==='loading'?<span className="home-sponsor-loading-spinner" aria-hidden="true"/>:<span>Unavailable</span>}
   </div>;
   if(ad)return <div className="home-sponsor-box is-published" key={position}><SponsorBanner ad={ad} desktopOnly={false} label={`Visit sponsor in position ${position}`}/></div>;
   if(slot?.state==='verifying')return slot.productName?<div className="home-sponsor-box is-verifying" key={position} role="note" aria-label={`${slot.productName} — URL verification in progress`}><span className="home-sponsor-lettermark" aria-hidden="true">{sponsorLettermark(slot.productName)}</span><span className="home-sponsor-brand" title={slot.productName}>{slot.productName}</span><span className="home-sponsor-verifying"><span className="home-sponsor-verifying-dot" aria-hidden="true"/>Verifying</span></div>:<div className="home-sponsor-box is-reserved" key={position} role="note" aria-label={`Sponsor position ${position} is reserved`}><span>Reserved</span></div>;
   // Occupied inventory is never rendered as a free invitation and never exposes unapproved creative.
   if(slot?.state==='reserved'||slot?.state==='published')return <div className="home-sponsor-box is-reserved" key={position} role="note" aria-label={`Sponsor position ${position} is reserved`}><span>Reserved</span></div>;
   return <div className="home-sponsor-box" key={position}><button type="button" aria-label={railLabels ? `Sponsor position ${position} · ${railLabels.empty}` : `Sponsor position ${position}`} aria-haspopup="dialog" onClick={event=>openSponsor(event.currentTarget)}><span aria-hidden="true">+</span>{railLabels?.empty}</button></div>;
  })}</div>
  <dialog ref={dialog} className="sponsor-popup" aria-labelledby="sponsor-popup-title" onCancel={e=>{e.preventDefault();setOpen(false);}} onClick={e=>{if(e.target===e.currentTarget)setOpen(false);}}>
   <div className="sponsor-popup-content"><button type="button" className="sponsor-popup-close" aria-label="Close sponsorship popup" autoFocus onClick={()=>setOpen(false)}>×</button>
    <div className="sponsor-popup-heading">
     <h2 id="sponsor-popup-title">Sponsor a position</h2>
     <p className="sponsor-popup-price">$29.00 <span>USD / month</span></p>
    </div>
    <p className="sponsor-popup-offer">Your square banner can appear in the homepage sponsor grid.</p>
    <p className="sponsor-small sponsor-popup-disclosure">Six founding positions, shown on the homepage only. Billed monthly for up to 3 years; the term then ends. Cancel renewal anytime. Tax is added at checkout. Premium is ad-free.</p>
    <div className="sponsor-cf-credit"><span>Traffic data by</span><img src="/brand/cloudflare/cloudflare-wordmark.png" alt="Cloudflare" width="64" height="22"/></div>
    {open&&<SponsorTrafficDisclosure/>}
    {open&&<SponsorCheckoutForm/>}
    <p className="sponsor-small sponsor-popup-policy"><a href="/advertise#traffic-methodology">Traffic notes</a><span aria-hidden="true"> · </span><a href="/advertise#sponsorship-rules">Placement rules</a><span aria-hidden="true"> · </span><a href="/advertise#billing-and-refunds">Billing &amp; refunds</a></p>
   </div>
  </dialog>
 </section>;
}
