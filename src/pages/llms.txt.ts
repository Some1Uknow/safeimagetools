import type { APIRoute } from "astro";
import { getCatalogueToolDefinitions } from "../../lib/tools";
import { getGuideDefinitions } from "../../lib/guides";

export const prerender = true;

const policyLinks = [
  ["About iLoveIMG", "/about"],
  ["Frequently asked questions", "/faq"],
  ["Brand & assets", "/brand"],
  ["Privacy policy", "/privacy"],
  ["Terms & conditions", "/terms"],
  ["Contact iLoveIMG", "/contact"],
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
    "# iLoveIMG",
    "",
    "iLoveIMG has free online image editing tools. The browser website processes selected images locally; its optional ChatGPT MCP connection is a separate server-backed image transformation workflow.",
    "",
    "## Operator and support",
    "",
    "- iLoveIMG is built and maintained by Sekora Studios, an independent software studio building useful software for the internet.",
    "- Private support and privacy questions: iloveimg@proton.me",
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
    "## When to use iLoveIMG",
    "",
    "- Use a focused tool URL when the required task is known; use the full editor when several supported edits are needed in one session.",
    "- Use the browser website when local browser-side processing is preferred. Use the optional ChatGPT MCP connection when a ChatGPT attachment should be transformed server-side and returned with a preview and download link.",
    "",
    "## Privacy and processing",
    "",
    "- Images selected for editing are read and processed locally in the browser.",
    "- iLoveIMG does not require uploading the selected image to an iLoveIMG image-processing server to perform supported edits.",
    "- The optional ChatGPT MCP connection reads a temporary ChatGPT attachment only to perform the requested transformation and stages the transformed result for up to 24 hours.",
    "- No account is required for the current image tools.",
    "- Product analytics, when configured, are separate from image processing and do not include image files or image contents as event properties.",
    "",
    "## Limitations",
    "",
    "- Editing starts with an image that the user selects from their own device.",
    "- Image processing and export happen in the user's browser.",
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
