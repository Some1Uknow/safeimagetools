import { useEffect, useRef, useState } from "react";
import { trackPremium, type PaywallContext } from "@/lib/premium-analytics";
import { CREDIT_PACKS, formatOfferPrice, type CheckoutOffer } from "@/lib/premium-pricing";
import MonetizationOffers, { PurchaseArrow } from "./MonetizationOffers";
import "../src/styles/monetization.css";

interface Props {
  context?: PaywallContext; open: boolean; onOpenChange: (open: boolean) => void;
  onCheckout: (offer: CheckoutOffer) => void; busy?: boolean; message?: string;
  checkoutEnabled?: boolean; initialPlan?: CheckoutOffer;
  previewUrl?: string | null; dimensions?: { width: number; height: number } | null;
  onFreePreview?: () => void; monthlyResetAt?: string | null; subscriptionBlocked?: boolean; subscriptionNeedsAttention?: boolean;
  batchCount?: number; batchThumbnails?: string[]; onFreeBatch?: () => void;
}

export default function PremiumDialog({ open, onOpenChange, onCheckout, busy = false, message = "", checkoutEnabled = true, initialPlan = "max", context = { source: "portrait_hd" }, previewUrl, dimensions, onFreePreview, monthlyResetAt, subscriptionBlocked = false, subscriptionNeedsAttention = false, batchCount = 0, batchThumbnails = [], onFreeBatch }: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const openerRef = useRef<HTMLElement | null>(null);
  const [pack, setPack] = useState<"max" | "starter">("max");
  const [showSubscription, setShowSubscription] = useState(false);
  const isBatch = context.source === "batch_heic" || context.source === "batch_limit";
  const isBlur = context.toolId === "blur-background";
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      setPack(initialPlan === "starter" ? "starter" : "max"); setShowSubscription(false);
      openerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      dialog.showModal();
    } else if (!open && dialog.open) dialog.close();
  }, [initialPlan, open]);
  const source = context.source, toolId = context.toolId;
  useEffect(() => {
    if (!open) return;
    const opened = Date.now();
    trackPremium("paywall_opened", { source, toolId }, { plan: isBatch ? "yearly" : initialPlan });
    return () => { void trackPremium("paywall_closed", { source, toolId }, { duration_ms: Date.now() - opened }); };
  }, [open, source, toolId, initialPlan, isBatch]);
  const close = () => onOpenChange(false);
  const freeAction = () => { close(); if (isBatch) onFreeBatch?.(); else onFreePreview?.(); };
  return <dialog ref={dialogRef} className={`monetization sit-paywall ${isBatch ? "sit-paywall-batch" : ""}`} aria-labelledby="premium-dialog-title" aria-describedby="premium-dialog-description"
    onCancel={event => { event.preventDefault(); close(); }} onClose={() => { if (open) onOpenChange(false); openerRef.current?.focus(); }} onClick={event => { if (event.target === event.currentTarget) close(); }}>
    <button type="button" className="sit-paywall-close" onClick={close} aria-label="Close plans">×</button>
    <div className="sit-paywall-layout">
      <div className={`sit-paywall-preview ${!isBatch && !isBlur ? "sit-checker" : ""}`} data-clarity-mask="true">
        {isBatch ? <><div className="sit-paywall-thumbnails">{batchThumbnails.slice(0,6).map((url,index) => <img key={`${url}-${index}`} src={url} alt="" />)}</div><strong>{batchCount} {batchCount === 1 ? "image" : "images"}, kept together.</strong><p>Your files stay in this tab.</p><span className="sit-paywall-limit">5 ordinary images free <span aria-hidden="true">→</span> up to 100 with credits</span></> : <>{previewUrl && <img className="sit-paywall-result" src={previewUrl} alt={isBlur ? "Your processed background blur preview" : "Your processed background removal preview"} />}<div className="sit-preview-caption"><span>Your processed image</span>{dimensions && <strong>HD · {dimensions.width.toLocaleString()} × {dimensions.height.toLocaleString()} px</strong>}<p>Your image stays here through sign-in and checkout.</p></div></>}
      </div>
      <div className="sit-paywall-content"><p className="sit-eyebrow">{isBatch ? "Batch processing" : "Your HD image"}</p>
        <h2 id="premium-dialog-title">{isBatch ? "Finish your batch." : "Download your full-size result."}</h2>
        <p id="premium-dialog-description" className="sit-paywall-description">{isBatch ? context.source === "batch_heic" ? "Each successfully converted HEIC image uses 1 credit. One-Time and Premium credits work for the same eligible results." : "The first 5 eligible ordinary images are free. Each successfully processed additional image uses 1 credit, up to 100 images when your available balance and account eligibility allow." : `A successful HD ${isBlur ? "background blur" : "background removal"} uses 1 credit. Failed results and repeat downloads are free.`}</p>
        {subscriptionBlocked && <div className="sit-paywall-recovery" role="status"><p>{subscriptionNeedsAttention ? "Your Premium plan needs attention." : "Premium is active on this account."} One-Time credit packs remain available below.</p><a href="/account#premium">{subscriptionNeedsAttention ? "Review your plan" : "Manage Premium"}<PurchaseArrow /></a>{monthlyResetAt && !subscriptionNeedsAttention && <small>Your monthly credits refresh {new Intl.DateTimeFormat(undefined, {dateStyle:"medium",timeZone:"UTC"}).format(new Date(monthlyResetAt))} (UTC).</small>}</div>}
        <>
          <fieldset className="sit-paywall-packs"><legend className="sit-sr-only">Choose a one-time credit pack</legend>{(["max", "starter"] as const).map(offer => <label key={offer} className={`sit-pack-choice ${pack === offer ? "sit-pack-choice-selected" : ""}`}><input type="radio" name="ai-credit-pack" value={offer} checked={pack === offer} onChange={() => { setPack(offer); trackPremium("premium_plan_selected",context,{plan:offer}); }} /><span><strong>{CREDIT_PACKS[offer].label} · {CREDIT_PACKS[offer].credits} credits</strong><small>{offer === "max" ? "Best value per credit · never expire" : "Never expire"}</small></span><b>{formatOfferPrice(offer)}<small>once</small></b></label>)}</fieldset>
          <button type="button" className="sit-button" onClick={() => onCheckout(pack)} disabled={busy || !checkoutEnabled}>{busy ? "Opening checkout…" : `Get ${CREDIT_PACKS[pack].label} · ${formatOfferPrice(pack)}`}<PurchaseArrow /></button>
          <p className="sit-fine">Pay once. Credits work for any paid result: HD cutouts and background edits, bulk background removal, and batch resize, compress, convert and HEIC jobs. Failed items cost no credits. Tax calculated at checkout.</p>
          {!subscriptionBlocked && <><button type="button" className="sit-text-button sit-subscription-alternative" aria-expanded={showSubscription} onClick={() => setShowSubscription(value => !value)}>Prefer a subscription? View Premium {showSubscription ? "−" : "+"}</button>{showSubscription && <MonetizationOffers subscriptionOnly onCheckout={onCheckout} busy={busy} enabled={checkoutEnabled} context={context} />}</>}
        </>
        {message && <p className="sit-notice" role="status">{message}</p>}
        {!checkoutEnabled && <p className="sit-fine" role="status">Checkout is temporarily unavailable. Your {isBatch ? "files are" : "image is"} still here.</p>}
        <button className="sit-text-button sit-free-exit" type="button" onClick={freeAction}>{isBatch ? "Choose up to 5 free images" : onFreePreview ? "Download free preview" : "Back to my image"}</button>
        {!isBatch && <p className="sit-paywall-retention">Image files are deleted within 24 hours. Save results to your device.</p>}
      </div>
    </div>
  </dialog>;
}
