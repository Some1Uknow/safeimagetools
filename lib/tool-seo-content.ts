import type { ContentSection } from "./content";

const toolSections = {
  editor: [
    {
      heading: "What can you do in the image editor?",
      paragraphs: [
        "The full editor is for jobs that need more than one change. You can crop an image, adjust light and color, apply a filter, draw, add text or shapes, and then export the finished result from the same editing session.",
        "If you only need one specific change, a focused iLoveIMG tool can be faster because it opens with the relevant control or preset already selected.",
      ],
    },
    {
      heading: "When to use the full editor",
      bullets: [
        "Use it when an image needs several edits before download.",
        "Use a focused crop, adjustment, or filter page when you already know the single task you need.",
        "Export the final result as PNG, JPG, or WebP after the edits look right.",
      ],
    },
  ],
  "crop-image": [
    {
      heading: "Cropping an image vs resizing it",
      paragraphs: [
        "Cropping removes the parts of an image that sit outside the selected frame. Resizing changes the output dimensions without choosing a new visible area. If you need to remove unwanted edges or reframe the subject, crop the image first.",
      ],
    },
    {
      heading: "Choosing an aspect ratio",
      table: {
        headers: ["Crop mode", "Useful for"],
        rows: [
          ["Free", "Removing edges without locking the frame to a fixed ratio"],
          ["1:1", "Square profile images, avatars, and square layouts"],
          ["16:9", "Widescreen video, thumbnails, presentations, and landscape layouts"],
          ["9:16", "Vertical phone layouts, stories, reels, and short-form visuals"],
        ],
      },
    },
  ],
  "adjust-image": [
    {
      heading: "What the image adjustment controls change",
      bullets: [
        "Brightness and exposure change how light or dark the image appears.",
        "Contrast changes the separation between lighter and darker areas.",
        "Saturation and vibrance change color intensity in different ways.",
        "Temperature, tint, and hue shift the color balance.",
        "Highlights and shadows give you more targeted control over bright and dark regions.",
        "Sharpness, blur, and vignette change detail and edge emphasis.",
      ],
    },
    {
      heading: "Brightness vs exposure",
      paragraphs: [
        "Brightness is useful for a direct overall lightness change. Exposure produces a stronger multiplier-style light adjustment in this browser editor. If a simple brighten or darken tool is too limited, the full adjustment page gives you both controls plus highlights and shadows.",
      ],
    },
  ],
  "image-filters": [
    {
      heading: "Photo filters vs manual adjustments",
      paragraphs: [
        "A filter applies a prepared visual look in one step. Manual adjustments are better when you want to control brightness, contrast, color, or other settings individually. You can preview a filter before exporting, so the original file is not replaced just by trying a look.",
      ],
    },
    {
      heading: "Filter styles available in the editor",
      bullets: [
        "Grayscale removes color for a neutral monochrome result.",
        "Sepia adds a warm brown-toned look.",
        "Invert reverses the image colors for a negative-style effect.",
        "Other presets provide vivid, vintage, cinematic, and similar quick looks.",
      ],
    },
  ],
  "crop-image-1x1": [
    {
      heading: "What does a 1:1 image mean?",
      paragraphs: [
        "A 1:1 image has the same width and height, so the output is a true square. The crop frame stays square while you move or resize it, which prevents the image from being stretched into a square shape.",
      ],
    },
    {
      heading: "Common square image sizes",
      table: {
        headers: ["Dimensions", "Aspect ratio"],
        rows: [
          ["512 × 512", "1:1"],
          ["1080 × 1080", "1:1"],
          ["1200 × 1200", "1:1"],
          ["2048 × 2048", "1:1"],
        ],
      },
    },
    {
      heading: "Square cropping does not stretch the image",
      paragraphs: [
        "A square crop removes pixels outside the selected 1:1 frame. It does not squeeze a rectangular image into equal width and height, and it does not add padding around the original image.",
      ],
    },
  ],
  "crop-image-16x9": [
    {
      heading: "What is a 16:9 image?",
      paragraphs: [
        "16:9 is a widescreen aspect ratio: for every 16 units of width, the image is 9 units high. The locked crop frame keeps that proportion while you choose which part of the source image stays visible.",
      ],
    },
    {
      heading: "Common 16:9 image sizes",
      table: {
        headers: ["Dimensions", "Typical use"],
        rows: [
          ["1280 × 720", "HD video and lightweight widescreen graphics"],
          ["1920 × 1080", "Full HD video, slides, thumbnails, and displays"],
          ["2560 × 1440", "Higher-resolution widescreen images"],
          ["3840 × 2160", "4K widescreen images and displays"],
        ],
      },
    },
    {
      heading: "When to use a 16:9 crop",
      paragraphs: [
        "A 16:9 crop is useful when the destination expects a wide frame, such as a video frame, presentation visual, desktop wallpaper, or widescreen thumbnail. Cropping chooses the visible area; resizing is a separate operation that changes pixel dimensions.",
      ],
    },
  ],
  "crop-image-9x16": [
    {
      heading: "What is a 9:16 image?",
      paragraphs: [
        "9:16 is a tall vertical aspect ratio designed around portrait-oriented screens. The crop frame stays 9 units wide for every 16 units of height while you position it over the part of the image you want to keep.",
      ],
    },
    {
      heading: "Common 9:16 image sizes",
      table: {
        headers: ["Dimensions", "Aspect ratio"],
        rows: [
          ["720 × 1280", "9:16"],
          ["1080 × 1920", "9:16"],
          ["1440 × 2560", "9:16"],
        ],
      },
    },
    {
      heading: "Cropping a landscape image to 9:16",
      paragraphs: [
        "A wide source image may lose a large amount from its left and right sides when it is reframed vertically. Move the locked crop box so the most important subject stays inside the 9:16 area before applying the crop.",
      ],
    },
  ],
  "brighten-image": [
    {
      heading: "How to brighten a dark image",
      paragraphs: [
        "Increase brightness until the important parts of the photo are easier to see, then compare the preview before exporting. If very bright areas start to look washed out, reduce the brightness amount or use the full Adjust Image tool for more control over exposure, highlights, and shadows.",
      ],
    },
    {
      heading: "Brightness vs exposure",
      paragraphs: [
        "Brightness is the simpler choice when the whole image only needs to look lighter. Exposure is a stronger light adjustment and is available in the broader adjustment tool when a single brightness slider is not enough.",
      ],
    },
  ],
  "darken-image": [
    {
      heading: "How to darken an image without losing too much detail",
      paragraphs: [
        "Reduce brightness gradually and watch the darker regions in the preview. Pushing the image too far can make shadow detail difficult to see, so stop once the overall tone is dark enough for the intended result.",
      ],
    },
    {
      heading: "When the Adjust Image tool is better",
      paragraphs: [
        "The dedicated Darken Image page is useful for one overall brightness reduction. If you need to darken the image while separately controlling highlights, shadows, contrast, or color, use the full Adjust Image tool instead.",
      ],
    },
  ],
  "grayscale-image": [
    {
      heading: "What does grayscale do to an image?",
      paragraphs: [
        "Grayscale removes the visible color information and represents the image using shades from black through gray to white. Shapes, contrast, and light-dark relationships remain important because color is no longer separating objects visually.",
      ],
    },
    {
      heading: "Grayscale vs lowering saturation",
      paragraphs: [
        "Both approaches can remove color from an image, but the dedicated grayscale page gives you a direct monochrome filter with no extra adjustment controls to manage. Use the broader Adjust Image page if you want to combine desaturation with contrast, brightness, temperature, or other changes.",
      ],
    },
  ],
  "invert-image": [
    {
      heading: "What happens when you invert image colors?",
      paragraphs: [
        "Color inversion reverses the image values so light areas become dark, dark areas become light, and colors shift toward their inverse values. The result often resembles a photographic negative, especially on ordinary photos.",
      ],
    },
    {
      heading: "Inverting is different from recoloring",
      paragraphs: [
        "The invert filter affects the entire image. It is not a selective color-replacement tool, so you cannot choose one object or one color and change only that part from this focused page.",
      ],
    },
  ],
  "sepia-filter": [
    {
      heading: "What is a sepia filter?",
      paragraphs: [
        "A sepia filter gives an image a warm brown-toned appearance associated with older photographic prints. It changes the visual style of the image without trying to reconstruct missing detail or restore a damaged photograph.",
      ],
    },
    {
      heading: "Sepia vs grayscale",
      paragraphs: [
        "Grayscale removes color and produces neutral shades of gray. Sepia keeps a monochrome-style feel but adds warm brown tones, which creates a softer vintage look instead of a neutral black-and-white result.",
      ],
    },
  ],
} satisfies Record<string, ContentSection[]>;

export function getToolSeoSections(slug: string): ContentSection[] {
  return toolSections[slug] ?? [];
}
