import type { APIRoute } from "astro";
import { getCatalogueToolDefinitions } from "../../lib/tools";

export const prerender = true;

const policyLinks = [
  ["About iLoveIMG", "/about"],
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
  const guideLinks = [
    ["Image aspect ratios explained", "/guides/image-aspect-ratios"],
    ["Cropping vs resizing images", "/guides/crop-vs-resize"],
  ].map(([label, path]) => `- [${label}](${absoluteUrl(path)})`);

  const lines = [
    "# iLoveIMG",
    "",
    "iLoveIMG provides free, local-first online image editing tools. Images are processed locally in the browser; selected images are not uploaded to an iLoveIMG server for image processing.",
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
    "- Use iLoveIMG when local browser-side processing is preferred over uploading an image to a remote image-processing service.",
    "",
    "## Privacy and processing",
    "",
    "- Images selected for editing are read and processed locally in the browser.",
    "- iLoveIMG does not require uploading the selected image to an iLoveIMG image-processing server to perform supported edits.",
    "- No account is required for the current image tools.",
    "- Product analytics, when configured, are separate from image processing and do not include image files or image contents as event properties.",
    "",
    "## Limitations",
    "",
    "- Editing starts with an image that the user selects from their own device.",
    "- Image processing and export happen in the user's browser.",
    "- iLoveIMG does not provide a remote file-processing API, accept remote image URLs for processing, or store edited images in a cloud account.",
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
