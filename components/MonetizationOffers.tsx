import { useId, useRef, useState, type KeyboardEvent } from "react";
import { trackPremium, type PaywallContext } from "@/lib/premium-analytics";
import { CREDIT_PACKS, formatOfferPrice, formatPremiumMonthlyEquivalent, PREMIUM_PLANS, type CheckoutOffer, type PremiumPlan } from "@/lib/premium-pricing";

export type PurchaseCategory = "one-time" | "subscription";
export const CREDIT_EXPLANATION = "Credits cover successful HD edits and eligible paid batch processing.";
export function PurchaseArrow() { return <span className="sit-arrow" aria-hidden="true">↗</span>; }

export default function MonetizationOffers({ locale = "en", onCheckout, busy = false, enabled = true, subscriptionOnly = false, subscriptionBlocked = false, subscriptionNeedsAttention = false, context = { source: "pricing" }, category, onCategoryChange }: {
  locale?: string; context?: PaywallContext; onCheckout: (offer: CheckoutOffer) => void; busy?: boolean; enabled?: boolean; subscriptionOnly?: boolean; subscriptionBlocked?: boolean; subscriptionNeedsAttention?: boolean;
  category?: PurchaseCategory; onCategoryChange?: (category: PurchaseCategory) => void;
}) {
  const fr = subscriptionOnly && locale === "fr";
  const savings = PREMIUM_PLANS.yearly.savingsPercent.toLocaleString("fr-FR");
  const id = useId();
  const tabs = useRef<Array<HTMLButtonElement | null>>([]);
  const [localCategory, setLocalCategory] = useState<PurchaseCategory>("one-time");
  const [plan, setPlan] = useState<PremiumPlan>("yearly");
  const active = subscriptionOnly ? "subscription" : category ?? localCategory;
  const disabled = busy || !enabled;
  const chooseCategory = (next: PurchaseCategory) => {
    if (next !== active && next === "subscription") setPlan("yearly");
    setLocalCategory(next); onCategoryChange?.(next);
  };
  const tabKey = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    event.preventDefault(); const next = event.key === "Home" ? 0 : event.key === "End" ? 1 : 1 - index;
    chooseCategory(next === 0 ? "one-time" : "subscription"); tabs.current[next]?.focus();
  };
  return <div className="sit-offers">
    {!subscriptionOnly && <div className="sit-offer-topline"><div className="sit-tabs" role="tablist" aria-label="Purchase type">
      {(["one-time", "subscription"] as const).map((value, index) => <button key={value} ref={element => { tabs.current[index] = element; }} type="button" role="tab" id={`${id}-${value}-tab`} aria-selected={active === value} aria-controls={`${id}-${value}-panel`} tabIndex={active === value ? 0 : -1} onClick={() => chooseCategory(value)} onKeyDown={event => tabKey(event, index)}>{value === "one-time" ? "One-Time" : "Subscription"}</button>)}
    </div><p className="sit-caption">{active === "one-time" ? "Pay once. Credits never expire." : "Monthly credits and larger batches."}</p></div>}
    <div key={active} className="sit-offer-panel" role={subscriptionOnly ? undefined : "tabpanel"} id={`${id}-${active}-panel`} aria-labelledby={subscriptionOnly ? undefined : `${id}-${active}-tab`}>
      {active === "one-time" ? <div className="sit-pack-grid">{(["max", "starter"] as const).map(offer => <article key={offer} className={`sit-pack ${offer === "max" ? "sit-pack-featured" : ""}`}>
        <div className="sit-pack-top"><h3>{CREDIT_PACKS[offer].label}</h3>{offer === "max" && <span className="sit-badge">Best-value one-time pack</span>}</div>
        <p className="sit-pack-description">{offer === "max" ? "More room for HD results and eligible batch work." : "A small top-up for a few paid results."}</p>
        <p className="sit-price">{formatOfferPrice(offer)}<span>one-time payment</span></p>
        <p className="sit-quantity">{CREDIT_PACKS[offer].credits} credits</p><p className="sit-caption">Never expire · no subscription</p>
        <button type="button" disabled={disabled} onClick={() => onCheckout(offer)} className={`sit-button ${offer === "starter" ? "sit-button-secondary" : ""}`}>{busy ? "Opening checkout…" : `Get ${CREDIT_PACKS[offer].label}`}<PurchaseArrow /></button>
        <ul className="sit-checks"><li>HD cutouts and background edits: removal, blur and replacement</li><li>Bulk background remover, up to 20 images per queue</li><li>Batch resize, compression and conversion, including HEIC</li><li>Priority processing for paid jobs</li><li>Credits never expire</li></ul>
      </article>)}</div> : <article className="sit-subscription">
        <div className="sit-subscription-purchase"><div className="sit-pack-top"><h3>Premium</h3>{plan === "yearly" && <span className="sit-badge">{fr ? "Formule annuelle recommandée" : "Recommended yearly"}</span>}</div><p className="sit-pack-description">{fr ? "Pour les retouches régulières et les lots plus importants." : "For regular edits and larger batches."}</p>
          <div className="sit-tabs sit-billing-toggle" role="group" aria-label={fr ? "Fréquence de facturation" : "Billing frequency"}>{(["monthly", "yearly"] as const).map(value => <button key={value} type="button" aria-pressed={plan === value} onClick={() => { setPlan(value); trackPremium("premium_plan_selected", context, { plan: value }); }}>{fr ? value === "monthly" ? "Mensuel" : `Annuel · −${savings} %` : value === "monthly" ? "Monthly" : `Yearly · Save ${PREMIUM_PLANS.yearly.savingsPercent}%`}</button>)}</div>
          <div className={`sit-plan-summary sit-plan-summary-${plan}`} aria-live="polite">
            <p className="sit-price">{formatOfferPrice(plan)}<span>/ {fr ? plan === "yearly" ? "an" : "mois" : plan === "yearly" ? "year" : "month"}</span></p><p className="sit-caption">{fr
              ? plan === "yearly" ? `Économisez ${savings} % par rapport à 12 mensualités, soit environ ${formatPremiumMonthlyEquivalent()} par mois.` : `${formatOfferPrice(plan)} facturés chaque mois.`
              : plan === "yearly" ? `Save ${PREMIUM_PLANS.yearly.savingsPercent}% vs 12 monthly payments · about ${formatPremiumMonthlyEquivalent()}/month.` : `${formatOfferPrice(plan)} billed monthly.`}</p>
            <p className="sit-quantity">{fr ? "200 crédits renouvelés chaque mois" : "200 credits refreshed monthly"}</p><p className="sit-caption">{fr ? "Les crédits inutilisés ne sont pas reportés. L’abonnement se renouvelle automatiquement chaque mois ou chaque année selon votre choix." : "Monthly credits do not roll over. Both plans renew automatically at the selected cadence."}</p>
          </div>
          {subscriptionBlocked ? <a className="sit-button sit-button-secondary" href="/account#premium">{fr ? "Gérer mon abonnement" : subscriptionNeedsAttention ? "Review your plan" : "Manage your plan"}<PurchaseArrow /></a> : <button type="button" disabled={disabled} onClick={() => onCheckout(plan)} className="sit-button">{fr ? busy ? "Ouverture du paiement…" : plan === "yearly" ? "Choisir Premium annuel" : "Choisir Premium mensuel" : busy ? "Opening checkout…" : `Choose ${plan === "yearly" ? "Yearly" : "Monthly"} Premium`}<PurchaseArrow /></button>}
          <p className={`sit-fine sit-plan-fine sit-plan-fine-${plan}`}>{fr
              ? `${formatOfferPrice(plan)} facturés ${plan === "yearly" ? "une fois par an" : "chaque mois"}. Renouvellement automatique jusqu’à résiliation depuis votre compte. Taxes calculées lors du paiement.`
              : <>{plan === "yearly" ? `Billed ${formatOfferPrice(plan)} once per year; renews yearly unless cancelled.` : `${formatOfferPrice(plan)} charged monthly; renews monthly unless cancelled.`} Cancel from your account. Tax calculated at checkout.</>}</p>
        </div>
        <div className="sit-subscription-benefits"><span className="sit-eyebrow">{fr ? "Inclus avec Premium" : "Included with Premium"}</span><h4>{fr ? "Pour vos retouches régulières" : "More room for recurring work."}</h4><ul className="sit-checks"><li>{fr ? "Détourage, suppression, floutage et remplacement de l’arrière-plan en HD" : "HD cutouts and background edits: removal, blur and replacement"}</li><li>{fr ? "Suppression d’arrière-plan par lot de 20 images maximum" : "Bulk background remover, up to 20 images per queue"}</li><li>{fr ? "Redimensionnement, compression et conversion par lot, y compris HEIC" : "Batch resize, compression and conversion, including HEIC"}</li><li>{fr ? "Traitement prioritaire des tâches payantes" : "Priority processing for paid jobs"}</li><li>{fr ? "200 crédits renouvelés chaque mois" : "200 credits refresh monthly"}</li></ul><p className="sit-caption">{fr ? "Vous pouvez redimensionner, compresser ou convertir jusqu’à 100 images par lot si votre compte et votre solde le permettent. Les 5 premières images JPG, PNG ou WebP admissibles sont gratuites. La suppression d’arrière-plan est limitée à 20 images par lot." : "Eligible resize, compression and conversion batches can include up to 100 images when the account is eligible and the available balance covers the estimated cost. First 5 ordinary batch images are free. Bulk background removal has a separate 20-image queue limit."}</p></div>
      </article>}
    </div>
  </div>;
}
