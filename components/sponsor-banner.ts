import { useCallback, useEffect, useRef, useState } from 'react';

const OUTPUT_SIZE = 300;
const CONTENT_SIZE = OUTPUT_SIZE * 0.5;
const MAX_OUTPUT_BYTES = 512 * 1024;
const MAX_SOURCE_BYTES = 20 * 1024 * 1024;
const MAX_SOURCE_PIXELS = 40_000_000;

async function canvasBlob(canvas: HTMLCanvasElement, mime: string, quality?: number): Promise<Blob | null> {
 return new Promise(resolve => canvas.toBlob(resolve, mime, quality));
}

async function normalizedFile(file: File, onSquareDetected: (isSquare: boolean) => void): Promise<{ file: File; isSquare: boolean }> {
 if (!['image/png', 'image/jpeg'].includes(file.type)) {
  throw new Error('Choose a PNG or JPEG image.');
 }
 if (!file.size || file.size > MAX_SOURCE_BYTES) {
  throw new Error('Choose an image smaller than 20 MB so it can be prepared in your browser.');
 }

 let bitmap: ImageBitmap;
 try {
  bitmap = await createImageBitmap(file);
 } catch {
  throw new Error('This image could not be read. Choose a valid PNG or JPEG.');
 }

 try {
  if (!bitmap.width || !bitmap.height || bitmap.width * bitmap.height > MAX_SOURCE_PIXELS) {
   throw new Error('This image is too large to prepare safely. Choose a smaller image.');
  }
  const isSquare = bitmap.width === bitmap.height;
  onSquareDetected(isSquare);
  const scale = isSquare
   ? OUTPUT_SIZE / bitmap.width
   : Math.min(CONTENT_SIZE / bitmap.width, CONTENT_SIZE / bitmap.height);
  const drawWidth = bitmap.width * scale;
  const drawHeight = bitmap.height * scale;
  const offsetX = (OUTPUT_SIZE - drawWidth) / 2;
  const offsetY = (OUTPUT_SIZE - drawHeight) / 2;
  const canvas = document.createElement('canvas');
  canvas.width = OUTPUT_SIZE;
  canvas.height = OUTPUT_SIZE;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('This image could not be prepared. Please try another PNG or JPEG.');
  if (file.type === 'image/jpeg') {
   context.fillStyle = '#fff';
   context.fillRect(0, 0, OUTPUT_SIZE, OUTPUT_SIZE);
  }
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = 'high';
  context.drawImage(
   bitmap,
   0,
   0,
   bitmap.width,
   bitmap.height,
   offsetX,
   offsetY,
   drawWidth,
   drawHeight,
  );

  let blob = await canvasBlob(canvas, file.type, file.type === 'image/jpeg' ? 0.9 : undefined);
  if (!blob) throw new Error('This image could not be prepared. Please try another PNG or JPEG.');
  if (file.type === 'image/jpeg' && blob.size > MAX_OUTPUT_BYTES) {
   for (const quality of [0.82, 0.74, 0.66]) {
    const compressed = await canvasBlob(canvas, file.type, quality);
    if (compressed) blob = compressed;
    if (blob.size <= MAX_OUTPUT_BYTES) break;
   }
  }
  if (blob.size > MAX_OUTPUT_BYTES) {
   throw new Error('The prepared banner is over 512 KB. Try a simpler image or choose JPEG.');
  }

  const baseName = file.name.replace(/\.[^.]+$/, '');
  const extension = file.type === 'image/png' ? '.png' : '.jpg';
  return {
   file: new File([blob], `${baseName}${extension}`, { type: file.type, lastModified: file.lastModified }),
   isSquare,
  };
 } finally {
  bitmap.close();
 }
}

export function useSponsorBanner() {
 const [file, setFile] = useState<File | null>(null);
 const [selected, setSelected] = useState(false);
 const [processing, setProcessing] = useState(false);
 const [error, setError] = useState('');
 const [needsSquareFit, setNeedsSquareFit] = useState(false);
 const [previewUrl, setPreviewUrl] = useState<string | null>(null);
 const selection = useRef(0);

 useEffect(() => () => {
  selection.current += 1;
 }, []);
 useEffect(() => {
  if (!previewUrl) return;
  return () => URL.revokeObjectURL(previewUrl);
 }, [previewUrl]);

 const select = useCallback(async (input: File | null) => {
  const currentSelection = ++selection.current;
  setSelected(Boolean(input));
  setFile(null);
  setError('');
  setNeedsSquareFit(false);
  setPreviewUrl(null);
  setProcessing(Boolean(input));
  if (!input) return;

  try {
   const prepared = await normalizedFile(input, isSquare => {
    if (currentSelection === selection.current) setNeedsSquareFit(!isSquare);
   });
   if (currentSelection !== selection.current) return;
   setFile(prepared.file);
   setNeedsSquareFit(!prepared.isSquare);
   setPreviewUrl(URL.createObjectURL(prepared.file));
  } catch (cause) {
   if (currentSelection !== selection.current) return;
   setError(cause instanceof Error ? cause.message : 'This image could not be prepared. Please try another PNG or JPEG.');
  } finally {
   if (currentSelection === selection.current) setProcessing(false);
  }
 }, []);

 return { file, selected, processing, error, needsSquareFit, previewUrl, select };
}
