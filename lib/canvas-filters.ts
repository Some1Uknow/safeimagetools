import type { Adjustments } from "./types";
import { getFilterString } from "./filters";

let nativeFiltersSupported: boolean | undefined;

/** Probe rendered pixels: assigning an unsupported canvas property can silently succeed. */
export function supportsCanvasFilters(): boolean {
  if (nativeFiltersSupported !== undefined) return nativeFiltersSupported;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1;
  const ctx = canvas.getContext("2d");
  if (!ctx) return false;
  ctx.filter = "invert(1)";
  ctx.fillStyle = "#ff0000";
  ctx.fillRect(0, 0, 1, 1);
  const pixel = ctx.getImageData(0, 0, 1, 1).data;
  nativeFiltersSupported = pixel[0] < 5 && pixel[1] > 250 && pixel[2] > 250;
  return nativeFiltersSupported;
}

type Matrix = number[];
const identity: Matrix = [1,0,0,0, 0,1,0,0, 0,0,1,0];
const clamp = (value: number) => Math.max(0, Math.min(255, value));

function matrixFor(name: string, amount: number): Matrix | null {
  switch (name) {
    case "brightness": return [amount,0,0,0, 0,amount,0,0, 0,0,amount,0];
    case "contrast": { const bias = 127.5 * (1 - amount); return [amount,0,0,bias, 0,amount,0,bias, 0,0,amount,bias]; }
    case "invert": { const gain = 1 - 2 * amount, bias = 255 * amount; return [gain,0,0,bias, 0,gain,0,bias, 0,0,gain,bias]; }
    case "saturate": return [0.213+0.787*amount,0.715-0.715*amount,0.072-0.072*amount,0, 0.213-0.213*amount,0.715+0.285*amount,0.072-0.072*amount,0, 0.213-0.213*amount,0.715-0.715*amount,0.072+0.928*amount,0];
    case "grayscale": {
      const keep = 1 - amount;
      return [keep+0.2126*amount,0.7152*amount,0.0722*amount,0, 0.2126*amount,keep+0.7152*amount,0.0722*amount,0, 0.2126*amount,0.7152*amount,keep+0.0722*amount,0];
    }
    case "sepia": {
      const sepia = [0.393,0.769,0.189,0, 0.349,0.686,0.168,0, 0.272,0.534,0.131,0];
      return identity.map((value,index) => value*(1-amount)+sepia[index]*amount);
    }
    case "hue-rotate": {
      const angle = amount*Math.PI/180, c = Math.cos(angle), s = Math.sin(angle);
      return [0.213+0.787*c-0.213*s,0.715-0.715*c-0.715*s,0.072-0.072*c+0.928*s,0, 0.213-0.213*c+0.143*s,0.715+0.285*c+0.140*s,0.072-0.072*c-0.283*s,0, 0.213-0.213*c-0.787*s,0.715-0.715*c+0.715*s,0.072+0.928*c+0.072*s,0];
    }
    default: return null;
  }
}

/** Separable Gaussian blur of premultiplied RGBA avoids dark fringes on transparent pixels. */
function gaussianBlur(data: Uint8ClampedArray, width: number, height: number, sigma: number) {
  if (sigma <= 0) return;
  const radius = Math.ceil(sigma*3), kernel = new Float32Array(radius*2+1);
  let weight = 0;
  for (let i=-radius;i<=radius;i++) { kernel[i+radius]=Math.exp(-i*i/(2*sigma*sigma)); weight+=kernel[i+radius]; }
  for (let i=0;i<kernel.length;i++) kernel[i]/=weight;
  const horizontal = new Float32Array(data.length);
  for(let y=0;y<height;y++) for(let x=0;x<width;x++) {
    const out=(y*width+x)*4;
    for(let offset=-radius;offset<=radius;offset++) {
      const sx=x+offset;if(sx<0||sx>=width) continue;
      const index=(y*width+sx)*4,k=kernel[offset+radius],alpha=data[index+3]/255;
      for(let channel=0;channel<3;channel++) horizontal[out+channel]+=data[index+channel]*alpha*k;
      horizontal[out+3]+=alpha*k;
    }
  }
  for(let y=0;y<height;y++) for(let x=0;x<width;x++) {
    const out=(y*width+x)*4;let r=0,g=0,b=0,a=0;
    for(let offset=-radius;offset<=radius;offset++) {
      const sy=y+offset;if(sy<0||sy>=height) continue;
      const index=(sy*width+x)*4,k=kernel[offset+radius];
      r+=horizontal[index]*k;g+=horizontal[index+1]*k;b+=horizontal[index+2]*k;a+=horizontal[index+3]*k;
    }
    data[out]=a?r/a:0;data[out+1]=a?g/a:0;data[out+2]=a?b/a:0;data[out+3]=a*255;
  }
}

export function applySoftwareCanvasFilters(ctx: CanvasRenderingContext2D, adjustments: Adjustments, scale = 1) {
  const matrices: Matrix[] = [];
  let blur = 0;
  // Reuse the native pipeline's operation order so preview, thumbnails and export agree.
  for(const match of getFilterString(adjustments).matchAll(/([a-z-]+)\(([^)]+)\)/g)) {
    const name=match[1], amount=Number.parseFloat(match[2]);
    if(name === "blur") { blur=amount*scale; continue; }
    const matrix=matrixFor(name,amount);
    if(matrix && matrix.some((value,index)=>Math.abs(value-identity[index])>1e-10)) matrices.push(matrix);
  }
  if(!matrices.length && !blur) return;
  const {width,height}=ctx.canvas;
  const pixels=ctx.getImageData(0,0,width,height),data=pixels.data;
  for(let i=0;i<data.length;i+=4) {
    if(data[i+3]===0) continue;
    let r=data[i],g=data[i+1],b=data[i+2];
    for(const m of matrices) {
      const nextR=clamp(m[0]*r+m[1]*g+m[2]*b+m[3]);
      const nextG=clamp(m[4]*r+m[5]*g+m[6]*b+m[7]);
      b=clamp(m[8]*r+m[9]*g+m[10]*b+m[11]);r=nextR;g=nextG;
    }
    data[i]=r;data[i+1]=g;data[i+2]=b;
  }
  gaussianBlur(data,width,height,blur);
  ctx.putImageData(pixels,0,0);
}
