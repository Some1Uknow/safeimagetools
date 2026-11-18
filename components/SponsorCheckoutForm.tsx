import { useCallback, useEffect, useState, type SubmitEvent } from 'react';
import { useBillingState } from '../lib/billing-state';
import { isDodoProviderLink } from '../lib/sponsorship-policy';
import { sponsorApi } from './Sponsorship';
import { useSponsorBanner } from './sponsor-banner';

export default function SponsorCheckoutForm() {
 const billing = useBillingState();
 const session = billing.session;
 const [destination, setDestination] = useState('');
 const banner = useSponsorBanner();
 const [productName, setProductName] = useState('');
 const [contactName, setContactName] = useState('');
 const [contactEmail, setContactEmail] = useState('');
 const [availability, setAvailability] = useState<{ available: number; checkoutEnabled: boolean } | null>(null);
 const [availabilityState, setAvailabilityState] = useState<'loading' | 'ready' | 'error'>('loading');
 const [busy, setBusy] = useState(false);
 const [message, setMessage] = useState('');

 const loadAvailability = useCallback(async () => {
  setAvailability(null);
  setAvailabilityState('loading');
  try {
   setAvailability(await sponsorApi<{available:number;checkoutEnabled:boolean}>('public'));
   setAvailabilityState('ready');
  } catch {
   setAvailabilityState('error');
  }
 }, []);

 useEffect(() => { void loadAvailability(); }, [loadAvailability]);
 useEffect(() => {
  const refresh = () => { void session.refetch(); };
  window.addEventListener('focus', refresh);
  return () => window.removeEventListener('focus', refresh);
 }, [session.refetch]);

 const signedIn = Boolean(session.data?.user);
 const sessionReady = !session.isPending && !session.error;
 const billingReady = Boolean(
  signedIn && billing.data && billing.data.userId === session.data?.user.id && !billing.loading && !billing.error,
 );
 const checkoutReady = Boolean(
  sessionReady && signedIn && billingReady && availabilityState === 'ready' && availability?.checkoutEnabled && availability.available > 0,
 );

 async function retryChecks() {
  setMessage('');
  await Promise.allSettled([session.refetch(), billing.refresh(), loadAvailability()]);
 }

 async function submit(event: SubmitEvent<HTMLFormElement>) {
  event.preventDefault();
  const preparedFile = banner.file;
  if (!checkoutReady || !preparedFile || banner.processing || banner.error || busy) return;
  setBusy(true);
  setMessage('');
  try {
   const bytes = new Uint8Array(await preparedFile.arrayBuffer());
   let binary = '';
   for (const byte of bytes) binary += String.fromCharCode(byte);
   const result = await sponsorApi<{checkoutUrl:string}>('apply', {
    destination,
    productName: productName.trim(),
    contactName: contactName.trim(),
    contactEmail: contactEmail.trim().toLowerCase(),
    banner: btoa(binary),
    mime: preparedFile.type,
   });
   const checkout = new URL(result.checkoutUrl);
   if (!isDodoProviderLink(checkout.href, 'checkout', import.meta.env.PUBLIC_DEPLOYMENT_ENVIRONMENT)) {
    throw new Error('Checkout could not be opened. Please try again.');
   }
   location.assign(checkout.href);
  } catch (error) {
   setMessage(error instanceof Error ? error.message : 'Unable to open checkout. Please try again.');
   setBusy(false);
  }
 }

 return <form className="sponsor-checkout-form" onSubmit={submit} aria-label="Sponsor a position">
  <div className="sponsor-form-fields">
   <label>Product name<input value={productName} onChange={event => setProductName(event.target.value)} placeholder="e.g. Acme Photo Compressor" maxLength={80} required disabled={busy}/></label>
   <label>Website link<input type="url" value={destination} onChange={event => setDestination(event.target.value)} placeholder="https://your-website.com" maxLength={2048} required disabled={busy}/></label>
   <label>Square banner<input aria-label="Square banner" type="file" accept="image/png,image/jpeg" onChange={event => void banner.select(event.currentTarget.files?.[0] ?? null)} required disabled={busy || banner.processing}/>
    {banner.processing && <small role="status">Preparing your banner…</small>}
    {banner.needsSquareFit && <small className="sponsor-banner-warning" role="status">This image isn’t 1:1. It will be fitted inside a square without cropping, with at least 25% padding on each side, then resized to 300 × 300.</small>}
    {banner.error && <small className="sponsor-banner-warning" role="alert">{banner.error}</small>}
    {banner.previewUrl && <img className="sponsor-banner-preview" src={banner.previewUrl} alt="Prepared 300 × 300 banner preview" width="72" height="72"/>}
    <small>PNG or JPEG · prepared to 300 × 300 · up to 512 KB after resizing</small>
   </label>
  </div>
  {signedIn ? <div className="sponsor-form-contact">
   <label>Your name<input value={contactName} onChange={event => setContactName(event.target.value)} placeholder="e.g. Jordan Lee" maxLength={100} required autoComplete="name" disabled={busy}/></label>
   <label>Contact email<input type="email" value={contactEmail} onChange={event => setContactEmail(event.target.value)} placeholder="you@company.com" maxLength={254} required autoComplete="email" disabled={busy}/><small>For questions about your ad.</small></label>
  </div> : <p className="sponsor-small">Fill in your ad, then <a href="/sign-in?returnTo=%2F%3Fsponsor%3D1" target="_blank" rel="noopener noreferrer">sign in to continue</a>. Your details stay in this tab.</p>}
  {session.data && <p className="sponsor-small">Billing receipts go to your signed-in account: {session.data.user.email}.</p>}
  <p className="sponsor-small">Billed at $29.00 monthly for up to 3 years; the term then ends. Cancel renewal anytime. Your ad starts after payment, safety checks and review. If we cannot publish it, contact us for a refund of the undelivered service.</p>
  {session.isPending && <p className="sponsor-small" role="status">Checking your account…</p>}
  {session.error && <p className="sponsor-small" role="alert">We could not verify your account. Retry before checkout. <button type="button" onClick={() => void retryChecks()}>Retry account check</button></p>}
  {!session.isPending && !session.error && !signedIn && <p className="sponsor-small">Sign in with a verified account before checkout. <a href="/sign-in?returnTo=%2F%3Fsponsor%3D1" target="_blank" rel="noopener noreferrer">Sign in to continue</a>.</p>}
  {signedIn && billing.loading && <p className="sponsor-small" role="status">Checking your billing status…</p>}
  {signedIn && billing.error && <p className="sponsor-small" role="alert">We could not verify your billing status. Checkout is paused until it is available. <button type="button" onClick={() => void retryChecks()}>Retry billing check</button></p>}
  {availabilityState === 'loading' && <p className="sponsor-small" role="status">Checking position availability…</p>}
  {availabilityState === 'error' && <p className="sponsor-small" role="alert">Availability is temporarily unavailable. <button type="button" onClick={() => void loadAvailability()}>Retry availability</button></p>}
  {availabilityState === 'ready' && availability?.available === 0
   ? <p role="status">All positions are taken. <a href="/advertise/portal">Join the waitlist</a>.</p>
   : <button className="sponsor-button" type="submit" disabled={busy || !checkoutReady || !banner.file || banner.processing || Boolean(banner.error)}>{busy ? 'Opening checkout…' : 'Continue to payment · $29.00/month'}</button>}
  {availabilityState === 'ready' && availability && !availability.checkoutEnabled && <p className="sponsor-small" role="status">New sponsorships are paused. Please check back soon.</p>}
  {message && <p role="alert">{message}</p>}
 </form>;
}
