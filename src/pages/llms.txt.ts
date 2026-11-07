import type { APIRoute } from "astro";
import { getCatalogueToolDefinitions } from "../../lib/tools";
import { getGuideDefinitions } from "../../lib/guides";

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
    "SafeImageTools has free online image editing tools. Most tools process images on your device. Background removal and blur upload supported photos securely for processing on the server under a 24-hour retention and deletion policy. The optional ChatGPT MCP connection processes temporary attachments on a server.",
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
    "Supported exports: PNG, JPG, and WebP.",
    "",
    "## Guides",
    "",
    `- [Guides index](${absoluteUrl("/guides")})`,
    ...guideLinks,
    "",
    "## When to use SafeImageTools",
    "",
    "- Use a focused tool URL when the required task is known; use the full editor when several supported edits are needed in one session.",
    "- Use ordinary browser tools when local browser-side processing is preferred. Background removal and background blur are server-processed. Use the optional ChatGPT MCP connection when a ChatGPT attachment should be transformed server-side and returned with a preview and download link.",
    "",
    "## Privacy and processing",
    "",
    "- Most ordinary editing tools process images locally in the browser.",
    "- Background removal and background blur upload supported photos for server-side processing. Free resized previews are available without sign-in; an original-size HD result requires sign-in and one available credit from a pack or Premium subscription.",
    "- AI job files follow a 24-hour retention and deletion policy; moving the blur slider updates the smaller preview on your device.",
    "- The optional ChatGPT MCP connection reads a temporary ChatGPT attachment only to perform the requested transformation and stages the transformed result for up to 24 hours.",
    "- Ordinary editing and resized AI previews are available without Premium or an account. Single-image HEIC conversion is also free without an account. Original-size AI results and billable batch items require sign-in and available credits from a pack or Premium subscription.",
    "- Product analytics, when configured, are separate from image processing and do not include image files or image contents as event properties.",
    "",
    "## Limitations",
    "",
    "- Editing starts with an image that the user selects from their own device.",
    "- Ordinary editing is local; the two AI background tools upload images securely for processing under a 24-hour retention and deletion policy.",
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
