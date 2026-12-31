// Pictures painted once on a small canvas, for lights, signs and other flat things in the 3D view.
import { CanvasTexture, SRGBColorSpace } from 'three';
import type { Ctx } from '../art/draw';

export function paintTexture(width: number, height: number, paint: (ctx: Ctx) => void): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  paint(canvas.getContext('2d')!);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

/** A soft round spot. `stops` are colours from the middle to the rim. */
export const spot = (stops: [number, string][]): CanvasTexture =>
  paintTexture(128, 128, (ctx) => {
    const light = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    for (const [at, css] of stops) light.addColorStop(at, css);
    ctx.fillStyle = light;
    ctx.fillRect(0, 0, 128, 128);
  });
