import type { ContentSection } from "./content";
import type { ToolFaq } from "./tools";

export interface ToolSeoContent {
  sections: ContentSection[];
  faqs?: ToolFaq[];
}

const toolSeoContentBySlug: Record<string, ToolSeoContent> = {
  "resize-pixels-kb": {
    sections: [
      {
        heading: "Example: 600 × 800 JPG under 50,000 bytes",
        paragraphs: [
          "Set width to 600 pixels, height to 800 pixels, output format to JPG, and the exact byte ceiling to 50,000. The sample was exported in Chromium. File size varies with the image and browser.",
          "Check the exported file’s exact byte count. If the tool can’t meet the size limit, it reports the actual size and keeps your dimensions.",
          "For a file-size limit alone, the 50 KB compressor can reduce the pixel dimensions when needed.",
        ],
        links: [
          { href: "/examples/worked/exact-pixels-under-50kb.jpg", label: "Download the 600 × 800 JPG example (26,593 bytes)" },
          { href: "/compress-image-to-50kb", label: "Compress to 50 KB when dimensions are flexible" },
        ],
      },
    ],
  },
  "resize-cm-mm": {
    sections: [
      {
        heading: "Example: 50 × 25 mm at 100 DPI",
        paragraphs: [
          "At 100 DPI, 50 × 25 mm gives you a 197 × 98 pixel canvas. Choose Show whole photo to keep the full image, or Fill and crop to cover the canvas.",
          "The download summary shows the output dimensions, format, and exact file size in bytes. JPG and PNG embed the selected resolution. For WebP, DPI is used to calculate the pixel dimensions.",
        ],
      },
      {
        heading: "If the form also specifies a file-size limit",
        paragraphs: [
          "Use the pixel width and height from the physical-size result to check a file-size range while keeping those dimensions. If the form also checks embedded DPI, verify that metadata again after re-encoding.",
        ],
        links: [{ href: "/resize-pixels-kb", label: "Resize to exact pixels and KB" }],
      },
    ],
  },
  "gemini-watermark-remover": {
    sections: [
      { heading: "Choose your Gemini image", paragraphs: ["Select a JPG, PNG or WebP still image downloaded from Gemini. The tool processes the visible mark near the bottom-right corner."] },
      { heading: "Compare the result", paragraphs: ["After processing, the original and processed copy appear together. Check the corner and the surrounding detail, then save the PNG."] },
      { heading: "Save a PNG copy", paragraphs: ["The result uses the decoded image dimensions. You can convert the downloaded PNG to another format when needed."], links: [{ href: "/convert-image", label: "Convert an image" }, { href: "https://github.com/GargantuaX/gemini-watermark-remover", label: "Image-processing engine" }, { href: "/licenses/gemini-watermark-remover.txt", label: "Engine license" }] }
    ],
  },
  "redact-image": {
    sections: [
      {
        heading: "What should you cover?",
        paragraphs: ["Check the whole image for names, addresses, numbers, faces and identifying details. Include repeated information, reflections, notification previews and text near the edges. A box only hides the area you select."],
      },
      {
        heading: "Redaction or metadata removal?",
        paragraphs: ["Redaction changes what people can see in the picture. Metadata removal handles information stored inside the file, such as GPS tags and camera details. Use the metadata remover when you want to keep the picture unchanged."],
        links: [{ href: "/remove-image-metadata", label: "Remove embedded photo details without recompressing" }],
      },
      {
        heading: "Prefer blur or pixelation instead of black boxes?",
        paragraphs: ["If solid black draws attention, the blur tool covers a selected area with adjustable blur or pixelation. It also runs in your browser and keeps the source format, so the photo is not uploaded."],
        links: [{ href: "/blur-face", label: "Blur or pixelate a face or private detail" }],
      },
    ],
  },
  "remove-image-metadata": {
    sections: [
      {
        heading: "Remove EXIF Data, GPS and Photo Metadata",
        paragraphs: ["Remove GPS coordinates, camera and lens details, serial numbers, dates, author names, captions and comments from JPG, PNG and WebP photos. The tool removes whole EXIF, XMP and IPTC blocks rather than just a list of known tags, while keeping a minimal orientation tag when needed. Embedded previews, PNG text and appended file data are removed too."],
      },
      {
        heading: "What stays in the photo?",
        paragraphs: ["The image is not recompressed. Colour profiles and display settings are kept by default so the photo looks right. If a colour profile is found, you can choose to remove it too; that may change colours. Removing metadata does not hide faces, street signs, watermarks or information encoded in the picture itself."],
        links: [{ href: "/redact-image", label: "Cover private details visible in the picture" }, { href: "/crop-image", label: "Crop out details near the edge of a photo" }],
      },
      {
        heading: "Starting with an iPhone HEIC photo?",
        paragraphs: ["This tool accepts JPG, PNG and WebP. Convert a HEIC photo to JPG first if your phone has saved it in that format. Conversion is a separate step and can change the image encoding."],
        links: [{ href: "/heic-to-jpg", label: "Convert an HEIC photo to JPG" }],
      },
      {
        heading: "Check the downloaded copy",
        paragraphs: ["The details panel shows what was found in your chosen photo. Large or unreadable blocks are summarized and still removed. Your original file stays unchanged, so share the downloaded copy. A file manager may show a new creation date or file size even after private metadata has gone."],
        links: [{ href: "/guides/how-to-remove-metadata-from-photos", label: "Remove photo metadata before sharing" }, { href: "/guides/how-to-check-photo-metadata-after-removal", label: "Check which details remain after cleaning" }],
      },
    ],
  },
  "exif-viewer": {
    sections: [
      {
        heading: "The metadata groups this viewer reads",
        paragraphs: ["Camera, lens and exposure settings come from the EXIF block. GPS tags hold latitude, longitude and altitude. XMP carries editing history and ratings, IPTC holds captions and credits, and PNG or JPEG text chunks store comments. The viewer lists whichever of these blocks the file contains, grouped by category, and reports dimensions and display orientation separately."],
      },
      {
        heading: "View the metadata or remove it?",
        paragraphs: ["Viewing is read-only and leaves your file untouched, which is useful when you want to confirm what a photo reveals. To share a copy without those details, remove the metadata from a duplicate instead. Removing embedded text from the picture itself is a separate job."],
        links: [{ href: "/remove-image-metadata", label: "Remove EXIF and GPS details from a copy" }, { href: "/redact-image", label: "Cover details visible in the picture" }],
      },
      {
        heading: "Why a photo may show no metadata",
        paragraphs: ["Messaging apps, social networks and screenshot tools commonly strip metadata on export, and some cameras and scanners never record it. A file can also arrive with the blocks present but unreadable. The viewer explains the empty result rather than guessing at details it cannot see, and you can try the metadata remover on any photo to strip whatever remains."],
        links: [{ href: "/guides/how-to-check-photo-metadata-after-removal", label: "Check which details remain after cleaning" }],
      },
    ],
  },
  "ai-image-detector": {
    sections: [
      {
        heading: "What the neural detector does",
        paragraphs: [
          "Detectra and Frontier models check the image pixels and produce an estimated AI-generated likelihood. The result does not rely on the filename, EXIF tags or C2PA credentials.",
        ],
      },
      {
        heading: "Read the result as a signal, not proof",
        paragraphs: [
          "High and low scores describe which class the model found more consistent with the pixels. The middle band is deliberately inconclusive. A detector can miss new generators, flag edited photographs or artwork, and change its result after cropping, resizing or compression.",
        ],
        links: [
          { href: "/exif-viewer", label: "Inspect the metadata separately" },
          { href: "/remove-image-metadata", label: "Remove embedded metadata from a copy" },
        ],
      },
      {
        heading: "Model, browser runtime and privacy",
        paragraphs: [
          "Both models are pinned to specific revisions. When our server is available, your image is uploaded and processed in memory without being saved. Otherwise, the models run in your browser and are cached there for later checks. The result shows the runtime used. Image contents are never sent to analytics.",
        ],
      },
      {
        heading: "When a detector is not enough",
        paragraphs: [
          "For a consequential decision, compare the original file, verified provenance, source context and human review. Missing C2PA credentials are not evidence that an image is synthetic, and this tool does not make an authorship or authenticity determination.",
        ],
      },
    ],
  },
  editor: {
    sections: [
      {
        heading: "What can you do in the image editor?",
        paragraphs: [
          "The full editor is for jobs that need more than one change. You can crop an image, adjust light and color, apply a filter, draw, add text or shapes, and then export the finished result from the same editing session.",
          "If you only need one specific change, a focused SafeImageTools tool can be faster because it opens with the relevant control or preset already selected.",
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
    faqs: [
      {
        question: "Is the online image editor free?",
        answer: "Yes. The current SafeImageTools editor is free to use and does not require payment to edit or export an image.",
      },
      {
        question: "Do I need an account to edit an image?",
        answer: "No. You can choose an image, edit it, and download the result without creating an account.",
      },
      {
        question: "Which image formats can I export?",
        answer: "The editor can export the finished image as PNG, JPG, or WebP.",
      },
      {
        question: "Is my image uploaded for editing?",
        answer: "No. Your browser reads the selected image and makes the edits on your device.",
      },
      {
        question: "When should I use the full editor instead of a focused tool?",
        answer: "Use the full editor when you want to make several supported changes in one session. Use a focused tool when you already know the one crop, adjustment, or filter you need.",
      },
    ],
  },

  "crop-image": {
    sections: [
      {
        heading: "Cropping an image vs resizing it",
        paragraphs: [
          "Cropping removes the parts of an image that sit outside the selected frame. Resizing changes the output dimensions without choosing a new visible area. If you need to remove unwanted edges or reframe the subject, crop the image first.",
        ],
        links: [
          { href: "/guides/crop-vs-resize", label: "Read the crop vs resize guide" },
        ],
      },
      {
        heading: "Choosing an aspect ratio",
        table: {
          headers: ["Crop mode", "Useful for"],
          rows: [
            ["Free", "Removing edges without locking the frame to a fixed ratio"],
            ["1:1", "Square profile images, avatars, and square layouts"],
            ["4:5", "Portrait frames that are four units wide by five units high"],
            ["3:4", "Portrait frames that are three units wide by four units high"],
            ["4:3", "Landscape frames that are four units wide by three units high"],
            ["16:9", "Widescreen video, thumbnails, presentations, and landscape layouts"],
            ["3:2", "Landscape frames that are three units wide by two units high"],
            ["2:3", "Portrait frames that are two units wide by three units high"],
            ["9:16", "Vertical phone layouts, stories, reels, and short-form visuals"],
          ],
        },
        links: [
          { href: "/square-image-cropper", label: "Crop to 1:1" },
          { href: "/crop-image-4x5", label: "Crop to 4:5" },
          { href: "/crop-image-3x4", label: "Crop to 3:4" },
          { href: "/crop-image-4x3", label: "Crop to 4:3" },
          { href: "/crop-image-16x9", label: "Crop to 16:9" },
          { href: "/crop-image-9x16", label: "Crop to 9:16" },
          { href: "/guides/image-aspect-ratios", label: "Compare common image aspect ratios" },
        ],
      },
    ],
    faqs: [
      {
        question: "How do I crop an image online?",
        answer: "Choose an image, position the crop frame over the area you want to keep, apply the crop, and download the result.",
      },
      {
        question: "What is the difference between cropping and resizing?",
        answer: "Cropping removes content outside a selected frame. Resizing changes pixel dimensions without choosing a different visible area.",
      },
      {
        question: "Can I crop an image to a square?",
        answer: "Yes. Choose the 1:1 crop ratio or use the dedicated square crop tool to keep the frame locked to equal width and height.",
      },
      {
        question: "Which crop ratio should I choose?",
        answer: "Use free crop when no fixed ratio is needed, 1:1 for a square, 16:9 for a wide frame, and 9:16 for a tall vertical frame.",
      },
      {
        question: "Does cropping reduce the number of pixels in an image?",
        answer: "Usually yes. Cropping discards the pixels outside the selected area, so the cropped result can contain fewer total pixels than the source image.",
      },
      {
        question: "Is the image uploaded when I crop it?",
        answer: "No. The selected image, crop preview, and export are processed locally in your browser.",
      },
    ],
  },

  "square-image-cropper": {
    sections: [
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
        heading: "Crop image to square online",
        paragraphs: [
          "This square image cropper lets you crop an image to a square by moving a locked 1:1 frame. Pixels outside the selection are removed, so choose the visible area before applying the crop.",
        ],
        links: [
          { href: "/guides/image-aspect-ratios", label: "Compare common image aspect ratios" },
        ],
      },
    ],
    faqs: [
      {
        question: "What is a 1:1 aspect ratio?",
        answer: "A 1:1 aspect ratio means the width and height are equal, so the image is square.",
      },
      {
        question: "What size is a square image?",
        answer: "Any equal-width and equal-height dimensions are square. Common examples include 512 × 512, 1080 × 1080, 1200 × 1200, and 2048 × 2048 pixels.",
      },
      {
        question: "Is 1080 × 1080 a 1:1 image?",
        answer: "Yes. Because both dimensions are equal, 1080 × 1080 has a 1:1 aspect ratio.",
      },
      {
        question: "Will a 1:1 crop stretch my image?",
        answer: "No. The locked square frame selects a square area and removes content outside it instead of stretching the source image.",
      },
      {
        question: "Can I make a rectangular photo square?",
        answer: "Yes. Position the 1:1 frame over the part of the rectangular photo you want to keep, then apply the crop.",
      },
      {
        question: "Which formats can I download after a square crop?",
        answer: "You can export the cropped image as PNG, JPG, or WebP.",
      },
    ],
  },

  "crop-image-16x9": {
    sections: [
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
        links: [
          { href: "/guides/image-aspect-ratios", label: "See more matching ratio dimensions" },
          { href: "/guides/crop-vs-resize", label: "Compare cropping with resizing" },
        ],
      },
    ],
    faqs: [
      {
        question: "What size is a 16:9 image?",
        answer: "16:9 describes a ratio rather than one fixed pixel size. Common examples include 1280 × 720, 1920 × 1080, 2560 × 1440, and 3840 × 2160.",
      },
      {
        question: "Is 1920 × 1080 a 16:9 image?",
        answer: "Yes. 1920 × 1080 is a 16:9 aspect ratio and is commonly known as Full HD.",
      },
      {
        question: "Can I crop any image to 16:9?",
        answer: "Yes. A source image can be reframed with the locked 16:9 box as long as there is enough visible area for the crop you want.",
      },
      {
        question: "Does cropping to 16:9 resize the image?",
        answer: "Cropping chooses a new visible area and removes content outside the frame. Resizing pixel dimensions is a separate operation.",
      },
      {
        question: "Will part of my image be removed in a 16:9 crop?",
        answer: "If the source image is not already 16:9, some content outside the locked frame will usually be removed when you apply the crop.",
      },
      {
        question: "Is my image uploaded to make the 16:9 crop?",
        answer: "No. The selected image and crop are processed locally in your browser.",
      },
    ],
  },

  "crop-image-9x16": {
    sections: [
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
        links: [
          { href: "/guides/image-aspect-ratios", label: "Compare common image aspect ratios" },
        ],
      },
    ],
    faqs: [
      {
        question: "What size is a 9:16 image?",
        answer: "9:16 is an aspect ratio, not one fixed size. Common examples include 720 × 1280, 1080 × 1920, and 1440 × 2560 pixels.",
      },
      {
        question: "Is 1080 × 1920 a 9:16 image?",
        answer: "Yes. 1080 pixels wide by 1920 pixels high has a 9:16 vertical aspect ratio.",
      },
      {
        question: "Can I crop a landscape photo to 9:16?",
        answer: "Yes, but a wide source usually loses content from the left and right sides. Position the crop around the most important subject before applying it.",
      },
      {
        question: "Is 9:16 a portrait aspect ratio?",
        answer: "Yes. 9:16 is taller than it is wide, so it is used for vertical or portrait-oriented layouts.",
      },
      {
        question: "Why does a 9:16 crop remove so much of a wide photo?",
        answer: "The tall frame has a very different shape from a landscape source, so content outside the narrow vertical area must be excluded.",
      },
      {
        question: "Which formats can I download after a 9:16 crop?",
        answer: "You can export the vertical crop as PNG, JPG, or WebP.",
      },
    ],
  },

  "crop-image-4x5": {
    sections: [
      {
        heading: "What does a 4:5 image mean?",
        paragraphs: [
          "A 4:5 image is four units wide for every five units of height, so it is a portrait frame. The locked crop keeps that proportion while you choose which part of a larger or differently shaped source remains visible.",
        ],
      },
      {
        heading: "Common 4:5 pixel dimensions",
        table: {
          headers: ["Dimensions", "Aspect ratio"],
          rows: [
            ["800 × 1000", "4:5"],
            ["1080 × 1350", "4:5"],
            ["1200 × 1500", "4:5"],
          ],
        },
      },
      {
        heading: "Cropping to 4:5 without stretching",
        paragraphs: [
          "When the source does not have a 4:5 shape, the crop removes content outside the frame instead of squeezing or stretching the image. The crop keeps the selected source pixels; if a destination also needs exact pixel dimensions, crop first and resize afterward.",
        ],
        links: [
          { href: "/guides/image-aspect-ratios", label: "Compare common image aspect ratios" },
          { href: "/guides/crop-vs-resize", label: "Learn when to crop or resize" },
        ],
      },
    ],
    faqs: [
      {
        question: "What does a 4:5 aspect ratio mean?",
        answer: "It means the image is four units wide for every five units high, making it taller than it is wide.",
      },
      {
        question: "Which pixel dimensions preserve a 4:5 ratio?",
        answer: "Examples include 800 × 1000, 1080 × 1350, and 1200 × 1500 pixels. Other dimensions share the ratio when width and height scale by the same factor.",
      },
      {
        question: "Will a 4:5 crop stretch or distort my image?",
        answer: "No. The crop selects a portrait area and removes pixels outside the frame; it does not stretch the source to force a new shape.",
      },
      {
        question: "What happens when I crop a wide image to 4:5?",
        answer: "A wide source may lose content from its left and right sides. Move the frame to keep the subject inside the portrait area before applying the crop.",
      },
      {
        question: "Does a 4:5 crop create an exact pixel size?",
        answer: "No. The crop selects an area from the source and its pixel dimensions depend on that selection. Resize after cropping if you need a specific width and height.",
      },
      {
        question: "Is my image uploaded when I crop it to 4:5?",
        answer: "No. The image is read, cropped, and exported in your browser without an image-processing upload.",
      },
    ],
  },

  "crop-image-3x4": {
    sections: [
      {
        heading: "How a 3:4 portrait crop is measured",
        paragraphs: [
          "A 3:4 frame is three units wide by four units high. It is portrait-oriented and slightly narrower in proportion than a 4:5 frame, while still being taller than it is wide.",
        ],
      },
      {
        heading: "Pixel dimensions that match 3:4",
        table: {
          headers: ["Dimensions", "Aspect ratio"],
          rows: [
            ["600 × 800", "3:4"],
            ["900 × 1200", "3:4"],
            ["1200 × 1600", "3:4"],
          ],
        },
      },
      {
        heading: "Keep the subject inside the portrait frame",
        paragraphs: [
          "The locked frame changes the visible composition when the source has different proportions. A landscape source may lose its outer sides; a taller source may lose some content above or below. Cropping does not add padding, and resizing is a separate step if you need exact output pixels.",
        ],
        links: [
          { href: "/crop-image-4x5", label: "Compare with the 4:5 portrait crop" },
          { href: "/guides/image-aspect-ratios", label: "See other ratios and matching sizes" },
          { href: "/guides/crop-vs-resize", label: "Compare cropping and resizing" },
        ],
      },
    ],
    faqs: [
      {
        question: "Is 3:4 a portrait aspect ratio?",
        answer: "Yes. Three units of width by four units of height makes the image taller than it is wide.",
      },
      {
        question: "What pixel sizes are 3:4?",
        answer: "600 × 800, 900 × 1200, and 1200 × 1600 are examples. Many other dimensions preserve 3:4 when both sides scale equally.",
      },
      {
        question: "How is 3:4 different from 4:5?",
        answer: "Both are portrait shapes, but 3:4 is proportionally narrower. For example, 600 × 800 is 3:4 and 800 × 1000 is 4:5.",
      },
      {
        question: "Does a 3:4 crop stretch the source image?",
        answer: "No. It keeps a 3:4 area and removes what falls outside that frame rather than stretching the image.",
      },
      {
        question: "Will cropping to 3:4 set the final pixel width and height?",
        answer: "The crop uses pixels from the selected source area, so it does not promise fixed output dimensions. Use the resize tool afterward for exact pixel dimensions.",
      },
      {
        question: "Is this 3:4 crop processed on a server?",
        answer: "No. Your image is decoded, cropped, and exported locally in your browser.",
      },
    ],
  },

  "crop-image-4x3": {
    sections: [
      {
        heading: "What a 4:3 image looks like",
        paragraphs: [
          "A 4:3 image has four units of width for every three units of height, so it is a landscape frame. The crop tool starts with this wider shape and lets you move it to select a different part of the source.",
        ],
      },
      {
        heading: "Common 4:3 pixel sizes",
        table: {
          headers: ["Dimensions", "Aspect ratio"],
          rows: [
            ["800 × 600", "4:3"],
            ["1200 × 900", "4:3"],
            ["1600 × 1200", "4:3"],
            ["2048 × 1536", "4:3"],
          ],
        },
      },
      {
        heading: "Reframing a portrait source to 4:3",
        paragraphs: [
          "A portrait source has a taller shape than the locked landscape frame, so a 4:3 crop may remove content near the top and bottom. Position the frame around the important area. It does not stretch the source or add empty borders; resize separately if an exact output size is needed.",
        ],
        links: [
          { href: "/crop-image-3x4", label: "Choose a portrait 3:4 crop instead" },
          { href: "/guides/image-aspect-ratios", label: "Compare image aspect ratios" },
          { href: "/guides/crop-vs-resize", label: "Learn when to crop or resize" },
        ],
      },
    ],
    faqs: [
      {
        question: "Is 4:3 a landscape image ratio?",
        answer: "Yes. Four units of width by three units of height makes a 4:3 frame wider than it is tall.",
      },
      {
        question: "Which dimensions match 4:3?",
        answer: "800 × 600, 1200 × 900, 1600 × 1200, and 2048 × 1536 pixels are examples of 4:3 dimensions.",
      },
      {
        question: "What happens if I crop a portrait image to 4:3?",
        answer: "The landscape frame may remove parts near the top and bottom. Move it to keep the important content before applying the crop.",
      },
      {
        question: "Does cropping to 4:3 resize my image?",
        answer: "Cropping changes the visible area and output pixel dimensions follow the selected source area. Use the resize tool separately when you need exact dimensions.",
      },
      {
        question: "Will a 4:3 crop stretch or add borders?",
        answer: "No. It selects a 4:3 area from the source and removes pixels outside it; it does not stretch the image or add padding.",
      },
      {
        question: "Is my image uploaded to make a 4:3 crop?",
        answer: "No. The crop runs locally in your browser and does not require sending the image to an image-processing server.",
      },
    ],
  },

  "adjust-image": {
    sections: [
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
          "Brightness changes the overall lightness. Exposure multiplies the light values for a stronger adjustment. Adjust Image has both controls, plus highlights and shadows, when brightening or darkening alone is not enough.",
        ],
      },
    ],
    faqs: [
      {
        question: "Which image settings can I adjust?",
        answer: "The adjustment tool includes brightness, contrast, exposure, highlights, shadows, saturation, temperature, tint, vibrance, hue, sharpness, blur, vignette, and supported color-effect controls.",
      },
      {
        question: "What is the difference between brightness and exposure?",
        answer: "Brightness changes the overall lightness. Exposure multiplies the light values for a stronger adjustment in this editor.",
      },
      {
        question: "What is the difference between saturation and vibrance?",
        answer: "Both affect color intensity, but they are separate controls in the editor so you can compare their effect on the preview and choose the result you prefer.",
      },
      {
        question: "Can I reset image adjustments before downloading?",
        answer: "Yes. Use Reset to return the editable settings to their starting values before exporting.",
      },
      {
        question: "Are image adjustments processed locally?",
        answer: "Yes. Adjustments run in your browser. Your image is not uploaded to SafeImageTools.",
      },
      {
        question: "Which formats can I export after adjusting an image?",
        answer: "You can download the adjusted image as PNG, JPG, or WebP.",
      },
    ],
  },

  "brighten-image": {
    sections: [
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
        links: [
          { href: "/image-enhancer", label: "Enhance brightness, contrast, and sharpness together" },
          { href: "/adjust-image", label: "Open all image adjustments" },
        ],
      },
    ],
    faqs: [
      {
        question: "How can I brighten a dark image?",
        answer: "Choose the image and increase the Brightness control until the important details are easier to see, then export the result.",
      },
      {
        question: "What is the difference between brightness and exposure?",
        answer: "Brightness is a direct overall lightness adjustment. Exposure is a stronger light adjustment available in the broader Adjust Image tool.",
      },
      {
        question: "Why can a brightened image look washed out?",
        answer: "Increasing brightness too far can make already-bright areas lose visible separation. Reduce the amount or use highlights and exposure controls in Adjust Image for more control.",
      },
      {
        question: "Can I reset the brightness change?",
        answer: "Yes. Move Brightness back to zero or use Reset before downloading the image.",
      },
      {
        question: "Which formats can I download after brightening?",
        answer: "You can export the brighter image as PNG, JPG, or WebP.",
      },
      {
        question: "Is the image uploaded when I brighten it?",
        answer: "No. The selected image and brightness preview are processed locally in your browser.",
      },
    ],
  },

  "image-enhancer": {
    sections: [
      {
        heading: "What this image enhancer changes",
        paragraphs: [
          "Brightness changes overall lightness. Contrast adjusts separation between lighter and darker areas. Sharpness increases local edge contrast. Preview each control and keep the effect restrained if halos or noise become more visible.",
          "These controls can improve how an image looks, but they do not reconstruct missing detail, reduce blur, denoise a photo, add pixels, or upscale its resolution.",
        ],
        links: [
          { href: "/brighten-image", label: "Brighten an image with one control" },
          { href: "/adjust-image", label: "Use the full set of image adjustments" },
        ],
      },
      {
        heading: "Enhance and export a new copy",
        paragraphs: ["The image preview and adjustments run locally in your browser. Export a new PNG, JPG, or WebP copy when the result looks right; the original file remains unchanged."],
      },
    ],
    faqs: [
      { question: "Can an image enhancer make a blurry photo clear?", answer: "It can increase edge contrast with the Sharpness control, but it cannot recover detail that was not captured or remove motion blur." },
      { question: "Does this use AI to upscale images?", answer: "No. This page provides manual brightness, contrast, and sharpness controls. It does not increase image resolution." },
      { question: "Is this image enhancer free?", answer: "Yes. The controls and export run in your browser without an account or upload." },
      { question: "Which formats can I export?", answer: "Download the edited copy as PNG, JPG, or WebP." },
    ],
  },

  "darken-image": {
    sections: [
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
    faqs: [
      {
        question: "How do I make an image darker online?",
        answer: "Choose an image and reduce the Brightness control until the preview has the darker tone you want, then download the result.",
      },
      {
        question: "Why can darkening hide shadow detail?",
        answer: "Reducing overall brightness pushes already-dark areas lower as well, so fine detail in shadows can become harder to see if the adjustment is too strong.",
      },
      {
        question: "Is lowering brightness the same as increasing contrast?",
        answer: "No. Brightness changes the overall lightness, while contrast changes the separation between lighter and darker areas.",
      },
      {
        question: "Can I undo the starting darkening?",
        answer: "Yes. Move Brightness back to zero or use Reset before downloading.",
      },
      {
        question: "Which formats can I download after darkening?",
        answer: "You can export the darker image as PNG, JPG, or WebP.",
      },
      {
        question: "Is the image uploaded when I darken it?",
        answer: "No. The selected image and brightness adjustment are processed locally in your browser.",
      },
    ],
  },

  "image-filters": {
    sections: [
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
    faqs: [
      {
        question: "What is the difference between a photo filter and an adjustment?",
        answer: "A filter applies a prepared look in one step. Manual adjustments let you change individual controls such as brightness, contrast, and color.",
      },
      {
        question: "Can I preview a filter before downloading?",
        answer: "Yes. Choose a filter and review the browser preview before you export the finished image.",
      },
      {
        question: "Does trying a filter replace my original file?",
        answer: "No. Previewing a filter changes the editing session, not the original file on your device. A new file is created when you export.",
      },
      {
        question: "Which filter styles are available?",
        answer: "The editor includes grayscale, sepia, invert, vivid, vintage, cinematic, and other available preset looks.",
      },
      {
        question: "Which formats can I export after adding a filter?",
        answer: "You can download the filtered result as PNG, JPG, or WebP.",
      },
      {
        question: "Are filter previews processed locally?",
        answer: "Yes. Filter previews and exports are created from the selected image in your browser.",
      },
    ],
  },

  "grayscale-image": {
    sections: [
      {
        heading: "What does grayscale do to an image?",
        paragraphs: [
          "Grayscale removes the visible color information and uses shades from black through gray to white. Shapes, contrast, and light-dark relationships remain important because color is no longer separating objects visually.",
        ],
      },
      {
        heading: "Grayscale vs lowering saturation",
        paragraphs: [
          "Both approaches can remove color from an image, but the dedicated grayscale page gives you a direct monochrome filter with no extra adjustment controls to manage. Use the broader Adjust Image page if you want to combine desaturation with contrast, brightness, temperature, or other changes.",
        ],
      },
    ],
    faqs: [
      {
        question: "What does grayscale mean in an image?",
        answer: "A grayscale image uses shades from black through gray to white instead of visible color.",
      },
      {
        question: "Does grayscale keep the light and dark detail?",
        answer: "Yes. The grayscale filter removes visible color while keeping the image's existing light-dark structure; it does not automatically repair contrast or detail.",
      },
      {
        question: "Is grayscale the same as lowering saturation?",
        answer: "Both can produce a color-free appearance. The dedicated grayscale page applies the grayscale filter directly, while Adjust Image lets you combine color reduction with other controls.",
      },
      {
        question: "Can I adjust contrast after making an image grayscale?",
        answer: "For combined grayscale and contrast work, use the broader Adjust Image tool, which provides individual adjustment controls.",
      },
      {
        question: "Which formats can I download in grayscale?",
        answer: "You can export the grayscale result as PNG, JPG, or WebP.",
      },
      {
        question: "Is my image uploaded for the grayscale filter?",
        answer: "No. The grayscale preview and export are processed locally in your browser.",
      },
    ],
  },

  "invert-image": {
    sections: [
      {
        heading: "What happens when you invert image colors?",
        paragraphs: [
          "Color inversion reverses the image values so light areas become dark, dark areas become light, and colors shift toward their inverse values. The result often resembles a photographic negative, especially on ordinary photos.",
        ],
      },
      {
        heading: "Inverting is different from recoloring",
        paragraphs: [
          "Invert changes the entire image. You cannot select one object or color to change on its own.",
        ],
        links: [{ href: "/image-filters", label: "Browse other image filters" }],
      },
    ],
    faqs: [
      {
        question: "What does it mean to invert image colors?",
        answer: "Inverting reverses the image values so light becomes dark, dark becomes light, and colors shift toward their inverse values.",
      },
      {
        question: "Is an inverted image the same as a negative?",
        answer: "The visual effect often resembles a photographic negative because the light-dark and color values are reversed.",
      },
      {
        question: "Is inverting the same as recoloring an object?",
        answer: "No. Invert affects the whole image. It does not selectively replace one chosen color or recolor one object.",
      },
      {
        question: "Does the invert preview change my original file?",
        answer: "No. The original file on your device is not replaced by the preview. A new file is created when you export.",
      },
      {
        question: "Which formats can I download after inverting?",
        answer: "You can export the inverted result as PNG, JPG, or WebP.",
      },
      {
        question: "Is image inversion processed locally?",
        answer: "Yes. The selected image and invert effect are processed in your browser.",
      },
    ],
  },

  "sepia-filter": {
    sections: [
      {
        heading: "What is a sepia filter?",
        paragraphs: [
          "Sepia gives an image the warm brown tones of older photographic prints. It changes the look, but does not restore missing detail or repair damage.",
        ],
      },
      {
        heading: "Sepia vs grayscale",
        paragraphs: [
          "Grayscale removes color and produces neutral shades of gray. Sepia keeps a monochrome-style feel but adds warm brown tones, which creates a softer vintage look instead of a neutral black-and-white result.",
        ],
      },
    ],
    faqs: [
      {
        question: "What does a sepia filter do?",
        answer: "A sepia filter gives the image a warm brown-toned appearance associated with older photographic prints.",
      },
      {
        question: "What is the difference between sepia and grayscale?",
        answer: "Grayscale uses neutral shades from black through white, while sepia adds warm brown tones for a vintage-style look.",
      },
      {
        question: "Does a sepia filter restore an old photo?",
        answer: "No. Sepia changes the visual style but does not repair scratches, reconstruct missing detail, or restore damaged areas.",
      },
      {
        question: "Can I try other filters instead of sepia?",
        answer: "Yes. Open Image Filters to compare the other available preset looks, including grayscale and invert.",
      },
      {
        question: "Which formats can I download after adding sepia?",
        answer: "You can export the sepia result as PNG, JPG, or WebP.",
      },
      {
        question: "Is the sepia filter processed locally?",
        answer: "Yes. The sepia preview and export are processed in your browser.",
      },
    ],
  },

  "compress-image": {
    sections: [
      {
        heading: "Reduce an image for an upload limit",
        paragraphs: [
          "Read the destination's accepted file type, pixel dimensions, and maximum file size before compressing. If it requires an exact width and height, resize first, then compress the exported image. Check both the downloaded dimensions and file size: a difficult compression target can reduce dimensions again.",
        ],
        links: [
          { href: "/guides/how-to-resize-photo-for-a-form", label: "Fix a rejected photo upload" },
          { href: "/resize-image", label: "Set the required pixel dimensions first" },
        ],
      },
      {
        heading: "How target-size image compression works",
        paragraphs: [
          "The compressor encodes the image at a high quality first, then searches between higher and lower quality settings until it finds the highest practical JPEG or WebP quality whose file is at or below your target. Choose a 20 KB, 50 KB, 100 KB, 200 KB, 500 KB, or 1 MB preset, or enter a custom limit of at least 5 KB. Targets use 1,024 bytes per KB: the 1 MB preset is 1,048,576 bytes. For a decimal 1,000,000-byte cap, use a custom 976 KB target (999,424 bytes). Check the downloaded bytes and dimensions; an impossible target reports an error.",
        ],
        links: [
          { href: "/compress-image-to-50kb", label: "Use the fixed 50 KB compression target" },
          { href: "/compress-image-to-100kb", label: "Use the fixed 100 KB compression target" },
        ],
      },
      {
        heading: "Why a very small KB limit can reduce image dimensions",
        paragraphs: [
          "Quality reduction cannot remove enough data from every image. A detailed 12MP phone photo may need fewer pixels to fit a 20 KB limit, so dimensions are preserved first and reduced only when the lowest practical quality at the original size is still too large. The aspect ratio stays the same, and the result tells you when dimensions changed.",
        ],
      },
      {
        heading: "JPEG and WebP compression",
        paragraphs: [
          "JPEG is widely supported and works well for photographs, but it does not preserve transparency; transparent areas receive a white background. WebP can produce a smaller modern image and can preserve transparency when your browser supports WebP encoding. PNG output preserves transparency and may need smaller dimensions to meet a file-size target.",
        ],
        links: [
          { href: "/compress-image-to-50kb", label: "Use the fixed 50 KB compression target" },
        ],
      },
      {
        heading: "Where your image is processed, verified",
        paragraphs: [
          "This compressor runs entirely in your browser. We verified that by network capture: while compressing a real photograph with a 100 KB target, no request carried image data — the only outbound traffic is standard page analytics (Cloudflare RUM, Mixpanel, Microsoft Clarity), which measures page usage and never sees your image. You can reproduce the check yourself: load this page, disconnect from the internet, and compress an image. It still works, because the work happens on your device.",
          "Which tools differ: the AI features — background removal, AI blur and upscale, and the AI image detector's server mode — do send your image for processing when you use them. Each tool page says so before you upload, nothing is stored, and the detector's browser mode keeps images local. Ordinary compress, convert, resize, crop, metadata and redaction tools never upload your image.",
        ],
        links: [
          { href: "/privacy", label: "Read the full privacy policy" },
        ],
      },
    ],
    faqs: [
      {
        question: "How do I compress an image to 100 KB?",
        answer:
          "Choose an image, select the 100 KB target, and start compression in the source format. The tool searches for the highest practical quality that stays at or below 100 KB.",
      },
      {
        question: "Can I choose the exact file-size limit?",
        answer:
          "Yes. Use the 20 KB, 50 KB, 100 KB, 200 KB, 500 KB, or 1 MB preset, or enter a custom target of at least 5 KB.",
      },
      {
        question: "Does compressing an image reduce quality?",
        answer:
          "JPEG and WebP compression can reduce visual quality. The compressor searches for the highest practical quality that stays within your chosen file-size limit.",
      },
      {
        question: "Does compression change image dimensions?",
        answer:
          "Dimensions stay the same whenever quality reduction alone can reach the target. If the limit is very small, the compressor may reduce dimensions while preserving the aspect ratio.",
      },
      {
        question: "Which output formats can I use?",
        answer:
          "The compressor supports JPG, PNG and WebP images and keeps the source format in the download. PNG may need smaller dimensions to meet the target.",
      },
      {
        question: "Is my image uploaded to a server?",
        answer:
          "No. Image pixels stay in your browser while the image is compressed, and the selected image is not uploaded to a SafeImageTools server.",
      },
    ],
  },

  "compress-image-to-50kb": {
    sections: [
      {
        heading: "Measured example: the same photo at a 50 KB target",
        paragraphs: [
          "In our measured run, the same 1,200 × 800 JPEG photograph (293,780 bytes) compressed with a 50 KB target came out at 49,524 bytes with its dimensions unchanged. That result clears both readings of \"50 KB\": this page's stricter 50,000-byte ceiling, which most web forms enforce, and the general compressor's 50 KB preset, which accepts up to 51,200 bytes (50 × 1,024). Check the downloaded byte count before submitting — a result just under the limit is normal, because a target-size compressor guarantees a ceiling rather than an exact byte count.",
        ],
        table: {
          headers: ["Input", "Settings", "Output", "Result"],
          rows: [
            ["1,200 × 800 JPEG, 293,780 bytes", "50 KB target", "49,524 bytes", "Under both the 50,000-byte and 51,200-byte ceilings"],
          ],
        },
        links: [
          { href: "/guides/iloveimg-compress-image-to-100kb", label: "The full measured comparison, including a 20 KB target and a large PNG" },
        ],
      },
      {
        heading: "Where your image is processed, verified",
        paragraphs: [
          "This compressor runs entirely in your browser. We verified that by network capture: while compressing a real photograph on this page, no request carried image data — the only outbound traffic is standard page analytics (Cloudflare RUM, Mixpanel, Microsoft Clarity), which measures page usage and never sees your image. You can reproduce the check yourself: load this page, disconnect from the internet, and compress an image. It still works, because the work happens on your device.",
          "Which tools differ: the AI features — background removal, AI blur and upscale, and the AI image detector's server mode — do send your image for processing when you use them. Each tool page says so before you upload, nothing is stored, and the detector's browser mode keeps images local. Ordinary compress, convert, resize, crop, metadata and redaction tools never upload your image.",
        ],
        links: [
          { href: "/privacy", label: "Read the full privacy policy" },
        ],
      },
      {
        heading: "Check a 50 KB upload before submitting it",
        paragraphs: [
          "The limit on this page is 50,000 bytes. Check the downloaded file's size and the destination's requirements before submitting it.",
          "A form may also require exact pixel dimensions or JPG output. Resize to those dimensions first, choose an accepted output format, then inspect the compressed download. If compression changed the dimensions, the file may fit the size limit but still fail the form's dimension check.",
          "If the dimensions must stay fixed, use the pixels-and-KB tool and check the final byte count against the form's limit. Its KB settings use 1,024 bytes per KB.",
        ],
        links: [
          { href: "/resize-pixels-kb?preset=jpg-50kb", label: "Keep exact dimensions and target a 50,000-byte JPG" },
          { href: "/resize-pixels-kb", label: "Set other dimensions and file-size limits" },
          { href: "/guides/how-to-resize-photo-for-a-form", label: "Resolve dimensions, format, and size requirements together" },
        ],
      },
      {
        heading: "A target-size compressor differs from a quality slider",
        paragraphs: [
          "A quality slider lets you choose an encoding setting, but that setting does not promise a particular file size. This tool starts with a 50 KB limit and searches JPEG or WebP quality settings for a file that fits. The result screen reports the achieved size.",
        ],
      },
      {
        heading: "What the 50 KB target means for your image",
        paragraphs: [
          "A successful compression result is at or below 50,000 bytes. That is a stricter ceiling than the general compressor's 50 KB preset, which uses 50 × 1,024 = 51,200 bytes. Check the downloaded byte count before you submit the file. If quality reduction at the original dimensions is not enough, the compressor can reduce pixel dimensions while keeping their proportions. Very small limits can make the image look softer or smaller, and some files may not be able to reach the limit.",
          "If a supported JPEG or WebP file is already under the target and you keep its existing format, it can be returned without recompression. Choosing another output format still requires encoding a new file.",
        ],
      },
      {
        heading: "JPEG and WebP output behavior",
        paragraphs: [
          "The compressor keeps the original JPG, PNG or WebP format. PNG may need smaller dimensions to reach 50 KB. JPEG uses lossy compression and fills transparent pixels with white. WebP output depends on the browser's encoder support and may preserve transparency. Open the general compressor if you need a different target size.",
        ],
        links: [
          { href: "/compress-image", label: "Choose another target in the general image compressor" },
          { href: "/compress-image-to-100kb", label: "Use the fixed 100 KB compression target" },
        ],
      },
    ],
    faqs: [
      {
        question: "Will a successful result be 50 KB or less?",
        answer: "Yes. The compressor only returns a successful result when its output is at or below 50,000 bytes. If it cannot reach the limit, it reports that the target could not be met.",
      },
      {
        question: "Why can a target-size compressor reduce image quality?",
        answer: "JPEG and WebP use lossy compression. When a small file limit is required, visual quality may need to decrease to remove image data.",
      },
      {
        question: "Can the 50 KB target change image dimensions?",
        answer: "The compressor keeps dimensions when quality reduction is enough. If the encoded file is still too large, it may reduce width and height while preserving their proportions.",
      },
      {
        question: "Can I create a 50 KB PNG?",
        answer: "Yes. Use a PNG source; the download keeps PNG output. To meet 50 KB, the image may need smaller pixel dimensions.",
      },
      {
        question: "What if my image is already below 50 KB?",
        answer: "If it is a supported JPEG or WebP file and you keep the same output format, the source can be returned without recompression. Use Convert Image separately if you need a different format.",
      },
      {
        question: "Is my image uploaded to compress it to 50 KB?",
        answer: "No. The image is decoded, compressed, and previewed locally in your browser; it is not uploaded for image processing.",
      },
    ],
  },

  "compress-image-to-100kb": {
    sections: [
      {
        heading: "Measured example: 293,780 bytes in, 99,928 bytes out",
        paragraphs: [
          "We measured this page against its own contract. A 1,200 × 800 JPEG photograph (293,780 bytes) compressed with the 100 KB target downloaded at 99,928 bytes — about 66% smaller, under the limit, with its dimensions unchanged. The same photo through the general compressor's 100 KB preset came out at 100,002 bytes, because that preset accepts up to 102,400 bytes (100 × 1,024), while this page enforces the stricter 100,000-byte ceiling that most web forms mean by \"100 KB\".",
          "The Squoosh row is a scoped experiment, not a universal comparison: one photo, one run, its default quality setting, probed on its public app. It shows only that Squoosh's default had no reason to land under this particular 100,000-byte ceiling — its quality slider can certainly produce smaller files, and other images will behave differently. We report it because \"compress to at most 100 KB\" and \"compress with a quality slider\" are different jobs, not because one tool beats another.",
        ],
        table: {
          headers: ["Input", "Settings", "Output", "Result"],
          rows: [
            ["1,200 × 800 JPEG, 293,780 bytes", "This page, 100 KB target", "99,928 bytes", "Under the 100,000-byte limit"],
            ["Same photo", "General compressor, 100 KB preset", "100,002 bytes", "Under the 102,400-byte limit"],
            ["Same photo", "Squoosh, default quality (our probe)", "120,262 bytes", "Over 100 KB on this photo — a quality slider, not a size ceiling"],
          ],
        },
        links: [
          { href: "/guides/iloveimg-compress-image-to-100kb", label: "Why \"100 KB\" has two meanings and which tools target which" },
        ],
      },
      {
        heading: "Leave a margin when a form hard-rejects",
        paragraphs: [
          "If the destination rejects anything at or over the limit, aim for roughly 90–95 KB instead of the maximum. The measured result above landed close to the ceiling, and a re-encode on another site or app can nudge a file over it. Compress, then check the downloaded file's size and dimensions before submitting.",
        ],
      },
      {
        heading: "Where your image is processed, verified",
        paragraphs: [
          "This compressor runs entirely in your browser. We verified that by network capture: while compressing a real photograph on this page, no request carried image data — the only outbound traffic is standard page analytics (Cloudflare RUM, Mixpanel, Microsoft Clarity), which measures page usage and never sees your image. You can reproduce the check yourself: load this page, disconnect from the internet, and compress an image. It still works, because the work happens on your device.",
          "Which tools differ: the AI features — background removal, AI blur and upscale, and the AI image detector's server mode — do send your image for processing when you use them. Each tool page says so before you upload, nothing is stored, and the detector's browser mode keeps images local. Ordinary compress, convert, resize, crop, metadata and redaction tools never upload your image.",
        ],
        links: [
          { href: "/privacy", label: "Read the full privacy policy" },
        ],
      },
      {
        heading: "Check a 100 KB upload before submitting it",
        paragraphs: [
          "The limit on this page is 100,000 bytes. Check the downloaded file's size and the destination's requirements before submitting it.",
          "A form may also require exact pixel dimensions or JPG output. Resize to those dimensions first, choose an accepted output format, then inspect the compressed download. If compression changed the dimensions, the file may fit the size limit but still fail the form's dimension check.",
        ],
        links: [
          { href: "/resize-image", label: "Resize to the form's required dimensions" },
          { href: "/guides/how-to-resize-photo-for-a-form", label: "Resolve dimensions, format, and size requirements together" },
        ],
      },
      {
        heading: "What the 100 KB target means for your image",
        paragraphs: [
          "A successful compression result is at or below 100,000 bytes. That is a stricter ceiling than the general compressor's 100 KB preset, which uses 100 × 1,024 = 102,400 bytes. Check the downloaded byte count before you submit the file. If quality reduction at the original dimensions is not enough, the compressor can reduce pixel dimensions while keeping their proportions. Very small limits can make the image look softer or smaller, and some files may not be able to reach the limit.",
          "If a supported JPEG or WebP file is already under the target and you keep its existing format, it can be returned without recompression. Choosing another output format still requires encoding a new file.",
        ],
      },
      {
        heading: "JPEG and WebP output behavior",
        paragraphs: [
          "The compressor keeps the original JPG, PNG or WebP format. PNG may need smaller dimensions to reach 100 KB. JPEG uses lossy compression and fills transparent pixels with white. WebP output depends on the browser's encoder support and may preserve transparency. Open the general compressor if you need a different target size.",
        ],
        links: [
          { href: "/compress-image", label: "Choose another target in the general image compressor" },
          { href: "/compress-image-to-50kb", label: "Use the fixed 50 KB compression target" },
        ],
      },
    ],
    faqs: [
      {
        question: "Will a successful result be 100 KB or less?",
        answer: "Yes. The compressor only returns a successful result when its output is at or below 100,000 bytes. If it cannot reach the limit, it reports that the target could not be met.",
      },
      {
        question: "Why can a target-size compressor reduce image quality?",
        answer: "JPEG and WebP use lossy compression. When a small file limit is required, visual quality may need to decrease to remove image data.",
      },
      {
        question: "Can the 100 KB target change image dimensions?",
        answer: "The compressor keeps dimensions when quality reduction is enough. If the encoded file is still too large, it may reduce width and height while preserving their proportions.",
      },
      {
        question: "Can I create a 100 KB PNG?",
        answer: "Yes. Use a PNG source; the download keeps PNG output. To meet 100 KB, the image may need smaller pixel dimensions.",
      },
      {
        question: "What if my image is already below 100 KB?",
        answer: "If it is a supported JPEG or WebP file and you keep the same output format, the source can be returned without recompression. Use Convert Image separately if you need a different format.",
      },
      {
        question: "Is my image uploaded to compress it to 100 KB?",
        answer: "No. The image is decoded, compressed, and previewed locally in your browser; it is not uploaded for image processing.",
      },
    ],
  },

  "resize-image": {
    sections: [
      {
        heading: "More resize options",
        paragraphs: ["Does your form specify a physical size or a file-size limit?"],
        links: [
          { href: "/resize-cm-mm", label: "Resize in cm or mm" },
          { href: "/resize-pixels-kb", label: "Resize to exact pixels and KB" },
        ],
      },
      {
        heading: "When an upload also has a file-size limit",
        paragraphs: [
          "For a JPEG, set a maximum file size in KB or MB before resizing. The tool keeps your chosen dimensions and tells you if it cannot meet the limit.",
          "Use the exact pixels and KB tool if your form specifies a minimum and maximum file size or you need to check a limit for PNG or WebP.",
        ],
        links: [
          { href: "/resize-pixels-kb", label: "Check exact dimensions against a file-size range" },
        ],
      },
      {
        heading: "Resize an image by width and height",
        paragraphs: [
          "Choose Exact dimensions to enter a width and height in pixels. Keep aspect ratio links the two fields. Turn it off to set them independently, then choose how the image should fit.",
          "Use Percentage to scale both dimensions together or Social media presets to start with a common size.",
        ],
      },
      {
        heading: "Resize vs crop vs compress",
        table: {
          headers: ["Tool", "What changes"],
          rows: [
            ["Resize", "Changes the output pixel width and height"],
            ["Crop", "Removes content outside the area you choose"],
            ["Compress", "Reduces file size in KB, preserving dimensions when practical"],
          ],
        },
        links: [
          { href: "/guides/crop-vs-resize", label: "Read the crop vs resize guide" },
          { href: "/batch-resize", label: "Resize a group of images with the bulk resizer" },
        ],
      },
      {
        heading: "Common exact pixel sizes",
        table: {
          headers: ["Dimensions", "Shape"],
          rows: [
            ["512 × 512", "Square"],
            ["1080 × 1080", "Square"],
            ["1080 × 1350", "Portrait"],
            ["1080 × 1920", "Tall portrait"],
            ["1920 × 1080", "Widescreen"],
          ],
        },
        links: [
          { href: "/square-image", label: "Make a photo square" },
          { href: "/resize-image-1080x1920", label: "Create a 1080 × 1920 image" },
          { href: "/resize-image-1920x1080", label: "Create a 1920 × 1080 image" },
          { href: "/guides/how-to-resize-photo-for-a-form", label: "Resize a photo for a form" },
        ],
      },
    ],
    faqs: [
      {
        question: "How do I resize an image online?",
        answer: "Choose an image, enter the width and height you need, choose an output format, resize it, and download the result.",
      },
      {
        question: "Can I resize an image to exact pixels?",
        answer: "Yes. Enter the width and height you need, or use a fixed preset for 1080 × 1920 or 1920 × 1080 pixels.",
      },
      {
        question: "How do I resize an image without stretching it?",
        answer: "Choose Fit without cropping to keep the whole image with padding, or Crop to fill when the output should be filled without borders. Keeping the aspect ratio linked is also useful when you only need proportional dimensions.",
      },
      {
        question: "What happens if I turn off aspect ratio?",
        answer: "Width and height can then be changed independently. Choose Crop to fill or Fit without cropping to avoid distortion; Stretch image is the explicit option for changing the visible proportions.",
      },
      {
        question: "What is the difference between resizing and cropping?",
        answer: "Resizing changes pixel dimensions. Cropping removes content outside a selected area so you can choose which part of the image remains visible.",
      },
      {
        question: "Is my image uploaded when I resize it?",
        answer: "No. The selected image is decoded, resized, and encoded locally in your browser.",
      },
    ],
  },

  "square-image": {
    sections: [
      {
        heading: "Make an image square without cropping",
        paragraphs: [
          "The square image maker fits the entire source inside a 1:1 canvas. When the original is rectangular, padding fills the unused area so the photo remains fully visible.",
        ],
        links: [
          { href: "/square-image-cropper", label: "Crop an image to a square instead" },
          { href: "/guides/image-aspect-ratios", label: "Learn about 1:1 images" },
        ],
      },
      {
        heading: "Pick the output size after choosing the shape",
        paragraphs: [
          "A square describes the shape, not one fixed pixel size. Enter the size the destination asks for, such as 512 × 512, 600 × 600, or 1080 × 1080. The output stays square while you change the size.",
        ],
      },
      {
        heading: "White, black, or transparent padding",
        paragraphs: [
          "Choose white or black for a solid background. Transparent padding is available with PNG and WebP; JPEG cannot store transparency and uses a solid background.",
        ],
        links: [
          { href: "/guides/crop-vs-resize", label: "Compare cropping, fitting, and resizing" },
        ],
      },
    ],
    faqs: [
      {
        question: "How do I make an image square without cropping it?",
        answer: "Choose a square output size and fit the image inside the canvas. The complete source remains visible, with padding filling any unused area.",
      },
      {
        question: "Is this different from the 1:1 crop tool?",
          answer: "Yes. The square image cropper removes pixels outside its 1:1 frame. This page keeps the entire image and adds padding instead.",
      },
      {
        question: "Can I make a custom square size?",
        answer: "Yes. Enter one square size within the allowed pixel range, and the tool uses it for both width and height.",
      },
      {
        question: "Will a square image be stretched?",
        answer: "The square image maker fits the full source inside the canvas and adds padding where needed. It does not crop or stretch the image.",
      },
      {
        question: "Can I add transparent padding?",
        answer: "Yes. Choose transparent padding with PNG or WebP output. JPEG output uses a solid background.",
      },
      {
        question: "Is the square image maker processed locally?",
        answer: "Yes. Your image stays in your browser while fitting, sizing, and export are processed.",
      },
    ],
  },

  "passport-size-photo": {
    sections: [
      {
        heading: "Crop and resize a passport photo",
        paragraphs: [
          "The square frame lets you reposition the visible part of a photo before the fixed 600 × 600 export in the original format. The tool does not inspect facial dimensions, lighting, expression, pose, or background, and it cannot promise acceptance.",
        ],
      },
      {
        heading: "Passport-size requirements vary",
        paragraphs: [
          "Check the receiving authority's rules before cropping. A 600 × 600 square does not suit every passport application.",
        ],
        links: [
          { href: "https://travel.state.gov/en/passports/apply/help/photos.html", label: "U.S. passport photo requirements" },
          { href: "https://www.gov.uk/photos-for-passports", label: "UK passport photo requirements" },
          { href: "https://www.canada.ca/en/immigration-refugees-citizenship/services/canadian-passports/photos.html", label: "Canadian passport photo requirements" },
          { href: "https://www.passports.gov.au/help/passport-photos", label: "Australian passport photo requirements" },
        ],
      },
      {
        heading: "What this page does and does not do",
        bullets: [
          "It crops a photo to a 1:1 square and exports a 600 × 600 image in the original format.",
          "It does not replace a background, validate a face, check lighting, or score compliance.",
          "600 × 600 is this tool's digital output preset, not a universal passport-photo requirement.",
        ],
        links: [
          { href: "/guides/how-to-make-passport-size-photo", label: "Read the passport-size photo guide" },
        ],
      },
    ],
    faqs: [
      {
        question: "Is this a passport photo validator?",
        answer: "No. It only crops and sizes an image. Check the current requirements from the authority receiving the application.",
      },
      {
        question: "Is 600 × 600 a universal passport-photo size?",
        answer: "No. It is this page's convenient digital output preset. Passport and application requirements vary by country and application.",
      },
      {
        question: "Can I reposition the square crop?",
        answer: "Yes. Move the locked square frame over the part of the photo you want to keep, then apply the crop before exporting.",
      },
      {
        question: "Does this tool change the background to white?",
        answer: "No. It does not remove or replace backgrounds. Start with a photo that already meets the receiving authority's background requirements.",
      },
      {
        question: "Where can I check U.S. passport photo rules?",
        answer: "Use the current Passport Photos guidance from the U.S. Department of State before submitting a U.S. passport application.",
      },
      {
        question: "Is my photo uploaded?",
        answer: "No. The crop and resize are processed locally in your browser.",
      },
    ],
  },

  "passport-photo-maker": {
    sections: [
      {
        heading: "Crop the photo, then lay out the sheet",
        paragraphs: [
          "Choose a JPG, PNG or WebP photo, then move and zoom the frame until the part you want fills the print size you selected. Those same cropped pixels are used for the single photo download and for every copy on the sheet, so nothing is stretched or re-cropped between the two files.",
        ],
        links: [
          { href: "/passport-size-photo", label: "Crop a photo to a 600 × 600 square" },
          { href: "/crop-image", label: "Crop a photo to a custom frame" },
        ],
      },
      {
        heading: "How 300 PPI print sizes are calculated",
        paragraphs: [
          "A print size is converted to pixels with (millimetres ÷ 25.4) × 300, rounded to the nearest whole pixel. That gives 413 × 531 px for 35 × 45 mm, 591 × 827 px for 50 × 70 mm and 600 × 600 px for 2 × 2 in. A 4 × 6 in sheet is 1200 × 1800 px and A4 is 2480 × 3508 px, both at the same 300 PPI.",
        ],
      },
      {
        heading: "How many copies actually fit",
        paragraphs: [
          "The printable area is divided by the photo size, so the sheet shows the real capacity for the margin and spacing you chose. If you ask for more copies than fit, only the number that fits is placed and the count is reported. Copies are never shrunk, clipped or overlapped to reach the number you typed, and each row is centred with equal gaps.",
        ],
        links: [{ href: "/resize-image", label: "Resize an image to exact pixel dimensions" }],
      },
    ],
    faqs: [
      {
        question: "How do I make a print sheet of one photo?",
        answer:
          "Choose a photo, pick a print size such as 35 × 45 mm or 2 × 2 in, position the crop, then choose the sheet, copy count, margins and spacing before downloading the sheet.",
      },
      {
        question: "Which print sizes and sheets can I choose?",
        answer:
          "Print sizes are 2 × 2 in, 35 × 45 mm and 50 × 70 mm, and you can also type your own width and height in millimetres. Sheets are 4 × 6 in photo paper and A4, both produced at 300 PPI.",
      },
      {
        question: "How many copies fit on a 4 × 6 in sheet?",
        answer:
          "It depends on the photo size and the margin and spacing you set. A 35 × 45 mm photo fits several rows, while a 2 × 2 in photo fits fewer. The tool reports the exact capacity before you download.",
      },
      {
        question: "What happens if I ask for more copies than fit?",
        answer:
          "The sheet is filled with as many copies as it holds and the real number is reported. Nothing is squeezed in: copies are never stretched, cropped or overlapped to reach a requested count.",
      },
      {
        question: "Is my photo uploaded to a server?",
        answer:
          "No. The crop, the sheet layout and both exports are built inside your browser, and no image data or file name is sent to analytics.",
      },
      {
        question: "Why is my print not the size I chose?",
        answer:
          "Most printers and print dialogs scale to fit the page. Turn off fit-to-page, print at 100% and measure the first copy. The 300 PPI value is stored in the file, but many printers ignore it.",
      },
    ],
  },

  "resize-image-1080x1080": {
    sections: [
      {
        heading: "What does 1080 × 1080 mean?",
        paragraphs: [
          "A 1080 × 1080 image is exactly 1080 pixels wide and 1080 pixels high, so its aspect ratio is 1:1. This page fixes both output dimensions instead of asking you to enter them manually.",
        ],
      },
      {
        heading: "Resize to 1080 × 1080 vs crop to 1:1",
        paragraphs: [
          "Exact resizing always creates a 1080 × 1080 canvas. The default Fit without cropping behavior keeps a rectangular source visible with padding. A 1:1 crop instead lets you choose a square part of the source and removes the area outside the square frame before export.",
        ],
      },
    ],
    faqs: [
      {
        question: "How do I resize an image to 1080 × 1080?",
        answer: "Choose the image on this page, select PNG, JPEG, or WebP, resize it, and download the exact 1080 × 1080 pixel result.",
      },
      {
        question: "Will the result always be exactly 1080 × 1080 pixels?",
        answer: "Yes. The width and height are fixed to exactly 1080 pixels on this page.",
      },
      {
        question: "Is 1080 × 1080 a square image?",
        answer: "Yes. Equal width and height make 1080 × 1080 a 1:1 square image.",
      },
      {
        question: "Will a rectangular image be stretched to 1080 × 1080?",
        answer: "No. The default Fit without cropping behavior keeps the full source and adds padding. Use Crop Image to 1:1 first if you want to choose the square area instead.",
      },
      {
        question: "Which formats can I download at 1080 × 1080?",
        answer: "You can download the resized image as PNG, JPG, or WebP.",
      },
      {
        question: "Is the 1080 × 1080 resize processed locally?",
        answer: "Yes. The resize and output encoding happen in your browser without uploading the image to a SafeImageTools server.",
      },
    ],
  },

  "resize-image-1080x1920": {
    sections: [
      {
        heading: "What does 1080 × 1920 mean?",
        paragraphs: [
          "A 1080 × 1920 image is 1080 pixels wide and 1920 pixels high. The dimensions form a 9:16 vertical shape, and this page locks the output to those exact pixel values.",
        ],
      },
      {
        heading: "Exact vertical resize vs a 9:16 crop",
        paragraphs: [
          "Resizing to 1080 × 1920 creates the exact vertical canvas. The default Fit without cropping behavior keeps the full source with padding when proportions differ. Cropping to 9:16 lets you choose which vertical area remains visible.",
        ],
      },
    ],
    faqs: [
      {
        question: "How do I resize an image to 1080 × 1920?",
        answer: "Choose the image, select an output format, resize it on this page, and download the exact 1080 × 1920 pixel result.",
      },
      {
        question: "Will the output be exactly 1080 × 1920 pixels?",
        answer: "Yes. The output width and height are fixed to exactly 1080 × 1920 pixels.",
      },
      {
        question: "Is 1080 × 1920 a 9:16 image?",
        answer: "Yes. 1080 × 1920 has a 9:16 vertical aspect ratio.",
      },
      {
        question: "Will a landscape image be stretched?",
        answer: "No by default. Fit without cropping keeps the complete landscape source with padding. Use the 9:16 crop tool first if you want to choose a vertical area.",
      },
      {
        question: "Which formats can I download at 1080 × 1920?",
        answer: "You can download PNG, JPG, or WebP output.",
      },
      {
        question: "Is my image uploaded for this resize?",
        answer: "No. The exact resize is processed locally in your browser.",
      },
    ],
  },

  "resize-image-1920x1080": {
    sections: [
      {
        heading: "What does 1920 × 1080 mean?",
        paragraphs: [
          "A 1920 × 1080 image is exactly 1920 pixels wide and 1080 pixels high. Those dimensions form a 16:9 widescreen shape, and this page fixes the output canvas to that exact size.",
        ],
      },
      {
        heading: "Exact widescreen resize vs a 16:9 crop",
        paragraphs: [
          "Fit without cropping keeps the whole image and adds padding if needed. Crop to fill covers the 16:9 frame by trimming edges. To position the crop yourself, use the 16:9 cropper first.",
        ],
        links: [{ href: "/crop-image-16x9", label: "Crop to 16:9" }],
      },
    ],
    faqs: [
      {
        question: "How do I resize an image to 1920 × 1080?",
        answer: "Choose an image, select PNG, JPEG, or WebP, resize it on this page, and download the exact 1920 × 1080 pixel result.",
      },
      {
        question: "Will the result always be exactly 1920 × 1080 pixels?",
        answer: "Yes. This page fixes the output width at 1920 pixels and height at 1080 pixels.",
      },
      {
        question: "Is 1920 × 1080 a 16:9 image?",
        answer: "Yes. 1920 × 1080 has a 16:9 widescreen aspect ratio.",
      },
      {
        question: "Will a portrait image be stretched?",
        answer: "No by default. Fit without cropping keeps the complete portrait source with padding. Use the 16:9 crop tool first when you want to choose a widescreen area.",
      },
      {
        question: "Which formats can I download at 1920 × 1080?",
        answer: "You can download the resized result as PNG, JPG, or WebP.",
      },
      {
        question: "Is the 1920 × 1080 resize processed in my browser?",
        answer: "Yes. The resize and encoding are processed locally in your browser.",
      },
    ],
  },

  "resize-image-512x512": {
    sections: [
      {
        heading: "What does 512 × 512 mean?",
        paragraphs: [
          "A 512 × 512 image is exactly 512 pixels wide and 512 pixels high, making it a square 1:1 image. This page locks the resize target to those exact dimensions.",
        ],
      },
      {
        heading: "Resize to 512 × 512 vs crop to a square",
        paragraphs: [
          "Exact resizing creates a 512 × 512 canvas. The default Fit without cropping behavior keeps a non-square source visible with padding. A 1:1 crop is better when you want to select which square area remains visible before resizing or exporting.",
        ],
      },
    ],
    faqs: [
      {
        question: "How do I resize an image to 512 × 512?",
        answer: "Choose the image, select the output format, resize it on this page, and download the exact 512 × 512 pixel result.",
      },
      {
        question: "Will the output always be 512 × 512 pixels?",
        answer: "Yes. Both dimensions are fixed to 512 pixels on this page.",
      },
      {
        question: "Is 512 × 512 a square image?",
        answer: "Yes. Equal width and height make 512 × 512 a 1:1 square image.",
      },
      {
        question: "Will a rectangular image be stretched to 512 × 512?",
        answer: "No by default. Fit without cropping keeps the full source with padding. Use Square Image Cropper first if you want to choose which part of a rectangular source becomes square instead.",
      },
      {
        question: "Which formats can I download at 512 × 512?",
        answer: "You can download PNG, JPG, or WebP output.",
      },
      {
        question: "Is my image uploaded to make the 512 × 512 version?",
        answer: "No. Resizing and output encoding happen locally in your browser.",
      },
    ],
  },

  "png-to-jpg": {
    sections: [
      {
        heading: "PNG vs JPG",
        paragraphs: [
          "PNG is useful for transparency and lossless graphics. JPG usually creates a smaller file for photos where a little compression is acceptable.",
          "This converter keeps the PNG's original width and height while changing the encoded file format to JPG.",
        ],
      },
      {
        heading: "Transparent PNGs need a background",
        paragraphs: [
          "JPG cannot store transparent pixels. Before conversion, choose white, black, or another background color so transparent areas look the way you expect in the finished file.",
        ],
      },
      {
        heading: "When to keep PNG",
        bullets: [
          "Keep PNG for logos, screenshots, line art, or any image that needs transparency.",
          "Use JPG for photos, email attachments, and upload forms that reject PNG files.",
          "Increase JPG quality when small text or fine details matter more than file size.",
        ],
      },
    ],
    faqs: [
      {
        question: "How do I convert PNG to JPG?",
        answer: "Choose a PNG, select a background color for transparent areas, choose the quality, and download the JPG created in your browser.",
      },
      {
        question: "Will PNG transparency be preserved in JPG?",
        answer: "No. JPG has no transparency channel. Transparent pixels are filled with the background color selected before conversion.",
      },
      {
        question: "Does converting PNG to JPG reduce quality?",
        answer: "JPG uses lossy compression. A higher quality setting keeps more detail and creates a larger file.",
      },
      {
        question: "Will the JPG have the same dimensions as the PNG?",
        answer: "Yes. This converter keeps the original PNG width and height; it changes the file format, not the pixel dimensions.",
      },
      {
        question: "Is my PNG uploaded to convert it?",
        answer: "No. The image is decoded, converted, and encoded locally in your browser.",
      },
    ],
  },

  "convert-image": {
    sections: [
      {
        heading: "Choose the right output format",
        table: {
          headers: ["Output", "Useful when"],
          rows: [
            ["PNG", "You need transparent pixels or a format suited to editing and graphics"],
            ["JPG", "You need a broadly accepted photo format or a smaller attachment"],
            ["WebP", "Your website or app supports a modern, compact image format"],
          ],
        },
      },
      {
        heading: "Popular image conversions",
        paragraphs: [
          "Choose a focused conversion when you already know the source and destination format. Each page locks the relevant input and output so the instructions match the file you need.",
        ],
        links: [
          { href: "/png-to-jpg", label: "PNG to JPG" },
          { href: "/jpg-to-png", label: "JPG to PNG" },
          { href: "/jpg-to-webp", label: "JPG to WebP" },
          { href: "/png-to-webp", label: "PNG to WebP" },
          { href: "/webp-to-jpg", label: "WebP to JPG" },
          { href: "/webp-to-png", label: "WebP to PNG" },
          { href: "/heic-to-jpg", label: "Convert an iPhone HEIC photo to JPG" },
        ],
      },
      {
        heading: "Conversion happens in your browser",
        paragraphs: [
          "The converter reads the selected file, draws it to a browser Canvas, and creates the new format locally. The output keeps the source pixel dimensions, but converting formats cannot restore detail or transparency that the source did not contain.",
        ],
      },
    ],
    faqs: [
      {
        question: "Which image formats can I convert?",
        answer: "You can convert between JPG, PNG, and WebP files in the browser.",
      },
      {
        question: "How do I convert an image to another format?",
        answer: "Choose a JPG, PNG, or WebP image, select a different output format, review the settings, and download the converted file.",
      },
      {
        question: "Will conversion change my image dimensions?",
        answer: "No. The converter keeps the source width and height while changing the encoded file format.",
      },
      {
        question: "Can I choose the output quality?",
        answer: "Yes. JPG and WebP output provide a quality control. PNG output uses the browser's PNG encoder.",
      },
      {
        question: "Will transparency be preserved?",
        answer: "PNG and WebP can preserve transparent pixels. JPG cannot, so transparent areas need a background color.",
      },
      {
        question: "Is my image uploaded to convert it?",
        answer: "No. The image conversion runs locally in your browser.",
      },
    ],
  },

  "jpg-to-png": {
    sections: [
      {
        heading: "JPG vs PNG",
        paragraphs: [
          "PNG is useful for editing, screenshots, line art, and graphics that need lossless output. JPG is usually better for photographs and smaller attachments.",
          "This converter changes the encoding while keeping the JPG's original width and height. It does not recreate detail that was already lost in the JPG.",
        ],
      },
      {
        heading: "JPG to PNG does not create transparency",
        paragraphs: [
          "A JPG has no transparency channel. The PNG output is still opaque because there are no transparent pixels in the source for the conversion to recover.",
        ],
      },
      {
        heading: "When to use PNG output",
        bullets: [
          "Use PNG when the next app or upload form specifically requires PNG.",
          "Use PNG for graphics and screenshots when you want to avoid another lossy JPEG encode.",
          "Keep the original JPG as well because PNG output can be larger without improving its detail.",
        ],
        links: [
          { href: "/png-to-jpg", label: "Need the opposite conversion? Open PNG to JPG." },
          { href: "/jpg-to-webp", label: "Need a compact web image? Convert JPG to WebP." },
        ],
      },
    ],
    faqs: [
      {
        question: "How do I convert JPG to PNG?",
        answer: "Choose a JPG, review the PNG output, convert it in the browser, and download the resulting PNG file.",
      },
      {
        question: "Will JPG to PNG make my image transparent?",
        answer: "No. A JPG has no transparency information to recover, so converting it to PNG does not create transparent pixels.",
      },
      {
        question: "Will the PNG have the same dimensions as the JPG?",
        answer: "Yes. This conversion keeps the original JPG width and height.",
      },
      {
        question: "Will JPG to PNG improve image quality?",
        answer: "No. PNG avoids adding another lossy JPEG encode, but it cannot restore detail already lost in the JPG.",
      },
      {
        question: "Can JPG to PNG make the file smaller?",
        answer: "Usually not for photographs. PNG often creates a larger file because it uses lossless compression instead of JPEG compression.",
      },
      {
        question: "Is my JPG uploaded to convert it?",
        answer: "No. JPG to PNG conversion happens locally in your browser.",
      },
    ],
  },

  "jpg-to-webp": {
    sections: [
      {
        heading: "Why convert JPG to WebP?",
        paragraphs: [
          "WebP is designed for web delivery and can produce a smaller image than JPG at a similar visual quality. The actual size depends on the source image and the quality setting.",
        ],
      },
      {
        heading: "Choose WebP quality for the right trade-off",
        paragraphs: [
          "Use a lower quality when download size matters most. Use a higher quality when text, edges, or fine photo detail need to stay clearer. Review the output before replacing the original JPG.",
        ],
      },
      {
        heading: "Check WebP support before publishing",
        paragraphs: [
          "Modern browsers and many image platforms support WebP, but some older tools and upload forms still require JPG or PNG.",
        ],
        links: [
          { href: "/jpg-to-png", label: "Need PNG instead? Convert JPG to PNG." },
          { href: "/png-to-webp", label: "Converting a transparent graphic? Open PNG to WebP." },
        ],
      },
    ],
    faqs: [
      {
        question: "How do I convert JPG to WebP?",
        answer: "Choose a JPG, set the WebP quality, convert it locally, and download the WebP file.",
      },
      {
        question: "Is WebP smaller than JPG?",
        answer: "WebP can be smaller than JPG at a similar visual quality, but the result depends on the image and quality setting.",
      },
      {
        question: "Will JPG to WebP preserve the image dimensions?",
        answer: "Yes. The converter changes the encoded format while keeping the original pixel width and height.",
      },
      {
        question: "Can JPG to WebP create a transparent background?",
        answer: "No. JPG has no transparency information to recover, so converting it to WebP does not create transparent pixels.",
      },
      {
        question: "Does WebP quality affect the file size?",
        answer: "Yes. Lower quality generally creates a smaller file, while higher quality keeps more visual detail and may create a larger file.",
      },
      {
        question: "Is my JPG uploaded to convert it?",
        answer: "No. JPG to WebP conversion runs locally in your browser.",
      },
    ],
  },

  "png-to-webp": {
    sections: [
      {
        heading: "PNG to WebP can keep transparency",
        paragraphs: [
          "WebP supports transparent pixels, so transparent areas in a browser-readable PNG can remain transparent in the output. Check the preview before publishing or sharing the file.",
        ],
      },
      {
        heading: "Choose between file size and detail",
        paragraphs: [
          "WebP quality controls the balance between a compact file and visible detail. Keep the original PNG when you need the source's exact pixels or a copy for further edits.",
        ],
      },
      {
        heading: "When WebP is a good fit",
        bullets: [
          "Use WebP for websites and apps that support modern image delivery.",
          "Use it for transparent graphics when a smaller download is useful.",
          "Keep PNG for editing pipelines or destinations that require PNG specifically.",
        ],
        links: [
          { href: "/png-to-jpg", label: "Need broad photo compatibility? Convert PNG to JPG." },
          { href: "/webp-to-png", label: "Need PNG output later? Open WebP to PNG." },
        ],
      },
    ],
    faqs: [
      {
        question: "How do I convert PNG to WebP?",
        answer: "Choose a PNG, set the WebP quality, convert the file in your browser, and download the WebP result.",
      },
      {
        question: "Will PNG transparency be preserved in WebP?",
        answer: "Yes. WebP supports transparent pixels, so transparent PNG areas can remain transparent in the output.",
      },
      {
        question: "Is PNG to WebP lossless?",
        answer: "The WebP encoder uses a quality setting. Use high quality and keep the PNG when you need the original lossless source.",
      },
      {
        question: "Will the WebP have the same dimensions as the PNG?",
        answer: "Yes. The output keeps the original PNG width and height.",
      },
      {
        question: "Can PNG to WebP reduce file size?",
        answer: "It often can for web graphics and photos, but the result depends on the source image and chosen quality.",
      },
      {
        question: "Is my PNG uploaded to convert it?",
        answer: "No. PNG to WebP conversion happens locally in your browser.",
      },
    ],
  },

  "webp-to-jpg": {
    sections: [
      {
        heading: "If the converted JPG is still rejected",
        paragraphs: [
          "Changing the format does not guarantee the destination's dimensions or byte limit. Check the converted JPG's properties, resize if necessary, then compress if the destination requires a smaller file. Keep the original WebP so you can restart without repeatedly encoding a lossy JPG.",
        ],
        links: [
          { href: "/resize-image", label: "Set the JPG's required dimensions" },
          { href: "/compress-image", label: "Reduce the JPG to an upload limit" },
        ],
      },
      {
        heading: "Why convert WebP to JPG?",
        paragraphs: [
          "JPG is still required by some upload forms, older applications, email attachments, and image tools. Converting WebP to JPG creates a file for those destinations while keeping the source dimensions.",
        ],
      },
      {
        heading: "Transparent WebP pixels need a background",
        paragraphs: [
          "JPG cannot store transparency. If the WebP has transparent areas, choose the background color that should appear behind them before creating the JPG.",
        ],
      },
      {
        heading: "Set JPG quality before download",
        paragraphs: [
          "Use a higher quality for text and fine detail. Choose a lower quality when a smaller attachment matters more. JPG is lossy, so keep the original WebP when you may need to edit it again.",
        ],
        links: [
          { href: "/webp-to-png", label: "Need transparency-friendly output? Convert WebP to PNG." },
          { href: "/png-to-jpg", label: "Converting a PNG instead? Open PNG to JPG." },
        ],
      },
    ],
    faqs: [
      {
        question: "How do I convert WebP to JPG?",
        answer: "Choose a WebP, select a background if needed, set JPG quality, and download the JPG created in your browser.",
      },
      {
        question: "Will WebP transparency be preserved in JPG?",
        answer: "No. JPG has no transparency channel. Transparent WebP pixels use the background color selected before conversion.",
      },
      {
        question: "Can I choose the JPG quality?",
        answer: "Yes. Use the quality control to choose a smaller file or retain more visible detail.",
      },
      {
        question: "Will the JPG have the same dimensions as the WebP?",
        answer: "Yes. The converter keeps the source WebP width and height.",
      },
      {
        question: "Does WebP to JPG improve compatibility?",
        answer: "It can help with destinations that accept JPG but do not accept WebP. Check the destination's requirements if it specifies a particular JPEG profile or size.",
      },
      {
        question: "Is my WebP uploaded to convert it?",
        answer: "No. WebP to JPG conversion happens locally in your browser.",
      },
    ],
  },

  "webp-to-png": {
    sections: [
      {
        heading: "Why convert WebP to PNG?",
        paragraphs: [
          "PNG is widely supported by design and editing tools and is useful when you need transparent graphics or lossless output. This converter keeps the WebP's original dimensions.",
        ],
      },
      {
        heading: "Transparency can remain transparent",
        paragraphs: [
          "If the source WebP contains transparent pixels and your browser can decode them, the PNG output can preserve those transparent areas. Converting a lossy WebP to PNG does not restore missing detail.",
        ],
      },
      {
        heading: "Expect the PNG to be larger in some cases",
        paragraphs: [
          "PNG and WebP use different compression methods. A PNG can be larger even when it is the better choice for editing, transparency, or compatibility with a graphics tool.",
        ],
        links: [
          { href: "/webp-to-jpg", label: "Need a broadly accepted photo format? Convert WebP to JPG." },
          { href: "/jpg-to-png", label: "Converting a JPG instead? Open JPG to PNG." },
        ],
      },
    ],
    faqs: [
      {
        question: "How do I convert WebP to PNG?",
        answer: "Choose a WebP, confirm the PNG output, convert it locally, and download the resulting PNG file.",
      },
      {
        question: "Will WebP transparency be preserved in PNG?",
        answer: "Yes. Transparent pixels in a browser-readable WebP can remain transparent in the PNG output.",
      },
      {
        question: "Will WebP to PNG improve image quality?",
        answer: "No. PNG avoids another lossy encode but cannot restore detail already lost in the WebP source.",
      },
      {
        question: "Will the PNG have the same dimensions as the WebP?",
        answer: "Yes. The converter keeps the source WebP width and height.",
      },
      {
        question: "Will PNG be larger than WebP?",
        answer: "It can be. PNG often creates a larger file because it uses a different compression method, especially for photographs.",
      },
      {
        question: "Is my WebP uploaded to convert it?",
        answer: "No. WebP to PNG conversion runs locally in your browser.",
      },
    ],
  },

  "rotate-image": {
    sections: [
      {
        heading: "Choose the correct rotation",
        paragraphs: [
          "Rotate left or right to correct a sideways photo. Use a 180-degree rotation when the image is upside down.",
        ],
        links: [{ href: "/flip-image", label: "Need to mirror the image instead? Open Flip Image." }],
      },
      {
        heading: "What happens to image dimensions?",
        paragraphs: [
          "A 90-degree or 270-degree rotation swaps the output width and height. A 180-degree rotation keeps them unchanged. The original image is never overwritten.",
        ],
      },
      {
        heading: "Choose the right export format",
        bullets: [
          "Use PNG when you need transparency or lossless graphics.",
          "Use JPG for smaller photo files and broad upload compatibility.",
          "Use WebP when the destination accepts it and you want a modern, compact image format.",
        ],
      },
    ],
    faqs: [
      {
        question: "How do I rotate an image online?",
        answer: "Choose an image, use the left or right rotate button, review the preview, and download the corrected file.",
      },
      {
        question: "Can I rotate an image 90 degrees?",
        answer: "Yes. Each left or right rotation button turns the image by exactly 90 degrees.",
      },
      {
        question: "Can I rotate an image upside down?",
        answer: "Yes. Use the 180-degree control to turn the image upside down while keeping its width and height unchanged.",
      },
      {
        question: "Will rotating change the image dimensions?",
        answer: "A 90- or 270-degree turn swaps the width and height. A 180-degree turn keeps the same dimensions.",
      },
      {
        question: "Which formats can I download after rotating?",
        answer: "You can export the corrected image as PNG, JPG, or WebP.",
      },
      {
        question: "Is my image uploaded when I rotate it?",
        answer: "No. Rotation and encoding happen locally in your browser.",
      },
    ],
  },

  "flip-image": {
    sections: [
      {
        heading: "Horizontal vs vertical flip",
        paragraphs: [
          "A horizontal flip mirrors an image from left to right, which is useful for correcting a mirrored selfie or reversing the direction of a graphic. A vertical flip mirrors it from top to bottom.",
        ],
        links: [{ href: "/rotate-image", label: "Need to turn the image instead? Open Rotate Image." }],
      },
      {
        heading: "What happens to image dimensions?",
        paragraphs: [
          "Flipping does not change the image width or height. It changes the direction of the pixels while keeping the same canvas size and crop.",
        ],
      },
      {
        heading: "Choose the right export format",
        bullets: [
          "Use PNG when you need transparency or lossless graphics.",
          "Use JPG for smaller photo files and broad upload compatibility.",
          "Use WebP when the destination accepts it and you want a modern, compact image format.",
        ],
      },
    ],
    faqs: [
      {
        question: "How do I flip an image online?",
        answer: "Choose an image, select horizontal or vertical flip, review the preview, and download the mirrored file.",
      },
      {
        question: "What is the difference between horizontal and vertical flip?",
        answer: "A horizontal flip mirrors the image from left to right. A vertical flip mirrors it from top to bottom.",
      },
      {
        question: "Will flipping change the image dimensions?",
        answer: "No. A horizontal or vertical flip keeps the same width and height; it only changes the direction of the pixels.",
      },
      {
        question: "Can I flip a selfie so it is not mirrored?",
        answer: "Yes. Upload the selfie and use the horizontal flip control to reverse its left and right sides.",
      },
      {
        question: "Which formats can I download after flipping?",
        answer: "You can export the mirrored image as PNG, JPG, or WebP.",
      },
      {
        question: "Is my image uploaded when I flip it?",
        answer: "No. Flipping and encoding happen locally in your browser.",
      },
    ],
  },

  "background-remover": {
    sections: [
      {
        heading: "Cut out a clear subject",
        paragraphs: [
          "The tool finds a prominent subject automatically. You cannot select individual objects or choose a color to erase. Portraits, pets, and single products may work well; crowded scenes, glass, and fine hair can need manual touch-up.",
          "Blurry photos and subjects that blend into the background are harder to cut out. Check the edges before downloading.",
        ],
        links: [
          { href: "/blur-background", label: "Blur a photo background" },
          { href: "/transparent-background-maker", label: "Make a photo background transparent" },
          { href: "/white-background-maker", label: "Put a cutout on white" },
          { href: "/change-image-background-color", label: "Choose a solid background color" },
          { href: "/add-background-to-photo", label: "Place a cutout over another photo" },
          { href: "/editor", label: "Open image editor" },
        ],
      },
      {
        heading: "Save a transparent PNG",
        paragraphs: [
          "The cutout has a transparent background, so you can place it over another image in a design or presentation. This tool doesn't add a new background. JPG doesn't support transparency.",
          "Choose a static JPG, PNG, or WebP photo under 10 MB and 8 megapixels. The free preview has a maximum 900-pixel edge. An original-size HD result keeps the accepted photo’s dimensions and requires sign-in plus one available credit from a pack or Premium subscription.",
        ],
      },
    ],
  },

  "transparent-background-maker": {
    sections: [
      { heading: "Make a transparent PNG cutout", paragraphs: ["AI separates a clear main subject from the photo background. The downloaded cutout keeps transparent pixels around the subject, so it can be placed over a different design. JPG cannot store transparency."], links: [{ href: "/background-remover", label: "Open the background remover" }, { href: "/white-background-maker", label: "Use a white background instead" }] },
      { heading: "Check the subject edges", paragraphs: ["Fine hair, glass, soft focus, and crowded scenes can leave uneven edges. Review the resized preview before downloading. The free preview has a maximum 900-pixel edge; an eligible original-size HD result uses one credit after successful processing."] },
    ],
    faqs: [
      { question: "How do I make an image background transparent?", answer: "Choose a static JPG, PNG, or WebP photo, process the subject, and download the transparent result (JPG uses PNG; PNG and WebP keep their formats)." },
      { question: "Can I make a JPG transparent?", answer: "The source can be JPG, but the result is a PNG because JPG does not support transparent pixels." },
      { question: "Does transparent background removal run in my browser?", answer: "The subject photo is uploaded for server-side AI background removal. A resized preview is free; an original-size result requires sign-in and one available credit from a pack or Premium subscription." },
      { question: "What size is the free transparent PNG?", answer: "The free preview has a maximum 900-pixel edge. An eligible original-size result keeps the accepted source dimensions and uses one credit from a pack or Premium subscription." },
    ],
  },
  "white-background-maker": {
    sections: [
      { heading: "Replace the original background with white", paragraphs: ["The tool cuts out the main subject, then fills behind it with white in your browser. The fill does not run AI again. Inspect edges around hair, transparent objects, and shadows before you export."], links: [{ href: "/transparent-background-maker", label: "Download a transparent PNG instead" }, { href: "/change-image-background-color", label: "Choose a different solid color" }] },
      { heading: "Choose the right photo", paragraphs: ["A photo with one clear subject and good separation from the background is easiest to cut out. Busy scenes and similar foreground and background colors can make edges less accurate."] },
    ],
    faqs: [
      { question: "How do I put a white background behind a photo?", answer: "Choose a photo, process the subject, leave the solid color set to white, then download the result in the original format." },
      { question: "Does adding white change the AI processing or credit cost?", answer: "No. The white fill is composed locally from the cutout. An eligible HD background-removal result uses one credit, as before." },
      { question: "Can I use another background color?", answer: "Yes. Use the color control in the result panel to choose another solid color before downloading." },
      { question: "Can I download this as a JPG?", answer: "Yes. A JPG input keeps JPG output with the white background. PNG and WebP inputs keep their formats." },
    ],
  },
  "change-image-background-color": {
    sections: [
      { heading: "Choose a new color behind the subject", paragraphs: ["After the AI cutout is ready, choose a solid color and preview the result. The color fill is added locally in your browser and does not rerun background removal."], links: [{ href: "/white-background-maker", label: "Start with a white background" }, { href: "/add-background-to-photo", label: "Use another photo as the background" }] },
      { heading: "Review the cutout against the chosen color", paragraphs: ["The edge can look different against a bright or dark fill. Check the entire outline before export; the tool does not include manual edge painting or subject selection."] },
    ],
    faqs: [
      { question: "Can I change an image's background color online?", answer: "Yes. Process a subject cutout, select Solid color, choose a color, and download the PNG." },
      { question: "Is the background color added by AI?", answer: "No. AI creates the subject cutout. The selected color is composited behind it in your browser." },
      { question: "Can I use an exact brand color?", answer: "Yes. Use the browser color picker to select a color value and preview it before downloading." },
      { question: "Which image formats are supported?", answer: "Choose a static JPG, PNG, or WebP subject photo. The processed output keeps the input format." },
    ],
  },
  "add-background-to-photo": {
    sections: [
      { heading: "Place a subject over another photo", paragraphs: ["Choose a subject image and run background removal. Then select a second JPG, PNG, or WebP photo from your device. It is cropped to cover the canvas, and the cutout is placed on top. Both are composited locally in your browser."], links: [{ href: "/transparent-background-maker", label: "Download the cutout with transparency" }, { href: "/change-image-background-color", label: "Use a solid color background" }] },
      { heading: "Choose compatible photos", paragraphs: ["The subject photo and background photo can have different proportions; the background is centered and cropped to fill the subject image dimensions. Check the result to make sure the crop suits your composition."] },
    ],
    faqs: [
      { question: "How do I add a new background photo?", answer: "Choose a subject photo, remove its background, select Photo in the result controls, then choose a second image from your device." },
      { question: "Does my background photo upload?", answer: "No. It is read and cropped in your browser. The subject photo is uploaded for the AI background-removal step." },
      { question: "How is the background photo fitted?", answer: "It is centered and scaled to cover the cutout dimensions, so some edges can be cropped. The subject is not stretched." },
      { question: "Which background formats can I choose?", answer: "Choose a static JPG, PNG, or WebP image up to 10 MB and 8 megapixels." },
    ],
  },

  "blur-background": {
    sections: [
      {
        heading: "Blur a portrait background",
        paragraphs: [
          "Choose a portrait or selfie with a distracting background. The tool finds a prominent subject and blurs the surrounding area. The blur slider updates the smaller preview on your device.",
          "It doesn't retouch faces or let you select objects. The result depends on the photo and won't always match a camera's portrait mode.",
        ],
        links: [
          { href: "/background-remover", label: "Remove a photo background" },
          { href: "/editor", label: "Open image editor" },
        ],
      },
      {
        heading: "For photos, not video calls",
        paragraphs: [
          "This tool edits one JPG, PNG, or WebP photo at a time. For Zoom or Teams calls, use the background settings in your meeting app. This page doesn't change webcam feeds or video files.",
        ],
      },
      {
        heading: "Check the edges",
        paragraphs: [
          "Blurry photos and clothing that blends into the background can leave uneven edges. Check hair, hands, and nearby objects in the preview. The preview edge is at most 900 pixels; an original-size HD result keeps the accepted dimensions and requires one available credit after sign-in.",
          "Moving the blur slider updates the preview on your device without repeating the AI processing.",
        ],
      },
    ],
  },
  "image-to-pdf": {
    sections: [
      {
        heading: "How to Convert Images to PDF",
        paragraphs: ["Upload up to 30 JPG, PNG, WebP, or AVIF images in page order. Choose A4, Letter, or image-sized pages, select fit or fill, and download the PDF. Every image becomes one page, and EXIF display orientation is honored automatically."],
      },
      {
        heading: "Combine Multiple Photos Into One PDF",
        paragraphs: ["Select all your images at once — the tool arranges them in the order you chose and creates a single PDF document. Reorder images before creating the PDF if you need a different sequence."],
      },
      {
        heading: "No Upload Required",
        paragraphs: ["Your images are processed entirely in your browser. The PDF is built locally on your device, so your photos are never sent to a server."],
      },
    ],
    faqs: [
      { question: "Can I convert multiple images to one PDF?", answer: "Yes. Select up to 30 JPG, PNG, WebP, or AVIF images. Each image becomes one page in the PDF, in the order you arranged them." },
      { question: "What image formats does the PDF converter support?", answer: "JPG, PNG, WebP, and AVIF still images are supported. Animated images are not included." },
      { question: "Is the PDF conversion free?", answer: "Yes. The tool is free and runs entirely in your browser with no file uploads." },
      { question: "Can I choose the PDF page size?", answer: "Yes. Choose A4, Letter, or image-sized pages. With image-sized pages, each page matches the image dimensions." },
    ],
  },
  "watermark-image": {
    sections: [
      {
        heading: "How to Add a Watermark to a Photo",
        paragraphs: ["Upload one JPG, PNG, or WebP image. Type your watermark text or upload a logo PNG. Adjust the position, size, opacity, and color in the live preview, then download the watermarked copy."],
      },
      {
        heading: "Text Watermarks and Logo Watermarks",
        paragraphs: ["Add a simple text watermark with your name, brand, or copyright notice, or upload a transparent PNG logo to overlay on the photo. Both options support adjustable opacity and positioning."],
      },
      {
        heading: "Adjust Position and Opacity",
        paragraphs: ["Choose from preset corner and center positions, or tile the watermark across the entire image. Use the opacity slider to make the mark subtle or bold while watching the preview update."],
      },
    ],
    faqs: [
      { question: "Can I add a logo watermark to a photo?", answer: "Yes. Upload a transparent PNG as your logo watermark, then adjust its size, position, and opacity using the preview controls." },
      { question: "Does adding a watermark change the original photo?", answer: "No. The tool creates a separate download. Your original file stays unchanged on your device." },
      { question: "What image formats can I watermark?", answer: "JPG, PNG, and WebP images are supported. The watermarked copy downloads in the same format as the original." },
      { question: "Can I tile the watermark across the whole image?", answer: "Yes. Enable tiling to repeat the watermark across the photo in a grid pattern." },
    ],
  },
  "heic-to-jpg": {
    sections: [
      {
        heading: "Convert iPhone Photos to JPG Online",
        paragraphs: ["iPhone and iPad photos saved in HEIC format are not always compatible with Windows software, websites, or older apps. This converter turns HEIC files into standard JPG images in your browser, with no upload required."],
      },
      {
        heading: "HEIC on Windows and Mac",
        paragraphs: ["Windows does not natively open HEIC files without additional codecs. Mac opens HEIC but many apps and websites expect JPG. Converting to JPG makes your photos universally compatible."],
      },
      {
        heading: "Private Browser Conversion",
        paragraphs: ["Your HEIC photo is processed entirely on your device. It is never uploaded to a server, so your photos remain private."],
      },
    ],
    faqs: [
      { question: "How do I convert HEIC to JPG?", answer: "Upload your HEIC or HEIF photo, then click Convert. The JPG downloads to your device. No account or upload is needed." },
      { question: "Can I convert HEIC to JPG on Windows?", answer: "Yes. This browser-based converter works on Windows, Mac, and other platforms without installing software or codecs." },
      { question: "Will the image quality change when converting HEIC to JPG?", answer: "The conversion produces a high-quality JPG. Some detail may be lost because JPG uses lossy compression, but the result is suitable for sharing and most common uses." },
      { question: "Is there a file size limit for HEIC conversion?", answer: "The tool supports HEIC photos up to 20 MB and 24 megapixels." },
    ],
  },
  "jpg-to-pdf": {
    sections: [
      {
        heading: "Convert JPG to PDF Online",
        paragraphs: ["Turn JPG photos into a PDF document in your browser. Upload up to 30 JPG images in page order, choose A4, Letter, or image-sized pages, select fit or fill, and download the result."],
      },
      {
        heading: "JPG Only",
        paragraphs: ["PNG, WebP, and other formats are not accepted. Convert them to JPG first, or use the general image-to-PDF converter."],
      },
      {
        heading: "Private Browser Conversion",
        paragraphs: ["Your JPG images are processed entirely on your device. The PDF is built locally, so your photos are never sent to a server."],
      },
    ],
    faqs: [
      { question: "Can I convert multiple JPG images to one PDF?", answer: "Yes. Select up to 30 JPG images. Each image becomes one page in the PDF, in the order you arranged them." },
      { question: "What page sizes are available?", answer: "Choose A4, Letter, or image-sized pages. With image-sized pages, each page matches the image dimensions." },
      { question: "Is the JPG to PDF conversion free?", answer: "Yes. The tool is free and runs entirely in your browser with no file uploads." },
    ],
  },
  "png-to-pdf": {
    sections: [
      {
        heading: "Convert PNG to PDF Online",
        paragraphs: ["Turn PNG images into a PDF document in your browser. Upload up to 30 PNG images in page order, choose A4, Letter, or image-sized pages, select fit or fill, and download the result."],
      },
      {
        heading: "PNG Only",
        paragraphs: ["JPG, WebP, and other formats are not accepted. Convert them to PNG first, or use the general image-to-PDF converter."],
      },
      {
        heading: "Private Browser Conversion",
        paragraphs: ["Your PNG images are processed entirely on your device. The PDF is built locally, so your photos are never sent to a server."],
      },
    ],
    faqs: [
      { question: "Can I convert multiple PNG images to one PDF?", answer: "Yes. Select up to 30 PNG images. Each image becomes one page in the PDF, in the order you arranged them." },
      { question: "What page sizes are available?", answer: "Choose A4, Letter, or image-sized pages. With image-sized pages, each page matches the image dimensions." },
      { question: "Is the PNG to PDF conversion free?", answer: "Yes. The tool is free and runs entirely in your browser with no file uploads." },
    ],
  },
  "pdf-to-jpg": {
    sections: [
      {
        heading: "Convert PDF to JPG Online",
        paragraphs: ["Turn PDF pages into JPG images in your browser. Choose a PDF, set the render scale, and download each page as a JPG image or all pages as a ZIP archive."],
      },
      {
        heading: "JPG Output",
        paragraphs: ["PDF text becomes pixels and is no longer selectable. Choose PNG output instead if you need lossless results."],
      },
      {
        heading: "Private Browser Conversion",
        paragraphs: ["Your PDF is processed entirely on your device. It is never uploaded to a server, so your documents remain private."],
      },
    ],
    faqs: [
      { question: "Can I convert all PDF pages to JPG?", answer: "Yes. Up to 30 pages per file are supported. Each page downloads as a separate JPG image, or you can download all pages as a ZIP." },
      { question: "What render scale should I choose?", answer: "Choose a scale from 0.75 to 3. Higher scales produce larger, more detailed images but take longer to render." },
      { question: "Is the PDF to JPG conversion free?", answer: "Yes. The tool is free and runs entirely in your browser with no file uploads." },
    ],
  },
  "pdf-to-png": {
    sections: [
      {
        heading: "Convert PDF to PNG Online",
        paragraphs: ["Turn PDF pages into PNG images in your browser. Choose a PDF, set the render scale, and download each page as a PNG image or all pages as a ZIP archive."],
      },
      {
        heading: "PNG Output",
        paragraphs: ["PNG preserves transparency and sharp edges, which suits documents with text, line art, or screenshots."],
      },
      {
        heading: "Private Browser Conversion",
        paragraphs: ["Your PDF is processed entirely on your device. It is never uploaded to a server, so your documents remain private."],
      },
    ],
    faqs: [
      { question: "Can I convert all PDF pages to PNG?", answer: "Yes. Up to 30 pages per file are supported. Each page downloads as a separate PNG image, or you can download all pages as a ZIP." },
      { question: "What render scale should I choose?", answer: "Choose a scale from 0.75 to 3. Higher scales produce larger, more detailed images but take longer to render." },
      { question: "Is the PDF to PNG conversion free?", answer: "Yes. The tool is free and runs entirely in your browser with no file uploads." },
    ],
  },
  "gta-6-screenshot-compressor": {
    sections: [
      {
        heading: "Why 4K captures are hard to share",
        paragraphs: [
          "A 3840 × 2160 PNG screenshot can weigh 5–15 MB. Discord free uploads, forum attachments, and messaging apps all push back on files that size, and re-saving in a phone gallery app often butchers the quality.",
          "This compressor lowers JPEG quality first and only scales dimensions when the target cannot be met any other way, so your capture keeps its resolution whenever the target allows.",
        ],
        links: [
          { href: "/discord-image-compressor", label: "Discord-specific targets" },
          { href: "/4k-screenshot-resizer", label: "Resize the 4K capture instead" },
        ],
      },
    ],
  },
  "discord-image-compressor": {
    sections: [
      {
        heading: "Targets, not promises",
        paragraphs: [
          "The 5, 8, 10, and 20 MB presets are convenience targets for the most common sharing situations: profile-picture uploads, channel memes, and big screenshot dumps. Discord's free upload limit has moved upward over the years and paid tiers allow more, so treat the 20 MB preset as a fast default rather than a verified ceiling and check Discord's own documentation for your account.",
          "Smaller is still often better: files under 8 MB upload quickly on mobile data and leave room for everything else in the message.",
        ],
        links: [
          { href: "/compress-image", label: "General KB compressor" },
          { href: "/remove-image-metadata", label: "Strip metadata before sharing" },
        ],
      },
    ],
  },
  "4k-screenshot-resizer": {
    sections: [
      {
        heading: "1080p, 1440p, or keep the 4K",
        paragraphs: [
          "1920 × 1080 is the safe default for social posts and forum threads — sharp everywhere and a quarter of the file size. 2560 × 1440 keeps more detail for wallpapers and close crops.",
          "Use crop to fill when the target ratio differs from your capture; use fit when every pixel of the frame matters and padding is acceptable.",
        ],
        links: [
          { href: "/gta-6-wallpaper-maker", label: "Make a wallpaper instead" },
          { href: "/resize-image-1920x1080", label: "Exact 1920 × 1080 output" },
        ],
      },
    ],
  },
  "gta-online-crew-emblem-resizer": {
    sections: [
      {
        heading: "What this covers — and what it does not",
        paragraphs: [
          "The established GTA Online (Grand Theft Auto V) crew emblem workflow converts artwork into an SVG payload for the Social Club emblem editor; community tools report a roughly 1.26 MB raw SVG ceiling and typically reduce sources to 256 or 512 pixels first. This page handles that raster preparation step: an exact 512 × 512 square PNG.",
          "It does not convert your image into the vector payload itself. GTA VI Online emblem requirements are unconfirmed, so this guidance deliberately targets the GTA Online workflow only.",
        ],
        links: [
          { href: "/square-image-cropper", label: "General square cropper" },
          { href: "/gaming-avatar-cropper", label: "Crop a profile avatar" },
        ],
      },
    ],
  },
  "gaming-avatar-cropper": {
    sections: [
      {
        heading: "One square avatar, every platform",
        paragraphs: [
          "Discord, PlayStation Network, Xbox, and the Rockstar Social Club all display square profile pictures, and each platform scales your upload for its own layouts. A 512 × 512 PNG clears the common minimums with room to spare.",
          "The crop is deliberately locked to 1:1 — pick the exact moment you want visible at avatar size, because widescreen screenshots lose their sides.",
        ],
        links: [
          { href: "/circle-crop", label: "Circle crop avatars" },
          { href: "/square-image-cropper", label: "General square cropper" },
        ],
      },
    ],
  },
  "gta-6-filters": {
    sections: [
      {
        heading: "Honest about what these are",
        paragraphs: [
          "These are deterministic color grades — temperature, tint, saturation, contrast, and vignette — applied instantly in your browser. They are not AI image generation, and they will not repaint your photo as an illustration. Any tool that promises a GTA 6 loading-screen repaint is running a generative model and uploading your photo to do it.",
          "Because the grades are ordinary image math, they stay private, work offline, and never cost credits.",
        ],
        links: [
          { href: "/image-filters", label: "All photo filters" },
          { href: "/gta-6-thumbnail-maker", label: "Make a YouTube thumbnail" },
        ],
      },
    ],
  },
  "gta-wasted-banner": {
    sections: [
      {
        heading: "The look, not the assets",
        paragraphs: [
          "The classic end-of-mission look is simple image math: heavy desaturation, crushed contrast, a strong vignette, and one short caption in a heavy font. That is exactly what the Wasted Mono and Mission Passed Gold grades give you, with the caption in your own words.",
          "We do not ship Rockstar's fonts, UI assets, or exact screen replicas — you get the recognizable tone plus your own text, which is also what keeps it clearly fan-made.",
        ],
        links: [
          { href: "/gta-6-filters", label: "More GTA-style grades" },
          { href: "/grayscale-image", label: "Plain grayscale" },
        ],
      },
    ],
  },
  "fivem-server-logo-resizer": {
    sections: [
      {
        heading: "Square logos for listings and launchers",
        paragraphs: [
          "FiveM does not publish one mandatory logo size; 512 × 512 square PNG is the community convention for server icons and listing artwork, and hosts or frameworks sometimes ask for their own dimensions — the fixed square here covers the common case.",
          "If your panel wants a different size, the general resizer accepts any custom dimensions.",
        ],
        links: [
          { href: "/resize-image", label: "Custom-dimension resizer" },
          { href: "/fivem-loading-screen-resizer", label: "Loading screen artwork" },
        ],
      },
    ],
  },
  "fivem-loading-screen-resizer": {
    sections: [
      {
        heading: "Keep loading fast",
        paragraphs: [
          "1920 × 1080 is the common full-HD loading screen frame. Because loading resources download with the join flow, keep the file lean — resize here, then compress the export when your resource has a size budget.",
          "Lighter servers often drop to 1280 × 720 for the same reason: the background appears for seconds, and the bytes still cost download time.",
        ],
        links: [
          { href: "/compress-image", label: "Compress the resized file" },
          { href: "/resize-image-1920x1080", label: "General 1920 × 1080 output" },
        ],
      },
    ],
  },
  "gta-6-wallpaper-maker": {
    sections: [
      {
        heading: "Wallpaper download vs. wallpaper creation",
        paragraphs: [
          "Most GTA 6 wallpaper searches are download intent: people want ready-made official artwork saved to their device. This page serves creation intent instead — you already have the best source material, a screenshot you captured yourself, and you want it fitted to your exact screen.",
          "A 4K capture from a console or PC already contains more detail than a compressed wallpaper downloaded from a fan site, so cropping your own screenshot usually gives a sharper result.",
        ],
        links: [
          { href: "/crop-image-16x9", label: "Crop to 16:9 first" },
          { href: "/resize-image", label: "General image resizer" },
        ],
      },
      {
        heading: "Example: a 3840 × 2160 capture for a phone lock screen",
        paragraphs: [
          "Open a 3840 × 2160 gameplay capture, set the output to 1080 × 1920, and keep crop to fill. The tool centers on the most detailed area and trims the sides, which is usually the right call for vertical phone wallpapers.",
          "If your subject sits near an edge, crop the exact area first with the crop step, then resize. That keeps the framing you chose.",
        ],
        links: [
          { href: "/gta-6-thumbnail-maker", label: "Make a YouTube thumbnail instead" },
          { href: "/remove-image-metadata", label: "Remove screenshot metadata before sharing" },
        ],
      },
    ],
  },
  "gta-6-thumbnail-maker": {
    sections: [
      {
        heading: "A workflow built for gameplay screenshots",
        paragraphs: [
          "Generic thumbnail makers start from blank canvases and stock templates. This page starts from your capture: the crop is locked to 16:9 the moment your screenshot opens, the text tool is one click away, and the resize step defaults to a YouTube-ready 1920 × 1080.",
          "Keep the text short and high-contrast. Thumbnails render small on mobile home screens, so a two-to-four word headline over a brightened frame outperforms busy compositions.",
        ],
        links: [
          { href: "/crop-image-16x9", label: "General 16:9 cropper" },
          { href: "/adjust-image", label: "Color and brightness adjustments" },
        ],
      },
      {
        heading: "Before you upload to YouTube",
        paragraphs: [
          "YouTube currently recommends 3840 × 2160 thumbnails with a minimum width of 640 pixels, JPG or PNG format, a 16:9 ratio, and a 50 MB limit on desktop and mobile. The 2 MB / 1280 × 720 numbers still quoted on many blogs are outdated — verify in YouTube Help before final upload.",
          "Screenshots can carry metadata. If you plan to share the file itself rather than only upload it, strip it first.",
        ],
        links: [
          { href: "/remove-image-metadata", label: "Remove image metadata" },
          { href: "/compress-image", label: "Compress large exports" },
        ],
      },
    ],
  },
};

export function getToolSeoContent(slug: string): ToolSeoContent | undefined {
  return toolSeoContentBySlug[slug];
}
