import { useEffect, useState } from "react";
import { useBillingState, type BillingStatus } from "@/lib/billing-state";
import { usePremiumCheckout } from "@/lib/use-premium-checkout";
import { trackPremium } from "@/lib/premium-analytics";
import { currentPremiumFlow, notifyPremiumFlow } from "@/lib/premium-flow";
import MonetizationOffers, { type PurchaseCategory } from "./MonetizationOffers";
import { CREDIT_PACKS, formatOfferPrice, PREMIUM_MONTHLY_CREDITS } from "@/lib/premium-pricing";
import { FREE_BATCH_MAX_FILES, PREMIUM_BATCH_MAX_FILES } from "@/lib/batch/limits";
import "../src/styles/monetization.css";

const faqs = [
  ["What can I do for free?", "Everyday editing, compression, resizing, cropping and format conversion are free. Background removal and blur include a free preview; credits are used for successful full-size HD results and eligible larger batches."],
  ["What do credits cover?", "Credits cover successful HD background removal, blur and background replacement, bulk background removal, and eligible batch processing. Each eligible image uses one credit on success. Failed, cancelled and unchanged results are not charged. Repeat downloads and background changes on the same processed image do not use another credit. One-Time packs and Premium credits work for the same paid operations."],
  ["Do One-Time credits expire?", "Purchased One-Time credits never expire. Premium credits refresh monthly and unused monthly credits do not roll over on either billing plan."],
  ["How does Yearly Premium work?", `${formatOfferPrice("yearly")} is billed once per year. You receive ${PREMIUM_MONTHLY_CREDITS} credits each month during the subscription. The plan renews yearly unless you cancel.`],
  ["What happens when I run out of credits?", "Everyday tools remain free. Choose a One-Time pack or Premium if checkout is available for your account."],
  ["Can I process multiple images?", `The first ${FREE_BATCH_MAX_FILES} eligible JPG, PNG or WebP images per batch are free. Each additional successful ordinary image and each successful HEIC batch conversion uses one credit. A verified account with enough credits can process up to ${PREMIUM_BATCH_MAX_FILES} files within the tool’s limits. Bulk background removal has a separate limit of 20 images per queue.`],
  ["Can I cancel Premium?", "Manage or cancel Premium from your account. Access continues through the paid term; purchased One-Time credits remain separate."],
];

const toolGroups = [
  {
    title: "Edit and enhance",
    items: [
      { label: "Image editor", href: "/editor", detail: "crop, color, filters, text and shapes", icon: "editor" },
      { label: "Image brightener", href: "/brighten-image", detail: "adjust brightness locally for free", icon: "adjust" },
      { label: "Adjust color and light", href: "/adjust-image", detail: "brightness, contrast, exposure and more", icon: "adjust" },
      { label: "Rotate and flip", href: "/rotate-image", detail: "change image orientation", icon: "rotate" },
      { label: "Remove visible Gemini mark", href: "/gemini-watermark-remover", detail: "local PNG copy", icon: "erase" },
    ],
  },
  {
    title: "Compress, resize and crop",
    items: [
      { label: "Compress to a target size", href: "/compress-image", detail: "including a dedicated 50 KB tool", icon: "compress" },
      { label: "Resize to exact dimensions", href: "/resize-image", detail: "fit, crop or stretch", icon: "resize" },
      { label: "Crop to common ratios", href: "/crop-image", detail: "square, portrait and landscape", icon: "crop" },
      { label: "Square and passport sizes", href: "/square-image", detail: "plus social-size presets", icon: "frame" },
    ],
  },
  {
    title: "Convert and protect",
    items: [
      { label: "Convert JPG, PNG and WebP", href: "/convert-image", detail: "choose the output format", icon: "convert" },
      { label: "Convert HEIC or HEIF to JPG", href: "/heic-to-jpg", detail: "one photo at a time, free", icon: "imageConvert" },
      { label: "Remove photo metadata", href: "/remove-image-metadata", detail: "processed on your device", icon: "metadata" },
      { label: "Redact image details", href: "/redact-image", detail: "cover selected areas with black", icon: "redact" },
    ],
  },
  {
    title: "Backgrounds and batches",
    items: [
      { label: "Remove a background", href: "/background-remover", detail: "free preview; 1 credit for a successful HD result", icon: "background" },
      { label: "Blur a photo background", href: "/blur-background", detail: "adjust the preview; 1 credit for HD", icon: "blur" },
      { label: "Transparent background", href: "/transparent-background-maker", detail: "reuse the cutout without another credit", icon: "background" },
      { label: "White background", href: "/white-background-maker", detail: "included with the same processed image", icon: "background" },
      { label: "Change background color", href: "/change-image-background-color", detail: "compose background colors locally", icon: "background" },
      { label: "Add a photo background", href: "/add-background-to-photo", detail: "compose locally from the same cutout", icon: "background" },
      { label: "Bulk background removal", href: "/bulk-background-remover", detail: "1 credit per successful HD image", icon: "layers" },
      { label: "Batch resize, compress or convert", href: "/batch-resize", detail: "first 5 ordinary images free", icon: "layers" },
      { label: "Batch HEIC conversion", href: "/batch-convert", detail: "1 credit per successful image", icon: "layersConvert" },
    ],
  },
];

const toolIconPaths: Record<string, string> = {
  editor: "m15 5 4 4M4 16 3 21l5-1L21 7l-4-4L4 16Z",
  adjust: "M12 3v3m0 12v3M3 12h3m12 0h3M5.6 5.6l2.1 2.1m8.6 8.6 2.1 2.1m0-12.8-2.1 2.1m-8.6 8.6-2.1 2.1M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z",
  rotate: "M20 11a8 8 0 0 0-14-5L4 8m0-5v5h5m-5 5a8 8 0 0 0 14 5l2-2m0 5v-5h-5",
  erase: "m4 15 8-8 8 8-5 5H9l-5-5Zm7-8 4 4",
  compress: "M9 3v6H3m6 0L3 3m12 18v-6h6m-6 0 6 6",
  resize: "M9 3H3v6m0-6 7 7m5 11h6v-6m0 6-7-7",
  crop: "M6 3v15h15M3 6h15v15",
  frame: "M8 3H3v5m0-5h5m8 0h5v5m0-5h-5M3 16v5h5m-5 0v-5m18 0v5h-5m5 0v-5",
  convert: "M4 7h14m0 0-3-3m3 3-3 3M20 17H6m0 0 3-3m-3 3 3 3",
  imageConvert: "M3 5h12v14H3zM7 9h.01M5 16l3-3 2 2 2-3 3 4m1-7h5m-2-2 2 2-2 2",
  metadata: "M5 4h14v17H5zM8 8h8m-8 4h8m-8 4h5",
  redact: "M4 5h16v14H4zM4 13h16",
  background: "M3 18V6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v12M3 18l6-6 4 4 3-3 5 5M8 8h.01",
  blur: "M12 3v18m9-9H3m15.4-6.4L5.6 18.4m12.8 0L5.6 5.6M8 8h.01M16 8h.01M8 16h.01M16 16h.01",
  layers: "m12 3 9 5-9 5-9-5 9-5Zm-9 9 9 5 9-5m-18 5 9 5 9-5",
  layersConvert: "m12 3 9 5-9 5-9-5 9-5Zm-9 9 9 5 9-5m-18 5 9 5 9-5M12 8v3m-2-2 2 2 2-2",
};

function ToolIcon({ name }: { name: string }) {
  return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.55" strokeLinecap="round" strokeLinejoin="round"><path d={toolIconPaths[name] ?? toolIconPaths.editor} /></svg>;
}

const comparisonRows = [
  ["Price", "$0", formatOfferPrice("starter"), formatOfferPrice("max"), `${formatOfferPrice("monthly")}/month`, `${formatOfferPrice("yearly")}/year`],
  ["Credits", "None included", `${CREDIT_PACKS.starter.credits} once`, `${CREDIT_PACKS.max.credits} once`, "200 each month", "200 each month"],
  ["Credit timing", "—", "At purchase · never expire", "At purchase · never expire", "Refresh monthly · no rollover", "Refresh monthly · no rollover"],
  ["Payment", "No charge", "One-time", "One-time", "$1.99 renews monthly", "$19.99 billed annually · renews yearly"],
  ["Everyday tools and exports", "Free tools and downloads", "Free tools and downloads", "Free tools and downloads", "Free tools and downloads", "Free tools and downloads"],
  ["HD results and batches", "Free previews; first 5 eligible ordinary batch images free", "Same eligible paid operations; batch size depends on available credits", "Same eligible paid operations; batch size depends on available credits", "Same eligible paid operations; batch size depends on available credits", "Same eligible paid operations; batch size depends on available credits"],
  ["HEIC conversion", "Single-image free; batch uses credits", "Single-image free; batch uses credits", "Single-image free; batch uses credits", "Single-image free; batch uses credits", "Single-image free; batch uses credits"],
  ["Bulk background remover", "Free previews; credits for HD results", "1 credit per successful HD image", "1 credit per successful HD image", "1 credit per successful HD image", "1 credit per successful HD image"],
  ["Priority processing", "Standard queue", "For paid jobs", "For paid jobs", "For paid jobs", "For paid jobs"],
];

function accountSummary(status: BillingStatus) {
  if (status.premiumActive) {
    return {
      kind: "active",
      title: status.cancelAtPeriodEnd ? "Premium is active until the end of your term" : "Premium is active",
      detail: `${status.usage.remaining} monthly credits available${status.purchasedCredits ? ` · ${status.purchasedCredits} One-Time credits` : ""}.`,
      href: "/account#premium",
      link: "Manage Premium",
    };
  }
  if (status.checkoutBlocked) {
    return {
      kind: "attention",
      title: "Your Premium plan needs attention",
      detail: `Review the plan in your account. One-Time credit packs remain listed below${status.purchasedCredits ? `; you also have ${status.purchasedCredits} purchased credits` : ""}.`,
      href: "/account#premium",
      link: "Review Premium",
    };
  }
  if (["pending", "past_due", "on_hold", "paused"].includes(status.subscriptionState ?? "")) {
    return {
      kind: "attention",
      title: status.subscriptionState === "pending" ? "Premium activation is pending" : "Your Premium plan needs attention",
      detail: `Check the plan status in your account. One-Time credit packs remain listed below${status.purchasedCredits ? `; you also have ${status.purchasedCredits} purchased credits` : ""}.`,
      href: "/account#premium",
      link: "Review Premium",
    };
  }
  if (["cancelled", "failed", "expired"].includes(status.subscriptionState ?? "")) {
    return {
      kind: "ended",
      title: "No active Premium plan",
      detail: status.purchasedCredits
        ? `Your previous plan is not active. ${status.purchasedCredits} One-Time credits remain available.`
        : "Your previous plan is not active. Free image tools remain available, and you can choose a plan again.",
      href: status.plan ? "/account#premium" : undefined,
      link: status.plan ? "View plan details" : undefined,
    };
  }
  if (status.purchasedCredits > 0) {
    return {
      kind: "wallet",
      title: `${status.purchasedCredits} One-Time credits available`,
      detail: "Purchased credits never expire. Everyday image tools remain free.",
    };
  }
  if (status.aiCreditsRemaining === 0) {
    return {
      kind: "zero",
      title: "No credits available right now",
      detail: status.checkoutEnabled
        ? "Everyday image tools are still free. Choose a pack for full-size AI results or eligible paid batch work."
        : "Everyday image tools are still free. Checkout is not enabled for this account.",
    };
  }
  return {
    kind: "free",
    title: "Everyday image tools are free",
    detail: "Choose a One-Time pack or Premium when you need credits for eligible HD results or larger batches.",
  };
}

export default function PricingExperience() {
  const billing = useBillingState();
  const session = billing.session;
  const subscribed = Boolean(billing.data?.premiumActive || billing.data?.checkoutBlocked);
  const subscriptionNeedsAttention = Boolean(billing.data?.checkoutBlocked && !billing.data?.premiumActive);
  const [category, setCategory] = useState<PurchaseCategory>("one-time");
  const [cancelled, setCancelled] = useState(false);
  const checkout = usePremiumCheckout({ source: "pricing", surface: "page" }, Boolean(session.data?.user), async () => {
    await billing.refresh();
  });
  useEffect(() => {
    const wasCancelled = new URL(window.location.href).searchParams.get("checkout") === "cancelled";
    setCancelled(wasCancelled);
    const flow = currentPremiumFlow();
    if (wasCancelled) {
      trackPremium("checkout_cancelled", flow ?? { source: "pricing", surface: "page" }, flow ? { plan: flow.plan } : {});
      if (flow) { notifyPremiumFlow(flow, "cancelled"); try { sessionStorage.removeItem("premium-active-flow"); } catch { /* Optional storage. */ } window.close(); }
    }
    trackPremium("paywall_opened", { source: "pricing", surface: "page" });
  }, []);
  const enabled = !billing.loading && !billing.error && (!session.data?.user || billing.data?.checkoutEnabled === true);
  const statusCopy = billing.data ? accountSummary(billing.data) : null;
  return <div className="monetization sit-pricing">
    <div className="sit-container">
      <header className="sit-hero">
        <p className="sit-eyebrow">SafeImageTools</p>
        <h1>Plans and pricing</h1>
        <p className="sit-lead">Everyday tools are free. Credits pay for full-size AI results and large batches.</p>
      </header>

      <section id="pricing-offers" className="sit-purchase-section" aria-labelledby="sit-offers-heading">
        <h2 id="sit-offers-heading" className="sit-sr-only">Choose a purchase</h2>
        {statusCopy && <div className={`sit-account-state sit-account-state-${statusCopy.kind}`} role="status" data-account-state={statusCopy.kind}>
          <div><strong>{statusCopy.title}</strong><p>{statusCopy.detail}</p></div>
          {statusCopy.href && statusCopy.link && <a href={statusCopy.href}>{statusCopy.link}<span aria-hidden="true"> ↗</span></a>}
        </div>}
        {cancelled && <p className="sit-notice" role="status">You left checkout. Your images and settings are still in the tool tab.</p>}
        {checkout.message && <p className="sit-notice sit-checkout-feedback" role="alert" aria-live="polite">{checkout.message}</p>}
        <MonetizationOffers category={category} onCategoryChange={setCategory} onCheckout={checkout.start} busy={checkout.busy} enabled={enabled} subscriptionBlocked={subscribed} subscriptionNeedsAttention={subscriptionNeedsAttention} context={{ source: "pricing", surface: "page" }} />
        {!session.isPending && !session.error && !session.data?.user && <p className="sit-fine">Sign in before checkout. Your image stays in the tool tab.</p>}
        {session.data?.user && !billing.loading && !billing.error && !billing.data?.checkoutEnabled && <p className="sit-fine" role="status">Checkout is not enabled for this account. <button type="button" className="sit-text-button" onClick={() => void billing.refresh()}>Check again</button>.</p>}
        {billing.error && <p className="sit-fine" role="status">We can’t check your account right now. <button className="sit-text-button" type="button" onClick={() => void billing.refresh()} disabled={billing.refreshing}>Check again</button>. Everyday image tools remain free.</p>}
      </section>

      <section className="sit-section sit-tools-overview" aria-labelledby="sit-tools-heading">
        <div className="sit-section-heading"><div><h2 id="sit-tools-heading">Everything you can do</h2><p>Everyday image tools are free. Credits unlock successful full-size AI results, bulk background removal and eligible larger batch workflows.</p></div></div>
        <div className="sit-tool-grid">{toolGroups.map(group => <article className="sit-tool-group" key={group.title}>
          <h3>{group.title}</h3>
          <ul>{group.items.map(item => <li key={item.label}><a className="sit-tool-card" href={item.href}><span className="sit-tool-icon"><ToolIcon name={item.icon} /></span><span className="sit-tool-card-copy"><strong className="sit-tool-card-title">{item.label}</strong><span className="sit-tool-card-detail">{item.detail}</span></span></a></li>)}</ul>
        </article>)}</div>
      </section>

      <section className="sit-section sit-compare-section" aria-labelledby="sit-compare-heading">
        <div className="sit-section-heading"><div><h2 id="sit-compare-heading">Compare your options</h2><p>Every plan includes the everyday image tools. One-Time credits and Premium unlock the same eligible paid processing.</p></div></div>
        <p className="sit-compare-context">All plans keep everyday image tools free. Starter, Max and Premium use the same eligible paid operations; the differences are credit amount, timing and billing. Larger batches depend on account eligibility and available balance.</p>
        <div className="sit-comparison" aria-label="Plan comparison">
          <table><caption className="sit-sr-only">Compare free tools, Starter, Max, Monthly Premium and Yearly Premium</caption><thead><tr><th scope="col">Plan</th><th scope="col">Free tools</th><th scope="col">Starter</th><th scope="col">Max</th><th scope="col">Monthly Premium</th><th scope="col">Yearly Premium</th></tr></thead><tbody>{comparisonRows.map(([label, ...values]) => <tr key={label}><th scope="row">{label}</th>{values.map((value, index) => <td key={index}>{value}</td>)}</tr>)}</tbody></table>
        </div>
        <details className="sit-compare-mobile"><summary>Compare all five options</summary><div className="sit-mobile-plan-grid">{[
          { name: "Free tools", price: "$0", credits: "No credits included", terms: "Everyday tools, exports and single-image HEIC conversion stay free. Includes a free preview and first 5 eligible ordinary batch images." },
          { name: "Starter", price: `${formatOfferPrice("starter")} once`, credits: `${CREDIT_PACKS.starter.credits} credits at purchase`, terms: "One-time; credits never expire. Same eligible HD and batch processing as Premium." },
          { name: "Max", price: `${formatOfferPrice("max")} once`, credits: `${CREDIT_PACKS.max.credits} credits at purchase`, terms: "One-time; credits never expire. Same eligible HD and batch processing as Premium." },
          { name: "Monthly Premium", price: `${formatOfferPrice("monthly")} / month`, credits: "200 credits refreshed monthly", terms: "Renews monthly. Same eligible HD and batch processing; unused monthly credits do not roll over." },
          { name: "Yearly Premium", price: `${formatOfferPrice("yearly")} / year`, credits: "200 credits refreshed each month", terms: "Billed annually; renews yearly. Same eligible HD and batch processing; monthly credits do not roll over." },
        ].map(plan => <article key={plan.name}><h3>{plan.name}</h3><strong>{plan.price}</strong><p>{plan.credits}</p><span>{plan.terms}</span></article>)}</div></details>
      </section>

      <section className="sit-section sit-credit-summary" aria-labelledby="sit-credit-heading">
        <div className="sit-credit-heading"><h2 id="sit-credit-heading">Simple credit use</h2><p>Free tools stay free. Credits are charged only for successful HD results and eligible paid batch items. The first 5 ordinary batch images are free.</p></div>
        <div className="sit-credit-table-wrap">
          <table className="sit-credit-table">
            <caption className="sit-sr-only">How credits are used for premium image processing</caption>
            <thead><tr><th scope="col">Operation</th><th scope="col">Credit use</th><th scope="col">What to know</th></tr></thead>
            <tbody>
              <tr><th scope="row">HD background removal</th><td data-label="Credit use">1 credit per successful full-size result</td><td data-label="What to know">Try a free preview first. Repeat downloads are free.</td></tr>
              <tr><th scope="row">HD background blur</th><td data-label="Credit use">1 credit per successful full-size result</td><td data-label="What to know">Try a free preview first. Repeat downloads are free.</td></tr>
              <tr><th scope="row">Ordinary batch processing</th><td data-label="Credit use">First 5 eligible images free; then 1 credit per successfully processed additional image</td><td data-label="What to know">Applies to supported resize, compression and image-conversion batches.</td></tr>
              <tr><th scope="row">HEIC batch conversion</th><td data-label="Credit use">1 credit per successfully converted image</td><td data-label="What to know">Single-image HEIC to JPG conversion stays free.</td></tr>
              <tr><th scope="row">Failed, cancelled, unchanged or unprocessed work</th><td data-label="Credit use">No charge</td><td data-label="What to know">Only successful eligible results use credits.</td></tr>
              <tr><th scope="row">Repeat downloads and ZIP creation</th><td data-label="Credit use">No extra credits</td><td data-label="What to know">Download completed results again at no additional credit cost.</td></tr>
            </tbody>
          </table>
        </div>
        <p className="sit-credit-limit-note">Eligible resize, compression and conversion batches can include up to 100 images, depending on account eligibility, available credits and browser capacity. Bulk background removal has a separate 20-image queue limit. These limits do not mean all images are free.</p>
      </section>

      <section className="sit-section sit-faq" aria-labelledby="sit-faq-heading"><p className="sit-eyebrow">Common questions</p><h2 id="sit-faq-heading">Frequently asked questions</h2>{faqs.map(([question, answer]) => <details key={question}><summary>{question}</summary><p>{answer}</p></details>)}<p className="sit-fine">Tax is calculated at checkout. Questions about a payment or refund? <a href="/contact">Contact us</a>.</p></section>
      <footer className="sit-footer"><span>SafeImageTools</span><nav aria-label="Pricing footer"><a href="/">Back to tools</a><a href="/account">Account</a><a href="/contact">Contact</a><a href="/privacy">Privacy</a><a href="/terms">Terms</a></nav></footer>
    </div>
  </div>;
}
