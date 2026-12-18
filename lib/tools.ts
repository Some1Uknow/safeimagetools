import { FILTER_PRESETS } from "./filters";
import { MIN_COMPRESSION_TARGET_KB } from "./compress";
import { CONVERSION_FORMATS } from "./conversion";
import type { ConversionConfig, ConversionInputFormat } from "./conversion";
import { DEFAULT_ADJUSTMENTS } from "./types";
import type {
  Adjustments,
  AspectRatio,
  ResizeBackground,
  ResizeFormat,
  ResizeMode,
  Tool,
} from "./types";
import type { TransformMode } from "./transform";
import type { UtilityToolId } from "./utilities/types";

export type ToolKind = "editor" | "directory" | "parent" | "task";
export type ToolOperation =
  | "editor"
  | "crop"
  | "adjustment"
  | "filter"
  | "compression"
  | "resize"
  | "conversion"
  | "transform"
  | "metadata"
  | "metadata-viewer"
  | "passport"
  | "ai-detector"
  | "gemini-watermark"
  | "redaction"
  | "portrait-ai"
  | "utility"
  | "gta-wallpaper"
  | "gta-thumbnail"
  | "gta-emblem"
  | "gta-wasted-banner";

export type PortraitAIAction = "remove-background" | "blur-background";
export type PortraitBackgroundMode = "transparent" | "color" | "image";

export interface ToolFaq {
  question: string;
  answer: string;
}

export interface ToolFamilyDefinition {
  id: string;
  label: string;
  parentSlug?: string;
}

export interface ToolDefinition {
  slug: string;
  utilityId?: UtilityToolId;
  isBulk?: boolean;
  aliases?: string[];
  kind: ToolKind;
  family: string;
  operation: ToolOperation;
  title: string;
  seoTitle?: string;
  cardTitle: string;
  cardDescription: string;
  description: string;
  h1: string;
  intro: string;
  uploadHeading?: string;
  portraitAiAction?: PortraitAIAction;
  portraitBackgroundMode?: PortraitBackgroundMode;
  conversion?: ConversionConfig;
  activeTool?: Tool;
  defaultState?: {
    aspectRatio?: AspectRatio;
    adjustments?: Partial<Adjustments>;
    filterId?: string;
  };
  focus?: {
    transformMode?: TransformMode;
    allowedTools?: Tool[];
    adjustmentKeys?: Array<keyof Adjustments>;
    hideTransform?: boolean;
    filterIds?: string[];
    allowedAspectRatios?: AspectRatio[];
    lockedAspectRatio?: AspectRatio;
    compressionTargetKb?: number;
    compressionTargetBytes?: number;
    resizeDimensions?: { width: number; height: number };
    defaultResizeDimensions?: { width: number; height: number };
    resizeMode?: ResizeMode;
    allowedResizeModes?: ResizeMode[];
    lockedResizeMode?: ResizeMode;
    resizeBackground?: ResizeBackground;
    resizeFormat?: ResizeFormat;
    squareOutput?: boolean;
    continueAfterCrop?: boolean;
  };
  content: {
    whatItDoes: string;
    bestFor: string;
    privacy: string;
    steps: string[];
    limitations: string[];
    faqs: ToolFaq[];
  };
  indexable: boolean;
}

const allFilterIds = FILTER_PRESETS.map((filter) => filter.id);

const toolFamilyDefinitions = [
  { id: "editor", label: "Editor" },
  { id: "gaming", label: "Gaming & GTA" },
  { id: "crop", label: "Crop", parentSlug: "crop-image" },
  { id: "adjustments", label: "Adjustments", parentSlug: "adjust-image" },
  { id: "filters", label: "Filters", parentSlug: "image-filters" },
  { id: "compression", label: "Compress", parentSlug: "compress-image" },
  { id: "resize", label: "Resize", parentSlug: "resize-image" },
  { id: "convert", label: "Convert", parentSlug: "convert-image" },
  { id: "transform", label: "Transform" },
  { id: "privacy", label: "Privacy" },
  { id: "ai-image", label: "AI image tools" },
  { id: "documents", label: "Documents" },
  { id: "developer", label: "Developer" },
  { id: "animation", label: "GIF & animation" },
  { id: "watermark", label: "Watermark" },
] satisfies readonly ToolFamilyDefinition[];

function makeBackgroundOutputTool(config: {
  slug: string;
  title: string;
  cardTitle: string;
  cardDescription: string;
  h1: string;
  intro: string;
  uploadHeading: string;
  mode: PortraitBackgroundMode;
  whatItDoes: string;
  bestFor: string;
  resultFaq: string;
}): ToolDefinition {
  return {
    slug: config.slug,
    kind: "task",
    family: "ai-image",
    operation: "portrait-ai",
    portraitAiAction: "remove-background",
    portraitBackgroundMode: config.mode,
    title: config.title,
    cardTitle: config.cardTitle,
    cardDescription: config.cardDescription,
    description: `${config.intro} Free preview; sign in for HD with one credit.`,
    h1: config.h1,
    intro: config.intro,
    uploadHeading: config.uploadHeading,
    content: {
      whatItDoes: `${config.whatItDoes} Downloads keep the input format; JPG cutouts use PNG to preserve transparency.`,
      bestFor: config.bestFor,
      privacy: "The selected subject photo is uploaded securely for AI background removal under a 24-hour retention and deletion policy. Background color and photo compositing run locally in your browser. The original file is unchanged.",
      steps: [
        "Choose a static JPG, PNG, or WebP photo with a clear main subject.",
        "Select Proceed, check the cutout edges, and choose a transparent, white, color, or photo background.",
        "Download the free resized preview or request an original-size HD image with one available credit after signing in.",
      ],
      limitations: [
        "Static JPG, PNG, and WebP photos up to 10 MB and 8 megapixels are supported. Animated files are not supported.",
        "AI works best when one clear subject stands apart from the background. Hair, glass, blur, and crowded scenes can leave uneven edges.",
        "Background color and photo placement are composed on your device after the cutout. The uploaded photo is used only for background removal.",
        "The free preview has a maximum 900-pixel edge. An eligible HD result preserves the accepted source dimensions and uses one credit after successful processing.",
      ],
      faqs: [
        { question: `How do I ${config.slug === "transparent-background-maker" ? "make a transparent background" : config.slug === "white-background-maker" ? "make a white background" : config.slug === "change-image-background-color" ? "change an image background color" : "add a background to a photo"}?`, answer: config.resultFaq },
        { question: "Can I change the background without running AI again?", answer: "Yes. After the subject cutout is ready, changing between transparent, white, a color, or a background photo is composed locally from that result. It does not repeat AI processing." },
        { question: "Is the result free?", answer: "You can download a resized preview for free without signing in. An original-size HD result requires sign-in and one available credit from a pack or Premium subscription." },
        { question: "Which images work best?", answer: "Use a static JPG, PNG, or WebP image with one clear subject. Crowded scenes, fine hair, glass, and similar colors around the subject can produce uneven edges." },
        { question: "Does a background photo upload to the server?", answer: "No. The background photo is read and composited in your browser. Only the subject photo is uploaded for AI background removal." },
      ],
    },
    indexable: true,
  };
}

const backgroundOutputTools: ToolDefinition[] = [
  makeBackgroundOutputTool({
    slug: "transparent-background-maker",
    title: "Transparent Background Maker",
    cardTitle: "Transparent Background Maker",
    cardDescription: "Remove a photo background and save a transparent cutout.",
    h1: "Make a photo background transparent",
    intro: "Remove the background from a photo and download the subject as a transparent cutout.",
    uploadHeading: "Choose a photo for a transparent background",
    mode: "transparent",
    whatItDoes: "Finds the main subject in a photo and creates a transparent cutout with transparent pixels around it.",
    bestFor: "Product photos, portraits, pets, and similarly clear subjects you want to place on another design.",
    resultFaq: "Choose a photo with a clear main subject. After the cutout is ready, keep the transparent background selected and download the cutout.",
  }),
  makeBackgroundOutputTool({
    slug: "white-background-maker",
    title: "White Background Maker for Photos",
    cardTitle: "White Background Maker",
    cardDescription: "Cut out a subject and place it on a clean white background.",
    h1: "Put a white background behind a photo",
    intro: "Cut out the main subject, preview it on white, and download a copy in the original format.",
    uploadHeading: "Choose a photo for a white background",
    mode: "color",
    whatItDoes: "Removes the photo background, then composites the subject over a solid white canvas in your browser.",
    bestFor: "Portraits and product photos that need a simple white backdrop. Check the cutout against white before downloading.",
    resultFaq: "Upload a photo with one clear subject. The tool removes the existing background, previews the cutout over white, and preserves the original format.",
  }),
  makeBackgroundOutputTool({
    slug: "change-image-background-color",
    title: "Change Image Background Color",
    cardTitle: "Change Image Background Color",
    cardDescription: "Remove the current background, choose a color, and keep the original format.",
    h1: "Change the background color of an image",
    intro: "Cut out a photo's main subject and choose a new solid background color.",
    uploadHeading: "Choose a photo to change its background color",
    mode: "color",
    whatItDoes: "Uses AI to make a subject cutout, then lets you choose a solid background color that is composited locally.",
    bestFor: "Portraits and product images that need a simple brand, listing, or presentation background color.",
    resultFaq: "Choose a photo, run background removal, and use the color control to pick a new solid background. The color is added in your browser after the cutout is ready.",
  }),
  makeBackgroundOutputTool({
    slug: "add-background-to-photo",
    title: "Add a Background to a Photo",
    cardTitle: "Add Background to Photo",
    cardDescription: "Cut out a subject and place it over a photo from your device.",
    h1: "Add a new background to a photo",
    intro: "Remove a photo's current background and place the subject over another image.",
    uploadHeading: "Choose a photo whose subject you want to keep",
    mode: "image",
    whatItDoes: "Creates a subject cutout and lets you place it over a second photo selected from your device.",
    bestFor: "Compositing a portrait or product cutout over another still image you already have.",
    resultFaq: "Choose the subject photo, run background removal, then choose a second JPG, PNG, or WebP image as the new background. The two images are composited locally.",
  }),
];

const toolDefinitions: ToolDefinition[] = [
  {
    slug: "gemini-watermark-remover",
    kind: "task",
    family: "ai-image",
    operation: "gemini-watermark",
    title: "Gemini Watermark Remover Online",
    cardTitle: "Gemini watermark remover",
    cardDescription: "Remove the visible Gemini watermark and download a copy in the original format.",
    description: "Remove the visible Gemini watermark from a JPG, PNG or WebP image. Compare the original with the processed copy and download the result in the original format.",
    h1: "Remove a visible Gemini watermark",
    intro: "Choose a Gemini image, remove the visible watermark and download the result.",
    uploadHeading: "Choose an image downloaded from Gemini",
    content: {
      whatItDoes: "Processes the visible Gemini mark near the bottom-right corner and creates a copy in the original format at the same image dimensions.",
      bestFor: "Still images downloaded from Gemini with a visible corner watermark.",
      privacy: "Your image is decoded and processed in your browser. Image bytes are not uploaded for processing. Your original file stays unchanged.",
      steps: ["Choose one original JPG, PNG or WebP image downloaded from Gemini.", "Select Remove visible mark and wait for processing.", "Compare the processed corner with the original, then select Download image if the result is suitable."],
      limitations: [],
      faqs: [
        { question: "How do I remove the Gemini watermark?", answer: "Choose a JPG, PNG or WebP image, select Remove visible mark, then download the processed image." },
        { question: "Which image should I upload?", answer: "Use the original still image downloaded from Gemini." },
        { question: "What format is the download?", answer: "The processed copy is in the original format at the decoded image dimensions." },
        { question: "Can I compare the images?", answer: "Yes. The original and processed copy appear together after processing." }
      ],
    },
    indexable: true,
  },
  {
    slug: "ai-image-detector",
    kind: "task",
    family: "ai-image",
    operation: "ai-detector",
    title: "AI Image Detector Online",
    seoTitle: "AI Image Detector Online - Local Neural Analysis | SafeImageTools",
    cardTitle: "AI Image Detector",
    cardDescription: "Check whether an image looks AI-generated.",
    description: "Check JPG, PNG and WebP images for signs of AI generation. Server processing is available with a browser fallback. Results are estimates, not proof.",
    h1: "Check whether an image looks AI-generated",
    intro: "Check a JPG, PNG or WebP image for signs of AI generation. Use the result as one signal in your review.",
    uploadHeading: "Choose an image to analyze",
    content: {
      whatItDoes: "Checks the image with two neural models and estimates how much it resembles AI-generated imagery.",
      bestFor: "A first-pass review of an image when you want an additional pixel-based signal before human or provenance review.",
      privacy: "When server processing is available, your image is sent to our detector and processed in memory without being saved. Otherwise, the check runs in your browser. Image contents are never included in analytics.",
      steps: [
        "Choose one JPG, PNG or WebP image.",
        "Wait for the check. Browser processing downloads the models on its first run.",
        "Read the result, then check the limits listed below before deciding what it means.",
      ],
      limitations: [
        "The model can be wrong. Cropping, resizing, compression, editing, screenshots, human artwork and newer generators can change the result.",
        "An inconclusive result means the model found weak evidence; it does not prove that an image is real or AI-generated.",
        "This page does not verify C2PA credentials, identify a generator, or certify authenticity. Use provenance and human review separately for consequential decisions.",
        "Browser processing downloads both models and caches them. Speed depends on your device, memory and browser support.",
      ],
      faqs: [
        { question: "Is this an AI image detector or a metadata checker?", answer: "It checks image pixels with Detectra and Frontier neural models. Metadata is not used to decide the result." },
        { question: "Is the image uploaded?", answer: "When server processing is available, yes. The detector processes your image in memory without saving it. If the server is unavailable, processing runs in your browser. Image contents are not sent to analytics." },
        { question: "What does the percentage mean?", answer: "It is the model's estimated likelihood that the pixels resemble AI-generated imagery. It is not a measured probability of authorship and is not proof." },
        { question: "Why is the result inconclusive?", answer: "The score is in the middle band where the model's evidence is weak. Editing, compression, screenshots, unusual artwork and unfamiliar generators can all make classification uncertain." },
        { question: "Which model does the detector use?", answer: "It combines Detectra v3 and Frontier models pinned to specific revisions. The result shows whether processing used our server or your browser." },
        { question: "Can I use this as evidence?", answer: "No. Treat it as one review signal only. For important decisions, compare the original file, verified provenance, source context and human assessment." },
      ],
    },
    indexable: true,
  },
  {
    slug: "redact-image",
    kind: "task",
    family: "privacy",
    operation: "redaction",
    title: "Redact Images Online for Free",
    cardTitle: "Redact Image",
    cardDescription: "Cover private text, faces or numbers with solid black boxes.",
    description: "Redact an image online for free. Cover private details with solid black boxes and download in the original JPG, PNG or WebP format. Your image stays on your device.",
    h1: "Redact an image",
    intro: "Cover private details with solid black boxes. Download an image in the original format with those pixels replaced, ready to share.",
    uploadHeading: "Choose an image to redact",
    content: {
      whatItDoes: "Draw boxes over the parts you want to hide. Download a flat image in the original format with those areas replaced by solid black pixels.",
      bestFor: "Screenshots and photos containing names, addresses, faces, account numbers or other details you do not want to share.",
      privacy: "Your image is opened and edited on your device. Image contents and filenames are not uploaded or included in product analytics.",
      steps: ["Choose one JPG, PNG or WebP image.", "Drag over each private detail. Cover its edges too, and review the whole image.", "Select Prepare download, then download the redacted image. Your original stays unchanged."],
      limitations: [
        "Supports still JPG, PNG and WebP images up to 25 MB and 12 megapixels. HEIC, GIF, animated images and PDFs are not supported.",
        "You choose what to cover. The tool does not detect private information automatically or check whether you have missed anything.",
        "The output is a new image in the original format at the displayed image's original dimensions. Browser rendering can change colour slightly; this is not a lossless file rewrite.",
        "Only the downloaded copy is redacted. Review it before sharing and keep the original private.",
      ],
      faqs: [
        { question: "How do I redact text in an image?", answer: "Upload the image and drag a box over the full text, including its edges. Repeat for other details, prepare the download and save the image. Undo last box removes your most recent selection if you need to try again." },
        { question: "Can someone remove the black boxes from the download?", answer: "The downloaded image contains black pixels in the covered areas, not editable boxes or hidden layers. It does not retain the covered source pixels. Information elsewhere in the image can still reveal what you meant to hide, so review the whole result." },
        { question: "Is redacting an image the same as blurring it?", answer: "No. This tool replaces selected areas with solid black. Blur and pixelation leave altered versions of the original detail, which can remain readable. Use a box large enough to cover the entire detail." },
        { question: "Does the download keep the original metadata?", answer: "No original EXIF, GPS, comments or editing layers are copied into the output file. The image is rendered into a new file. For metadata removal without changing the picture encoding, use the photo metadata remover instead." },
        { question: "Can I redact an image on my phone?", answer: "Yes. Select a supported image, drag with one finger to add each box, then prepare and download the cutout. You can undo a box and draw it again if needed." },
        { question: "Is this free, and does it change the original?", answer: "It is free and requires no account. The original file stays unchanged. Download the redacted copy and share that file." },
      ],
    },
    indexable: true,
  },
  {
    slug: "remove-image-metadata",
    kind: "task",
    family: "privacy",
    operation: "metadata",
    title: "Remove EXIF Data & Photo Metadata Online",
    seoTitle: "Remove EXIF Data & Photo Metadata Online | SafeImageTools",
    cardTitle: "Remove Metadata",
    cardDescription: "Remove GPS, camera details and hidden photo information. Keep the image quality.",
    description: "Remove EXIF data, GPS location and hidden photo metadata from JPG, PNG and WebP images. Free, private, and processed in your browser.",
    h1: "Remove EXIF Data & GPS Metadata from Photos",
    intro: "Remove GPS location, camera details and other embedded information from your photo. Everything runs on your device.",
    uploadHeading: "Choose a photo to remove metadata",
    content: {
      whatItDoes: "Remove supported photo details without recompressing the image. The downloaded copy keeps its format, dimensions and transparency.",
      bestFor: "Photos you want to share without embedded location, camera details, captions or editing information.",
      privacy: "Your photo and its metadata stay in your browser. They are not uploaded or included in product analytics.",
      steps: [
        "Choose one JPG, PNG or WebP photo from your device.",
        "Review the information found, then select Remove metadata.",
        "Download the cleaned copy. Your original file stays unchanged.",
      ],
      limitations: [
        "Supports still JPG, PNG and WebP images up to 25 MB and 24 megapixels, with a maximum of 12,000 pixels on either side. HEIC, GIF and animated images are not supported.",
        "Colour profiles are kept by default and can contain descriptive text. You can remove them too, but colours may change. Display orientation and rendering settings are retained.",
        "Metadata removal does not hide visible text, faces or landmarks, remove watermarks embedded in pixels, or make a photo anonymous.",
      ],
      faqs: [
        { question: "How do I remove metadata from a photo?", answer: "Choose your photo, review the detected information, select Remove metadata and download the cleaned copy. It is free and does not require an account." },
        { question: "Does this remove GPS location and EXIF data?", answer: "It removes supported EXIF photo details, including GPS tags, camera information and embedded previews. A minimal orientation tag is kept when needed to display the photo correctly." },
        { question: "Will removing metadata reduce photo quality?", answer: "The picture data is copied without recompression. Dimensions, transparency and display orientation stay the same. Colour profiles are kept by default; removing them with the optional control may change colours." },
        { question: "Can I remove photo metadata on my phone?", answer: "Yes. Open this page in a modern mobile browser, select a supported photo and download the cleaned copy. iPhone HEIC files need to be converted to JPG first." },
        { question: "Does this remove visible watermarks or SynthID?", answer: "No. Visible watermarks and invisible signals embedded in image pixels are separate from file metadata. This tool leaves the picture data unchanged." },
        { question: "Is the photo uploaded, and what happens to the original?", answer: "The photo is read and cleaned on your device. Downloading creates a new file called photo-clean. Your original is not changed, and closing the page clears the working copy from the tool." },
        { question: "How can I verify the metadata is really gone?", answer: "Open the downloaded copy in the EXIF viewer on this site and confirm that no GPS, camera or file information tags are listed. The check runs in your browser too, so the cleaned copy is not uploaded anywhere for verification." },
      ],
    },
    indexable: true,
  },
  {
    slug: "exif-viewer",
    kind: "task",
    family: "privacy",
    operation: "metadata-viewer",
    title: "EXIF Data Viewer - Inspect Photo Metadata Online",
    seoTitle: "Free EXIF Viewer - View Photo Metadata Online | SafeImageTools",
    cardTitle: "EXIF Viewer",
    cardDescription: "View the EXIF, GPS, camera and editing details stored inside a photo. Read-only and processed in your browser.",
    description: "View the EXIF, GPS, camera, lens and editing metadata stored in a JPG, PNG or WebP photo. Free, read-only, and processed entirely in your browser.",
    h1: "View Photo EXIF and Metadata Online",
    intro: "Inspect the details hidden inside a photo, including camera settings, dates, GPS coordinates and editing history. Everything runs on your device and the file is never changed.",
    uploadHeading: "Choose a photo to view metadata",
    content: {
      whatItDoes: "Read the camera, lens, date, location and editing information stored inside a photo and list every supported field by category. The image is opened for reading only, so nothing is rewritten or re-encoded.",
      bestFor: "Checking what a photo reveals before you share it, or confirming the camera settings and location recorded by a phone or camera.",
      privacy: "Your photo and its metadata stay in your browser and are never uploaded. GPS coordinates and other values appear only on this page and are not sent to analytics.",
      steps: [
        "Choose one JPG, PNG or WebP photo from your device.",
        "Read the grouped details, including camera, date, GPS and editing fields.",
        "Open the metadata remover if you want to share a copy without these details.",
      ],
      limitations: [
        "Supports still JPG, PNG and WebP images up to 25 MB and 24 megapixels, with a maximum of 12,000 pixels on either side. HEIC, GIF and animated images are not supported.",
        "Only metadata stored in the file is listed. Details that apps add to a shared copy, or that were already stripped before the photo was saved, cannot be displayed.",
        "Very large or unusual metadata blocks are summarized rather than listed field by field.",
      ],
      faqs: [
        { question: "How do I view the EXIF data in a photo?", answer: "Choose a JPG, PNG or WebP photo and the viewer lists the supported EXIF, GPS, XMP and IPTC fields it finds, grouped by category. No account is needed." },
        { question: "Is my photo uploaded to read its metadata?", answer: "No. The file is read on your device in a browser worker and is never sent to a server. GPS coordinates and other values stay on this page and are not included in analytics." },
        { question: "Does the EXIF viewer change my photo?", answer: "No. This page is read-only, so it never edits or re-saves the image. To remove the details, open the metadata remover to create a separate cleaned copy." },
        { question: "Why does a photo show no metadata?", answer: "Many apps strip metadata when you share, screenshot or export an image, and messaging services often remove it automatically. A photo can also be saved without any embedded details." },
        { question: "Which metadata can I see?", answer: "Supported fields include camera make and model, lens, exposure, aperture, ISO, dates, orientation, GPS coordinates and altitude, author, captions, comments and editing software when they are present." },
        { question: "Can I see the GPS location of a photo?", answer: "If the file contains GPS tags, the viewer shows the latitude, longitude and altitude under the location group. You can then remove that location from a shared copy with the metadata remover." },
      ],
    },
    indexable: true,
  },
  {
    slug: "editor",
    kind: "editor",
    family: "editor",
    operation: "editor",
    title: "Online Image Editor - Edit Images for Free",
    cardTitle: "Image Editor",
    cardDescription: "Edit, crop, filter, draw on, and add text to JPG, PNG, and WebP images.",
    description:
      "Edit images online for free without uploading them. Crop, adjust, filter, draw, add text, and download as PNG, JPG, or WebP.",
    h1: "Edit images online for free",
    intro:
      "Crop, adjust, filter, draw, and add text in one editor.",
    uploadHeading: "Choose an image to start editing",
    activeTool: "select",
    content: {
      whatItDoes:
        "Open an image, make your edits, and download the finished file when it looks right.",
      bestFor:
        "Quick everyday edits when you need crop, adjustment, filter, text, and drawing tools in one place.",
      privacy:
        "Your image is processed in your browser and is not uploaded to our servers.",
      steps: [
        "Choose an image from your device.",
        "Use the editing controls to crop, adjust, filter, draw, or add text.",
        "Download the finished image as PNG, JPG, or WebP.",
      ],
      limitations: [
        "The editor handles everyday image edits in your browser. It does not support layered PSD-style projects.",
        "The original image stays in the browser while the editing session is open; exporting downloads a new file.",
      ],
      faqs: [
        {
          question: "Do I need to upload my image?",
          answer:
            "No. Your image stays on your device while you edit it.",
        },
        {
          question: "Which formats can I export?",
          answer: "You can download the edited image as PNG, JPG, or WebP.",
        },
      ],
    },
    indexable: true,
  },
  {
    slug: "compress-image",
    kind: "parent",
    family: "compression",
    operation: "compression",
    title: "Compress Image Online – Free KB Compressor",
    seoTitle: "Compress Image Online – Free KB Compressor | SafeImageTools",
    cardTitle: "Compress Image",
    cardDescription: "Compress PNG, JPG, and WebP images, compare file sizes, or target a smaller file in KB.",
    description:
      "Compress an image online or reduce it to a specific file size in KB. Keep the highest practical quality while processing the image in your browser.",
    h1: "Compress Images Online to a Target KB Size",
    intro:
      "Reduce an image to a smaller file size or choose a specific KB limit.",
    uploadHeading: "Choose an image to compress",
    activeTool: "compress",
    focus: { allowedTools: ["compress"] },
    content: {
      whatItDoes:
        "Reduce the file size while keeping the original format, then review the result before downloading. Small limits may reduce image dimensions.",
      bestFor:
        "Upload limits, forms, email attachments, websites, and smaller image storage or downloads.",
      privacy:
        "Your image is processed locally in your browser and is not uploaded to us.",
      steps: [
        "Select an image from your device.",
        "Choose a target in KB. Keep the original JPG, PNG, or WebP format.",
        "Compress the image, review the before-and-after size, and download it.",
      ],
      limitations: [
        "JPG, PNG and WebP support a file-size target. PNG may need smaller dimensions to reach it.",
        "Very small limits can require reducing pixel dimensions, and lossy compression can reduce visual quality.",
      ],
      faqs: [
        {
          question: "How do I compress an image to 100 KB?",
          answer:
            "Select your image, choose the 100 KB preset, keep the source format, and compress it. The result will be at or below 100 KB when the target is achievable without making the image too small.",
        },
        {
          question: "Can I choose the exact file-size limit?",
          answer:
            "Yes. Choose 20 KB, 50 KB, 100 KB, 200 KB, 500 KB, or 1 MB, or enter a custom target of at least 5 KB. The downloaded result never exceeds the selected limit.",
        },
        {
          question: "Does compressing an image reduce quality?",
          answer:
            "JPEG and WebP compression can reduce visual quality. The compressor searches for the highest practical quality that stays within your chosen file-size limit.",
        },
        {
          question: "Does compression change image dimensions?",
          answer:
            "Dimensions stay the same whenever quality reduction alone can reach the target. If the limit is very small, the compressor may reduce dimensions and preserves the aspect ratio.",
        },
        {
          question: "Which output formats can I use?",
          answer:
            "The download keeps the original JPG, PNG or WebP format. PNG may need smaller dimensions to meet the target. JPG fills transparent pixels with white.",
        },
        {
          question: "Is my image uploaded to a server?",
          answer:
            "No. The image is read, encoded, and previewed in your browser. Image pixels and file blobs are not sent to a SafeImageTools server.",
        },
      ],
    },
    indexable: true,
  },
  {
    slug: "compress-image-to-50kb",
    kind: "task",
    family: "compression",
    operation: "compression",
    title: "Compress Image to 50KB Online",
    cardTitle: "Compress Image to 50KB",
    cardDescription: "Compress an image to 50 KB or less while keeping its original format.",
    description:
      "Compress an image to 50 KB or less in your browser. Keep its format, review the achieved size, and check any dimension changes.",
    h1: "Compress an image to 50KB or less",
    intro:
      "Compress to 50,000 bytes or less, then check the file size and output dimensions.",
    uploadHeading: "Choose an image to compress to 50KB",
    activeTool: "compress",
    focus: { allowedTools: ["compress"], compressionTargetKb: 50, compressionTargetBytes: 50_000 },
    content: {
      whatItDoes:
        "Compresses the selected image toward a 50 KB maximum while keeping its format by default, then shows the result before download.",
      bestFor:
        "Preparing an image for a form or destination with a small file-size limit when 50 KB or less is suitable.",
      privacy:
        "The image is read, compressed, and previewed locally in your browser; it is not uploaded for image processing.",
      steps: [
        "Choose an image from your device.",
        "Keep the 50 KB target; the download keeps the original JPG, PNG or WebP format.",
        "Compress the image, review its achieved size and dimensions, then download it.",
      ],
      limitations: [
        "The download keeps the original JPG, PNG or WebP format. PNG may need smaller dimensions to meet the target.",
        "A small target can reduce visual quality and, when needed, pixel dimensions. Some images may not fit the limit at the compressor's minimum dimensions.",
      ],
      faqs: [
        {
          question: "Can I choose a different target size?",
          answer:
            "Yes. Open the general image compressor to choose another preset or enter a custom target.",
        },
      ],
    },
    indexable: true,
  },
  {
    slug: "compress-image-to-100kb",
    kind: "task",
    family: "compression",
    operation: "compression",
    title: "Compress Image to 100KB Online",
    seoTitle: "Compress Image to 100KB Online | SafeImageTools",
    cardTitle: "Compress Image to 100KB",
    cardDescription: "Compress an image to 100 KB or less while keeping its original format.",
    description:
      "Reduce your image to 100 KB or less online. Compress JPG, PNG and WebP images with adjustable quality and download the result.",
    h1: "Compress Image to 100 KB Online",
    intro:
      "Compress to 100,000 bytes or less, then check the file size and output dimensions.",
    uploadHeading: "Choose an image to compress to 100KB",
    activeTool: "compress",
    focus: { allowedTools: ["compress"], compressionTargetKb: 100, compressionTargetBytes: 100_000 },
    content: {
      whatItDoes:
        "Compresses the selected image toward a 100 KB maximum while keeping its format by default, then shows the result before download.",
      bestFor:
        "Preparing an image for a form or destination with a small file-size limit when 100 KB or less is suitable.",
      privacy:
        "The image is read, compressed, and previewed locally in your browser; it is not uploaded for image processing.",
      steps: [
        "Choose an image from your device.",
        "Keep the 100 KB target; the download keeps the original JPG, PNG or WebP format.",
        "Compress the image, review its achieved size and dimensions, then download it.",
      ],
      limitations: [
        "The download keeps the original JPG, PNG or WebP format. PNG may need smaller dimensions to meet the target.",
        "A small target can reduce visual quality and, when needed, pixel dimensions. Some images may not fit the limit at the compressor's minimum dimensions.",
      ],
      faqs: [
        {
          question: "Can I choose a different target size?",
          answer:
            "Yes. Open the general image compressor to choose another preset or enter a custom target.",
        },
      ],
    },
    indexable: true,
  },
  {
    slug: "resize-image",
    kind: "parent",
    family: "resize",
    operation: "resize",
    title: "Resize Image Online for Free",
    seoTitle: "Resize Image Online for Free | SafeImageTools",
    cardTitle: "Resize Image",
    cardDescription: "Resize JPG, PNG, and WebP images to exact dimensions. Choose crop, fit, or stretch.",
    description:
      "Resize an image to exact pixel dimensions in your browser. Crop to fill, fit without cropping, or choose to stretch the image, then download PNG, JPG, or WebP.",
    h1: "Resize Images Online – Exact Pixels & Dimensions",
    intro:
      "Set the exact width and height you need, or keep the original proportions.",
    uploadHeading: "Choose an image to resize",
    activeTool: "resize",
    focus: { allowedTools: ["resize"] },
    content: {
      whatItDoes:
        "Changes the pixel width and height of an image in your browser without requiring a server upload.",
      bestFor:
        "Exact pixel requirements, smaller or larger display dimensions, square images, portrait graphics, and widescreen images.",
      privacy:
        "Your image is processed locally in your browser and is not uploaded to us.",
      steps: [
        "Select an image from your device.",
        "Set the width and height and choose how the image should fit. Keep the original format or export as JPG, PNG or WebP.",
        "Resize the image, check the exact output dimensions and proportions, and download it.",
      ],
      limitations: [
        "Making a small image much larger cannot recreate detail that was not present in the source image.",
        "Crop to fill removes edges, while Fit without cropping adds padding. Stretch is available only as an explicit choice when you want to change the image proportions.",
      ],
      faqs: [
        {
          question: "Can I resize an image to exact pixels?",
          answer:
            "Yes. Enter the exact width and height you need, or choose one of the common-size presets.",
        },
        {
          question: "How do I resize without stretching the image?",
          answer:
            "Keep aspect ratio on to link the dimensions. If you need an exact width and height with different proportions, turn it off and choose Fit without cropping or Crop to fill.",
        },
      ],
    },
    indexable: true,
  },
  {
    slug: "square-image",
    kind: "task",
    family: "resize",
    operation: "resize",
    title: "Make an Image Square",
    seoTitle: "Square Image Maker – Make Any Image Square Online",
    cardTitle: "Make an Image Square",
    cardDescription: "Fit the whole image inside a square canvas without cropping.",
    description:
      "Make an image square without cropping. Keep the whole photo, choose a size, and add white, black, or transparent padding. Free online square image maker.",
    h1: "Make an Image Square",
    intro:
      "Keep the entire image visible inside a 1:1 canvas. Nothing is cropped; white, black, or transparent padding fills any empty space.",
    uploadHeading: "Choose an image to make square",
    activeTool: "resize",
    focus: {
      allowedTools: ["resize"],
      resizeMode: "fit",
      allowedResizeModes: ["fit"],
      lockedResizeMode: "fit",
      resizeBackground: "white",
      squareOutput: true,
      defaultResizeDimensions: { width: 1080, height: 1080 },
    },
    content: {
      whatItDoes:
        "Makes a 1:1 square image by fitting the complete source inside a square canvas and adding padding where needed.",
      bestFor:
        "Profile photos, square posts, avatars, thumbnails, and upload fields that need a square image without losing any part of the original.",
      privacy:
        "Your image is fitted, resized, and exported locally in your browser; it is not uploaded to us for image processing.",
      steps: [
        "Select an image from your device.",
        "Choose a square output size. The default is 1080 × 1080, and you can enter a custom size.",
        "Choose white, black, or transparent padding when the image shape leaves empty space, then download the result.",
      ],
      limitations: [
        "The full source remains visible. When its proportions differ from a square, padding fills the unused canvas area.",
        "Transparent padding is available only for PNG and WebP output; JPEG uses a solid background.",
      ],
      faqs: [
        {
          question: "How do I make an image square without cropping it?",
          answer:
            "The square image maker fits the complete source inside a 1:1 canvas. Any unused area becomes padding instead of cutting off the image.",
        },
        {
          question: "Can I choose a custom square image size?",
          answer:
            "Yes. The default output is 1080 × 1080, and you can enter a different square size within the allowed pixel range.",
        },
        {
          question: "Can I use a transparent background?",
          answer:
            "Yes. Choose transparent padding with PNG or WebP output. JPEG cannot store transparency, so it uses a solid background.",
        },
        {
          question: "Is my image uploaded to make it square?",
          answer:
            "No. The image is processed locally in your browser and is not uploaded to a SafeImageTools image-processing server.",
        },
      ],
    },
    indexable: true,
  },
  {
    slug: "passport-size-photo",
    kind: "task",
    family: "resize",
    operation: "resize",
    title: "Passport Photo Cropper: 600 × 600 pixels",
    cardTitle: "Passport Photo Cropper",
    cardDescription: "Crop a photo to a square and export a 600 × 600 image preset.",
    description:
      "Crop a photo to a square and download a 600 × 600 image. Check your application's requirements before using this preset.",
    h1: "Crop a passport photo to 600 × 600 pixels",
    intro:
      "Position a square crop and download a 600 × 600 image. Use this preset only when your application accepts that size.",
    uploadHeading: "Choose a photo to crop and resize",
    activeTool: "crop",
    defaultState: { aspectRatio: "1:1" },
    focus: {
      allowedTools: ["crop"],
      allowedAspectRatios: ["1:1"],
      lockedAspectRatio: "1:1",
      resizeDimensions: { width: 600, height: 600 },
      resizeMode: "crop",
      allowedResizeModes: ["crop"],
      lockedResizeMode: "crop",
      resizeBackground: "white",
      squareOutput: true,
      continueAfterCrop: true,
    },
    content: {
      whatItDoes:
        "Lets you reposition a 1:1 crop and then export the selected photo at a 600 × 600 pixel image preset.",
      bestFor:
        "Cropping and resizing a photo that already meets the receiving authority's requirements.",
      privacy:
        "The photo is decoded, cropped, resized, and exported locally in your browser; it is not uploaded for image processing.",
      steps: [
        "Check the current requirements from the authority that will receive your photo.",
        "Choose a photo, move the square frame, and apply the crop when the visible area looks right.",
        "Review the 600 × 600 image result, then download it.",
      ],
      limitations: [
        "Passport photo requirements vary by country. This tool crops and resizes a square photo; it does not check a country’s rules.",
        "The tool does not verify pose, facial dimensions, lighting, expression, background compliance, edits, or acceptance by an issuing authority.",
      ],
      faqs: [
        {
          question: "Is this a passport photo validator?",
          answer:
            "No. It only helps crop and size a photo. Check the current rules from the authority receiving the application before submitting it.",
        },
        {
          question: "Is 600 × 600 a universal passport-photo requirement?",
          answer:
            "No. 600 × 600 is this tool's convenient digital output preset, not a universal requirement. Requirements vary by country and application.",
        },
        {
          question: "Can I move the crop before exporting?",
          answer:
            "Yes. Drag the locked square crop frame to choose the visible area, then apply the crop and continue to the fixed output step.",
        },
        {
          question: "Does this tool change the photo background?",
          answer:
            "No. It does not remove or replace backgrounds. Use a photo that already meets the receiving authority's background rules.",
        },
        {
          question: "Which official U.S. requirements should I check?",
          answer:
            "Review the current Passport Photos guidance from the U.S. Department of State before submitting a U.S. passport application.",
        },
        {
          question: "Is my passport photo uploaded?",
          answer:
            "No. The image stays in your browser while the crop and resize are processed locally.",
        },
      ],
    },
    indexable: true,
  },
  {
    slug: "passport-photo-maker",
    kind: "task",
    family: "resize",
    operation: "passport",
    title: "Passport Photo Maker: Print Sheets at 300 PPI",
    cardTitle: "Passport Photo Maker",
    cardDescription: "Crop a photo to a print size and lay out a 4 × 6 in or A4 sheet at 300 PPI.",
    description:
      "Crop a photo to a passport print size and lay out a 4 × 6 in or A4 sheet at 300 PPI. Set the copies, margins and spacing, then download.",
    h1: "Make a passport photo print sheet",
    intro:
      "Choose a print size, position the crop, and fill a sheet with as many copies as genuinely fit. Print at 100% and cut along the guides.",
    uploadHeading: "Choose a photo for your print sheet",
    content: {
      whatItDoes:
        "Crops a photo to a chosen print size at 300 PPI and arranges as many copies as the selected sheet can hold, with optional cut guides.",
      bestFor:
        "Preparing a photo at a set physical size, such as 35 × 45 mm or 2 × 2 in, on 4 × 6 in photo paper or A4.",
      privacy:
        "Your photo is decoded, cropped and combined into a sheet inside your browser. Nothing is uploaded, and no file name or image data is sent to analytics.",
      steps: [
        "Choose a photo, then pick a print size or enter your own width and height in millimetres.",
        "Move and zoom the crop frame until the part you want sits inside it.",
        "Pick the sheet, copy count, margins and spacing, then download the single photo or the full sheet.",
      ],
      limitations: [
        "The file is produced at the size you choose, but the printer still decides the final result. Print at 100% with fit-to-page turned off, then measure the first copy.",
        "The presets are physical print sizes only. This tool does not check any government's passport rules and does not assess head position, background or expression.",
        "The 300 PPI value is stored in the file as print metadata. Many printers and print services ignore it, so also check the pixel dimensions of the export.",
      ],
      faqs: [
        {
          question: "How do I make a passport photo print sheet?",
          answer:
            "Choose a photo, pick a print size such as 35 × 45 mm or 2 × 2 in, position the crop, then choose the sheet and copy count before downloading.",
        },
        {
          question: "Which sheet sizes can I use?",
          answer:
            "4 × 6 in photo paper and A4. Both are produced at 300 PPI, which is 1200 × 1800 pixels and 2480 × 3508 pixels.",
        },
        {
          question: "What happens if the copies I ask for do not fit?",
          answer:
            "The sheet is filled with as many copies as it holds and the real number is reported. Copies are never stretched, cropped or overlapped to reach a requested count.",
        },
        {
          question: "Does this tool check passport requirements?",
          answer:
            "No. The presets are physical print sizes only. Check the receiving authority's current rules for head position, background and expression.",
        },
        {
          question: "Why is my print not the size I chose?",
          answer:
            "Most printers and print dialogs scale to fit the page. Turn off fit-to-page, print at 100%, then measure the first copy with a ruler.",
        },
        {
          question: "Is my photo uploaded?",
          answer:
            "No. The crop, the sheet layout and both exports are built locally in your browser.",
        },
      ],
    },
    indexable: true,
  },
  {
    slug: "resize-image-1080x1080",
    kind: "task",
    family: "resize",
    operation: "resize",
    title: "Resize Image to 1080x1080 Online",
    cardTitle: "Resize to 1080 × 1080",
    cardDescription: "Create an exact 1080 × 1080 square image and download it as PNG, JPG, or WebP.",
    description:
      "Resize an image to exactly 1080 × 1080 pixels online for free. Process it in your browser and download the square image as PNG, JPG, or WebP.",
    h1: "Resize an image to 1080 × 1080",
    intro:
      "Create an image with an exact 1080 × 1080 pixel output.",
    uploadHeading: "Choose an image for 1080 × 1080",
    activeTool: "resize",
    focus: {
      allowedTools: ["resize"],
      resizeDimensions: { width: 1080, height: 1080 },
    },
    content: {
      whatItDoes:
        "Creates a new image whose output canvas is exactly 1080 pixels wide and 1080 pixels high.",
      bestFor:
        "Forms, upload fields, or designs that need a 1080 × 1080 pixel square image.",
      privacy:
        "The 1080 × 1080 resize runs locally in your browser without uploading the source image to a SafeImageTools server.",
      steps: [
        "Select an image from your device.",
        "The resized file keeps the original JPG, PNG, or WebP format.",
        "Resize to 1080 × 1080, verify the dimensions, and download the result.",
      ],
      limitations: [
        "The default fit behavior keeps the full image and adds padding when proportions differ. Use the 1:1 crop tool first if you want to choose which area stays visible instead.",
      ],
      faqs: [
        {
          question: "Will the output be exactly 1080 × 1080 pixels?",
          answer: "Yes. This focused page fixes the output canvas at exactly 1080 × 1080 pixels.",
        },
      ],
    },
    indexable: false,
  },
  {
    slug: "resize-image-1080x1920",
    kind: "task",
    family: "resize",
    operation: "resize",
    title: "Resize Image to 1080x1920 Online",
    cardTitle: "Resize to 1080 × 1920",
    cardDescription: "Create an exact 1080 × 1920 vertical image and download it as PNG, JPG, or WebP.",
    description:
      "Resize an image to exactly 1080 × 1920 pixels online. Create the tall output in your browser and download it as PNG, JPG, or WebP.",
    h1: "Resize an image to 1080 × 1920",
    intro:
      "Create an exact 1080 × 1920 pixel vertical image.",
    uploadHeading: "Choose an image for 1080 × 1920",
    activeTool: "resize",
    focus: {
      allowedTools: ["resize"],
      resizeDimensions: { width: 1080, height: 1920 },
    },
    content: {
      whatItDoes:
        "Creates a new vertical image that is exactly 1080 pixels wide and 1920 pixels high.",
      bestFor:
        "Vertical designs or uploads that need exactly 1080 × 1920 pixels.",
      privacy:
        "The exact-size resize runs in your browser and the selected image is not uploaded to a SafeImageTools server.",
      steps: [
        "Select an image from your device.",
        "Choose PNG, JPEG, or WebP output.",
        "Resize to 1080 × 1920, check the exact result, and download it.",
      ],
      limitations: [
        "The default fit behavior keeps the full image and adds padding when proportions differ. Use the 9:16 crop tool first when you want to choose the visible area instead.",
      ],
      faqs: [
        {
          question: "Will the image be exactly 1080 × 1920 pixels?",
          answer: "Yes. The output dimensions on this page are fixed to exactly 1080 × 1920 pixels.",
        },
      ],
    },
    indexable: true,
  },
  {
    slug: "resize-image-1920x1080",
    kind: "task",
    family: "resize",
    operation: "resize",
    title: "Resize Image to 1920x1080 Online",
    cardTitle: "Resize to 1920 × 1080",
    cardDescription: "Create an exact 1920 × 1080 widescreen image and download it as PNG, JPG, or WebP.",
    description:
      "Resize an image to exactly 1920 × 1080 pixels online for free. Create the widescreen output locally and download PNG, JPG, or WebP.",
    h1: "Resize an image to 1920 × 1080",
    intro:
      "Create an exact 1920 × 1080 pixel widescreen image.",
    uploadHeading: "Choose an image for 1920 × 1080",
    activeTool: "resize",
    focus: {
      allowedTools: ["resize"],
      resizeDimensions: { width: 1920, height: 1080 },
    },
    content: {
      whatItDoes:
        "Creates a new widescreen image that is exactly 1920 pixels wide and 1080 pixels high.",
      bestFor:
        "Displays, upload fields, presentations, or thumbnails that need exactly 1920 × 1080 pixels.",
      privacy:
        "The selected image is resized locally in your browser and is not uploaded to a SafeImageTools server.",
      steps: [
        "Select an image from your device.",
        "Choose PNG, JPEG, or WebP for the output.",
        "Resize to 1920 × 1080, verify the dimensions, and download the result.",
      ],
      limitations: [
        "The default fit behavior keeps the full image and adds padding when proportions differ. Use the 16:9 crop tool first when you want to choose the visible widescreen area instead.",
      ],
      faqs: [
        {
          question: "Will the result be exactly 1920 × 1080 pixels?",
          answer: "Yes. This page fixes the output canvas at exactly 1920 × 1080 pixels.",
        },
      ],
    },
    indexable: true,
  },
  {
    slug: "resize-image-512x512",
    kind: "task",
    family: "resize",
    operation: "resize",
    title: "Resize Image to 512x512 Online",
    cardTitle: "Resize to 512 × 512",
    cardDescription: "Create an exact 512 × 512 square image and download it as PNG, JPG, or WebP.",
    description:
      "Resize an image to exactly 512 × 512 pixels online for free. Process the square output locally and download it as PNG, JPG, or WebP.",
    h1: "Resize an image to 512 × 512",
    intro:
      "Create an image with an exact 512 × 512 pixel output.",
    uploadHeading: "Choose an image for 512 × 512",
    activeTool: "resize",
    focus: {
      allowedTools: ["resize"],
      resizeDimensions: { width: 512, height: 512 },
    },
    content: {
      whatItDoes:
        "Creates a new square image whose output dimensions are exactly 512 pixels by 512 pixels.",
      bestFor:
        "Icons, avatars, or upload fields that need exactly 512 × 512 pixels.",
      privacy:
        "The 512 × 512 resize is processed locally in your browser without uploading the image to a SafeImageTools server.",
      steps: [
        "Select an image from your device.",
        "Choose PNG, JPEG, or WebP output.",
        "Resize to 512 × 512, verify the output size, and download the image.",
      ],
      limitations: [
        "The default fit behavior keeps the full image and adds padding when proportions differ. Use the 1:1 crop tool first to select a square area instead.",
      ],
      faqs: [
        {
          question: "Will the output be exactly 512 × 512 pixels?",
          answer: "Yes. This focused page always creates a 512 × 512 pixel output canvas.",
        },
      ],
    },
    indexable: false,
  },
  {
    slug: "gta-6-wallpaper-maker",
    kind: "task",
    family: "gaming",
    operation: "gta-wallpaper",
    title: "GTA 6 Wallpaper Maker with Ready-Made Art",
    seoTitle:
      "GTA 6 Wallpaper Maker for Phone & 4K | SafeImageTools",
    cardTitle: "GTA 6 Wallpaper Maker",
    cardDescription: "Build a phone, desktop or ultrawide wallpaper from original GTA-inspired art or your own screenshot, with overlays and inner shadows.",
    description:
      "Make a GTA 6 wallpaper in 4K, phone, or desktop sizes like 1920×1080. Pick art or upload your screenshot, add overlays, and export JPG or PNG.",
    h1: "Make a GTA 6 wallpaper",
    intro:
      "Pick your screen, choose original GTA-inspired artwork or your own screenshot, then frame, darken, shade and layer it before exporting at the exact device resolution.",
    uploadHeading: "Choose an image to make a GTA 6 wallpaper",
    content: {
      whatItDoes:
        "Builds a wallpaper on a canvas at a preset phone, tablet or desktop resolution, or at custom dimensions. You can use the built-in library of original GTA-inspired art, upload your own screenshot, zoom and pan the frame, darken the image, add a coloured inner shadow, and stack up to 12 cut-out or image overlays.",
      bestFor:
        "Players who want a themed phone lock screen, desktop background or ultrawide wallpaper without opening a design app, and who want to start from ready-made art or their own captures.",
      privacy:
        "Your screenshots and overlays are processed locally in your browser and are not uploaded to a SafeImageTools server.",
      steps: [
        "Choose a screen size (phone, tablet, desktop, ultrawide, or a custom width and height between 320 and 7680 pixels).",
        "Pick a piece from the original GTA-inspired art library, or upload your own screenshot. Use the search and category filters to narrow the library.",
        "Drag to frame the image and scroll or use the zoom slider. Add darkening and an inner shadow if you want text to sit over the wallpaper.",
        "Add cut-outs, logos or other images as overlays. Each overlay can be moved, resized, faded, reordered, given a coloured glow or centred.",
        "Download the finished wallpaper as JPG or PNG at the exact export resolution.",
      ],
      limitations: [
        "The built-in art library is original, procedurally generated GTA-inspired artwork. It does not contain Rockstar Games artwork, screenshots, logos or promotional material.",
        "You can place at most 12 overlays on one wallpaper.",
        "Upscaling a low-resolution screenshot cannot add detail that the original capture did not contain.",
      ],
      faqs: [
        {
          question: "How do I get a GTA 6 wallpaper on my PS5?",
          answer:
            "Export a 1920 × 1080 wallpaper here, then set it from your PS5: transfer the file on a USB drive (Media Gallery) or download it in the PS5 browser, then choose it under Settings › Appearance › Background. This tool makes original art and your own screenshots. For official artwork, use Rockstar's press releases.",
        },
        {
          question: "What size should a GTA 6 wallpaper be?",
          answer:
            "Match your screen. The presets cover iPhone and Android phones, tablets, 1080p, 1440p, 4K, MacBook, Steam Deck, ultrawide and super ultrawide. Custom sizes from 320 to 7680 pixels are supported.",
        },
        {
          question: "Can I download official GTA 6 wallpapers here?",
          answer:
            "No. This is a maker, not a gallery. The built-in library is original generated art, and you can bring your own screenshot. SafeImageTools does not host or distribute Rockstar Games artwork.",
        },
        {
          question: "Can I use my own screenshot as the background?",
          answer:
            "Yes. Upload a PNG, JPG, WebP, AVIF or GIF capture, then drag and zoom to frame it. The same canvas renderer exports it at the chosen wallpaper resolution.",
        },
        {
          question: "What do the overlay controls do?",
          answer:
            "Each overlay has size, opacity and glow controls. You can drag it directly on the canvas, centre it, move it up or down the layer stack, or remove it. Cut-outs include transparent GTA-inspired marks, cars, palms and characters.",
        },
        {
          question: "Is SafeImageTools affiliated with Rockstar Games?",
          answer:
            "No. SafeImageTools is an independent browser utility. Grand Theft Auto and GTA are trademarks of Take-Two Interactive and Rockstar Games, which does not sponsor or endorse this tool.",
        },
      ],
    },
    indexable: true,
  },
  {
    slug: "gta-6-thumbnail-maker",
    kind: "editor",
    family: "gaming",
    operation: "gta-thumbnail",
    title: "GTA 6 Thumbnail Maker with Eight Looks",
    seoTitle:
      "GTA 6 YouTube Thumbnail Maker, 1280×720 | SafeImageTools",
    cardTitle: "GTA 6 Thumbnail Maker",
    cardDescription: "Make GTA 6 thumbnails in eight art-directed looks for YouTube and TikTok, with headline text, badges and transparent cut-outs.",
    description:
      "Make a GTA 6 YouTube thumbnail from ready-made templates. Add your title, badge and cut-out, then export a 1280×720 PNG or JPG for free, right in your browser.",
    h1: "Make a GTA 6 thumbnail",
    intro:
      "Choose one of eight looks, add your headline, badge and cut-out, then export a finished YouTube 1280 × 720 or TikTok 1080 × 1920 thumbnail.",
    uploadHeading: "Choose an image for a GTA 6 YouTube thumbnail",
    content: {
      whatItDoes:
        "Renders a thumbnail on a canvas with eight art-directed looks, automatic headline sizing and wrapping, an optional second line, badge, gameplay screenshot and transparent cut-out. YouTube is 1280 × 720; TikTok is 1080 × 1920. Export as PNG or JPG.",
      bestFor:
        "YouTubers, streamers and clip channels turning their own GTA 6 gameplay into click-ready thumbnails without a separate design app.",
      privacy:
        "Your screenshot and cut-out are edited locally in your browser and are never uploaded to a SafeImageTools server.",
      steps: [
        "Choose YouTube or TikTok, then pick one of the eight looks: Viral, Wanted, Neon Sunset, Ocean Drive, Cover Art, Heist Plan, Postcards or Pure Logo.",
        "Type a headline and an optional second line. The canvas fits the type to the frame automatically. Add a short badge if the look needs one.",
        "Optionally upload a gameplay screenshot as the backdrop and a transparent PNG cut-out to place beside the title.",
        "On YouTube, switch the title side left or right; turn the site credit on or off.",
        "Download the finished thumbnail as PNG or JPG.",
      ],
      limitations: [
        "The headline font is Anton (SIL Open Font License), an independent stand-in for the proprietary display font used by other GTA thumbnail tools.",
        "The export is 1280 × 720 for YouTube. YouTube accepts larger files, but this size is the platform minimum and keeps text sharp at normal viewing size.",
        "Cut-outs work best with a transparent-background PNG of your subject. Use the background remover first if needed.",
        "The looks and layouts are our own implementation. No Rockstar Games artwork or proprietary template files are included.",
      ],
      faqs: [
        {
          question: "What size is a YouTube thumbnail?",
          answer:
            "1280 × 720 pixels (16:9) and under 2 MB, as JPG, PNG, or GIF. This maker exports exactly 1280 × 720, and the TikTok canvas switches to 1080 × 1920.",
        },
        {
          question: "What are YouTube's thumbnail requirements?",
          answer:
            "YouTube recommends 1280 × 720 minimum, a 16:9 ratio and a file under 2 MB for thumbnails. The PNG and JPG exports here are 1280 × 720 and meet that ratio.",
        },
        {
          question: "Which look should I use?",
          answer:
            "Viral and Pure Logo are the loudest. Neon Sunset and Ocean Drive suit night city and beach scenes. Wanted and Postcards work for comedic or retro videos. Cover Art and Heist Plan put the headline on a printed plate.",
        },
        {
          question: "How do I add a cut-out of my character?",
          answer:
            "Export a PNG with a transparent background (the background remover works here), then upload it in the Cut-out slot. On YouTube it sits on the opposite side from the title.",
        },
        {
          question: "Can I make TikTok thumbnails too?",
          answer:
            "Yes. Switch the format to TikTok and the canvas becomes 1080 × 1920 with the title centred and the cut-out along the bottom half.",
        },
        {
          question: "Is this an official GTA 6 tool?",
          answer:
            "No. SafeImageTools is an independent utility and is not affiliated with, sponsored, or endorsed by Rockstar Games or Take-Two Interactive. You supply your own screenshots.",
        },
      ],
    },
    indexable: true,
  },
  {
    slug: "gta-6-screenshot-compressor",
    kind: "task",
    family: "gaming",
    operation: "compression",
    title: "GTA 6 Screenshot Compressor",
    seoTitle:
      "GTA 6 Screenshot Compressor, KB and MB | SafeImageTools",
    cardTitle: "GTA 6 Screenshot Compressor",
    cardDescription: "Compress GTA 6 gameplay screenshots to a chosen KB or MB target in your browser.",
    description:
      "Compress GTA 6 screenshots to an exact target such as 1 MB, 100 KB, or 50 KB without losing quality. Everything runs in your browser.",
    h1: "Compress a GTA 6 screenshot",
    intro:
      "4K gameplay captures are huge. Set a file-size target and download a smaller copy without uploading it anywhere.",
    uploadHeading: "Choose an image to compress for GTA 6",
    activeTool: "compress",
    focus: { allowedTools: ["compress"] },
    content: {
      whatItDoes:
        "Reduces a screenshot's file size toward a target you choose, lowering JPEG quality first and only scaling dimensions down if the target cannot be met otherwise.",
      bestFor:
        "Sharing GTA 6 screenshots on Discord, Reddit, forums, or messaging apps that reject oversized image files.",
      privacy:
        "Your screenshot is compressed locally in your browser and is never uploaded to a SafeImageTools server.",
      steps: [
        "Select a gameplay screenshot from your device.",
        "Enter a file-size target or pick a preset. 8 MB is a safe fit for the 20 MB Discord upload limit with room to spare.",
        "Compress the image, check the actual output size, and download the result.",
      ],
      limitations: [
        "PNG targets cannot be tuned with lossy quality, so very small PNG limits may be unattainable and are reported honestly.",
        "Compression cannot keep dimensions untouched when a very small target requires scaling.",
        "This tool does not re-encode Rockstar Games artwork; it works with your own captures.",
      ],
      faqs: [
        {
          question: "How do I compress an image without losing quality?",
          answer:
            "Set a target size and let the compressor re-encode at the highest quality that fits. Modern JPEG and WebP encoders keep screenshots visually identical at a fraction of the file size; artifacts only appear at aggressive targets.",
        },
        {
          question: "How do I compress a screenshot to 1 MB?",
          answer:
            "Enter 1000 KB as the target. The compressor automatically finds the quality level that lands at or under 1 MB, and the same works for 100 KB or any custom value.",
        },
        {
          question: "How much can a 4K GTA 6 screenshot be compressed?",
          answer:
            "A 3840 × 2160 capture is typically several MB as PNG. Compressing to a 1–8 MB JPG target keeps most of the visible detail; smaller targets reduce dimensions.",
        },
        {
          question: "Is my screenshot uploaded anywhere?",
          answer:
            "No. Compression runs entirely in your browser. The file never leaves your device.",
        },
      ],
    },
    indexable: true,
  },
  {
    slug: "discord-image-compressor",
    kind: "task",
    family: "gaming",
    operation: "compression",
    title: "Discord Image Compressor",
    seoTitle:
      "Discord Image Compressor for 8MB Uploads | SafeImageTools",
    cardTitle: "Discord Image Compressor",
    cardDescription: "Compress images for Discord with 5 MB, 8 MB, 10 MB, and 20 MB targets or a custom limit.",
    description:
      "Compress images under Discord's 8 MB upload limit. Pick 8 MB, 10 MB, or a custom target, keep quality high, and compress in your browser.",
    h1: "Compress an image for Discord",
    intro:
      "Pick a 5, 8, 10, or 20 MB target or type any custom limit and get a Discord-ready file.",
    uploadHeading: "Choose an image to compress for Discord",
    activeTool: "compress",
    focus: { allowedTools: ["compress"] },
    content: {
      whatItDoes:
        "Compresses an image toward a selectable megabyte target so it fits Discord upload limits without an external app.",
      bestFor:
        "Screenshots, clips-as-images, memes, and artwork that need to fit Discord's free-tier upload limits.",
      privacy:
        "Compression happens locally in your browser; the image is not uploaded to a SafeImageTools server.",
      steps: [
        "Select an image from your device.",
        "Pick a 5 MB, 8 MB, 10 MB, or 20 MB preset, or enter a custom limit. Check Discord's current limits for your account tier before relying on the maximum.",
        "Compress, review the actual size and quality, and download.",
      ],
      limitations: [
        "The presets are user-selectable convenience targets, not verified Discord account-tier maximums. Verify current limits in Discord's help center.",
        "PNG output cannot always reach small targets without scaling; the tool reports the real size honestly.",
      ],
      faqs: [
        {
          question: "How do I compress an image for Discord?",
          answer:
            "Pick the 8 MB preset (or 10 MB / 100 MB if you have Nitro), upload your image, and download the compressed copy. It is ready to attach immediately, with no app and no upload to our servers.",
        },
        {
          question: "What is Discord's upload limit?",
          answer:
            "Discord's free-tier limit has changed over time and is currently around 20 MB, with higher limits on paid tiers. Because limits change, treat the presets as convenient targets and check Discord's own documentation for the current maximum.",
        },
        {
          question: "Why keep a 10 MB preset if Discord allows more?",
          answer:
            "Smaller files upload faster on slow connections, use less of a server's storage, and leave headroom under any limit. The preset is a choice, not a claim about Discord.",
        },
        {
          question: "Does this work for Nitro users too?",
          answer:
            "Yes. Enter any custom limit up to the tool's range; the compressor does not depend on your Discord plan.",
        },
      ],
    },
    indexable: true,
  },
  {
    slug: "4k-screenshot-resizer",
    kind: "task",
    family: "gaming",
    operation: "resize",
    title: "4K Screenshot Resizer",
    seoTitle:
      "4K Screenshot Resizer to 1080p or Custom | SafeImageTools",
    cardTitle: "4K Screenshot Resizer",
    cardDescription: "Resize 4K gaming screenshots to 1080p, 1440p, or custom dimensions with crop or fit modes.",
    description:
      "Resize a 4K screenshot to 1920×1080 or any custom size without losing quality. Crop to fill or keep the whole frame, free in your browser.",
    h1: "Resize a 4K screenshot",
    intro:
      "Turn 3840 × 2160 captures into 1080p, 1440p, or any custom size for uploads and thumbnails.",
    uploadHeading: "Choose an image to resize from 4K",
    activeTool: "resize",
    focus: {
      allowedTools: ["resize"],
      resizeMode: "crop",
      allowedResizeModes: ["crop", "fit"],
      defaultResizeDimensions: { width: 1920, height: 1080 },
    },
    content: {
      whatItDoes:
        "Resizes a 4K capture to a chosen target. Crop to fill keeps the sharpest central area; fit preserves the entire frame with padding.",
      bestFor:
        "Preparing gameplay screenshots for social media, forums, and video thumbnails where a 4K original is too large.",
      privacy:
        "The resize runs locally in your browser and the screenshot is not uploaded to us.",
      steps: [
        "Select a 4K screenshot from your device.",
        "Choose 1920 × 1080, 2560 × 1440, or custom dimensions, then crop to fill or fit.",
        "Download the resized image as PNG, JPG, or WebP.",
      ],
      limitations: [
        "Downscaling a 4K capture keeps detail well, but the tool does not upscale smaller screenshots to 4K with invented detail.",
        "Crop to fill trims edges when the target ratio differs from the source.",
      ],
      faqs: [
        {
          question: "How do I resize a screenshot?",
          answer:
            "Upload it, choose a preset like 1920 × 1080 or type custom dimensions, and export. The resizer runs locally in your browser, so it works the same on Windows, macOS, and phones.",
        },
        {
          question: "How do I resize a screenshot without losing quality?",
          answer:
            "Downscaling a 4K screenshot to 1080p keeps detail because pixels are merged, not stretched. Export as PNG for pixel-perfect output, or high-quality JPG for a smaller file.",
        },
        {
          question: "Should I resize my 4K screenshot to 1080p?",
          answer:
            "For sharing, 1080p files upload faster and look sharp on most screens. Keep the 4K original if you plan to print or crop heavily later.",
        },
      ],
    },
    indexable: true,
  },
  {
    slug: "gaming-screenshot-enhancer",
    kind: "task",
    family: "gaming",
    operation: "adjustment",
    title: "Gaming Screenshot Enhancer",
    seoTitle:
      "Gaming Screenshot Enhancer, Brighten Sharpen | SafeImageTools",
    cardTitle: "Gaming Screenshot Enhancer",
    cardDescription: "Brighten, sharpen, and add punch to gameplay screenshots with manual adjustments.",
    description:
      "Enhance dark or flat gaming screenshots with brightness, contrast, and sharpness sliders. Fix night scenes in your browser for free, with no AI upload.",
    h1: "Enhance a gaming screenshot",
    intro:
      "Rescue dark night scenes and flat colors with manual brightness, contrast, and sharpness controls.",
    uploadHeading: "Choose an image to enhance for gaming",
    activeTool: "adjustments",
    focus: {
      allowedTools: ["adjustments", "export"],
      adjustmentKeys: ["brightness", "contrast", "saturation", "vibrance", "sharpness", "exposure", "highlights", "shadows"],
      hideTransform: true,
    },
    content: {
      whatItDoes:
        "Provides manual brightness, contrast, color, and sharpness adjustments with a live preview. It does not use AI upscaling or reconstruction.",
      bestFor:
        "Gameplay screenshots that are too dark, washed out, or soft, especially in GTA 6 night and dusk scenes.",
      privacy:
        "Your screenshot is edited locally in your browser and is not uploaded for processing.",
      steps: [
        "Select a screenshot from your device.",
        "Raise brightness or exposure for dark scenes, add contrast and vibrance for punch, and use light sharpness for soft captures.",
        "Download the enhanced copy as PNG, JPG, or WebP.",
      ],
      limitations: [
        "These are manual adjustments, not AI restoration. Blurry or noisy captures stay blurry or noisy.",
        "Strong sharpness can create halos around edges; reduce it if the result looks harsh.",
      ],
      faqs: [
        {
          question: "How do I enhance a blurry screenshot?",
          answer:
            "Sharpness can be increased to make edges crisper, but a genuinely out-of-focus capture can't be fully repaired without AI reconstruction. This tool is manual and honest: brightness, contrast, saturation, and sharpness, with the original pixels preserved.",
        },
        {
          question: "How do I enhance screenshot quality?",
          answer:
            "Lift shadows for dark night scenes, add contrast and vibrance for flat captures, and apply light sharpening. Export as PNG to avoid re-compression, and prefer fixing exposure over pushing saturation.",
        },
        {
          question: "Can this make a blurry screenshot sharp?",
          answer:
            "No. The sharpness control increases edge contrast, which helps slightly soft captures, but it cannot reconstruct detail that was not captured.",
        },
      ],
    },
    indexable: true,
  },
  {
    slug: "gta-online-crew-emblem-resizer",
    kind: "task",
    family: "gaming",
    operation: "gta-emblem",
    title: "GTA Online Crew Emblem Converter",
    seoTitle:
      "GTA Crew Emblem Maker for Social Club | SafeImageTools",
    cardTitle: "GTA Emblem Converter",
    cardDescription: "Turn an image into a GTA Online crew emblem SVG and the Social Club editor payload, with a live size meter.",
    description:
      "Upload a custom GTA crew emblem image and convert it for Social Club. Build the SVG payload, check the size limit, and get the console paste code.",
    h1: "Turn an image into a GTA Online crew emblem",
    intro:
      "Import your artwork, pick a resize and colour budget, preview the 512 × 512 emblem and generate the Social Club editor code. Everything runs locally.",
    uploadHeading: "Choose an image to convert into a crew emblem",
    content: {
      whatItDoes:
        "Reduces an image to horizontal or vertical gradient strips, builds the matching 512 × 512 SVG preview and emits the rectangles/21 layer payload used by the community emblem import method.",
      bestFor:
        "Players who want to recreate an existing logo or illustration as a GTA Online crew emblem without hand-tracing it in the Social Club editor.",
      privacy:
        "Your artwork is processed locally in your browser. The source image is never uploaded to a SafeImageTools server.",
      steps: [
        "Import a PNG, JPG or WEBP image with a clear subject and strong contrast.",
        "Choose the source resize, smoothing, colour mode, SVG creation direction and decimal precision. Low colour and lower precision shrink the payload.",
        "Create the emblem and check the SVG preview and the estimated payload meter. Anything at or above 1,280,000 bytes is rejected by the importer.",
        "Generate the console code, then run it on the official Rockstar Social Club emblem editor while signed into your own account.",
      ],
      limitations: [
        "This reproduces the community Emblem Helper 1.1 method by Flashback-GTA. Rockstar can change or restrict the Social Club editor at any time.",
        "The payload estimate is approximate. The Social Club rejects emblems that exceed its actual limit even when the local meter shows headroom.",
        "Only use artwork you have the right to use. SafeImageTools is independent and is not affiliated with, sponsored, or endorsed by Rockstar Games or Take-Two Interactive.",
      ],
      faqs: [
        {
          question: "How do I upload a custom crew emblem?",
          answer:
            "Build the emblem here, click Generate code, then paste that code into your browser's console while the Social Club emblem editor is open. Save the emblem and set it as your crew's emblem in-game. The converter output is formatted for exactly that workflow.",
        },
        {
          question: "How do I get rid of the background on my crew emblem?",
          answer:
            "Remove the background before converting: our background remover produces a transparent PNG. Social Club emblems have no background layer, so transparent areas simply do not render, keeping your emblem clean.",
        },
        {
          question: "What does a GTA Online crew emblem converter do?",
          answer:
            "It redraws an image as a stack of thin gradient rectangles, exports that as an SVG plus the layer JSON the Social Club editor understands, and gives you a console snippet that imports both into the editor.",
        },
        {
          question: "Why is my emblem rejected for being too large?",
          answer:
            "The import method has a payload ceiling of roughly 1,280,000 bytes for the SVG and layer data combined. Switch colour mode to Low, lower the decimal precision, or reduce the source resize to shrink it.",
        },
        {
          question: "Should I choose Rows, Columns or Auto?",
          answer:
            "Auto builds both directions and keeps the smaller payload. Choose Rows for wide horizontal artwork and Columns for tall vertical artwork if you want to control the result yourself.",
        },
        {
          question: "Is this an official Rockstar tool?",
          answer:
            "No. It is an independent browser utility. Grand Theft Auto and GTA are trademarks of Take-Two Interactive and Rockstar Games, which do not sponsor or endorse this tool.",
        },
      ],
    },
    indexable: true,
  },
  {
    slug: "gaming-avatar-cropper",
    kind: "task",
    family: "gaming",
    operation: "resize",
    title: "Gaming Avatar Cropper",
    seoTitle:
      "Gaming Avatar Cropper for 512×512 Profiles | SafeImageTools",
    cardTitle: "Gaming Avatar Cropper",
    cardDescription: "Crop a 1:1 avatar for Discord, PlayStation, Xbox, and Rockstar Social Club profiles.",
    description:
      "Crop a custom gaming avatar for Discord, PlayStation, Xbox, and Steam profiles. Frame the square, export a clean 512×512 PNG, all in your browser.",
    h1: "Crop a gaming avatar",
    intro:
      "Drag a 1:1 crop over your favorite moment and export a 512 × 512 avatar that works everywhere.",
    uploadHeading: "Choose an image for a gaming avatar",
    activeTool: "crop",
    defaultState: { aspectRatio: "1:1" },
    focus: {
      allowedTools: ["crop", "resize"],
      continueAfterCrop: true,
      allowedAspectRatios: ["1:1"],
      lockedAspectRatio: "1:1",
      resizeDimensions: { width: 512, height: 512 },
      resizeMode: "crop",
    },
    content: {
      whatItDoes:
        "Locks a square 1:1 crop frame, then resizes the result to an exact 512 × 512 PNG that meets common platform avatar minimums.",
      bestFor:
        "Discord, PlayStation Network, Xbox, and Rockstar Social Club profile pictures made from your own screenshots or artwork.",
      privacy:
        "The crop and resize run locally in your browser; nothing is uploaded.",
      steps: [
        "Select an image from your device.",
        "Drag the square crop over the part you want as your avatar and apply it.",
        "The output is resized to 512 × 512 automatically, so download it as PNG and upload it to your platform.",
      ],
      limitations: [
        "512 × 512 covers the common minimums, but each platform can change its own requirements; check your profile page before uploading.",
        "Square avatars lose the sides of widescreen screenshots; choose the crop area deliberately.",
      ],
      faqs: [
        {
          question: "How do I make a custom gaming avatar?",
          answer:
            "Pick your favourite frame from any image (a game character, artwork, or a photo), drag the crop square over it, and export a 512 × 512 PNG. That file works directly as your profile picture on Discord, PlayStation, Xbox, and Steam.",
        },
        {
          question: "What is an avatar in gaming?",
          answer:
            "It is the profile picture that represents you on a gaming platform, in a crew, or on a server. Most platforms display it as a square or circle, which is why a 512 × 512 square crop is the safe choice everywhere.",
        },
        {
          question: "What avatar size does Discord need?",
          answer:
            "Discord accepts square profile pictures and recommends at least 512 × 512. The PNG you download here works directly.",
        },
        {
          question: "Is 512 × 512 big enough for PlayStation and Xbox?",
          answer:
            "Yes for typical profile picture minimums, and platforms scale avatars down for display. Verify on your own profile page, since platform requirements can change.",
        },
      ],
    },
    indexable: true,
  },
  {
    slug: "fivem-server-logo-resizer",
    kind: "task",
    family: "gaming",
    operation: "resize",
    title: "FiveM Server Logo Resizer",
    seoTitle:
      "FiveM Server Logo Resizer for 512×512 PNG | SafeImageTools",
    cardTitle: "FiveM Server Logo Resizer",
    cardDescription: "Resize a FiveM server logo to a 512 × 512 square PNG in your browser.",
    description:
      "Resize a FiveM server logo to 512×512. Crop to fill the square, export a PNG, and prepare your server branding locally in your browser.",
    h1: "Resize a FiveM server logo",
    intro:
      "Get your community logo into the square 512 × 512 shape server listings and launchers expect.",
    uploadHeading: "Choose an image to resize for a FiveM server logo",
    activeTool: "resize",
    focus: {
      allowedTools: ["resize"],
      resizeDimensions: { width: 512, height: 512 },
      resizeMode: "crop",
    },
    content: {
      whatItDoes:
        "Produces an exact 512 × 512 square PNG from your logo artwork using crop to fill.",
      bestFor:
        "FiveM and RedM community server icons, launchers, and listing artwork that needs a square logo.",
      privacy:
        "Your logo is processed locally in your browser and is not uploaded to any server.",
      steps: [
        "Select your server logo artwork.",
        "Keep the fixed 512 × 512 square and crop to fill, or crop the source first to control what stays visible.",
        "Download the square logo as PNG.",
      ],
      limitations: [
        "FiveM documentation does not publish one mandatory logo size; 512 × 512 is the common convention for server icons and listing artwork. Check your framework or host's guidance.",
        "This tool resizes raster images only; it does not redraw or vectorize logos.",
      ],
      faqs: [
        {
          question: "How do I change my FiveM server logo?",
          answer:
            "Resize your artwork to 512 × 512 here, export a PNG, then replace the logo file (usually in your server's stream or resource folder) and reference it in the server config or your framework's settings.",
        },
        {
          question: "How do I make a FiveM server logo?",
          answer:
            "Design or download your artwork at any size, then bring it here: the cropper frames it into the 512 × 512 square servers expect and exports a clean PNG ready for your resource folder.",
        },
        {
          question: "What size should a FiveM server logo be?",
          answer:
            "A square PNG around 512 × 512 is the common convention for server icons and listings. FiveM does not mandate a single size, so match your hosting panel or framework requirements.",
        },
      ],
    },
    indexable: true,
  },
  {
    slug: "fivem-loading-screen-resizer",
    kind: "task",
    family: "gaming",
    operation: "resize",
    title: "FiveM Loading Screen Image Resizer",
    seoTitle:
      "FiveM Loading Screen Resizer for 1920×1080 | SafeImageTools",
    cardTitle: "FiveM Loading Screen Resizer",
    cardDescription: "Resize FiveM loading screen artwork to 1920 × 1080 with crop or fit modes.",
    description:
      "Resize FiveM loading screen art to 1920×1080 for your server. Crop to fill the widescreen frame and keep the file lean for fast loading.",
    h1: "Resize a FiveM loading screen image",
    intro:
      "Fit your server's loading screen artwork into the standard 1920 × 1080 widescreen frame.",
    uploadHeading: "Choose an image to resize for a loading screen",
    activeTool: "resize",
    focus: {
      allowedTools: ["resize"],
      resizeDimensions: { width: 1920, height: 1080 },
      resizeMode: "crop",
      allowedResizeModes: ["crop", "fit"],
    },
    content: {
      whatItDoes:
        "Resizes loading screen artwork to an exact 1920 × 1080 canvas. Crop to fill frames the strongest area; fit keeps everything with padding.",
      bestFor:
        "FiveM loading screen backgrounds and server join screens built on the common 16:9 full-HD frame.",
      privacy:
        "Artwork is resized locally in your browser and is not uploaded anywhere.",
      steps: [
        "Select your loading screen artwork.",
        "Keep the fixed 1920 × 1080 output and choose crop to fill or fit.",
        "Download the PNG or JPG, then compress it separately if your loading resource has a size budget.",
      ],
      limitations: [
        "1920 × 1080 is the common full-HD convention for loading screens, not a documented FiveM requirement; match your loading resource's design.",
        "This page resizes only, so use the image compressor afterward when the file needs a size target.",
      ],
      faqs: [
        {
          question: "How do I change my FiveM loading screen?",
          answer:
            "Resize your artwork to 1920 × 1080 here, export a JPG or PNG, then swap the background image in your loading screen resource (or the loading screen script's config) and restart the server.",
        },
        {
          question: "How do I add a loading screen to my FiveM server?",
          answer:
            "Install a loading screen resource, point it at a 1920 × 1080 background, and add the resource to your server config. Prepare the background here so it fills the widescreen frame without black bars.",
        },
        {
          question: "What resolution should a FiveM loading screen be?",
          answer:
            "1920 × 1080 is the common full-HD choice for full-screen loading backgrounds. Lightweight servers also use 1280 × 720 to keep downloads small.",
        },
      ],
    },
    indexable: true,
  },
  {
    slug: "gta-6-filters",
    kind: "task",
    family: "gaming",
    operation: "filter",
    title: "GTA 6 Style Photo Filters",
    seoTitle:
      "GTA 6 Filter, Free Online Photo Grades | SafeImageTools",
    cardTitle: "GTA 6 Style Filters",
    cardDescription: "Apply Vice Sunset, Leonida Neon, and Leonida Dusk color grades to your photos and screenshots.",
    description:
      "Apply a GTA 6 filter to your photos: Vice Sunset, Leonida Neon, and more color grades. Free, instant, and non-AI, with everything running in your browser.",
    h1: "GTA 6 style photo filters",
    intro:
      "Vice Sunset, Leonida Neon, and Leonida Dusk are color grades for your own photos and gameplay screenshots.",
    uploadHeading: "Choose an image for GTA 6 filters",
    activeTool: "filters",
    defaultState: { filterId: "vice-sunset" },
    focus: {
      allowedTools: ["filters", "export"],
      filterIds: ["vice-sunset", "leonida-neon", "leonida-dusk", "wasted-mono", "mission-gold"],
    },
    content: {
      whatItDoes:
        "Applies preset color grades that shift temperature, tint, saturation, and contrast toward sun-bleached Vice City evenings or neon-lit Leonida nights.",
      bestFor:
        "Photos and gameplay screenshots that need a recognizable warm-magenta sunset or cool neon night grade.",
      privacy:
        "Filters run locally in your browser and the image is never uploaded.",
      steps: [
        "Select a photo or screenshot.",
        "Pick Vice Sunset, Leonida Neon, or Leonida Dusk, then fine-tune the strength with the adjustment controls.",
        "Download the graded image as PNG, JPG, or WebP.",
      ],
      limitations: [
        "These are color adjustments, not AI-generated illustrations. They will not turn a photo into a rendered game-style drawing; tools that claim that use image-generation models.",
        "The presets are original color grades inspired by a general Florida-sunset and neon aesthetic; they are not Rockstar color profiles.",
        "SafeImageTools is an independent utility that is not affiliated with Rockstar Games or Take-Two Interactive.",
      ],
      faqs: [
        {
          question: "Is there a filter for GTA 6?",
          answer:
            "Yes, right here. These are deterministic color grades inspired by GTA 6's trailer look, not AI generations. Your photo is adjusted instantly in your browser and never uploaded.",
        },
        {
          question: "How do I do the GTA 6 filter on Instagram?",
          answer:
            "Download your filtered photo from this page first, then post or set it as your story on Instagram. Instagram's own in-app filters don't include a GTA 6 look, so exporting from here and uploading is the way.",
        },
        {
          question: "Is this an AI GTA 6 filter?",
          answer:
            "No. These are deterministic color adjustments that run instantly and privately in your browser. AI filters that repaint photos as game-style illustrations use image-generation models and upload your photo.",
        },
        {
          question: "What is the difference between these and a saturation boost?",
          answer:
            "A plain saturation boost only intensifies existing colors. Vice Sunset shifts warmth and magenta tint together with contrast and vignette; Leonida Neon pushes cool tint and highlight separation: different hue directions, not just intensity.",
        },
      ],
    },
    indexable: true,
  },
  {
    slug: "gta-wasted-banner",
    kind: "editor",
    family: "gaming",
    operation: "gta-wasted-banner",
    title: "GTA 6 Wasted & Mission Passed Banner Maker",
    seoTitle:
      "GTA Wasted Banner Maker and Meme Generator | SafeImageTools",
    cardTitle: "GTA 6 Wasted Banner Maker",
    cardDescription: "Make GTA 6 Wasted or Mission Passed banners from your screenshots with editable text, live preview, and PNG/JPG export.",
    description:
      "Make a GTA wasted meme banner from any screenshot. WASTED and MISSION PASSED styles with editable text. Export a PNG or JPG, free in your browser.",
    h1: "Make a GTA 6 Wasted or Mission Passed banner",
    intro:
      "Upload a screenshot and your GTA 6 banner is ready: WASTED in classic desaturated white or MISSION PASSED in gold. Edit the text and download.",
    uploadHeading: "Choose an image for a banner",
    content: {
      whatItDoes:
        "Pre-composes the GTA 6 banner on upload: Wasted applies full desaturation, crushed contrast, and a heavy vignette with centred white text and a black outline; Mission Passed applies a sepia-gold grade with gold text. Both are immediately editable.",
      bestFor:
        "GTA 6 meme banners, community posts, and clip thumbnails that riff on the classic end-of-mission look using your own screenshots.",
      privacy:
        "Everything runs locally in your browser; the screenshot is never uploaded.",
      steps: [
        "Select Wasted or Mission Passed mode and a preview appears immediately, even without a screenshot.",
        "Upload your screenshot. The banner composes instantly.",
        "Edit the main text, add a secondary line (e.g. +1000 RP), and adjust text size.",
        "Export as PNG or JPG.",
      ],
      limitations: [
        "The tool uses an original color grade and standard fonts, not Rockstar's proprietary UI assets or exact game fonts.",
        "This is an inspired look, not a pixel-for-pixel reproduction of the game's death screen.",
        "SafeImageTools is an independent utility that is not affiliated with Rockstar Games or Take-Two Interactive.",
      ],
      faqs: [
        {
          question: "How do I make a GTA wasted meme?",
          answer:
            "Upload any screenshot, leave the WASTED preset on (or switch to MISSION PASSED), edit the caption if you want, and export a PNG. The grade, vignette, and text are composed in one click, so the meme is ready to post.",
        },
        {
          question: "How do I do the GTA wasted effect?",
          answer:
            "The effect is a desaturated, high-contrast grade with a heavy vignette and centred caption text. This banner applies all of it automatically to your screenshot, so no editing skills are needed.",
        },
        {
          question: "What font is the GTA wasted screen?",
          answer:
            "The game's own typeface is proprietary and not licensed for reuse. This tool uses a bold condensed substitute with a heavy black outline, which reads as the classic look while staying legally clean.",
        },
        {
          question: "Can I write any caption, not just Wasted?",
          answer:
            "Yes. Type any text in the banner text field. The GTA 6 preset defaults to WASTED or MISSION PASSED but the words are yours.",
        },
        {
          question: "Does the GTA 6 banner work without a screenshot?",
          answer:
            "Yes. The preview shows a placeholder background immediately. Upload a screenshot when you have one and the banner recomposes around it.",
        },
        {
          question: "Is this the same as the in-game GTA 6 effect?",
          answer:
            "No. It is an inspired look: desaturated contrast with a heavy vignette and centred bold text. We do not reproduce Rockstar's proprietary UI assets or fonts.",
        },
      ],
    },
    indexable: true,
  },
  {
    slug: "tools",
    kind: "directory",
    family: "directory",
    operation: "editor",
    title: "Free Online Image Editor – Resize, Compress & Convert",
    cardTitle: "Image Tools",
    cardDescription: "Browse the available image editing tools.",
    description:
      "Edit, crop, resize, compress and convert images online. Free tools for JPG, PNG and WebP with no watermarks — most tools run in your browser.",
    h1: "Free online image editor — resize, compress and convert images",
    intro:
      "Edit, crop, resize, compress and convert images online. Free everyday image tools with no watermarks — most run in your browser, keeping your files on your device.",
    content: {
      whatItDoes:
        "Choose a tool for the exact image edit you want. Each tool opens with the right controls ready to use.",
      bestFor:
        "Anyone who wants to crop, brighten, or filter an image without opening every editing control.",
      privacy:
        "Most tools process images in your browser. Background removal and blur upload your photo securely for processing.",
      steps: [
        "Choose the image tool you need.",
        "Select an image from your device.",
        "Make the edit and download the result.",
      ],
      limitations: [
        "Only the image tools currently available in SafeImageTools are listed here.",
      ],
      faqs: [
        {
          question: "Are these image tools free?",
          answer:
            "Ordinary edits and resized AI previews are free without an account. Original-size AI downloads require sign-in and one available credit from a pack or Premium subscription.",
        },
      ],
    },
    indexable: false,
  },
  {
    slug: "crop-image",
    kind: "parent",
    family: "crop",
    operation: "crop",
    title: "Crop Image Online for Free",
    cardTitle: "Crop Image",
    cardDescription: "Crop JPG, PNG, and WebP images freely, or lock a square, portrait, or landscape aspect ratio.",
    description:
      "Crop freely or lock an image to 1:1, 4:5, 3:4, 4:3, 16:9, 3:2, 2:3, or 9:16. Adjust the frame in your browser and export as PNG, JPG, or WebP.",
    h1: "Crop an image online for free",
    intro:
      "Select the area you want to keep or choose a preset aspect ratio.",
    uploadHeading: "Choose an image to crop",
    activeTool: "crop",
    defaultState: { aspectRatio: "free" },
    focus: {
      allowedTools: ["crop", "export"],
      allowedAspectRatios: ["free", "1:1", "4:5", "3:4", "4:3", "16:9", "3:2", "2:3", "9:16"],
    },
    content: {
      whatItDoes:
        "Drag the crop frame over the part of the image you want to keep, then download the cropped result.",
      bestFor:
        "Removing unwanted edges or preparing an image for a profile picture, post, thumbnail, or fixed frame.",
      privacy:
        "Your image is processed locally in your browser and is not uploaded to us.",
      steps: [
        "Select an image from your device.",
        "Choose Free or an aspect ratio, then position the crop frame.",
        "Apply the crop and download the result as PNG, JPG, or WebP.",
      ],
      limitations: [
        "Cropping changes the image dimensions; it does not automatically add padding around the image.",
      ],
      faqs: [
        {
          question: "Can I crop to a square?",
          answer: "Yes. Choose 1:1 in the crop panel or use the dedicated Crop Image to 1:1 tool.",
        },
      ],
    },
    indexable: true,
  },
  {
    slug: "adjust-image",
    kind: "parent",
    family: "adjustments",
    operation: "adjustment",
    title: "Adjust Image Online for Free",
    cardTitle: "Adjust Image",
    cardDescription: "Adjust brightness, contrast, color, and sharpness on JPG, PNG, and WebP images.",
    description:
      "Adjust brightness, contrast, exposure, saturation, color, and sharpness in your browser, then download as PNG, JPG, or WebP.",
    h1: "Adjust an image online for free",
    intro:
      "Fix light, color, and sharpness with simple controls.",
    uploadHeading: "Choose an image to adjust",
    activeTool: "adjustments",
    focus: {
      allowedTools: ["adjustments", "export"],
      adjustmentKeys: [
        "brightness",
        "contrast",
        "exposure",
        "highlights",
        "shadows",
        "saturation",
        "temperature",
        "tint",
        "vibrance",
        "hue",
        "sharpness",
        "blur",
        "vignette",
        "sepia",
        "grayscale",
        "invert",
      ],
    },
    content: {
      whatItDoes:
        "Move the sliders to change how your image looks. The preview updates as you adjust each setting.",
      bestFor:
        "Brightening dark photos, fixing flat color, sharpening details, or making quick tonal changes.",
      privacy:
        "Your image is processed locally in your browser and is not uploaded to us.",
      steps: [
        "Select an image from your device.",
        "Move the controls until the preview looks right.",
        "Download the edited image as PNG, JPG, or WebP.",
      ],
      limitations: [
        "Some controls approximate the effect with browser filters. The editor does not develop RAW photos.",
      ],
      faqs: [
        {
          question: "What is the difference between brightness and exposure?",
          answer:
            "Brightness changes the overall lightness. Exposure multiplies the light values for a stronger adjustment. Preview either change before exporting.",
        },
      ],
    },
    indexable: true,
  },
  {
    slug: "image-filters",
    kind: "parent",
    family: "filters",
    operation: "filter",
    title: "Free Online Photo Filters",
    cardTitle: "Image Filters",
    cardDescription: "Apply sepia, grayscale, vintage, vivid, and other filters to JPG, PNG, and WebP images.",
    description:
      "Apply grayscale, sepia, vintage, vivid, and other photo filters in your browser, then download the result as PNG, JPG, or WebP.",
    h1: "Add filters to an image online",
    intro:
      "Choose a free photo filter and preview it instantly.",
    uploadHeading: "Choose an image to filter",
    activeTool: "filters",
    focus: { allowedTools: ["filters", "export"], filterIds: allFilterIds },
    content: {
      whatItDoes:
        "Choose a filter to change the look of your image, compare the preview, and download the result you like.",
      bestFor:
        "Trying sepia, grayscale, vivid, vintage, cinematic, and other quick photo looks.",
      privacy:
        "Your image is processed locally in your browser and is not uploaded to us.",
      steps: [
        "Select an image from your device.",
        "Choose a filter and check the preview.",
        "Download the filtered image as PNG, JPG, or WebP.",
      ],
      limitations: [
        "Filter names describe the intended look; they are not color-managed film emulations.",
      ],
      faqs: [
        {
          question: "Can I remove a filter after applying it?",
          answer: "Yes. Choose Original in the filter panel, or reload the image to start from its original state.",
        },
      ],
    },
    indexable: true,
  },
  {
    slug: "square-image-cropper",
    kind: "task",
    family: "crop",
    operation: "crop",
    title: "Square Image Cropper",
    seoTitle: "Square Image Cropper – Crop Images to 1:1 Online",
    cardTitle: "Square Image Cropper",
    cardDescription: "Crop a JPG, PNG, or WebP image to a true square 1:1 frame for avatars and posts.",
    description:
      "Crop image square online with a locked 1:1 frame. Choose the part to keep and download a square JPG, PNG, or WebP image.",
    h1: "Square Image Cropper",
    intro:
      "Crop an image to a square 1:1 frame. Move the locked crop area to choose what stays; pixels at the edges may be removed.",
    uploadHeading: "Choose an image for a square crop",
    activeTool: "crop",
    defaultState: { aspectRatio: "1:1" },
    focus: {
      allowedTools: ["crop", "export"],
      allowedAspectRatios: ["1:1"],
      lockedAspectRatio: "1:1",
    },
    content: {
      whatItDoes:
        "Move or resize the locked square crop area over the part of the image you want to keep, then download the result.",
      bestFor:
        "Profile pictures, avatars, thumbnails, and other square image placements that need a true 1:1 output.",
      privacy:
        "The square crop is calculated in the browser and the original file is not uploaded for processing.",
      steps: [
        "Select an image from your device.",
        "Move the locked 1:1 frame to choose the part of the image to keep.",
        "Apply the crop and download the square image. Pixels outside the frame are removed.",
      ],
      limitations: [
        "A square crop removes pixels outside the selected frame; it does not letterbox or pad the image.",
      ],
      faqs: [
        {
          question: "Will the output always be square?",
          answer: "Yes. The crop frame and downloaded image both have equal width and height.",
        },
      ],
    },
    indexable: true,
  },
  {
    slug: "crop-image-4x5",
    kind: "task",
    family: "crop",
    operation: "crop",
    title: "Crop Image to 4:5 Online",
    cardTitle: "Crop Image to 4:5",
    cardDescription: "Crop a portrait image to a locked 4:5 frame without stretching its proportions.",
    description:
      "Crop an image to a portrait 4:5 ratio in your browser. Reposition the locked frame, then export the selected area as PNG, JPG, or WebP.",
    h1: "Crop an image to 4:5",
    intro:
      "Set a portrait 4:5 frame and choose which part of the image to keep.",
    uploadHeading: "Choose an image to crop to 4:5",
    activeTool: "crop",
    defaultState: { aspectRatio: "4:5" },
    focus: {
      allowedTools: ["crop", "export"],
      allowedAspectRatios: ["4:5"],
      lockedAspectRatio: "4:5",
    },
    content: {
      whatItDoes:
        "Opens an image with a locked 4:5 portrait frame that you can move or resize before applying the crop.",
      bestFor:
        "Portrait layouts that need a 4:5 frame while keeping the original image undistorted.",
      privacy:
        "The image is decoded, cropped, and exported in your browser; no image upload is required.",
      steps: [
        "Choose an image from your device.",
        "Move or resize the locked 4:5 frame over the area to keep.",
        "Apply the crop, review the result, and download it.",
      ],
      limitations: [
        "When the source is not 4:5, cropping removes content outside the frame instead of stretching or padding the image.",
      ],
      faqs: [
        {
          question: "Will a 4:5 crop stretch my image?",
          answer:
            "No. The locked frame selects a 4:5 area and removes content outside it without stretching the source.",
        },
      ],
    },
    indexable: true,
  },
  {
    slug: "crop-image-3x4",
    kind: "task",
    family: "crop",
    operation: "crop",
    title: "Crop Image to 3:4 Online",
    cardTitle: "Crop Image to 3:4",
    cardDescription: "Choose a portrait 3:4 crop frame and keep the source image's proportions intact.",
    description:
      "Crop an image to a portrait 3:4 ratio online. Position the locked frame in your browser and download the selected area as PNG, JPG, or WebP.",
    h1: "Crop an image to 3:4",
    intro:
      "Use a portrait 3:4 frame to select the part of your image you want to keep.",
    uploadHeading: "Choose an image to crop to 3:4",
    activeTool: "crop",
    defaultState: { aspectRatio: "3:4" },
    focus: {
      allowedTools: ["crop", "export"],
      allowedAspectRatios: ["3:4"],
      lockedAspectRatio: "3:4",
    },
    content: {
      whatItDoes:
        "Starts with a locked portrait frame that is three units wide for every four units high, so the visible area can be repositioned without changing its proportions.",
      bestFor:
        "Portrait compositions that need a 3:4 frame, which is taller in proportion than 4:5.",
      privacy:
        "The crop preview and exported image are processed locally in your browser without sending the image file to an image-processing server.",
      steps: [
        "Select an image from your device.",
        "Position the locked 3:4 crop frame around the subject.",
        "Apply the crop and download the result.",
      ],
      limitations: [
        "A source with a different shape loses pixels outside the selected 3:4 frame; the tool does not stretch the image to fit.",
      ],
      faqs: [
        {
          question: "Is 3:4 a portrait ratio?",
          answer:
            "Yes. A 3:4 image is three units wide and four units high, so it is taller than it is wide.",
        },
      ],
    },
    indexable: true,
  },
  {
    slug: "crop-image-4x3",
    kind: "task",
    family: "crop",
    operation: "crop",
    title: "Crop Image to 4:3 Online",
    cardTitle: "Crop Image to 4:3",
    cardDescription: "Choose the area to keep in a landscape 4:3 crop without stretching the image.",
    description:
      "Crop an image to a landscape 4:3 ratio in your browser. Place the locked frame over the area to keep, then export as PNG, JPG, or WebP.",
    h1: "Crop an image to 4:3",
    intro:
      "Set a landscape 4:3 frame and position it over the part of the image to keep.",
    uploadHeading: "Choose an image to crop to 4:3",
    activeTool: "crop",
    defaultState: { aspectRatio: "4:3" },
    focus: {
      allowedTools: ["crop", "export"],
      allowedAspectRatios: ["4:3"],
      lockedAspectRatio: "4:3",
    },
    content: {
      whatItDoes:
        "Uses a locked landscape frame four units wide by three units high, letting you reframe the image while preserving the selected ratio.",
      bestFor:
        "Landscape compositions that need a 4:3 frame, such as a traditional horizontal photo shape or a presentation image.",
      privacy:
        "The original image is cropped and exported in your browser; it is not uploaded for processing.",
      steps: [
        "Choose an image from your device.",
        "Move or resize the locked 4:3 frame to select the visible area.",
        "Apply the crop and download the resulting image.",
      ],
      limitations: [
        "A portrait or square photo may lose content outside the 4:3 frame. Cropping removes edges; it does not add pixels or stretch the image.",
      ],
      faqs: [
        {
          question: "Is 4:3 a landscape ratio?",
          answer:
            "Yes. A 4:3 image is four units wide for every three units of height, so it is wider than it is tall.",
        },
      ],
    },
    indexable: true,
  },
  {
    slug: "crop-image-16x9",
    kind: "task",
    family: "crop",
    operation: "crop",
    title: "Crop Image to 16:9 Online",
    cardTitle: "Crop Image to 16:9",
    cardDescription: "Crop a JPG, PNG, or WebP image to a wide 16:9 frame for video and landscape layouts.",
    description:
      "Crop an image to a wide 16:9 ratio online. Position the locked frame, preview the exact crop, and download the result for free.",
    h1: "Crop an image to 16:9",
    intro:
      "Make a wide image with a locked 16:9 crop.",
    uploadHeading: "Choose an image for a 16:9 crop",
    activeTool: "crop",
    defaultState: { aspectRatio: "16:9" },
    focus: {
      allowedTools: ["crop", "export"],
      allowedAspectRatios: ["16:9"],
      lockedAspectRatio: "16:9",
    },
    content: {
      whatItDoes:
        "Your image opens with a locked 16:9 frame. Move or resize it to choose the wide area you want to keep.",
      bestFor:
        "Wide video frames, presentation visuals, thumbnails, and landscape image placements.",
      privacy:
        "The 16:9 crop is calculated locally in your browser, and the selected image is not uploaded.",
      steps: [
        "Select an image from your device.",
        "Position the locked 16:9 frame over the area you want to keep.",
        "Apply the crop and download the wide image.",
      ],
      limitations: [
        "A 16:9 crop removes anything outside the frame and does not add padding.",
      ],
      faqs: [
        {
          question: "What is a 16:9 crop useful for?",
          answer: "It is a common wide format for video frames, presentations, thumbnails, and landscape layouts.",
        },
      ],
    },
    indexable: true,
  },
  {
    slug: "crop-image-9x16",
    kind: "task",
    family: "crop",
    operation: "crop",
    title: "Crop Image to 9:16 Online",
    cardTitle: "Crop Image to 9:16",
    cardDescription: "Crop a JPG, PNG, or WebP image to a tall 9:16 frame for stories and vertical designs.",
    description:
      "Make a vertical 9:16 crop online for free. Move the locked frame over the image and download the finished portrait result.",
    h1: "Crop an image vertically to 9:16",
    intro:
      "Create a tall image with a locked 9:16 crop.",
    uploadHeading: "Choose an image for a 9:16 crop",
    activeTool: "crop",
    defaultState: { aspectRatio: "9:16" },
    focus: {
      allowedTools: ["crop", "export"],
      allowedAspectRatios: ["9:16"],
      lockedAspectRatio: "9:16",
    },
    content: {
      whatItDoes:
        "A locked 9:16 frame opens with your image so you can choose the exact vertical area to keep.",
      bestFor:
        "Vertical posts, phone-screen layouts, story graphics, and other tall image placements.",
      privacy:
        "Your vertical crop and export are processed in the browser without uploading the source image.",
      steps: [
        "Select an image from your device.",
        "Move or resize the locked 9:16 frame.",
        "Apply the crop and download the vertical image.",
      ],
      limitations: [
        "Wide source images may lose substantial content when cropped to a tall 9:16 frame.",
      ],
      faqs: [
        {
          question: "Is 9:16 always vertical?",
          answer: "Yes. This page locks the crop width and height to a tall 9:16 ratio.",
        },
      ],
    },
    indexable: true,
  },
  {
    slug: "brighten-image",
    kind: "task",
    family: "adjustments",
    operation: "adjustment",
    title: "Brighten Image Online for Free",
    cardTitle: "Brighten Image",
    cardDescription: "Brighten JPG, PNG, or WebP images with one simple control and export the result.",
    description:
      "Brighten a dark image online for free. Adjust the brightness, preview the result, and download the edited JPG, PNG, or WebP.",
    h1: "Brighten an image online",
    intro:
      "Make a dark photo lighter with one simple control.",
    uploadHeading: "Choose an image to brighten",
    activeTool: "adjustments",
    defaultState: { adjustments: { brightness: 28 } },
    focus: {
      allowedTools: ["adjustments", "export"],
      adjustmentKeys: ["brightness"],
      hideTransform: true,
    },
    content: {
      whatItDoes:
        "Your image opens with a gentle brightness increase. Move the slider until the image looks right.",
      bestFor:
        "Making a dark or underexposed photo easier to see without changing every image setting.",
      privacy:
        "Brightness changes are processed in your browser, and the image is not uploaded to our servers.",
      steps: [
        "Select a dark or underexposed image from your device.",
        "Move Brightness until important details are visible without washing out the image.",
        "Download the brighter result as PNG, JPG, or WebP.",
      ],
      limitations: [
        "Brightness is an overall adjustment. If only highlights or shadows need work, use the broader Adjust Image tool.",
      ],
      faqs: [
        {
          question: "Can I make the image darker instead?",
          answer: "Yes. Move the Brightness control below zero, or open Adjust Image for more tonal controls.",
        },
      ],
    },
    indexable: true,
  },
  {
    slug: "image-enhancer",
    kind: "task",
    family: "adjustments",
    operation: "adjustment",
    title: "Image Enhancer",
    seoTitle: "Manual Image Enhancer Online | SafeImageTools",
    cardTitle: "Image Enhancer",
    cardDescription: "Adjust brightness, contrast, and sharpness by hand, then preview and export.",
    description: "Adjust brightness, contrast, and sharpness by hand in your browser. Preview changes and export at the original dimensions.",
    h1: "Manual Image Enhancer",
    intro: "Fine-tune brightness, contrast, and sharpness in your browser. Download a new copy at the original dimensions.",
    uploadHeading: "Choose an image to enhance",
    activeTool: "adjustments",
    focus: {
      allowedTools: ["adjustments", "export"],
      adjustmentKeys: ["brightness", "contrast", "sharpness"],
      hideTransform: true,
    },
    content: {
      whatItDoes: "Provides manual brightness, contrast, and sharpness adjustments with a live browser preview. It does not add pixels or use AI upscaling.",
      bestFor: "Small tonal and edge-contrast adjustments when a photo looks slightly dark, flat, or soft.",
      privacy: "The selected image and its edits stay in your browser. The image is not uploaded for processing.",
      steps: [
        "Choose a JPG, PNG, or WebP image from your device.",
        "Adjust brightness, contrast, or sharpness and inspect the result at full view.",
        "Download a new PNG, JPG, or WebP copy. Your original file is unchanged.",
      ],
      limitations: [
        "These are manual image adjustments, not AI restoration, detail recovery, denoising, or resolution upscaling.",
        "Strong sharpness can create halos and emphasize noise. Compare the preview and reduce the control if edges look harsh.",
      ],
      faqs: [
        { question: "Can this tool upscale or restore a blurry photo?", answer: "No. It offers manual brightness, contrast, and sharpness controls. It does not increase resolution or reconstruct missing detail." },
        { question: "Does image enhancement happen in my browser?", answer: "Yes. The image is processed locally in your browser and is not uploaded for editing." },
        { question: "Which controls are available?", answer: "Use brightness for overall lightness, contrast to adjust separation between tones, and sharpness to increase edge contrast." },
        { question: "Which formats can I download?", answer: "Export the edited copy as PNG, JPG, or WebP." },
      ],
    },
    indexable: true,
  },
  {
    slug: "darken-image",
    kind: "task",
    family: "adjustments",
    operation: "adjustment",
    title: "Darken Image Online for Free",
    cardTitle: "Darken Image",
    cardDescription: "Darken JPG, PNG, or WebP images with one brightness control and export the result.",
    description:
      "Darken an image online with one brightness slider. Preview the lower brightness and download the edited image for free.",
    h1: "Make an image darker online",
    intro:
      "Lower brightness without opening every adjustment.",
    uploadHeading: "Choose an image to darken",
    activeTool: "adjustments",
    defaultState: { adjustments: { brightness: -28 } },
    focus: {
      allowedTools: ["adjustments", "export"],
      adjustmentKeys: ["brightness"],
      hideTransform: true,
    },
    content: {
      whatItDoes:
        "Your image starts with reduced brightness. Move the single slider to make the result lighter or darker.",
      bestFor:
        "Toning down an image that looks too bright or preparing a darker background for text.",
      privacy:
        "Brightness changes happen locally in your browser, and the image is not uploaded to our servers.",
      steps: [
        "Select an image from your device.",
        "Adjust Brightness until the image is as dark as you need.",
        "Download the darker image as PNG, JPG, or WebP.",
      ],
      limitations: [
        "Darkening the whole image can hide shadow detail; use Adjust Image when you need separate tonal controls.",
      ],
      faqs: [
        {
          question: "Can I undo the starting darkening?",
          answer: "Yes. Move Brightness back to zero or use Reset before downloading.",
        },
      ],
    },
    indexable: true,
  },
  {
    slug: "grayscale-image",
    kind: "task",
    family: "filters",
    operation: "filter",
    title: "Make an Image Grayscale Online",
    cardTitle: "Grayscale Image",
    cardDescription: "Remove color from JPG, PNG, or WebP images to make them grayscale.",
    description:
      "Turn an image grayscale online for free. Preview the color-free result in your browser and download it as PNG, JPG, or WebP.",
    h1: "Turn an image grayscale for free",
    intro:
      "Remove color with a simple grayscale filter.",
    uploadHeading: "Choose an image to make grayscale",
    activeTool: "filters",
    defaultState: { filterId: "grayscale" },
    focus: {
      allowedTools: ["filters", "export"],
      filterIds: ["grayscale"],
    },
    content: {
      whatItDoes:
        "The grayscale filter is selected when your image opens, removing color while keeping its light and dark detail.",
      bestFor:
        "Black-and-white graphics, neutral reference images, and simple color-free photo treatments.",
      privacy:
        "The grayscale preview and export are created locally in your browser without uploading the image.",
      steps: [
        "Select an image from your device.",
        "Review the grayscale preview.",
        "Download the color-free image as PNG, JPG, or WebP.",
      ],
      limitations: [
        "Grayscale removes color but does not automatically repair contrast or image detail.",
      ],
      faqs: [
        {
          question: "Does grayscale keep image detail?",
          answer: "Yes. It removes color while keeping the existing light and dark detail; contrast is not automatically changed.",
        },
      ],
    },
    indexable: true,
  },
  {
    slug: "invert-image",
    kind: "task",
    family: "filters",
    operation: "filter",
    title: "Invert Image Colors Online for Free",
    cardTitle: "Invert Image",
    cardDescription: "Reverse the colors in JPG, PNG, or WebP images with a quick invert filter.",
    description:
      "Invert image colors online for free. Preview the reversed colors instantly and download the finished PNG, JPG, or WebP.",
    h1: "Invert the colors of an image",
    intro:
      "Reverse light, dark, and color values in one click.",
    uploadHeading: "Choose an image to invert",
    activeTool: "filters",
    defaultState: { filterId: "invert" },
    focus: {
      allowedTools: ["filters", "export"],
      filterIds: ["invert"],
    },
    content: {
      whatItDoes:
        "The invert filter is selected when the image opens, reversing its color and brightness values.",
      bestFor:
        "Negative-style effects, reversed graphics, and checking how artwork looks with opposite colors.",
      privacy:
        "Color inversion is processed locally in the browser, and SafeImageTools does not store the image.",
      steps: [
        "Select an image from your device.",
        "Check the inverted-color preview.",
        "Download the result as PNG, JPG, or WebP.",
      ],
      limitations: [
        "Invert reverses all colors uniformly and does not selectively preserve skin tones or individual colors.",
      ],
      faqs: [
        {
          question: "What happens when colors are inverted?",
          answer: "Each color and brightness value is reversed, creating a photographic-negative style result.",
        },
      ],
    },
    indexable: true,
  },
  {
    slug: "sepia-filter",
    kind: "task",
    family: "filters",
    operation: "filter",
    title: "Free Online Sepia Filter",
    cardTitle: "Sepia Filter",
    cardDescription: "Give JPG, PNG, or WebP images a warm sepia tone with a single photo filter.",
    description:
      "Add a sepia filter to an image online for free. Preview the warm brown tone and download the finished JPG, PNG, or WebP.",
    h1: "Add a sepia filter online",
    intro:
      "Give an image a warm, classic sepia look.",
    uploadHeading: "Choose an image for a sepia filter",
    activeTool: "filters",
    defaultState: { filterId: "sepia" },
    focus: {
      allowedTools: ["filters", "export"],
      filterIds: ["sepia"],
    },
    content: {
      whatItDoes:
        "The sepia filter is applied when your image opens. Preview the warm brown tone and download it when it looks right.",
      bestFor:
        "Giving portraits, landscapes, and old-photo-style images a warm, classic look.",
      privacy:
        "The sepia preview and export are created locally in the browser; SafeImageTools does not store the image.",
      steps: [
        "Select an image from your device.",
        "Check the sepia preview.",
        "Download the filtered image as PNG, JPG, or WebP.",
      ],
      limitations: [
        "Sepia is a preset look, not a restoration tool. It changes color and contrast but does not repair damaged detail.",
      ],
      faqs: [
        {
          question: "Can I use other filters too?",
          answer: "Yes. Open Image Filters Online to choose from the other available photo filters.",
        },
      ],
    },
    indexable: true,
  },
  {
    slug: "convert-image",
    kind: "parent",
    family: "convert",
    operation: "conversion",
    title: "Convert Image Online for Free",
    cardTitle: "Convert Image",
    cardDescription: "Convert JPG, PNG, and WebP images in your browser.",
    description:
      "Convert JPG, PNG, and WebP images online for free. Choose a different output format, keep the original dimensions, and download the result without uploading your image.",
    h1: "Convert images online",
    intro: "Change JPG, PNG, or WebP images to another format in your browser.",
    uploadHeading: "Choose an image to convert",
    content: {
      whatItDoes:
        "Choose a JPG, PNG, or WebP image, select a different output format, and download a new file with the same pixel dimensions.",
      bestFor:
        "Changing formats for websites, upload forms, editors, or apps that require a specific file type.",
      privacy:
        "Your image is decoded, converted, and encoded locally in your browser and is not uploaded to SafeImageTools.",
      steps: [
        "Choose a JPG, PNG, or WebP image from your device.",
        "Select the output format and adjust quality when JPG or WebP output supports it.",
        "Convert the image, review the result, and download the new file.",
      ],
      limitations: [
        "This converter currently supports JPG, PNG, and WebP files that your browser can decode.",
        "Changing formats does not restore detail or transparency that was already lost in the source image.",
      ],
      faqs: [
        {
          question: "Which image formats can I convert?",
          answer: "You can convert between JPG, PNG, and WebP files in the browser.",
        },
        {
          question: "Will conversion change my image dimensions?",
          answer: "No. The converter changes the file format and keeps the original width and height.",
        },
        {
          question: "Can I choose the output quality?",
          answer: "Yes. JPG and WebP output provide a quality control. PNG output is lossless.",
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
    indexable: true,
  },
  {
    slug: "heic-to-jpg",
    kind: "task",
    family: "convert",
    operation: "conversion",
    conversion: { inputFormat: "heic", outputFormat: "jpeg" },
    title: "HEIC to JPG Converter – Free & Private",
    seoTitle: "HEIC to JPG Converter – Free & Private | SafeImageTools",
    cardTitle: "HEIC to JPG",
    cardDescription: "Turn a HEIC photo into a JPG without uploading it.",
    description: "Convert Apple HEIC photos to JPG online for free. Private browser conversion with no file uploads, keeping your original resolution and photo quality.",
    h1: "Convert HEIC to JPG Online",
    intro: "Convert a HEIC photo to JPG. Your photo stays on your device.",
    uploadHeading: "Choose a HEIC photo",
    content: {
      whatItDoes: "Creates a JPG from the main still photo in a HEIC or HEIF file. Your original file stays unchanged.",
      bestFor: "Photos from an iPhone or another device that need to open in an app or form that accepts JPG.",
      privacy: "Your browser decodes the photo and creates the JPG on your device. The photo is not uploaded to our servers.",
      steps: [
        "Choose a HEIC or HEIF photo, or drop it into the tool.",
        "Wait for conversion, then check the JPG preview.",
        "Download the JPG. Keep your original HEIC if you may need it later.",
      ],
      limitations: [
        "One file at a time, up to 20 MB and 24 megapixels, with neither edge above 8,192 pixels.",
        "Only the main still photo is converted. Live Photo motion, additional images, HDR data, and source metadata are not copied to the JPG.",
        "JPG uses lossy compression. Colors may differ from the original HDR or wide-color photo. Transparent areas become white.",
      ],
      faqs: [
        { question: "Can I convert HEIF as well as HEIC?", answer: "Yes, if the file uses a HEVC image encoding supported by the decoder. An unreadable or unsupported file shows an error instead of a download." },
        { question: "Will this convert a Live Photo?", answer: "It converts the main still photo only. The JPG does not include motion or sound." },
        { question: "Does this keep the photo's dimensions?", answer: "The JPG uses the decoded main photo's dimensions, including its stored rotation or crop. The tool does not resize it to reduce file size." },
        { question: "What if my photo is too large?", answer: "Export it as JPG from your device's Photos app instead. This browser tool limits photo size to reduce memory use." },
      ],
    },
    indexable: true,
  },
  {
    slug: "jpg-to-png",
    kind: "task",
    family: "convert",
    operation: "conversion",
    conversion: { inputFormat: "jpeg", outputFormat: "png" },
    title: "JPG to PNG Converter - Convert Images Online",
    cardTitle: "JPG to PNG",
    cardDescription: "Convert JPG images to PNG while keeping the original pixel dimensions.",
    description:
      "Convert JPG to PNG online for free. Keep the original image dimensions and download a PNG created locally in your browser.",
    h1: "Convert JPG to PNG online",
    intro: "Turn a JPG into a PNG without changing its pixel dimensions.",
    uploadHeading: "Choose a JPG to convert to PNG",
    content: {
      whatItDoes:
        "Converts a JPG into a PNG file locally and keeps the source width and height unchanged.",
      bestFor:
        "Editors, screenshots, graphics tools, or upload forms that require PNG files.",
      privacy:
        "Your JPG is decoded, converted, and encoded locally in your browser without uploading the source file.",
      steps: [
        "Choose a JPG image from your device.",
        "Review the source preview and confirm the PNG output.",
        "Convert the file and download the PNG when it is ready.",
      ],
      limitations: [
        "Converting JPG to PNG does not restore JPEG detail that was already discarded by compression.",
        "PNG output can be larger than the original JPG because PNG uses a different compression method.",
      ],
      faqs: [
        {
          question: "How do I convert JPG to PNG?",
          answer: "Choose a JPG, review the PNG output, convert it in the browser, and download the resulting PNG file.",
        },
        {
          question: "Will JPG to PNG make my image transparent?",
          answer: "No. A JPG has no transparency information to recover. Converting it to PNG does not create transparent pixels.",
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
          question: "Is my JPG uploaded to convert it?",
          answer: "No. JPG to PNG conversion happens locally in your browser.",
        },
      ],
    },
    indexable: true,
  },
  {
    slug: "png-to-jpg",
    kind: "task",
    family: "convert",
    operation: "conversion",
    conversion: { inputFormat: "png", outputFormat: "jpeg" },
    title: "PNG to JPG Converter - Convert Images Online",
    cardTitle: "PNG to JPG",
    cardDescription: "Convert PNG images to JPG in your browser, choose a background, and adjust quality.",
    description:
      "Convert a PNG image to a JPG online for free. Choose a background for transparent pixels, adjust quality, and download the result without uploading your image.",
    h1: "Convert PNG to JPG online",
    intro: "Turn a PNG into a JPG while keeping the original pixel dimensions.",
    uploadHeading: "Choose a PNG to convert to JPG",
    content: {
      whatItDoes:
        "Converts a PNG into a JPEG file in your browser and keeps the source width and height.",
      bestFor:
        "Smaller photo files, email attachments, upload forms, and websites that require JPG images.",
      privacy:
        "Your PNG is processed locally in your browser and is not uploaded to SafeImageTools.",
      steps: [
        "Choose a PNG image from your device.",
        "Pick a background for transparent pixels and set JPG quality.",
        "Convert the image, review the result, and download the JPG.",
      ],
      limitations: [
        "JPG cannot preserve transparency; transparent pixels use the background color you choose.",
        "JPG is lossy, so keep the PNG when you need lossless detail or transparency.",
      ],
      faqs: [
        {
          question: "How do I convert PNG to JPG?",
          answer:
            "Choose a PNG, select a background color for transparent areas, choose the quality, and download the JPG created in your browser.",
        },
        {
          question: "Will PNG transparency be preserved in JPG?",
          answer:
            "No. JPG has no transparency channel. Transparent pixels are filled with the background color selected before conversion.",
        },
        {
          question: "Does converting PNG to JPG reduce quality?",
          answer:
            "JPG uses lossy compression. A higher quality setting keeps more detail and creates a larger file.",
        },
        {
          question: "Will the JPG have the same dimensions as the PNG?",
          answer:
            "Yes. This converter keeps the original PNG width and height; it changes the file format, not the pixel dimensions.",
        },
        {
          question: "Is my PNG uploaded to convert it?",
          answer:
            "No. The image is decoded, converted, and encoded locally in your browser.",
        },
      ],
    },
    indexable: true,
  },
  {
    slug: "jpg-to-webp",
    kind: "task",
    family: "convert",
    operation: "conversion",
    conversion: { inputFormat: "jpeg", outputFormat: "webp" },
    title: "JPG to WebP Converter - Convert Images Online",
    cardTitle: "JPG to WebP",
    cardDescription: "Convert JPG images to compact WebP files for modern websites.",
    description:
      "Convert JPG to WebP online for free. Choose WebP quality, keep the original dimensions, and download a WebP image created in your browser.",
    h1: "Convert JPG to WebP online",
    intro: "Create a WebP version of a JPG without changing its pixel dimensions.",
    uploadHeading: "Choose a JPG to convert to WebP",
    content: {
      whatItDoes:
        "Converts a JPG into a WebP image locally while preserving the source width and height.",
      bestFor:
        "Web pages, apps, and delivery pipelines that support WebP and benefit from smaller photo files.",
      privacy:
        "Your JPG is decoded and converted locally in your browser; the source file is not uploaded.",
      steps: [
        "Choose a JPG image from your device.",
        "Set WebP quality based on the balance you want between file size and detail.",
        "Convert the image and download the WebP result.",
      ],
      limitations: [
        "WebP support depends on the destination where you plan to use the file.",
        "Lower quality can reduce file size but may introduce visible compression artifacts.",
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
          question: "Is my JPG uploaded to convert it?",
          answer: "No. JPG to WebP conversion runs locally in your browser.",
        },
      ],
    },
    indexable: true,
  },
  {
    slug: "png-to-webp",
    kind: "task",
    family: "convert",
    operation: "conversion",
    conversion: { inputFormat: "png", outputFormat: "webp" },
    title: "PNG to WebP Converter - Convert Images Online",
    cardTitle: "PNG to WebP",
    cardDescription: "Convert PNG images to WebP while preserving transparency and dimensions.",
    description:
      "Convert PNG to WebP online for free. Keep transparent pixels, choose WebP quality, and download the result without uploading your image.",
    h1: "Convert PNG to WebP online",
    intro: "Create a WebP version of a PNG while keeping its dimensions.",
    uploadHeading: "Choose a PNG to convert to WebP",
    content: {
      whatItDoes:
        "Converts a PNG into a WebP image locally and keeps the original width, height, and transparent areas supported by the browser encoder.",
      bestFor:
        "Web graphics, transparent logos, screenshots, and sites that support modern WebP images.",
      privacy:
        "Your PNG stays in your browser while it is decoded, converted, and encoded; it is not uploaded to a server.",
      steps: [
        "Choose a PNG image from your device.",
        "Set WebP quality and check the transparent preview.",
        "Convert the image and download the WebP output.",
      ],
      limitations: [
        "WebP output may be lossy at lower quality settings, so keep the original PNG when exact pixels matter.",
        "WebP support depends on the app or website where you use the output.",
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
          answer: "The WebP encoder can use a quality setting. Use a high quality and keep the PNG when you need the original lossless source.",
        },
        {
          question: "Will the WebP have the same dimensions as the PNG?",
          answer: "Yes. The output keeps the original PNG width and height.",
        },
        {
          question: "Is my PNG uploaded to convert it?",
          answer: "No. PNG to WebP conversion happens locally in your browser.",
        },
      ],
    },
    indexable: true,
  },
  {
    slug: "webp-to-jpg",
    kind: "task",
    family: "convert",
    operation: "conversion",
    conversion: { inputFormat: "webp", outputFormat: "jpeg" },
    title: "WebP to JPG Converter - Convert Images Online",
    cardTitle: "WebP to JPG",
    cardDescription: "Convert WebP images to JPG for broad compatibility and easy sharing.",
    description:
      "Convert WebP to JPG online for free. Choose a background for transparent WebP pixels, adjust JPG quality, and download the result in your browser.",
    h1: "Convert WebP to JPG online",
    intro: "Turn a WebP into a widely supported JPG without changing its pixel dimensions.",
    uploadHeading: "Choose a WebP to convert to JPG",
    content: {
      whatItDoes:
        "Converts a WebP into a JPG locally, keeps the source dimensions, and lets you choose how transparent pixels are filled.",
      bestFor:
        "Apps, forms, email attachments, or older software that accepts JPG but not WebP.",
      privacy:
        "Your WebP is processed locally in your browser and is not uploaded to SafeImageTools.",
      steps: [
        "Choose a WebP image from your device.",
        "Pick a background for transparent pixels and set JPG quality.",
        "Convert the image, review the result, and download the JPG.",
      ],
      limitations: [
        "JPG cannot preserve transparency, so transparent WebP areas are filled with the selected background color.",
        "JPG uses lossy compression and cannot restore detail that was already lost in the source WebP.",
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
          question: "Is my WebP uploaded to convert it?",
          answer: "No. WebP to JPG conversion happens locally in your browser.",
        },
      ],
    },
    indexable: true,
  },
  {
    slug: "webp-to-png",
    kind: "task",
    family: "convert",
    operation: "conversion",
    conversion: { inputFormat: "webp", outputFormat: "png" },
    title: "WebP to PNG Converter – Free Online",
    seoTitle: "WebP to PNG Converter – Free Online | SafeImageTools",
    cardTitle: "WebP to PNG",
    cardDescription: "Convert WebP images to PNG while keeping transparency and pixel dimensions.",
    description:
      "Convert WebP images to PNG online for free. Preserve transparent pixels, retain exact dimensions, and download lossless PNG files in your browser.",
    h1: "Convert WebP to PNG Online",
    intro: "Create a PNG version of a WebP without changing its pixel dimensions.",
    uploadHeading: "Choose a WebP to convert to PNG",
    content: {
      whatItDoes:
        "Converts a WebP into a PNG locally while preserving transparent pixels supported by the source and browser decoder.",
      bestFor:
        "Editors, design tools, transparent graphics, or upload forms that require PNG files.",
      privacy:
        "Your WebP is decoded and encoded locally in your browser; the source image is not uploaded.",
      steps: [
        "Choose a WebP image from your device.",
        "Review the transparent preview and confirm PNG output.",
        "Convert the file and download the PNG result.",
      ],
      limitations: [
        "PNG output can be larger than WebP because the formats use different compression methods.",
        "Converting a lossy WebP to PNG does not restore detail that was already lost in the WebP source.",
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
          question: "Is my WebP uploaded to convert it?",
          answer: "No. WebP to PNG conversion runs locally in your browser.",
        },
      ],
    },
    indexable: true,
  },
  {
    slug: "rotate-image",
    kind: "task",
    family: "transform",
    operation: "transform",
    title: "Rotate Image Online - 90°, 180° or 270°",
    cardTitle: "Rotate Image",
    cardDescription: "Rotate JPG, PNG, WebP, SVG, and other browser-readable images by 90°, 180°, or 270°.",
    description:
      "Rotate JPG, PNG, or WebP images left or right by 90°, 180°, or 270°. Preview and download the corrected image privately in your browser.",
    h1: "Rotate an image online",
    intro: "Turn a photo left, right, or upside down in your browser.",
    uploadHeading: "Choose an image to rotate",
    focus: { transformMode: "rotate" },
    content: {
      whatItDoes:
        "Turns an image by 90, 180, or 270 degrees around its center before export.",
      bestFor:
        "Fixing sideways phone photos, correcting scanned images, and changing a photo's orientation before sharing it.",
      privacy:
        "The image preview and export are processed locally in your browser without uploading the source file.",
      steps: [
        "Choose a JPG, PNG, WebP, SVG, or another browser-readable image.",
        "Rotate the image left, right, or by 180 degrees and review the preview.",
        "Choose an output format and download the corrected image.",
      ],
      limitations: [
        "Rotation changes the orientation but does not remove unwanted edges; crop the result if you need a tighter frame.",
        "SVG inputs are rasterized on export, and animated GIF inputs export only their first frame.",
        "Exporting to JPG removes transparency because JPG does not support transparent pixels.",
      ],
      faqs: [
        {
          question: "How do I rotate an image online?",
          answer:
            "Choose an image, use the left or right rotate button, review the preview, and download the corrected file.",
        },
        {
          question: "Can I rotate an image 90 degrees?",
          answer:
            "Yes. Each left or right rotation button turns the image by exactly 90 degrees.",
        },
        {
          question: "Can I rotate an image upside down?",
          answer:
            "Yes. Use the 180-degree control to turn the image upside down while keeping its width and height unchanged.",
        },
        {
          question: "Will rotating change the image dimensions?",
          answer:
            "A 90- or 270-degree turn swaps the width and height. A 180-degree turn keeps the same dimensions.",
        },
        {
          question: "Which formats can I download after rotating?",
          answer:
            "You can export the corrected image as PNG, JPG, or WebP.",
        },
        {
          question: "Is my image uploaded when I rotate it?",
          answer:
            "No. Rotation and encoding happen locally in your browser.",
        },
      ],
    },
    indexable: true,
  },
  {
    slug: "flip-image",
    kind: "task",
    family: "transform",
    operation: "transform",
    title: "Flip Image Online - Horizontal or Vertical",
    cardTitle: "Flip Image",
    cardDescription: "Flip JPG, PNG, WebP, SVG, and other browser-readable images horizontally or vertically.",
    description:
      "Flip an image online for free. Mirror it horizontally or vertically, preview the result, and download it without uploading the image.",
    h1: "Flip an image online",
    intro: "Mirror a photo or graphic horizontally or vertically in your browser.",
    uploadHeading: "Choose an image to flip",
    focus: { transformMode: "flip" },
    content: {
      whatItDoes:
        "Mirrors an image from left to right or top to bottom while keeping the original pixel dimensions.",
      bestFor:
        "Correcting mirrored selfies, creating a reflected graphic, or changing the direction of a visual before sharing it.",
      privacy:
        "The image preview and export are processed locally in your browser without uploading the source file.",
      steps: [
        "Choose a JPG, PNG, WebP, SVG, or another browser-readable image.",
        "Flip the image horizontally or vertically and review the preview.",
        "Choose an output format and download the mirrored image.",
      ],
      limitations: [
        "Flipping mirrors the image but does not rotate or crop it; use the rotate or crop tools when you need a different frame.",
        "SVG inputs are rasterized on export, and animated GIF inputs export only their first frame.",
        "Exporting to JPG removes transparency because JPG does not support transparent pixels.",
      ],
      faqs: [
        {
          question: "How do I flip an image online?",
          answer:
            "Choose an image, select horizontal or vertical flip, review the preview, and download the mirrored file.",
        },
        {
          question: "What is the difference between horizontal and vertical flip?",
          answer:
            "A horizontal flip mirrors the image from left to right. A vertical flip mirrors it from top to bottom.",
        },
        {
          question: "Will flipping change the image dimensions?",
          answer:
            "No. A horizontal or vertical flip keeps the same width and height; it only changes the direction of the pixels.",
        },
        {
          question: "Can I flip a selfie so it is not mirrored?",
          answer:
            "Yes. Upload the selfie and use the horizontal flip control to reverse its left and right sides.",
        },
        {
          question: "Which formats can I download after flipping?",
          answer:
            "You can export the mirrored image as PNG, JPG, or WebP.",
        },
        {
          question: "Is my image uploaded when I flip it?",
          answer:
            "No. Flipping and encoding happen locally in your browser.",
        },
      ],
    },
    indexable: true,
  },
  {
    slug: "background-remover",
    kind: "task",
    family: "ai-image",
    operation: "portrait-ai",
    portraitAiAction: "remove-background",
    title: "Remove Image Background – Free AI Preview",
    seoTitle: "Remove Image Background – Free AI Preview | SafeImageTools",
    cardTitle: "Background Remover",
    cardDescription: "Cut out people, pets, and objects and download a transparent cutout.",
    description:
      "Remove a photo background and download a free transparent preview. Sign in and use one available credit from a pack or Premium subscription for an original-size download.",
    h1: "Remove Image Background Online",
    intro:
      "Cut out the subject and download a transparent cutout.",
    uploadHeading: "Choose a photo to remove its background",
    content: {
      whatItDoes:
        "Remove the background and check the transparent result before downloading.",
      bestFor:
        "Photos with a clear subject. Check the edges of hair and glass before downloading.",
      privacy:
        "The selected photo is uploaded for server-side AI processing. A resized preview is free; an original-size HD result requires sign-in and one available credit from a pack or Premium subscription.",
      steps: [
        "Choose a JPG, PNG, or WebP photo.",
        "Select Proceed and check the subject edges.",
        "Check the transparent preview and download the result (JPG cutouts use PNG for transparency).",
      ],
      limitations: [
        "The subject needs to stand out from the background. Glass, wispy hair, overlapping subjects, and busy scenes can have uneven edges or lose detail.",
        "Hair and blurred edges may keep parts of the background. Check the preview before downloading.",
        "The tool accepts static JPG, PNG, and WebP files and preserves the original format (JPG cutouts use PNG for transparency). Animated GIFs and batch processing are not supported.",
        "Static JPG, PNG, and WebP images up to 10 MB and 8 megapixels are supported. The free preview is resized to a maximum 900-pixel edge; an eligible HD result preserves the accepted source dimensions and uses one credit.",
      ],
      faqs: [
        {
          question: "How do I remove the background from an image?",
          answer: "Choose a photo, click Proceed, and check the result. Download the transparent cutout when you're happy with it.",
        },
        {
          question: "Can I remove a white background or cut out a product photo?",
          answer: "Yes. The tool automatically finds the main subject. You cannot choose an object or a color to erase, and crowded scenes may not produce a useful cutout.",
        },
        {
          question: "Is this background remover free?",
          answer: "You can create and download a resized preview for free without signing in. An original-size HD result requires sign-in and one available credit from a pack or Premium subscription.",
        },
        {
          question: "Does SafeImageTools upload my photo to remove the background?",
          answer: "Yes. The photo is uploaded for server-side AI processing. A resized preview is free; an original-size result requires sign-in and one available credit from a pack or Premium subscription.",
        },
        {
          question: "Can I remove the background from a GIF?",
          answer: "No. This tool processes still JPG, PNG, and WebP images and preserves the original format (JPG cutouts use PNG for transparency); animated GIFs are not supported.",
        },
        {
          question: "Will it remove every strand of hair cleanly?",
          answer: "Some strands may be lost or keep bits of the background, especially in blurry photos. Check the preview before downloading.",
        },
      ],
    },
    indexable: true,
  },
  ...backgroundOutputTools,
  {
    slug: "blur-background",
    kind: "task",
    family: "ai-image",
    operation: "portrait-ai",
    portraitAiAction: "blur-background",
    title: "Blur Photo Background Online Free",
    cardTitle: "Blur Photo Background",
    cardDescription: "Blur the background behind a person in a portrait photo, then download an image in the original format.",
      description:
      "Blur a photo background and adjust the free preview. Sign in and use one available credit from a pack or Premium subscription for an original-size image.",
    h1: "Blur a photo background online",
      intro:
      "Keep a clear subject in focus and blur the background. Adjust the preview before downloading.",
    uploadHeading: "Choose a portrait photo to blur its background",
    content: {
      whatItDoes:
        "Blur the background behind your subject, then adjust the strength before downloading.",
      bestFor:
        "Portraits and selfies with a distracting background. This tool works with still photos, not video or calls.",
      privacy:
        "Your photo is uploaded securely for processing under a 24-hour retention and deletion policy. Blur slider changes run locally on the resized preview.",
      steps: [
        "Choose a static JPG, PNG, or WebP photo up to 10 MB and 8 megapixels.",
        "Select Proceed, then adjust the blur with the slider.",
        "Download the resized preview, or sign in and use one available AI credit for an original-size image.",
      ],
      limitations: [
        "This tool is for people. Pets and objects may be blurred along with the background.",
        "Hair and blurred edges can be missed. Check the preview before downloading.",
        "This tool edits one static JPG, PNG, or WebP image at a time and preserves the original format (JPG cutouts use PNG for transparency); it does not process video or video-call backgrounds.",
        "The free preview is resized to a maximum 900-pixel edge. An eligible HD result preserves the accepted source dimensions and uses one credit.",
      ],
      faqs: [
        {
          question: "How do I blur the background of a photo?",
          answer: "Choose a portrait photo and click Proceed. Adjust the slider, then download the result.",
        },
        {
          question: "Can I blur the background in a photo I already took?",
          answer: "Yes. Choose a still portrait photo from your device. The tool keeps a person in focus and blurs the surrounding background.",
        },
        {
          question: "Can I change how much the background is blurred?",
          answer: "Yes. Use the blur-strength slider after processing and review the updated preview before downloading.",
        },
        {
          question: "Does this blur a Zoom or Teams background?",
          answer: "No. It edits a still photo that you upload in the browser. Zoom, Teams, and other live video backgrounds use separate camera or meeting controls.",
        },
        {
          question: "Will it keep products or pets in focus?",
          answer: "This tool is for people. Products and pets may be blurred along with the background.",
        },
        {
          question: "Is my photo uploaded for background blur?",
          answer: "Yes. The image is uploaded securely for processing under a 24-hour retention and deletion policy. Slider changes stay local to the resized preview.",
        },
        {
          question: "Which image formats can I use and download?",
          answer: "Choose a JPG, PNG, or WebP still photo. The finished result keeps the original format (JPG cutouts use PNG for transparency).",
        },
      ],
    },
    indexable: true,
  },
];

const utilityToolSpecs: Array<{
  id: UtilityToolId; family: string; title: string; seoTitle?: string; description: string; intro: string; uploadHeading?: string;
  what: string; best: string; steps: [string, string, string]; limitations: string[];
}> = [
  { id: "bulk-crop", family: "crop", title: "Bulk Crop Images", description: "Crop JPG, PNG, or WebP images with one shared crop and download each successful result.", intro: "Apply one crop area to a batch, then review successful results and any files that need attention.", uploadHeading: "Choose images to crop in bulk", what: "Position a crop rectangle on a reference image and apply the same relative crop to the selected files while retaining each actual source format.", best: "Image sets that share a common layout or need the same edge trim.", steps: ["Choose JPG, PNG, or WebP images. The first 5 ordinary images are free; the existing batch credit rules apply to additional images.", "Drag on the reference image to mark the crop, then move or resize the blue frame. The same relative area is used for every image.", "Crop the batch, inspect each success or failure, and download individual files or a ZIP of successful outputs."], limitations: ["One crop rectangle is applied to each image; subjects are not detected or aligned automatically.", "Failed files do not remove successful results. Charges follow the existing batch policy and are limited to completed eligible results.", "Very large images are limited to 24 megapixels each to protect browser memory."] },
  { id: "image-to-avif", family: "convert", title: "Convert Image to AVIF", description: "Convert JPG, PNG, WebP, or AVIF images to AVIF when browser encoding is supported.", intro: "Create an AVIF copy in your browser and check that the downloaded bytes use the requested format.", uploadHeading: "Choose an image to convert to AVIF", what: "Draw a still image to a browser canvas and verify the browser returned an AVIF file, not a fallback PNG.", best: "Preparing modern web images for services that accept AVIF.", steps: ["Choose one JPG, PNG, WebP, or AVIF image.", "Create the AVIF copy in this browser.", "Check the downloaded file and confirm your destination supports AVIF."], limitations: ["AVIF encoding support varies by browser and device; unsupported encoders return an actionable error.", "Animation and source metadata are not retained.", "Images above 24 megapixels are not accepted."] },
  { id: "blur-face", family: "privacy", title: "Blur a Face in an Image", description: "Blur or pixelate a movable selection while keeping the JPG, PNG, or WebP format.", intro: "Manually mark faces, screens, or other private details and obscure the selected area.", uploadHeading: "Choose an image to blur or pixelate", what: "Drag a selection over the detail, move it or resize its separate handle, then apply blur or pixelation. The output keeps the source format; PNG and WebP transparency is preserved.", best: "Photos where you need to hide a face, badge, screen, address, or other visible detail before sharing.", steps: ["Choose one JPG, PNG, or WebP image and locate the detail in the preview.", "Drag to mark the area, move it from inside the selection, or resize it with the separate handle. Choose blur or pixelation strength.", "Create the result in the source format and inspect the full-size output before sharing it."], limitations: ["The tool does not detect faces or track moving subjects; you must position the selection yourself.", "A rectangular region is processed, so nearby image content may also be obscured.", "AVIF is rejected with a conversion suggestion; unsupported browser encoders return an actionable error. Inspect sensitive details at full size before sharing."] },
  { id: "resize-pixels-kb", family: "resize", title: "Resize Image to Exact Pixels and KB", description: "Set exact image dimensions and a file-size limit. Keep the source format or export a JPG.", intro: "Resize to exact pixels and check whether your image can meet the chosen size range.", uploadHeading: "Choose an image for exact pixels and KB", what: "Keep required dimensions and JPG, PNG, or WebP output. Report the actual size when a byte target cannot be reached.", best: "Image uploads, listings, profile pictures, and forms with specific dimension or size limits.", steps: ["Choose a JPG, PNG, or WebP image and enter the required width, height, and size range.", "Create a file at those exact dimensions. Keep the source format or choose JPG.", "Review the actual file size; the tool does not change dimensions or pad bytes to force a target."], limitations: ["PNG size cannot be tuned through a lossy quality setting; unattainable limits are reported.", "The tool does not validate a specific site's current requirements.", "AVIF is rejected with an actionable conversion suggestion."] },
  { id: "signature-resizer", family: "compression", title: "Resize Signature Image by File Size", description: "Adjust a signature image toward a file-size limit without changing its dimensions or format.", intro: "Create a compact copy of a drawn or scanned signature for digital documents and uploads.", uploadHeading: "Choose an image to resize a signature", what: "Keep the source width, height, and JPG, PNG, or WebP format while adjusting quality where supported.", best: "Digital documents, email attachments, and uploads with a file-size limit.", steps: ["Choose a clear JPG, PNG, or WebP signature image.", "Select the maximum file size.", "Create the file and review its actual size and legibility."], limitations: ["The tool does not change dimensions or inflate the file to reach a minimum size.", "PNG size cannot be tuned through a lossy quality setting; limits may be unattainable.", "A result that misses the requested byte limit is reported honestly."] },
  { id: "combine-images", family: "editor", title: "Combine Two Images", description: "Place two images side by side or stack them with a deliberate output format choice.", intro: "Put two images together in a side-by-side or vertical layout and select the format when the sources differ.", uploadHeading: "Choose two images to combine", what: "Fit two source images on a canvas; matching source formats are kept automatically, while mixed formats require an output selection.", best: "Before-and-after comparisons, simple collages, visual references, and documents that need two images in one file.", steps: ["Choose the first and second image.", "Select a layout, then keep the matching source format or choose an output format for mixed inputs.", "Set a transparent or solid background and inspect the combined result."], limitations: ["Choose Join without gaps to place the edges together. Crop any overlapping parts of two screenshots first.", "JPG cannot preserve transparency; choose PNG or WebP when transparent areas matter.", "When joined, images share the smaller width in a stack or the smaller height side by side. Check the final dimensions before uploading."] },
  { id: "resize-cm-mm", family: "resize", title: "Resize Image to cm or mm", description: "Set physical print dimensions and DPI while retaining JPG, PNG, or WebP output.", intro: "Convert centimeters or millimeters and a selected DPI into pixel dimensions, then fit or crop the image.", what: "Create the exact pixel dimensions for the selected physical size and embed resolution metadata in JPG or PNG.", best: "Prints, forms, and image uploads that specify physical dimensions and resolution.", steps: ["Choose a JPG, PNG, or WebP image and enter width, height, units, and DPI.", "Choose whether to fit the whole image or crop it to fill the target.", "Create the image and verify its pixel dimensions and print settings in your destination app."], limitations: ["Changing DPI metadata does not add detail to a low-resolution source.", "Fit mode adds transparent space for PNG/WebP and white for JPG; cover mode crops edges.", "JPG and PNG carry resolution metadata. WebP uses DPI to calculate pixel dimensions and exports without embedded DPI."] },
  { id: "circle-crop", family: "crop", title: "Circle Crop Image", description: "Create a positioned circle crop while preserving PNG or WebP, with transparent PNG output for JPG.", intro: "Drag and resize the circular crop over your image, then create a transparent avatar or profile image.", what: "Crop any part of the image into a circle with transparent corners; drag to reposition, resize the circle, and zoom independently. PNG and WebP keep their formats, while JPG becomes PNG.", best: "Profile photos, avatars, and circular image placements.", steps: ["Choose a JPG, PNG, or WebP image.", "Drag the circle to reposition it, resize it, and adjust zoom if needed.", "Create the circle crop, inspect the transparent corners, and download the result."], limitations: ["The circle must stay fully inside the image; drag it toward an edge to see the boundary limit.", "JPEG input downloads as PNG because transparency is required; PNG and WebP stay in their formats."] },
  { id: "photo-collage", family: "crop", title: "Make a Photo Collage", description: "Arrange 2 to 9 JPG, PNG, or WebP photos and choose an output that fits your images.", intro: "Pick a collage layout, choose the number of photos, and fill each visible slot.", what: "Arrange photos in a balanced grid, photo strip, portrait stack, or three-column layout. Matching input formats default to that format; mixed formats need an explicit JPG, PNG, or WebP choice.", best: "Simple contact sheets, comparison grids, and shareable photo arrangements.", steps: ["Choose a layout and the number of photos.", "Place each photo in a visible slot and choose whether to fill or fit its frame.", "Keep the source format for matching photos, or choose JPG, PNG, or WebP for mixed photos. Select a solid background for JPG or transparency for PNG/WebP."], limitations: ["This is a fixed grid, not a freeform collage editor with movable layers or text.", "Each source is cropped or contained inside an equal-sized cell.", "JPG fills spacing and transparent photo areas with the selected solid background. PNG and WebP can keep transparent areas."] },
  { id: "watermark-image", family: "watermark", title: "Add a Watermark to Photos Online", seoTitle: "Add Watermark to Photo – Text & Logo | SafeImageTools", description: "Add a live-previewed text or logo watermark to one JPG, PNG, or WebP image.", intro: "Place your name, brand, or logo on one photo and adjust it in the preview before downloading.", uploadHeading: "Choose an image to watermark", what: "Add text or a transparent logo with visual position, size, opacity, color, and tiling controls while preserving the source format and dimensions.", best: "Marking an individual photo, product image, or portfolio preview with a name or brand.", steps: ["Choose one JPG, PNG, or WebP image.", "Enter watermark text or choose a logo, then adjust its appearance while watching the preview.", "Create the watermarked copy and download it in the original format."], limitations: ["The file stays on this device; the tool does not upload or change the original.", "A watermark does not prevent an image from being copied or edited.", "The selected browser must support encoding the original JPG, PNG, or WebP format."] },
  { id: "bulk-watermark", family: "watermark", title: "Bulk Watermark Images", description: "Watermark JPG, PNG, or WebP images with shared placement controls and per-file results.", intro: "Place the same text or logo on a batch and review each successful output before sharing.", what: "Overlay a positioned text or logo mark with adjustable opacity, scale, and tiling while retaining each source format.", best: "Creators preparing a consistent batch of preview or portfolio images.", steps: ["Choose JPG, PNG, or WebP images; the first 5 ordinary images are free under the existing batch policy.", "Choose text or logo, then set position, scale, opacity, color, and tiling.", "Create the batch, inspect each success or failure, and download individual files or a ZIP of successes."], limitations: ["The same watermark placement and style is applied to each image.", "Failed or cancelled items do not discard completed results; existing credit rules apply only to eligible successful results.", "A watermark is not a guarantee that an image cannot be copied or edited."] },
  { id: "image-to-pdf", family: "documents", title: "Convert Images to PDF Online", seoTitle: "Image to PDF Converter – Free Online | SafeImageTools", description: "Combine images in page order into an A4, Letter, or image-sized PDF.", intro: "Place supported still images into a PDF with page sizing and fit controls.", what: "Create one PDF page per still image, honoring EXIF display orientation and selected page fit.", best: "Scans, receipts, and image-based documents that need to be sent as a PDF.", steps: ["Choose up to 30 JPG, PNG, WebP, or AVIF images in page order.", "Select A4, Letter, or image-sized pages and choose fit or fill.", "Create and render-check the PDF for page count, order, orientation, and cropping."], limitations: ["Each chosen image becomes a page; the PDF does not perform OCR or create searchable text.", "Animation and image metadata are not retained in the PDF.", "Large image collections are limited by device memory."] },
  { id: "jpg-to-pdf", family: "documents", title: "Convert JPG to PDF Online", seoTitle: "JPG to PDF Converter – Free Online | SafeImageTools", description: "Convert JPG images into a single PDF document in your browser.", intro: "Turn JPG photos into PDF pages with A4, Letter, or image-sized page options.", uploadHeading: "Choose a JPG to convert to PDF", what: "Create one PDF page per JPG image, honoring EXIF display orientation and selected page fit.", best: "JPG photos, scans, and receipts that need to be combined into one PDF document.", steps: ["Choose up to 30 JPG images in page order.", "Select A4, Letter, or image-sized pages and choose fit or fill.", "Create and download the PDF."], limitations: ["Only JPG input is accepted; convert other formats first if needed.", "Each chosen image becomes a page; the PDF does not perform OCR or create searchable text.", "Large image collections are limited by device memory."] },
  { id: "png-to-pdf", family: "documents", title: "Convert PNG to PDF Online", seoTitle: "PNG to PDF Converter – Free Online | SafeImageTools", description: "Convert PNG images into a single PDF document in your browser.", intro: "Turn PNG photos into PDF pages with A4, Letter, or image-sized page options.", uploadHeading: "Choose a PNG to convert to PDF", what: "Create one PDF page per PNG image, preserving transparency where the page format supports it.", best: "PNG screenshots, graphics, and scans that need to be combined into one PDF document.", steps: ["Choose up to 30 PNG images in page order.", "Select A4, Letter, or image-sized pages and choose fit or fill.", "Create and download the PDF."], limitations: ["Only PNG input is accepted; convert other formats first if needed.", "Each chosen image becomes a page; the PDF does not perform OCR or create searchable text.", "Large image collections are limited by device memory."] },
  { id: "pdf-to-image", family: "documents", title: "Convert PDF Pages to Images", description: "Render PDF pages as JPG or PNG files in your browser.", intro: "Choose JPG or PNG, then save one PDF page or download all pages as a ZIP.", what: "Render each page of a PDF to an image and provide individual downloads or one ZIP archive.", best: "Sharing PDF pages as images or importing page artwork into an image-based workflow.", steps: ["Choose a PDF file.", "Set the render scale and select JPG or PNG.", "Create the page images, review them, and download individually or as a ZIP."], limitations: ["The renderer supports up to 30 MB and 30 pages per file.", "PDF text is rendered into pixels and is no longer selectable in the image output.", "Encrypted PDFs, unusual embedded fonts, and very large pages may not render as expected."] },
  { id: "pdf-to-jpg", family: "documents", title: "Convert PDF to JPG Online", seoTitle: "PDF to JPG Converter – Free Online | SafeImageTools", description: "Render PDF pages as JPG images in your browser.", intro: "Convert one PDF page or the whole file to JPG. Download images separately or together in a ZIP.", what: "Render each page of a PDF to a JPG image and provide individual downloads or one ZIP archive.", best: "Sharing PDF pages as JPG images or importing page artwork into an image-based workflow.", steps: ["Choose a PDF file.", "Choose Page scale. Enter one page number or leave it blank for all pages. Select Create result to make your JPG images.", "Download the JPG pages individually or as a ZIP."], limitations: ["The renderer supports up to 30 MB and 30 pages per file.", "PDF text is rendered into pixels and is no longer selectable in the image output.", "Encrypted PDFs, unusual embedded fonts, and very large pages may not render as expected."] },
  { id: "pdf-to-png", family: "documents", title: "Convert PDF to PNG Online", seoTitle: "PDF to PNG Converter – Free Online | SafeImageTools", description: "Render PDF pages as PNG images in your browser.", intro: "Convert one PDF page or the whole file to PNG. Download images separately or together in a ZIP.", what: "Render each page of a PDF to a PNG image and provide individual downloads or one ZIP archive.", best: "Sharing PDF pages as PNG images or importing page artwork into an image-based workflow.", steps: ["Choose a PDF file.", "Choose Page scale. Enter one page number or leave it blank for all pages. Select Create result to make your PNG images.", "Download the PNG pages individually or as a ZIP."], limitations: ["The renderer supports up to 30 MB and 30 pages per file.", "PDF text is rendered into pixels and is no longer selectable in the image output.", "Encrypted PDFs, unusual embedded fonts, and very large pages may not render as expected."] },
  { id: "favicon-generator", family: "developer", title: "Favicon Generator", description: "Create common favicon and app-icon sizes, a web manifest, and HTML snippet.", intro: "Generate a small bundle of website icon files from one source image.", what: "Create PNG icon sizes, a multi-size ICO, an Apple touch icon, a web manifest, and HTML references in one ZIP.", best: "Developers adding a basic favicon and installable icon assets to a website.", steps: ["Choose a square or nearly square source image.", "Generate the icon size bundle and inspect the included files.", "Download the ZIP and add the icons, manifest, and HTML snippet to your project."], limitations: ["This creates raster icons from one image; it does not draw or optimize a vector logo.", "Review small-size legibility because detailed artwork can disappear at 16 pixels.", "Check your framework's paths and manifest setup before publishing."] },
  { id: "og-image-generator", family: "developer", title: "Open Graph Image Generator", description: "Create a 1200 × 630 social preview graphic from a title and optional background.", intro: "Build a simple Open Graph image with a title, supporting line, and optional background image.", what: "Render a fixed 1200 × 630 PNG with editable text over a chosen color or background image.", best: "Developers and site owners preparing a basic link preview image for a page.", steps: ["Enter a title and optional supporting line.", "Choose a background color or add a background image.", "Create and download the PNG, then add it to your page's Open Graph metadata."], limitations: ["This is a simple text layout with no drag-and-drop layer editor.", "Review title wrapping and contrast before using the image.", "Creating the file does not add metadata to your website automatically."] },
  { id: "image-to-base64", family: "developer", title: "Convert Image to Base64", description: "Create a Base64 data URI with the MIME type of the actual source bytes.", intro: "Encode the original image bytes as a data URI for HTML, CSS, or a test fixture.", what: "Read the selected image locally without converting it and expose its Base64 data URI as selectable text.", best: "Small icons, prototypes, and code examples where embedding a short image string is useful.", steps: ["Choose one JPG, PNG, WebP, AVIF, or GIF up to 10 MB.", "Create the data URI and review its MIME type and text.", "Copy it into your code only where inline image data is appropriate."], limitations: ["Base64 increases payload size and can make HTML or CSS harder to cache and maintain.", "The MIME type describes the detected source bytes; no image conversion is performed.", "Avoid embedding sensitive images in public source code."] },
  { id: "gif-maker", family: "animation", title: "Make a GIF from Images", description: "Turn ordered images into an animated GIF with selectable playback behavior.", intro: "Combine image frames into an animated GIF with adjustable timing, palette size, and loop behavior.", what: "Encode a sequence of still images as a GIF and let you choose one play, three plays, or continuous looping.", best: "Short frame sequences, simple animated demos, and lightweight motion previews.", steps: ["Choose 2 to 60 images and reorder them.", "Set frame delay, output dimensions, palette size, and playback behavior.", "Create the GIF and check its timing, colors, transparency, and file size."], limitations: ["GIF has a limited color palette and does not support smooth photographic gradients well.", "Each frame is fit to a shared canvas; this is not a video editor.", "The animation is limited to 24 megapixels across all output frames."] },
  { id: "video-to-gif", family: "animation", title: "Convert Video to GIF", description: "Extract a short clip from a local video and encode it as a GIF.", intro: "Choose a brief time range and create a reduced-size animated GIF in your browser.", what: "Decode a supported local video, sample frames across the chosen interval, and encode those frames as a GIF.", best: "Short silent loops or reactions that need to work in places where GIF is accepted.", steps: ["Choose a video and enter a start and end time within the 10-second limit.", "Set frame rate and output width to balance smoothness and file size.", "Create the GIF and review the loop before downloading."], limitations: ["Browser video codecs vary; some formats may not decode on your device.", "Conversion is capped at 10 seconds and 60 frames to protect memory.", "GIF has no audio and a limited palette, so video detail and color are reduced."] },
  { id: "compress-gif", family: "animation", title: "Compress an Animated GIF", description: "Reduce GIF scale or colors and compare the real output size.", intro: "Re-encode an animated GIF while preserving its frame delays, transparency, and loop behavior.", what: "Decode and composite one source frame at a time, then encode it with the selected scale and palette limit.", best: "Animated GIFs that need smaller dimensions or a reduced color palette for sharing or embedding.", steps: ["Choose a GIF animation up to 8 MB, 120 frames, and 4 megapixels per canvas.", "Keep the original dimensions or explicitly choose a smaller scale and color count.", "Create the result and compare its actual size; a larger output is reported honestly."], limitations: ["Re-encoding changes palette colors and can increase the file size.", "The tool preserves source frame timing, transparency, and finite, infinite, or absent loop behavior.", "Aggregate decoded and rendered work is limited to protect browser memory."] },
];

const utilityUploadHeadings: Record<UtilityToolId, string> = {
  "bulk-crop": "Choose images to crop in bulk",
  "image-to-avif": "Choose an image to convert to AVIF",
  "blur-face": "Choose an image to blur or pixelate",
  "resize-pixels-kb": "Choose an image for exact pixels and KB",
  "signature-resizer": "Choose an image to resize a signature",
  "combine-images": "Choose two images to combine",
  "resize-cm-mm": "Choose an image for physical print dimensions",
  "circle-crop": "Choose an image to crop into a circle",
  "photo-collage": "Choose images for a collage",
  "watermark-image": "Choose an image to watermark",
  "bulk-watermark": "Choose images to watermark in bulk",
  "image-to-pdf": "Choose images to arrange into a PDF",
  "jpg-to-pdf": "Choose a JPG to convert to PDF",
  "png-to-pdf": "Choose a PNG to convert to PDF",
  "pdf-to-image": "Choose a PDF to convert into images",
  "pdf-to-jpg": "Choose a PDF to convert to JPG",
  "pdf-to-png": "Choose a PDF to convert to PNG",
  "favicon-generator": "Choose an image for favicon icons",
  "og-image-generator": "Create an Open Graph image",
  "image-to-base64": "Choose an image to encode as Base64",
  "gif-maker": "Choose images to make an animated GIF",
  "video-to-gif": "Choose a video to convert to GIF",
  "compress-gif": "Choose an animated GIF to compress",
};

function utilityOutputFormatAnswer(id: UtilityToolId) {
  if (id === "image-to-avif") return "The download is AVIF only when the browser returns valid AVIF bytes. If encoding is unsupported, the tool stops with an error instead of labeling fallback bytes as AVIF.";
  if (id === "image-to-pdf") return "The output is a PDF with one page per selected still image.";
  if (id === "jpg-to-pdf") return "The output is a PDF with one page per selected JPG image.";
  if (id === "png-to-pdf") return "The output is a PDF with one page per selected PNG image.";
  if (id === "pdf-to-image") return "The output uses the JPG or PNG format selected in Settings.";
  if (id === "pdf-to-jpg") return "The output uses the JPG format for each PDF page.";
  if (id === "pdf-to-png") return "The output uses the PNG format for each PDF page.";
  if (id === "favicon-generator") return "The ZIP contains PNG icon sizes, a multi-size ICO file, a web manifest, and an HTML snippet.";
  if (id === "og-image-generator") return "The output is a 1200 × 630 PNG social preview image.";
  if (id === "image-to-base64") return "The data URI MIME type is detected from the original bytes. This tool does not convert the source image.";
  if (id === "gif-maker" || id === "video-to-gif" || id === "compress-gif") return "The output is a GIF animation. GIF compression retains the source timing, transparency, and loop behavior.";
  if (id === "circle-crop") return "PNG and WebP sources keep their formats. JPG becomes PNG because the circular corners need transparency.";
  if (id === "blur-face") return "The downloaded JPG, PNG, or WebP keeps the detected source format. PNG and WebP preserve transparent pixels. If this browser cannot encode the detected source format, the tool reports an error instead of relabeling another format.";
  if (id === "photo-collage") return "Matching JPG, PNG, or WebP inputs default to their source format. Mixed formats require an explicit output choice. JPG uses the selected solid background; PNG and WebP can preserve transparent areas.";
  if (id === "combine-images") return "Matching JPG, PNG, or WebP inputs keep their format. Mixed inputs require an output-format choice. JPG fills transparent areas with the selected background.";
  return "Editing keeps the source JPG, PNG, or WebP format in the downloaded bytes, MIME type, and filename extension. AVIF input is rejected with an actionable conversion message.";
}

toolDefinitions.push(...utilityToolSpecs.map((spec): ToolDefinition => ({
  slug: spec.id,
  utilityId: spec.id,
  isBulk: spec.id === "bulk-crop" || spec.id === "bulk-watermark",
  kind: "task",
  family: spec.family,
  operation: "utility",
  title: spec.title,
  ...(spec.seoTitle ? { seoTitle: spec.seoTitle } : {}),
  cardTitle: spec.title,
  cardDescription: spec.description,
  description: `${spec.intro} Runs in your browser; your original file remains unchanged.`,
  h1: spec.title,
  intro: spec.intro,
  uploadHeading: spec.uploadHeading ?? utilityUploadHeadings[spec.id],
  content: {
    whatItDoes: spec.what,
    bestFor: spec.best,
    privacy: "Files are processed locally in this browser for this tool. The original files stay unchanged, and file names or image contents are not included in tool analytics.",
    steps: spec.steps,
    limitations: spec.limitations,
    faqs: [
      { question: `How do I use ${spec.title.toLowerCase()}?`, answer: spec.steps.join(" ") },
      { question: "What format will I download?", answer: utilityOutputFormatAnswer(spec.id) },
      ...(spec.id === "blur-face" ? [{ question: "Does this tool find faces automatically?", answer: "No. Drag a rectangle over each detail you want to hide. Drag inside it to move it, use the separate corner handle to resize it, then download in the source format. PNG and WebP keep transparency." }] : []),
      ...(spec.id === "photo-collage" ? [{ question: "Can I use different image formats in one collage?", answer: "Yes. Matching formats default to that format; for mixed JPG, PNG, and WebP photos, choose an output format in Settings. JPG uses a selected solid background, while PNG and WebP can preserve transparent space." }] : []),
      { question: "Are my files uploaded?", answer: "No. This tool processes the selected files locally in your browser. Processing speed and format support depend on your device and browser." },
      { question: "Can I change the original file?", answer: "No. The tool creates a separate downloadable result; your source file remains unchanged." },
      { question: "Can I use this tool on my phone?", answer: "Yes, in a current mobile browser. Large images or batches may take longer and use more memory on a phone, so reduce the batch or image size if processing stops." },
    ],
  },
  indexable: true,
})));

const supportedTools: Tool[] = [
  "select",
  "crop",
  "adjustments",
  "filters",
  "draw",
  "text",
  "shapes",
  "export",
  "compress",
  "resize",
];
const supportedAspectRatios: AspectRatio[] = [
  "free",
  "1:1",
  "4:5",
  "16:9",
  "9:16",
  "4:3",
  "3:4",
  "3:2",
  "2:3",
];
const supportedResizeModes: ResizeMode[] = ["crop", "fit", "stretch"];
const supportedResizeBackgrounds: ResizeBackground[] = ["white", "black", "transparent"];
const supportedResizeFormats: ResizeFormat[] = ["png", "jpeg", "webp"];
const supportedAdjustmentKeys: Array<keyof Adjustments> = [
  "brightness",
  "contrast",
  "saturation",
  "exposure",
  "highlights",
  "shadows",
  "temperature",
  "tint",
  "vibrance",
  "sharpness",
  "blur",
  "vignette",
  "hue",
  "sepia",
  "grayscale",
  "invert",
];

function isSupported<T extends string>(value: string, values: readonly T[]): value is T {
  return values.includes(value as T);
}

/**
 * Keep the registry safe to use as both the editor's task configuration and
 * Astro's source of truth for static routes.
 */
export function validateToolDefinitions(definitions: readonly ToolDefinition[] = toolDefinitions): void {
  const errors: string[] = [];
  const routes = new Map<string, string>();
  const familyIds = new Set<string>();
  const familyParentSlugs = new Set<string>();

  for (const family of toolFamilyDefinitions) {
    if (familyIds.has(family.id)) {
      errors.push(`duplicate tool family "${family.id}"`);
    }
    familyIds.add(family.id);

    if (family.parentSlug && familyParentSlugs.has(family.parentSlug)) {
      errors.push(`duplicate family parent "${family.parentSlug}"`);
    }
    if (family.parentSlug) {
      familyParentSlugs.add(family.parentSlug);
    }
  }

  for (const tool of definitions) {
    const routeNames = [tool.slug, ...(tool.aliases ?? [])];
    for (const routeName of routeNames) {
      if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(routeName)) {
        errors.push(`${tool.slug}: invalid route name "${routeName}"`);
      }
      const owner = routes.get(routeName);
      if (owner) {
        errors.push(`duplicate route "${routeName}" used by ${owner} and ${tool.slug}`);
      } else {
        routes.set(routeName, tool.slug);
      }
    }

    if (
      !tool.title.trim() ||
      !tool.cardTitle.trim() ||
      !tool.cardDescription.trim() ||
      !tool.h1.trim() ||
      !tool.description.trim() ||
      !tool.intro.trim()
    ) {
      errors.push(`${tool.slug}: title, cardTitle, cardDescription, h1, description, and intro are required`);
    }
    if (tool.indexable && tool.kind !== "directory" && !tool.uploadHeading?.trim() && !["gta-wallpaper", "gta-thumbnail", "gta-emblem", "gta-wasted-banner"].includes(tool.operation)) {
      errors.push(`${tool.slug}: uploadHeading is required for indexable editor pages`);
    }
    if (!tool.content.whatItDoes.trim() || !tool.content.bestFor.trim() || !tool.content.privacy.trim()) {
      errors.push(`${tool.slug}: whatItDoes, bestFor, and privacy content are required`);
    }
    if (tool.content.steps.length < 3) {
      errors.push(`${tool.slug}: at least three how-to steps are required`);
    }
    if (tool.content.faqs.length === 0) {
      errors.push(`${tool.slug}: FAQs are required`);
    }
    if (!isSupported(tool.operation, ["editor", "crop", "adjustment", "filter", "compression", "resize", "conversion", "transform", "metadata", "metadata-viewer", "passport", "ai-detector", "redaction", "gemini-watermark", "portrait-ai", "utility", "gta-wallpaper", "gta-thumbnail", "gta-emblem", "gta-wasted-banner"] as const)) {
      errors.push(`${tool.slug}: unsupported operation "${tool.operation}"`);
    }
    if (tool.operation === "utility" && !tool.utilityId) errors.push(`${tool.slug}: utility pages must declare a utilityId`);
    if (tool.operation !== "utility" && tool.utilityId) errors.push(`${tool.slug}: utilityId requires the utility operation`);
    if (tool.operation === "portrait-ai" && !tool.portraitAiAction) {
      errors.push(`${tool.slug}: portrait-ai pages must declare a portraitAiAction`);
    }
    if (tool.operation !== "portrait-ai" && tool.portraitAiAction) {
      errors.push(`${tool.slug}: portraitAiAction requires the portrait-ai operation`);
    }
    if (tool.operation === "portrait-ai" && tool.portraitAiAction === "blur-background" && tool.portraitBackgroundMode) {
      errors.push(`${tool.slug}: portraitBackgroundMode is only supported by background removal pages`);
    }
    if (tool.indexable && tool.kind !== "directory" && !familyIds.has(tool.family)) {
      errors.push(`${tool.slug}: family "${tool.family}" is not registered`);
    }
    if (tool.activeTool && !isSupported(tool.activeTool, supportedTools)) {
      errors.push(`${tool.slug}: unsupported active tool "${tool.activeTool}"`);
    }

    const inputFormats: readonly ConversionInputFormat[] = [...CONVERSION_FORMATS, "heic"];
    if (tool.conversion?.inputFormat && !inputFormats.includes(tool.conversion.inputFormat)) {
      errors.push(`${tool.slug}: unsupported conversion input format "${tool.conversion.inputFormat}"`);
    }
    if (tool.conversion?.outputFormat && !CONVERSION_FORMATS.includes(tool.conversion.outputFormat)) {
      errors.push(`${tool.slug}: unsupported conversion output format "${tool.conversion.outputFormat}"`);
    }
    if (tool.conversion?.inputFormat === "heic" && tool.conversion.outputFormat !== "jpeg") {
      errors.push(`${tool.slug}: the HEIC converter currently supports JPG output only`);
    }
    if (
      tool.operation === "conversion" &&
      tool.conversion?.inputFormat &&
      tool.conversion?.outputFormat &&
      tool.conversion.inputFormat === tool.conversion.outputFormat
    ) {
      errors.push(`${tool.slug}: conversion input and output formats must differ`);
    }

    const focus = tool.focus;
    for (const focusedTool of focus?.allowedTools ?? []) {
      if (!isSupported(focusedTool, supportedTools)) {
        errors.push(`${tool.slug}: unsupported focus tool "${focusedTool}"`);
      }
    }
    for (const adjustmentKey of focus?.adjustmentKeys ?? []) {
      if (!isSupported(adjustmentKey, supportedAdjustmentKeys)) {
        errors.push(`${tool.slug}: unsupported adjustment key "${adjustmentKey}"`);
      }
    }
    for (const aspectRatio of [
      ...(focus?.allowedAspectRatios ?? []),
      ...(focus?.lockedAspectRatio ? [focus.lockedAspectRatio] : []),
      ...(tool.defaultState?.aspectRatio ? [tool.defaultState.aspectRatio] : []),
    ]) {
      if (!isSupported(aspectRatio, supportedAspectRatios)) {
        errors.push(`${tool.slug}: unsupported aspect ratio "${aspectRatio}"`);
      }
    }
    for (const filterId of [
      ...(focus?.filterIds ?? []),
      ...(tool.defaultState?.filterId ? [tool.defaultState.filterId] : []),
    ]) {
      if (!allFilterIds.includes(filterId)) {
        errors.push(`${tool.slug}: unknown filter "${filterId}"`);
      }
    }
    if (
      focus?.lockedAspectRatio &&
      !focus.allowedAspectRatios?.includes(focus.lockedAspectRatio)
    ) {
      errors.push(`${tool.slug}: lockedAspectRatio must be listed in allowedAspectRatios`);
    }
    if (tool.defaultState?.filterId && focus?.filterIds && !focus.filterIds.includes(tool.defaultState.filterId)) {
      errors.push(`${tool.slug}: default filter must be allowed by the focused page`);
    }
    if (focus?.compressionTargetKb !== undefined) {
      if (
        !Number.isInteger(focus.compressionTargetKb) ||
        focus.compressionTargetKb < MIN_COMPRESSION_TARGET_KB
      ) {
        errors.push(
          `${tool.slug}: compressionTargetKb must be an integer of at least ${MIN_COMPRESSION_TARGET_KB}`,
        );
      }
      if (tool.operation !== "compression" || tool.activeTool !== "compress") {
        errors.push(
          `${tool.slug}: compressionTargetKb requires the compression operation and active tool`,
        );
      }
      if (focus.allowedTools && !focus.allowedTools.includes("compress")) {
        errors.push(
          `${tool.slug}: compressionTargetKb requires the compress tool to be allowed`,
        );
      }
    }
    if (focus?.compressionTargetBytes !== undefined && (
      focus.compressionTargetKb === undefined ||
      !Number.isInteger(focus.compressionTargetBytes) ||
      focus.compressionTargetBytes < MIN_COMPRESSION_TARGET_KB * 1024 ||
      focus.compressionTargetBytes > focus.compressionTargetKb * 1024
    )) {
      errors.push(`${tool.slug}: compressionTargetBytes requires a valid fixed compression ceiling`);
    }
    const resizeCanBeReachedAfterCrop = Boolean(
      focus?.continueAfterCrop && focus.allowedTools?.includes("crop"),
    );
    if (focus?.resizeDimensions) {
      const { width, height } = focus.resizeDimensions;
      if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1) {
        errors.push(`${tool.slug}: resizeDimensions must contain positive integer width and height`);
      }
      if (
        tool.operation !== "resize" ||
        (tool.activeTool !== "resize" &&
          !focus.allowedTools?.includes("resize") &&
          !resizeCanBeReachedAfterCrop)
      ) {
        errors.push(`${tool.slug}: resizeDimensions require the resize operation and active tool`);
      }
    }
    if (focus?.defaultResizeDimensions) {
      const { width, height } = focus.defaultResizeDimensions;
      if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1) {
        errors.push(`${tool.slug}: defaultResizeDimensions must contain positive integer width and height`);
      }
      if (focus.squareOutput && width !== height) {
        errors.push(`${tool.slug}: square output defaults must have equal width and height`);
      }
    }
    if (focus?.resizeMode && !supportedResizeModes.includes(focus.resizeMode)) {
      errors.push(`${tool.slug}: unsupported resize mode "${focus.resizeMode}"`);
    }
    if (focus?.allowedResizeModes) {
      if (focus.allowedResizeModes.length === 0) {
        errors.push(`${tool.slug}: allowedResizeModes must contain at least one resize mode`);
      }
      for (const resizeMode of focus.allowedResizeModes) {
        if (!supportedResizeModes.includes(resizeMode)) {
          errors.push(`${tool.slug}: unsupported allowed resize mode "${resizeMode}"`);
        }
      }
      if (focus.resizeMode && !focus.allowedResizeModes.includes(focus.resizeMode)) {
        errors.push(`${tool.slug}: resizeMode must be listed in allowedResizeModes`);
      }
      if (
        focus.lockedResizeMode &&
        !focus.allowedResizeModes.includes(focus.lockedResizeMode)
      ) {
        errors.push(`${tool.slug}: lockedResizeMode must be listed in allowedResizeModes`);
      }
    }
    if (
      focus?.lockedResizeMode &&
      !supportedResizeModes.includes(focus.lockedResizeMode)
    ) {
      errors.push(`${tool.slug}: unsupported locked resize mode "${focus.lockedResizeMode}"`);
    }
    if (
      focus?.resizeMode &&
      focus?.lockedResizeMode &&
      focus.resizeMode !== focus.lockedResizeMode
    ) {
      errors.push(`${tool.slug}: resizeMode must match lockedResizeMode`);
    }
    if (focus?.resizeBackground && !supportedResizeBackgrounds.includes(focus.resizeBackground)) {
      errors.push(`${tool.slug}: unsupported resize background "${focus.resizeBackground}"`);
    }
    if (focus?.resizeFormat) {
      errors.push(`${tool.slug}: editing tools must preserve the input format; use a converter for format changes`);
    }
    if (focus?.resizeFormat && !supportedResizeFormats.includes(focus.resizeFormat)) {
      errors.push(`${tool.slug}: unsupported resize format "${focus.resizeFormat}"`);
    }
    if (focus?.resizeMode || focus?.resizeBackground || focus?.resizeFormat || focus?.squareOutput) {
      if (tool.operation !== "resize") {
        errors.push(`${tool.slug}: resize focus settings require the resize operation`);
      }
      if (
        tool.activeTool !== "resize" &&
        !focus.allowedTools?.includes("resize") &&
        !resizeCanBeReachedAfterCrop
      ) {
        errors.push(`${tool.slug}: resize focus settings require the resize tool to be active or allowed`);
      }
    }
    if (focus?.continueAfterCrop) {
      if (tool.operation !== "resize" || tool.activeTool !== "crop" || !focus.allowedTools?.includes("crop")) {
        errors.push(`${tool.slug}: continueAfterCrop requires an initial crop tool and a resize operation`);
      }
    }
    if (tool.kind === "task" && !tool.activeTool && !["conversion", "transform", "metadata", "metadata-viewer", "passport", "ai-detector", "redaction", "gemini-watermark", "portrait-ai", "utility", "gta-wallpaper", "gta-thumbnail", "gta-emblem", "gta-wasted-banner"].includes(tool.operation)) {
      errors.push(`${tool.slug}: task pages must declare an activeTool`);
    }
  }

  for (const family of toolFamilyDefinitions) {
    const familyTools = definitions.filter(
      (tool) => tool.indexable && tool.kind !== "directory" && tool.family === family.id,
    );
    if (familyTools.length === 0) {
      errors.push(`${family.id}: category has no indexable catalogue tools`);
    }

    if (!family.parentSlug) continue;

    const familyParents = definitions.filter(
      (tool) => tool.kind === "parent" && tool.family === family.id,
    );
    const configuredParent = definitions.find((tool) => tool.slug === family.parentSlug);

    if (!configuredParent) {
      errors.push(`${family.id}: family parent "${family.parentSlug}" does not exist`);
      continue;
    }
    if (configuredParent.kind !== "parent" || configuredParent.family !== family.id) {
      errors.push(
        `${family.id}: family parent "${family.parentSlug}" must be a parent tool in the same family`,
      );
    }
    if (familyParents.length !== 1) {
      errors.push(`${family.id}: expected exactly one parent tool, found ${familyParents.length}`);
    }
  }

  if (errors.length > 0) {
    throw new Error(`Invalid tool registry:\n- ${errors.join("\n- ")}`);
  }
}

validateToolDefinitions();

const toolsBySlug = new Map(toolDefinitions.map((tool) => [tool.slug, tool]));
const familiesById = new Map(toolFamilyDefinitions.map((family) => [family.id, family]));

export function getToolFamilyDefinitions(): readonly ToolFamilyDefinition[] {
  return toolFamilyDefinitions;
}

export function getToolFamilyDefinition(familyId: string): ToolFamilyDefinition | undefined {
  return familiesById.get(familyId);
}

export function getToolDefinition(slug: string): ToolDefinition | undefined {
  return toolsBySlug.get(slug);
}

export function getIndexableToolDefinitions(): ToolDefinition[] {
  return toolDefinitions.filter((tool) => tool.indexable);
}

export function getGamingToolDefinitions(): ToolDefinition[] {
  return toolDefinitions.filter((tool) => tool.family === "gaming" && tool.indexable);
}

export function getCatalogueToolDefinitions(): ToolDefinition[] {
  return toolDefinitions.filter((tool) => tool.indexable && tool.kind !== "directory");
}

export function getTaskInitialState(tool?: ToolDefinition) {
  return {
    activeTool: tool?.activeTool ?? "select",
    aspectRatio: tool?.defaultState?.aspectRatio ?? "free",
    adjustments: {
      ...DEFAULT_ADJUSTMENTS,
      ...(FILTER_PRESETS.find(filter => filter.id === tool?.defaultState?.filterId)?.adjustments ?? {}),
      ...(tool?.defaultState?.adjustments ?? {}),
    },
    activeFilter: tool?.defaultState?.filterId ?? null,
  } as const;
}
