import type { APIRoute } from "astro";
import { getCatalogueToolDefinitions } from "../../lib/tools";
import { getGuideDefinitions } from "../../lib/guides";

import { CREDIT_PACKS, formatOfferPrice, PREMIUM_MONTHLY_CREDITS } from "../../lib/premium-pricing";

export const prerender = true;

const policyLinks = [
  ["About SafeImageTools", "/about"],
  ["Frequently asked questions", "/faq"],
  ["Brand & assets", "/brand"],
  ["Privacy policy", "/privacy"],
  ["Terms & conditions", "/terms"],
  ["Contact SafeImageTools", "/contact"],
  ["Developers and agent resources", "/developers"],
  ["Advertise on SafeImageTools", "/advertise"],
  ["OpenAPI discovery document", "/openapi.json"],
] as const;

export const GET: APIRoute = ({ site }) => {
  if (!site) {
    throw new Error("Astro site URL is required to generate llms.txt.");
  }

  const absoluteUrl = (path: string) => new URL(path, site).toString();
  const toolLinks = getCatalogueToolDefinitions().map(
    (tool) => `- [${tool.cardTitle}](${absoluteUrl(`/${tool.slug}`)})`,
  );
  const guideLinks = getGuideDefinitions().map(
    (guide) => `- [${guide.title}](${absoluteUrl(`/guides/${guide.slug}`)})`,
  );

  const lines = [
    "# SafeImageTools",
    "",
    "SafeImageTools is a free online image toolkit from Sekora Studios for resizing, compressing, converting, and editing photos. Most tools process images on your device. Background removal and blur upload supported photos securely for processing on the server under a 24-hour retention and deletion policy. Related background workflows, including bulk removal, use the same processing path. AI image detection can upload an image for in-memory processing without saving it, with a browser fallback. The optional ChatGPT MCP connection processes temporary attachments on a server.",
    "",
    "## Operator and support",
    "",
    "- SafeImageTools is built and maintained by Sekora Studios, an independent software studio.",
    "- Private support and privacy questions: safeimagetools@proton.me",
    "",
    "## Tools",
    "",
    `- [All image tools](${absoluteUrl("/")})`,
    ...toolLinks,
    "",
    "## Formats and limits",
    "",
    "Limits differ by tool. The linked tool page shows accepted inputs, browser requirements and current limits before processing. No remote image-processing REST API is offered by the website.",
    "",
    "| Tool family | Inputs and outputs | Processing and limits |",
    "| --- | --- | --- |",
    "| Ordinary editing and target-size compression | Still JPG, PNG or WebP to JPG, PNG or WebP; some focused tools keep the source format | Local, free without an account; WebP encoding depends on browser support; PNG compression may reduce dimensions |",
    "| Single-image HEIC conversion | HEIC/HEIF to JPG | Local, free; one image up to 20 MiB, 24 MP and 8,192 pixels per side |",
    "| Batch resize, compression and conversion | JPG, PNG, WebP; HEIC also accepted by Batch Convert | Local; up to 100 retained files, subject to account eligibility and credits; 32 MiB and 24 MP per ordinary image; first 5 eligible ordinary items free; each successful HEIC batch conversion uses a credit |",
    "| Background workflows | Still JPG, PNG or WebP; preview and HD results, with PNG for transparent JPG cutouts | Server upload; 10 MiB and 8 MP per image; bulk queue up to 20 images and 100 MiB total; previews follow account limits; each eligible successful HD result uses one credit |",
    "| AI image detection | Still JPG, PNG or WebP to an assessment, not an image export | In-memory server processing without saving the image when available; browser fallback; not proof of authorship |",
    "| Image to AVIF | Still JPG, PNG, WebP or AVIF to AVIF | Local; one image up to 25 MiB and 24 MP; requires browser AVIF encoding support |",
    "| Image to PDF | Still JPG, PNG, WebP or AVIF to PDF; JPG/PNG-specific routes restrict input | Local; 1–30 images, 25 MiB each, 100 MiB total and 48 MP total; no OCR |",
    "| PDF to image | PDF to JPG or PNG, individually or as ZIP | Local; one PDF up to 30 MiB and 30 pages; 24 MP total rendered output |",
    "| GIF tools | Still images, MP4/WebM or GIF to GIF, depending on tool | Local; GIF Maker: 2–60 frames, 25 MiB per image; Video to GIF: 100 MiB, 10 seconds and 60 frames; GIF compression: 8 MiB, 120 frames and 4 MP canvas; each has a 12 MP decoded-work limit |",
    "| Image to Base64 | JPG, PNG, WebP, AVIF or GIF to a data URL/text | Local; one image up to 10 MiB |",
    "| Favicon and Open Graph tools | Accepted still images to icon assets or an Open Graph PNG | Local; up to 25 MiB and 24 MP for an input image; see each tool for its asset bundle |",
    "",
    "These byte limits use binary units: 1 MiB is 1,048,576 bytes. Unsupported files and unavailable encoders are reported. The target-size compressor rejects an impossible target; other size-limited tools can report an unmet-target notice. Successful batch items can be downloaded even if another item fails. Credits apply only to eligible successful paid results, not failed items.",
    "",
    "## Guides",
    "",
    `- [Guides index](${absoluteUrl("/guides")})`,
    ...guideLinks,
    "",
    "## When to use SafeImageTools",
    "",
    "- Use a focused tool URL when the required task is known; use the full editor when several supported edits are needed in one session.",
    "- Use ordinary browser tools when local browser-side processing is preferred. Background workflows upload images; AI image detection may also use a server. Use the optional ChatGPT MCP connection when a ChatGPT attachment should be transformed server-side and returned with a preview and download link.",
    "",
    "## Pricing and credits (USD)",
    "",
    `- Monthly Premium is ${formatOfferPrice("monthly")} per month and Yearly Premium is ${formatOfferPrice("yearly")} per year. Both provide ${PREMIUM_MONTHLY_CREDITS} credits each month. Unused subscription credits do not roll over.`,
    `- Starter provides ${CREDIT_PACKS.starter.credits} credits for ${formatOfferPrice("starter")}. Max provides ${CREDIT_PACKS.max.credits} credits for ${formatOfferPrice("max")}. Both are one-time purchases and these credits never expire.`,
    `- [Pricing and credit rules](${absoluteUrl("/pricing")})`,
    "",
    "## Privacy and processing",
    "",
    "- Most ordinary editing tools process images locally in the browser.",
    "- Background removal, blur and related background workflows upload supported photos for server-side processing. Free resized previews are available without sign-in, subject to usage limits; an original-size HD result requires sign-in and one available credit from a pack or Premium subscription.",
    "- Background job files follow a 24-hour retention and deletion policy; moving the blur slider or composing a background from an existing cutout happens on your device.",
    "- AI image detection uses in-memory server processing without saving the image when available. Otherwise, detection runs in your browser, which downloads and caches the models. This is separate from stored background jobs.",
    "- The optional ChatGPT MCP connection reads a temporary ChatGPT attachment only to perform the requested transformation and stages the transformed result for up to 24 hours.",
    "- Ordinary editing and resized AI previews are available without Premium or an account. Single-image HEIC conversion is also free without an account. Original-size AI results and billable batch items require sign-in and available credits from a pack or Premium subscription.",
    "- Product analytics, when configured, are separate from image processing and do not include image files or image contents as event properties.",
    "",
    "## Limitations",
    "",
    "- Editing starts with an image that the user selects from their own device.",
    "- Ordinary editing is local. Background workflows upload images under a 24-hour job-file policy; server-based AI detection processes images in memory without saving them. Read the tool's processing notice before selecting a private image.",
    "- The browser website does not provide a remote file-processing API; the separate ChatGPT MCP connection accepts temporary ChatGPT attachment URLs and does not provide account-based cloud storage.",
    "",
    "## Policies",
    "",
    ...policyLinks.map(([label, path]) => `- [${label}](${absoluteUrl(path)})`),
    "",
  ];

  return new Response(lines.join("\n"), {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
    },
  });
};
