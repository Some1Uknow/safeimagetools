import { useLayoutEffect, useRef, useState } from "react";
import "../src/styles/premium.css";
import { getCatalogueToolDefinitions } from "@/lib/tools";

const catalogue = [
  ...getCatalogueToolDefinitions().map(tool => ({ slug: tool.slug, label: tool.cardTitle })),
  ...["compress", "resize", "convert"].map(task => ({ slug: `batch-${task}`, label: `Batch ${task}` })),
];
const priority = ["background-remover", "blur-background", "batch-convert", "batch-resize", "batch-compress", "editor", "heic-to-jpg", "resize-image", "compress-image", "gemini-watermark-remover", "redact-image", "remove-image-metadata", "crop-image", "convert-image"];
const tools = [...catalogue].sort((a, b) => {
  const rank = (slug: string) => { const index = priority.indexOf(slug); return index < 0 ? priority.length : index; };
  return rank(a.slug) - rank(b.slug);
});
const benefits = [
  ["download", "Original-size PNG downloads"],
  ["ai", "200 credits refresh monthly"],
  ["layers", "Eligible resize, compress and convert batches up to 100 images; bulk background queues up to 20"],
  ["convert", "Batch HEIC conversion uses credits"],
  ["priority", "Priority processing for paid jobs"],
  ["archive", "Individual files or one ZIP"],
  ["device", "Batch files stay in your browser"],
  ["lock", "Private AI images · deleted within 24 hours"],
];
const iconPaths: Record<string, string> = {
  download: "M12 3v12m-4-4 4 4 4-4M4 16v5h16v-5",
  ai: "m12 3 2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5L12 3Z",
  layers: "m3 7 9-4 9 4-9 4-9-4Zm0 5 9 4 9-4M3 17l9 4 9-4",
  convert: "M4 7h15m-4-4 4 4-4 4M20 17H5m4-4-4 4 4 4",
  priority: "m13 2-9 12h7l-1 8L21 9h-8l1-7Z",
  archive: "M4 8h16v13H4V8ZM3 3h18v5H3V3Zm7 9h4",
  device: "M3 4h18v13H3V4Zm5 17h8m-4-4v4",
  lock: "M7 10V7a5 5 0 0 1 10 0v3M5 10h14v11H5V10Zm7 4v3",
  crop: "M6 3v15h15M3 6h15v15",
  resize: "M9 3H3v6m0-6 7 7m5 11h6v-6m0 6-7-7",
  editor: "m4 16-1 5 5-1L21 7l-4-4L4 16Zm10-10 4 4",
  compress: "M9 3v6H3m6 0L3 3m12 18v-6h6m-6 0 6 6",
  image: "M3 3h18v18H3V3Zm0 13 6-6 5 5 3-3 4 4M16 7h.01",
};
function PremiumIcon({ kind }: { kind: string }) {
  return <svg className="premium-row-icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d={iconPaths[kind] ?? iconPaths.image} /></svg>;
}
function toolIcon(slug: string) {
  if (slug.startsWith("batch-")) return "layers";
  if (/background|gemini/.test(slug)) return "ai";
  if (/heic|convert|to-png|to-jpg|to-webp/.test(slug)) return "convert";
  if (/metadata|redact/.test(slug)) return "lock";
  if (/resize|square-image$/.test(slug)) return "resize";
  if (/compress/.test(slug)) return "compress";
  if (/crop/.test(slug)) return "crop";
  return slug === "editor" ? "editor" : "image";
}

export default function PremiumBenefits({ login = false }: { login?: boolean; subscribed?: boolean }) {
  const viewport = useRef<HTMLDivElement>(null);
  const measurement = useRef<HTMLUListElement>(null);
  const counter = useRef<HTMLAnchorElement>(null);
  const [visibleCount, setVisibleCount] = useState(0);
  useLayoutEffect(() => {
    const area = viewport.current;
    const list = measurement.current;
    if (!area || !list) return;
    const fit = () => {
      const top = area.getBoundingClientRect().top;
      const available = area.clientHeight;
      const items = [...list.children] as HTMLElement[];
      const limit = available - (counter.current?.offsetHeight ?? 22) - 8;
      const count = items.findIndex(item => item.getBoundingClientRect().bottom - top > limit);
      setVisibleCount(Math.min(16, count < 0 ? tools.length : count));
    };
    const observer = new ResizeObserver(fit);
    observer.observe(area);
    observer.observe(list);
    fit();
    void document.fonts.ready.then(fit);
    return () => observer.disconnect();
  }, []);
  const remaining = tools.length - visibleCount;
  return <aside className={`premium-benefits ${login ? "premium-benefits-login" : ""}`} aria-label={login ? "Image toolbox" : "Premium benefits"}>
    <div className="premium-benefits-content">
      {login && <div className="premium-login-intro">
        <h2>Sign in and keep creating.</h2>
        <p>Sign in once to keep your previews, credits, and full-size exports together.</p>
      </div>}
      <ul className="premium-bullets">{benefits.map(([kind, benefit]) => <li key={benefit}><PremiumIcon kind={kind} /><span>{benefit}</span></li>)}</ul>
      <div className="premium-catalogue">
        <div className="premium-catalogue-heading"><h3>Every tool, in one place</h3><span>Free + Premium</span></div>
        <div className="premium-tool-viewport" ref={viewport}>
          <ul className="premium-tool-list" aria-label="Featured image tools">{tools.slice(0, visibleCount).map(tool => <li key={tool.slug}><a href={`/${tool.slug}`}><PremiumIcon kind={toolIcon(tool.slug)} /><span>{tool.label}</span></a></li>)}</ul>
          {remaining > 0 && <a ref={counter} className="premium-more-tools" href="/">+{remaining} more tools</a>}
          <ul ref={measurement} className="premium-tool-list premium-tool-measure" aria-hidden="true" inert>{tools.map(tool => <li key={tool.slug}><a href={`/${tool.slug}`} tabIndex={-1}><PremiumIcon kind={toolIcon(tool.slug)} /><span>{tool.label}</span></a></li>)}</ul>
        </div>
      </div>
    </div>
  </aside>;
}
