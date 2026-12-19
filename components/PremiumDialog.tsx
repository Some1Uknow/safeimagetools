import { useEffect, useRef, useState } from "react";
import { trackPremium, type PaywallContext } from "@/lib/premium-analytics";
import { CREDIT_PACKS, formatOfferPrice, type CheckoutOffer } from "@/lib/premium-pricing";
import MonetizationOffers, { PurchaseArrow } from "./MonetizationOffers";
import "../src/styles/monetization.css";

const frenchCheckout: Record<string, string> = {
  "Refreshing your balance…": "Actualisation du solde…",
  "Checkout was cancelled. Your images are still here.": "Paiement annulé. Vos images sont toujours ici.",
  "If checkout is still open, finish there. Otherwise, choose your offer again to continue.": "Terminez le paiement dans la fenêtre ouverte. Si elle est fermée, sélectionnez à nouveau votre offre.",
  "Allow popups for this site, then choose your offer again.": "Autorisez les fenêtres contextuelles pour ce site, puis sélectionnez à nouveau votre offre.",
  "Complete sign-in and payment in the checkout window. Keep this tab open.": "Connectez-vous et terminez le paiement dans la fenêtre qui vient de s’ouvrir. Gardez cet onglet ouvert.",
  "Enable browser storage and popups to continue with secure checkout.": "Pour poursuivre le paiement sécurisé, autorisez le stockage dans le navigateur et les fenêtres contextuelles.",
};

interface Props {
  locale?: string;
  context?: PaywallContext; open: boolean; onOpenChange: (open: boolean) => void;
  onCheckout: (offer: CheckoutOffer) => void; busy?: boolean; message?: string;
  checkoutEnabled?: boolean; initialPlan?: CheckoutOffer;
  previewUrl?: string | null; dimensions?: { width: number; height: number } | null;
  onFreePreview?: () => void; monthlyResetAt?: string | null; subscriptionBlocked?: boolean; subscriptionNeedsAttention?: boolean;
  batchCount?: number; batchThumbnails?: string[]; onFreeBatch?: () => void;
}

export default function PremiumDialog({ locale = "en", open, onOpenChange, onCheckout, busy = false, message = "", checkoutEnabled = true, initialPlan = "max", context = { source: "portrait_hd" }, previewUrl, dimensions, onFreePreview, monthlyResetAt, subscriptionBlocked = false, subscriptionNeedsAttention = false, batchCount = 0, batchThumbnails = [], onFreeBatch }: Props) {
  const fr = open && locale === "fr";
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
    <button type="button" className="sit-paywall-close" onClick={close} aria-label={fr ? "Fermer les offres" : "Close plans"}>×</button>
    <div className="sit-paywall-layout">
      <div className={`sit-paywall-preview ${!isBatch && !isBlur ? "sit-checker" : ""}`} data-clarity-mask="true">
        {isBatch ? <><div className="sit-paywall-thumbnails">{batchThumbnails.slice(0,6).map((url,index) => <img key={`${url}-${index}`} src={url} alt="" />)}</div><strong>{batchCount} {batchCount === 1 ? "image" : "images"}{fr ? " dans ce lot" : ", kept together."}</strong><p>{fr ? "Vos fichiers restent dans cet onglet." : "Your files stay in this tab."}</p><span className="sit-paywall-limit">{fr ? "5 images JPG, PNG ou WebP gratuites" : "5 ordinary images free"} <span aria-hidden="true">→</span> {fr ? "jusqu’à 100 avec des crédits" : "up to 100 with credits"}</span></> : <>{previewUrl && <img className="sit-paywall-result" src={previewUrl} alt={fr ? isBlur ? "Aperçu avec arrière-plan flouté" : "Aperçu sans arrière-plan" : isBlur ? "Your processed background blur preview" : "Your processed background removal preview"} />}<div className="sit-preview-caption"><span>{fr ? "Votre image traitée" : "Your processed image"}</span>{dimensions && <strong>HD · {dimensions.width.toLocaleString(fr ? "fr-FR" : undefined)} × {dimensions.height.toLocaleString(fr ? "fr-FR" : undefined)} px</strong>}<p>{fr ? "Votre image reste ici pendant la connexion et le paiement." : "Your image stays here through sign-in and checkout."}</p></div></>}
      </div>
      <div className="sit-paywall-content"><p className="sit-eyebrow">{isBatch ? (fr ? "Traitement par lot" : "Batch processing") : (fr ? "Votre image HD" : "Your HD image")}</p>
        <h2 id="premium-dialog-title">{isBatch ? (fr ? "Terminer le traitement du lot" : "Finish your batch.") : (fr ? "Télécharger en taille réelle" : "Download your full-size result.")}</h2>
        <p id="premium-dialog-description" className="sit-paywall-description">{fr
          ? isBatch
            ? context.source === "batch_heic"
              ? "Chaque conversion HEIC réussie coûte 1 crédit, dès la première image. Vous pouvez utiliser les crédits d’un pack ou de votre abonnement Premium."
              : "Les 5 premières images JPG, PNG ou WebP admissibles sont gratuites. Chaque image supplémentaire traitée avec succès coûte 1 crédit. Vous pouvez traiter jusqu’à 100 images si votre compte et votre solde le permettent."
            : `En HD, ${isBlur ? "le floutage" : "la suppression"} de l’arrière-plan coûte 1 crédit si le traitement réussit. Les échecs et les téléchargements répétés sont gratuits.`
          : isBatch ? context.source === "batch_heic" ? "Each successfully converted HEIC image uses 1 credit. One-Time and Premium credits work for the same eligible results." : "The first 5 eligible ordinary images are free. Each successfully processed additional image uses 1 credit, up to 100 images when your available balance and account eligibility allow." : `A successful HD ${isBlur ? "background blur" : "background removal"} uses 1 credit. Failed results and repeat downloads are free.`}</p>
        {subscriptionBlocked && <div className="sit-paywall-recovery" role="status"><p>{subscriptionNeedsAttention ? (fr ? "Vérifiez votre abonnement Premium." : "Your Premium plan needs attention.") : (fr ? "Premium est actif sur ce compte." : "Premium is active on this account.")} {fr ? "Vous pouvez toujours acheter un pack de crédits ci-dessous." : "One-Time credit packs remain available below."}</p><a href="/account#premium">{subscriptionNeedsAttention ? (fr ? "Vérifier mon abonnement" : "Review your plan") : (fr ? "Gérer Premium" : "Manage Premium")}<PurchaseArrow /></a>{monthlyResetAt && !subscriptionNeedsAttention && <small>{fr ? "Vos crédits mensuels seront renouvelés le" : "Your monthly credits refresh"} {new Intl.DateTimeFormat(fr ? "fr-FR" : undefined, {dateStyle:"medium",timeZone:"UTC"}).format(new Date(monthlyResetAt))} (UTC).</small>}</div>}
        <>
          <fieldset className="sit-paywall-packs"><legend className="sit-sr-only">{fr ? "Choisir un pack de crédits sans abonnement" : "Choose a one-time credit pack"}</legend>{(["max", "starter"] as const).map(offer => <label key={offer} className={`sit-pack-choice ${pack === offer ? "sit-pack-choice-selected" : ""}`}><input type="radio" name="ai-credit-pack" value={offer} checked={pack === offer} onChange={() => { setPack(offer); trackPremium("premium_plan_selected",context,{plan:offer}); }} /><span><strong>{CREDIT_PACKS[offer].label} · {CREDIT_PACKS[offer].credits} {fr ? "crédits" : "credits"}</strong><small>{offer === "max" ? (fr ? "Prix par crédit le plus bas · sans expiration" : "Best value per credit · never expire") : (fr ? "Sans expiration" : "Never expire")}</small></span><b>{formatOfferPrice(offer)}<small>{fr ? "en une fois" : "once"}</small></b></label>)}</fieldset>
          <button type="button" className="sit-button" onClick={() => onCheckout(pack)} disabled={busy || !checkoutEnabled}>{busy ? (fr ? "Ouverture du paiement…" : "Opening checkout…") : `${fr ? "Acheter" : "Get"} ${CREDIT_PACKS[pack].label} · ${formatOfferPrice(pack)}`}<PurchaseArrow /></button>
          <p className="sit-fine">{fr ? "Paiement unique. Utilisez vos crédits pour détourer ou modifier un arrière-plan en HD, supprimer plusieurs arrière-plans ou traiter un lot d’images (redimensionnement, compression, conversion, y compris HEIC). Aucun crédit en cas d’échec. Taxes calculées lors du paiement." : "Pay once. Credits work for any paid result: HD cutouts and background edits, bulk background removal, and batch resize, compress, convert and HEIC jobs. Failed items cost no credits. Tax calculated at checkout."}</p>
          {!subscriptionBlocked && <><button type="button" className="sit-text-button sit-subscription-alternative" aria-expanded={showSubscription} onClick={() => setShowSubscription(value => !value)}>{fr ? "Voir les abonnements Premium" : "Prefer a subscription? View Premium"} {showSubscription ? "−" : "+"}</button>{showSubscription && <MonetizationOffers locale={locale} subscriptionOnly onCheckout={onCheckout} busy={busy} enabled={checkoutEnabled} context={context} />}</>}
        </>
        {message && <p className="sit-notice" role="status">{fr ? frenchCheckout[message] ?? message : message}</p>}
        {!checkoutEnabled && <p className="sit-fine" role="status">{fr ? `Paiement temporairement indisponible. ${isBatch ? "Vos fichiers sont toujours ici." : "Votre image est toujours ici."}` : `Checkout is temporarily unavailable. Your ${isBatch ? "files are" : "image is"} still here.`}</p>}
        <button className="sit-text-button sit-free-exit" type="button" onClick={freeAction}>{isBatch ? (fr ? "Choisir jusqu’à 5 images gratuites" : "Choose up to 5 free images") : onFreePreview ? (fr ? "Télécharger l’aperçu gratuit" : "Download free preview") : (fr ? "Revenir à mon image" : "Back to my image")}</button>
        {!isBatch && <p className="sit-paywall-retention">{fr ? "Les images sont supprimées sous 24 heures. Enregistrez vos résultats sur votre appareil." : "Image files are deleted within 24 hours. Save results to your device."}</p>}
      </div>
    </div>
  </dialog>;
}
