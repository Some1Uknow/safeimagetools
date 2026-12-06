/**
 * Image → GTA Online crew emblem converter.
 *
 * The Social Club emblem editor stores an emblem as a set of rectangle layers plus a
 * vector preview. This module reduces an image to horizontal (or vertical) gradient
 * strips, builds the 512 × 512 SVG preview, and emits the matching `rectangles/21`
 * layer payload used by the community "Emblem Helper" import method.
 *
 * The format and method originate with Emblem Helper 1.1 by Flashback-GTA. This is an
 * independent browser implementation for SafeImageTools.
 */

export type EmblemOrientation = "auto" | "rows" | "columns";
export type EmblemPrecision = 3 | 4 | 5;
export type EmblemSize = 64 | 128 | 256 | 512;

export interface EmblemOptions {
  size: EmblemSize;
  smoothing: boolean;
  lowColour: boolean;
  orientation: EmblemOrientation;
  precision: EmblemPrecision;
}

export interface EmblemLayer {
  id: string;
  name: string;
  type: "square" | "path";
  y: number;
  x: number;
  scaleY: number;
  scaleX: number;
  invertedY: boolean | number;
  invertedX: boolean | number;
  rotation: number;
  opacity: number;
  index: number;
  color: string;
  isFilled: boolean | number;
  internal: boolean | number;
  locked: boolean | number;
  tBold: boolean | number;
  tItalic: boolean | number;
  fontFamily: null;
  borderColor: string;
  borderSize: number;
  gradientStyle: string;
  slug: string;
  width: number;
  height: number;
}

export interface EmblemResult {
  svg: string;
  layers: EmblemLayer[];
  encodedLength: number;
  orientation: "Rows" | "Columns";
}

interface Strip {
  id: number;
  visible: boolean;
  stops: [number, string, number][];
  span: number;
  origin: number;
}

const BASE_PATH =
  "M0,0H66.437V300H0V148.125C0,148.125,0.04,147.744,0,147.625C-0.063,147.437,0,147.062,0,147.062V0Z";

function roundTo(value: number, precision: number): number {
  return Number(value.toFixed(precision));
}

function fullHex(value: number): string {
  const channel = Math.max(0, Math.min(255, Math.round(value)));
  return channel.toString(16).padStart(2, "0");
}

function rgbHex(r: number, g: number, b: number): string {
  return `#${fullHex(r)}${fullHex(g)}${fullHex(b)}`;
}

/** Low-colour mode snaps each channel to 17 steps and keeps one hex digit per channel. */
function lowHex(value: number): string {
  const channel = Math.max(0, Math.min(255, Math.round(value)));
  const remainder = channel % 17;
  const snapped = Math.min(255, remainder > 7 ? 17 + (channel - remainder) : channel - remainder);
  return snapped.toString(16).padStart(2, "0")[0];
}

function lowRgbHex(r: number, g: number, b: number): string {
  return `#${lowHex(r)}${lowHex(g)}${lowHex(b)}`;
}

function pixelAt(data: Uint8ClampedArray, size: number, x: number, y: number): [number, number, number, number] {
  if (x < 0 || y < 0 || x >= size || y >= size) return [0, 0, 0, 0];
  const index = (y * size + x) * 4;
  return [data[index], data[index + 1], data[index + 2], data[index + 3]];
}

function samePixel(
  a: [number, number, number, number],
  b: [number, number, number, number],
  lowColour: boolean,
): boolean {
  const colourA = lowColour ? lowRgbHex(a[0], a[1], a[2]) : rgbHex(a[0], a[1], a[2]);
  const colourB = lowColour ? lowRgbHex(b[0], b[1], b[2]) : rgbHex(b[0], b[1], b[2]);
  return colourA === colourB && a[3] === b[3];
}

function convert(image: HTMLImageElement, options: EmblemOptions, rows: boolean): EmblemResult {
  const size = options.size;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("Your browser could not create the image canvas.");

  context.imageSmoothingEnabled = options.smoothing;
  const naturalWidth = image.naturalWidth || image.width;
  const naturalHeight = image.naturalHeight || image.height;
  const scale = Math.min(size / naturalWidth, size / naturalHeight);
  const drawWidth = naturalWidth * scale;
  const drawHeight = naturalHeight * scale;
  const drawX = (size - drawWidth) / 2;
  const drawY = (size - drawHeight) / 2;

  context.clearRect(0, 0, size, size);
  context.drawImage(image, drawX, drawY, drawWidth, drawHeight);
  const data = context.getImageData(0, 0, size, size).data;

  const strips: Strip[] = [];

  for (let line = 0; line < size; line += 1) {
    const stops: [number, string, number][] = [];
    let visible = false;

    for (let step = 0; step < size; step += 1) {
      const x = rows ? step : line;
      const y = rows ? line : step;
      const pixel = pixelAt(data, size, x, y);
      const previous = rows ? pixelAt(data, size, x - 1, y) : pixelAt(data, size, x, y - 1);
      const next = rows ? pixelAt(data, size, x + 1, y) : pixelAt(data, size, x, y + 1);
      if (pixel[3] > 0) visible = true;
      const colour = options.lowColour ? lowRgbHex(pixel[0], pixel[1], pixel[2]) : rgbHex(pixel[0], pixel[1], pixel[2]);
      if (step === 0 || !samePixel(pixel, previous, options.lowColour)) {
        stops.push([roundTo(step / size, options.precision), colour, pixel[3]]);
      }
      if (!samePixel(pixel, next, options.lowColour)) {
        stops.push([roundTo((step + 1) / size, options.precision), colour, pixel[3]]);
      }
    }

    const previousStrip = strips[line - 1];
    if (previousStrip && JSON.stringify(previousStrip.stops) === JSON.stringify(stops)) {
      const origin = previousStrip.origin;
      strips.push({ id: line, visible, stops, span: 0, origin });
      strips[origin].span += 1;
    } else {
      strips.push({ id: line, visible, stops, span: 1, origin: line });
    }
  }

  const gradients: string[] = [];
  const paths: string[] = [];
  const layers: EmblemLayer[] = [
    {
      id: "background",
      name: "Background",
      type: "square",
      y: 0,
      x: 0,
      scaleY: 100,
      scaleX: 100,
      invertedY: false,
      invertedX: false,
      rotation: 0,
      opacity: 100,
      index: 0,
      color: "#transparent",
      isFilled: true,
      internal: true,
      locked: false,
      tBold: false,
      tItalic: false,
      fontFamily: null,
      borderColor: "#a1a1a1",
      borderSize: 0,
      gradientStyle: "Fill",
      slug: "rectangles/square",
      width: 512,
      height: 512,
    },
  ];

  const step = rows ? 512 : 512 / size;
  const lineStep = rows ? 512 / size : 512;
  const scaleXBase = rows ? 7.702723032947194 : 512 / size / 66.47;
  const scaleYBase = rows ? 512 / size / 300 : 1.7066666666666668;
  let index = 0;

  for (const strip of strips) {
    if (strip.origin !== strip.id || !strip.visible || strip.stops.length === 0) continue;

    const outputScaleX = roundTo(scaleXBase * (rows ? 1 : strip.span), options.precision);
    const outputScaleY = roundTo(scaleYBase * (rows ? strip.span : 1), options.precision);
    const dx = rows ? 0 : strip.id * step;
    const dy = rows ? strip.id * lineStep : 0;

    let fill = "";
    let opacityAttribute = "";
    if (strip.stops.length === 1) {
      fill = strip.stops[0][1];
      const alpha = roundTo(strip.stops[0][2] / 255, 3);
      if (alpha < 1) opacityAttribute = ` fill-opacity="${alpha}"`;
    } else {
      const gradientId = String(strip.id);
      const gradientDirection = rows ? "" : ' x2="0" y2="1"';
      const stopMarkup = strip.stops
        .map(([offset, colour, alpha]) => {
          const alphaValue = roundTo(alpha / 255, 3);
          return `<stop offset="${offset}" stop-color="${colour}"${alphaValue < 1 ? ` stop-opacity="${alphaValue}"` : ""}/>`;
        })
        .join("");
      gradients.push(`<linearGradient id="${gradientId}"${gradientDirection}>${stopMarkup}</linearGradient>`);
      fill = `url(#${gradientId})`;
    }

    paths.push(
      `<path fill="${fill}"${opacityAttribute} d="${BASE_PATH}" transform="matrix(${outputScaleX},0,0,${outputScaleY},${roundTo(dx, options.precision)},${roundTo(dy, options.precision)})"/>`,
    );

    const layerY = rows ? strip.id * lineStep - (300 - lineStep) / 2 : 106;
    const layerX = rows ? 222.765 : strip.id * step - (66.47 - step) / 2;

    layers.push({
      id: `s${Date.now()}${index}`,
      name: "21",
      type: "path",
      y: roundTo(layerY, options.precision),
      x: roundTo(layerX, options.precision),
      scaleY: Math.max(1, roundTo(scaleYBase * (rows ? strip.span : 1) * 100, options.precision)),
      scaleX: Math.max(1, roundTo(scaleXBase * (rows ? 1 : strip.span) * 100, options.precision)),
      invertedY: 0,
      invertedX: 0,
      rotation: 0,
      opacity: 100,
      index,
      color: "#000",
      isFilled: 1,
      internal: 0,
      locked: 0,
      tBold: 0,
      tItalic: 0,
      fontFamily: null,
      borderColor: "#0",
      borderSize: 0,
      gradientStyle: "Fill",
      slug: "rectangles/21",
      width: 66.47,
      height: 300,
    });
    index += 1;
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" version="1.1"><defs>${gradients.join("")}</defs><rect x="0" y="0" width="512" height="512" rx="0" ry="0" fill="none" stroke="#a1a1a1" fill-opacity="1" stroke-opacity="0" stroke-width="0" stroke-miterlimit="10"/>${paths.join("")}</svg>`;
  const encodedLength = 4 * Math.ceil((svg.length + JSON.stringify(layers).length) / 3);

  return {
    svg,
    layers,
    encodedLength,
    orientation: rows ? "Rows" : "Columns",
  };
}

export function convertEmblem(image: HTMLImageElement, options: EmblemOptions): EmblemResult {
  if (options.orientation === "rows") return convert(image, options, true);
  if (options.orientation === "columns") return convert(image, options, false);
  const columnResult = convert(image, options, false);
  const rowResult = convert(image, options, true);
  return columnResult.encodedLength < rowResult.encodedLength ? columnResult : rowResult;
}

export function autoEmblemSize(image: HTMLImageElement): EmblemSize {
  const longest = Math.max(image.naturalWidth || image.width, image.naturalHeight || image.height);
  if (longest >= 512) return 512;
  if (longest >= 256) return 256;
  if (longest >= 128) return 128;
  return 64;
}

export function emblemConsoleCode(result: EmblemResult): string {
  const svgData = window.btoa(result.svg);
  const layerData = window.btoa(JSON.stringify(result.layers));
  return `// Generated by SafeImageTools GTA Online Emblem Converter
// Conversion method based on Emblem Helper 1.1 by Flashback-GTA.

var svgData = "${svgData}";

var layerData = "${layerData}";

var request = new XMLHttpRequest;request.open("POST","/emblems/save",!0),request.onreadystatechange=function(){if(request.readyState==XMLHttpRequest.DONE){var a=JSON.parse(request.responseText);200==a.Status?window.location.href="https://socialclub.rockstargames.com/emblems/edit/"+a.EmblemId:a.Message?alert(a.Message):alert(a.Error.Message)}},request.setRequestHeader("Content-Type","application/json"),request.setRequestHeader("__RequestVerificationToken",document.getElementsByName("__RequestVerificationToken")[0].value),request.setRequestHeader("X-Requested-With","XMLHttpRequest"),request.send(JSON.stringify({"crewId":"0","emblemId":"","parentId":"","svgData":svgData,"layerData":layerData,"hash":document.getElementById("editorField-hash").value}));`;
}

export const EMBLEM_PAYLOAD_LIMIT = 1_280_000;
