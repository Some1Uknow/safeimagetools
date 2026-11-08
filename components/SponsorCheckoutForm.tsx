import {useEffect,useState,type SubmitEvent} from 'react';
import {authClient} from '../lib/auth-client';
import {sponsorApi} from './Sponsorship';

export default function SponsorCheckoutForm(){
 const session=authClient.useSession();
 const [destination,setDestination]=useState(''),[banner,setBanner]=useState<File|null>(null);
 const [productName,setProductName]=useState(''),[contactName,setContactName]=useState(''),[contactEmail,setContactEmail]=useState('');
 const [availability,setAvailability]=useState<{available:number;checkoutEnabled:boolean}|null>(null);
 const [busy,setBusy]=useState(false),[message,setMessage]=useState('');
 useEffect(()=>{sponsorApi('public').then(setAvailability).catch(()=>setMessage('We could not load availability. Please try again.'));},[]);
 useEffect(()=>{const refresh=()=>{void session.refetch();};window.addEventListener('focus',refresh);return()=>window.removeEventListener('focus',refresh);},[session.refetch]);
 async function submit(e:SubmitEvent<HTMLFormElement>){
  e.preventDefault();if(!session.data||!banner||busy)return;
  if(!availability?.checkoutEnabled||availability.available===0)return;
  if(banner.size>512*1024||!['image/png','image/jpeg'].includes(banner.type)){setMessage('Choose a 300 × 300 PNG or JPEG, up to 512 KB.');return;}
  setBusy(true);setMessage('');
  try{
   const bitmap=await createImageBitmap(banner);
   const valid=bitmap.width===300&&bitmap.height===300;bitmap.close();
   if(!valid)throw new Error('Your banner must be 300 × 300 pixels.');
   const bytes=new Uint8Array(await banner.arrayBuffer());let binary='';for(const byte of bytes)binary+=String.fromCharCode(byte);
   const result=await sponsorApi('apply',{destination,productName:productName.trim(),contactName:contactName.trim(),contactEmail:contactEmail.trim().toLowerCase(),banner:btoa(binary),mime:banner.type});
   const checkout=new URL(result.checkoutUrl);
   if(checkout.protocol!=='https:'||checkout.hostname!=='test.checkout.dodopayments.com')throw new Error('Checkout could not be opened. Please try again.');
   location.assign(checkout.href);
  }catch(error){setMessage(error instanceof Error?error.message:'Unable to open checkout. Please try again.');setBusy(false);}
 }
 return <form className="sponsor-checkout-form" onSubmit={submit} aria-label="Sponsor a position">
  <div className="sponsor-form-fields">
   <label>Product name<input value={productName} onChange={e=>setProductName(e.target.value)} placeholder="e.g. Acme Photo Compressor" maxLength={80} required disabled={busy}/></label>
   <label>Website link<input type="url" value={destination} onChange={e=>setDestination(e.target.value)} placeholder="https://your-website.com" maxLength={2048} required disabled={busy}/></label>
   <label>Square banner<input aria-label="Square banner" type="file" accept="image/png,image/jpeg" onChange={e=>setBanner(e.target.files?.[0]??null)} required disabled={busy}/><small>300 × 300 PNG or JPEG · up to 512 KB</small></label>
  </div>
  {session.data?<div className="sponsor-form-contact">
   <label>Your name<input value={contactName} onChange={e=>setContactName(e.target.value)} placeholder="e.g. Jordan Lee" maxLength={100} required autoComplete="name" disabled={busy}/></label>
   <label>Contact email<input type="email" value={contactEmail} onChange={e=>setContactEmail(e.target.value)} placeholder="you@company.com" maxLength={254} required autoComplete="email" disabled={busy}/><small>For questions about your ad.</small></label>
  </div>:<p className="sponsor-small">Fill in your ad, then <a href="/sign-in?returnTo=%2F%3Fsponsor%3D1" target="_blank" rel="noopener noreferrer">sign in to continue</a>. Your details stay in this tab.</p>}
  {session.data&&<p className="sponsor-small">Receipts go to {session.data.user.email}.</p>}
  <p className="sponsor-small">Renews monthly until cancelled. Your ad starts after payment, safety checks and review. If we cannot publish it, contact us for a refund of the undelivered service.</p>
  {availability?.available===0?<p role="status">All positions are taken. <a href="/advertise/portal">Join the waitlist</a>.</p>:<button className="sponsor-button" type="submit" disabled={busy||session.isPending||!session.data||!availability?.checkoutEnabled}>{busy?'Opening checkout…':'Continue to payment · $39/month'}</button>}
  {availability&&!availability.checkoutEnabled&&<p className="sponsor-small" role="status">New sponsorships are paused. Please check back soon.</p>}
  {message&&<p role="alert">{message}</p>}
 </form>;
}
