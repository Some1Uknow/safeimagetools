import { PDFDocument } from "pdf-lib";
import { canvasBlob, cleanBaseName, decodeImage, detectImageFormat, makeCanvas, output, yieldToBrowser } from "./canvas";
import type { UtilityInput, UtilityOutput } from "./types";

const MAX_PDF_BYTES = 30 * 1024 * 1024;
const MAX_PDF_IMAGE_PAGES = 30;
const MAX_PDF_INPUT_PIXELS = 48_000_000;
const MAX_PDF_RENDER_PAGE_PIXELS = 12_000_000;
const MAX_PDF_RENDER_PIXELS = 24_000_000;

function getPageSize(value: string) {
  if (value === "letter") return { width: 612, height: 792 };
  if (value === "original") return null;
  if (value === "a4") return { width: 595.28, height: 841.89 };
  throw new Error("Choose A4, US Letter, or image-sized pages.");
}

async function isPdf(file: File) {
  const signature = new TextDecoder().decode(await file.slice(0, 5).arrayBuffer());
  if (!signature.startsWith("%PDF-")) throw new Error("The selected file contents are not a PDF. Check the file and try again.");
}

export async function processImagesToPdf(files: File[], input: UtilityInput): Promise<UtilityOutput> {
  if (files.length < 1 || files.length > MAX_PDF_IMAGE_PAGES) throw new Error("Choose between 1 and 30 images for one PDF.");
  if (files.reduce((sum, file) => sum + file.size, 0) > 100 * 1024 * 1024) throw new Error("This image set is above 100 MB total. Split it into smaller PDFs.");
  const document = await PDFDocument.create();
  const pageSize = getPageSize(String(input.settings.pageSize ?? "a4"));
  const fitMode = String(input.settings.fit ?? "contain");
  if (fitMode !== "contain" && fitMode !== "fill") throw new Error("Choose whether images should fit the page or fill it.");
  let totalPixels = 0;
  for (let index = 0; index < files.length; index += 1) {
    input.signal?.throwIfAborted();
    const format = await detectImageFormat(files[index]);
    if (format === "gif") throw new Error(`${files[index].name}: Choose a still JPG, PNG, WebP, or AVIF image. Animated images are not supported in PDF pages.`);
    const bitmap = await decodeImage(files[index], ["jpeg", "png", "webp", "avif"], input.signal);
    try {
      totalPixels += bitmap.width * bitmap.height;
      if (totalPixels > MAX_PDF_INPUT_PIXELS) throw new Error("These images exceed the 48 megapixel total PDF input limit. Split them into smaller PDFs.");
      const { canvas, context } = makeCanvas(bitmap.width, bitmap.height);
      try {
        const pdfFormat = format === "jpeg" ? "jpeg" : "png";
        if (pdfFormat === "jpeg") {
          context.fillStyle = "#ffffff";
          context.fillRect(0, 0, bitmap.width, bitmap.height);
        }
        // createImageBitmap applies EXIF orientation; rasterize that displayed bitmap
        // instead of embedding original JPEG bytes whose orientation PDF viewers ignore.
        context.drawImage(bitmap, 0, 0);
        const raster = await canvasBlob(canvas, pdfFormat === "jpeg" ? "image/jpeg" : "image/png", 0.94);
        const imageBytes = new Uint8Array(await raster.arrayBuffer());
        const embedded = pdfFormat === "jpeg" ? await document.embedJpg(imageBytes) : await document.embedPng(imageBytes);
        const size = pageSize ?? { width: embedded.width, height: embedded.height };
        const page = document.addPage([size.width, size.height]);
        const scale = fitMode === "fill"
          ? Math.max(size.width / embedded.width, size.height / embedded.height)
          : Math.min(size.width / embedded.width, size.height / embedded.height);
        const width = embedded.width * scale;
        const height = embedded.height * scale;
        page.drawImage(embedded, {
          x: (size.width - width) / 2,
          y: (size.height - height) / 2,
          width,
          height,
        });
      } finally {
        canvas.width = canvas.height = 0;
      }
    } finally {
      bitmap.close();
    }
    input.onProgress?.(index + 1, files.length);
    await yieldToBrowser(input.signal);
  }
  input.signal?.throwIfAborted();
  const bytes = await document.save({ useObjectStreams: true });
  if (bytes.byteLength > 100 * 1024 * 1024) throw new Error("The PDF result exceeds the 100 MB safety limit. Use fewer or smaller images.");
  const name = files.length === 1 ? `${cleanBaseName(files[0].name)}.pdf` : "images-combined.pdf";
  const pdfBuffer = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(pdfBuffer).set(bytes);
  return output(new Blob([pdfBuffer], { type: "application/pdf" }), name);
}

export async function processPdfToImages(file: File, input: UtilityInput): Promise<UtilityOutput[]> {
  if (file.size <= 0 || file.size > MAX_PDF_BYTES) throw new Error("Choose a non-empty PDF smaller than 30 MB.");
  await isPdf(file);
  input.signal?.throwIfAborted();
  const pdfjs = await import("pdfjs-dist");
  input.signal?.throwIfAborted();
  pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.mjs", import.meta.url).toString();
  const sourceBytes = await file.arrayBuffer();
  input.signal?.throwIfAborted();
  const loading = pdfjs.getDocument({ data: new Uint8Array(sourceBytes), verbosity: 0 });
  let abortLoading: (() => void) | null = null;
  const abortPromise = new Promise<never>((_, reject) => {
    abortLoading = () => { void loading.destroy(); reject(new DOMException("Processing was canceled.", "AbortError")); };
    input.signal?.addEventListener("abort", abortLoading, { once: true });
    if (input.signal?.aborted) abortLoading();
  });
  let timeoutId: ReturnType<typeof setTimeout>;
  const timeout = new Promise<never>((_, reject) => { timeoutId = setTimeout(() => {
    void loading.destroy();
    reject(new Error("The PDF renderer took too long to load. Refresh the page or try another PDF."));
  }, 15_000); });
  let document: Awaited<typeof loading.promise>;
  try {
    document = await Promise.race([loading.promise, abortPromise, timeout]);
  } catch (error) {
    await loading.destroy().catch(() => undefined);
    if (abortLoading) input.signal?.removeEventListener("abort", abortLoading);
    throw error;
  } finally {
    clearTimeout(timeoutId!);
  }
  try {
    if (document.numPages > MAX_PDF_IMAGE_PAGES) throw new Error("This tool can convert up to 30 PDF pages at a time.");
    const requested = String(input.settings.pageNumber ?? "").trim();
    if (requested && (!/^\d+$/.test(requested) || Number(requested) < 1 || Number(requested) > document.numPages)) {
      throw new Error("Choose a page in this PDF or leave the page number blank for all pages.");
    }
    const first = requested ? Number(requested) : 1;
    const last = requested ? first : document.numPages;
    const scale = Number(input.settings.scale ?? 1.5);
    if (!Number.isFinite(scale) || scale < 0.75 || scale > 3) throw new Error("Choose a PDF render scale from 0.75 to 3.");
    const format = String(input.settings.format ?? "jpeg");
    if (format !== "jpeg" && format !== "png") throw new Error("Choose JPG or PNG output.");
    const results: UtilityOutput[] = [];
    let totalPixels = 0;
    for (let pageNumber = first; pageNumber <= last; pageNumber += 1) {
      input.signal?.throwIfAborted();
      let pageTimeoutId: ReturnType<typeof setTimeout> | undefined;
      const pageTimeout = new Promise<never>((_, reject) => {
        pageTimeoutId = setTimeout(() => {
          void loading.destroy();
          reject(new Error(`PDF page ${pageNumber} took too long to load. Try another file or split the PDF.`));
        }, 15_000);
      });
      let page: Awaited<ReturnType<typeof document.getPage>>;
      try {
        page = await Promise.race([document.getPage(pageNumber), abortPromise, pageTimeout]);
      } finally {
        if (pageTimeoutId) clearTimeout(pageTimeoutId);
      }
      let canvas: HTMLCanvasElement | null = null;
      let renderTask: ReturnType<typeof page.render> | null = null;
      const cancelRender = () => renderTask?.cancel();
      input.signal?.addEventListener("abort", cancelRender, { once: true });
      try {
        const viewport = page.getViewport({ scale });
        const width = Math.ceil(viewport.width);
        const height = Math.ceil(viewport.height);
        const pagePixels = width * height;
        totalPixels += pagePixels;
        if (pagePixels > MAX_PDF_RENDER_PAGE_PIXELS || totalPixels > MAX_PDF_RENDER_PIXELS) {
          throw new Error(`PDF page ${pageNumber} would exceed the safe rendering limit. Lower the output scale or split the PDF.`);
        }
        const prepared = makeCanvas(width, height);
        canvas = prepared.canvas;
        const { context } = prepared;
        if (format === "jpeg") {
          context.fillStyle = "#ffffff";
          context.fillRect(0, 0, width, height);
        }
        renderTask = page.render({ canvasContext: context, viewport });
        let renderTimeoutId: ReturnType<typeof setTimeout> | undefined;
        const renderTimeout = new Promise<never>((_, reject) => {
          renderTimeoutId = setTimeout(() => {
            renderTask?.cancel();
            void loading.destroy();
            reject(new Error(`PDF page ${pageNumber} took too long to render. Lower the output scale or use another file.`));
          }, 30_000);
        });
        try {
          await Promise.race([renderTask.promise, abortPromise, renderTimeout]);
        } finally {
          if (renderTimeoutId) clearTimeout(renderTimeoutId);
        }
        const mime = format === "png" ? "image/png" : "image/jpeg";
        const blob = await canvasBlob(canvas, mime, format === "jpeg" ? 0.92 : undefined);
        results.push(output(blob, `${cleanBaseName(file.name)}-page-${String(pageNumber).padStart(2, "0")}.${format === "jpeg" ? "jpg" : "png"}`, width, height));
      } finally {
        input.signal?.removeEventListener("abort", cancelRender);
        renderTask?.cancel();
        page.cleanup();
        if (canvas) canvas.width = canvas.height = 0;
      }
      input.onProgress?.(pageNumber - first + 1, last - first + 1);
      await yieldToBrowser(input.signal);
    }
    return results;
  } finally {
    if (abortLoading) input.signal?.removeEventListener("abort", abortLoading);
    await loading.destroy();
  }
}
