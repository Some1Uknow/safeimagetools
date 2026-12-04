import guideArticles from "./guide-articles.json";

export interface GuideDefinition {
  slug: string;
  updated?: string;
  title: string;
  seoTitle: string;
  description: string;
  summary: string;
  tool: {
    href: string;
    label: string;
  };
}

const guideDefinitions = [
  {
    slug: "image-aspect-ratios",
    title: "Image aspect ratios explained",
    seoTitle: "Image Aspect Ratios Explained | SafeImageTools",
    description:
      "Learn how width-to-height ratios work, compare common portrait and landscape formats, and see pixel dimensions that preserve each image ratio.",
    summary: "Compare square, portrait, and landscape ratios with matching pixel dimensions.",
    tool: { href: "/crop-image", label: "Open the image crop tool" },
  },
  {
    slug: "crop-vs-resize",
    title: "Cropping vs resizing images",
    seoTitle: "Cropping vs Resizing Images | SafeImageTools",
    description:
      "Understand how cropping changes the visible frame and resizing changes pixel dimensions, then choose the right order for exact image sizes.",
    summary: "Learn which action changes the visible frame and which changes pixel dimensions.",
    tool: { href: "/resize-image", label: "Open the image resize tool" },
  },
  {
    slug: "how-to-make-passport-size-photo",
    title: "How to make a passport-size photo",
    seoTitle: "How to Make a Passport-Size Photo | SafeImageTools",
    description:
      "Learn how to prepare a passport-size photo by checking the official requirements, choosing the right crop, and resizing the image without distortion.",
    summary: "Check official requirements, crop the photo, and resize it without assuming one size works everywhere.",
    tool: { href: "/passport-size-photo", label: "Open the passport-size photo tool" },
  },
  {
    slug: "how-to-resize-photo-for-a-form",
    title: "How to resize a photo for an online form",
    seoTitle: "How to Resize a Photo for an Online Form | SafeImageTools",
    description:
      "Find the right image tool for an online form: resize exact dimensions, crop or fit a different shape, compress a KB limit, or combine those steps in the right order.",
    summary: "Match a form's wording to resize, crop, fit, or compress the image.",
    tool: { href: "/resize-image", label: "Open the image resize tool" },
  },
] as const satisfies readonly GuideDefinition[];

export function getGuideDefinitions(): readonly GuideDefinition[] {
  return [...guideDefinitions, ...guideArticles];
}

export function getGuideDefinition(slug: string): GuideDefinition | undefined {
  return getGuideDefinitions().find((guide) => guide.slug === slug);
}

const competitorGuideSlugs = new Set([
  "iloveimg-ai-image-detector",
  "iloveimg-remove-exif",
  "iloveimg-compress-image-to-100kb",
  "iloveimg-redact-image",
  "iloveimg-favicon-generator",
]);

export function getGuidesForTool(slug: string): readonly GuideDefinition[] {
  const matches = guideArticles.filter((guide) => guide.relatedTools.includes(slug));
  const selected = matches.slice(0, 3);
  const batchComparison = slug === "batch-resize" || slug === "batch-compress"
    ? matches.find((guide) => guide.slug === "safeimagetools-vs-tinypng-iloveimg-squoosh")
    : undefined;
  if (batchComparison && !selected.includes(batchComparison)) {
    return [...selected.slice(0, 2), batchComparison];
  }
  const inbound = matches.find(
    (guide) =>
      competitorGuideSlugs.has(guide.slug) &&
      guide.tool.href === `/${slug}` &&
      !selected.includes(guide),
  );
  if (!inbound) return selected;

  let replaceAt = -1;
  for (let index = selected.length - 1; index >= 0; index -= 1) {
    if (selected[index].tool.href !== `/${slug}`) {
      replaceAt = index;
      break;
    }
  }
  if (replaceAt === -1) return selected;
  return selected.map((guide, index) => (index === replaceAt ? inbound : guide));
}
