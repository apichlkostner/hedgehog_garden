// Paints the lawn under the whole garden. The 3D view lays the same picture on its ground.
import { H, TILE as T, W } from '../model/garden';
import type { SeasonLook } from './season-art';

/** Smooth 2D value noise in [0, 1): random values on an integer lattice, blended with smoothstep. */
function valueNoise(seed: number): (x: number, y: number) => number {
  const hash = (ix: number, iy: number): number => {
    let h = (Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + seed) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  const smooth = (t: number): number => t * t * (3 - 2 * t);
  return (x, y) => {
    const ix = Math.floor(x), iy = Math.floor(y);
    const fx = smooth(x - ix), fy = smooth(y - iy);
    const top = hash(ix, iy) + (hash(ix + 1, iy) - hash(ix, iy)) * fx;
    const bottom = hash(ix, iy + 1) + (hash(ix + 1, iy + 1) - hash(ix, iy + 1)) * fx;
    return top + (bottom - top) * fy;
  };
}

const LAWN_CELL = 2;                     // texture pixel size in garden pixels
/** The last one built, and its look. */
let lawn: { look: SeasonLook; canvas: HTMLCanvasElement } | null = null;

/**
 * The lawn under the whole garden: colour from layered noise in garden coordinates, so
 * light patches and darker clumps run across tile borders. Built once per month and scaled
 * up smoothly.
 */
export function lawnTexture(look: SeasonLook): HTMLCanvasElement {
  if (lawn?.look === look) return lawn.canvas;
  const [dark, light] = look.lawn;
  const w = (W * T) / LAWN_CELL, h = (H * T) / LAWN_CELL;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const lctx = canvas.getContext('2d')!;
  const img = lctx.createImageData(w, h);
  // Octaves in tiles: broad patches, clumps, fine grain.
  const octaves = [{ n: valueNoise(1), size: 7, weight: 0.55 },
                   { n: valueNoise(2), size: 2, weight: 0.3 },
                   { n: valueNoise(3), size: 0.6, weight: 0.15 }];
  for (let py = 0; py < h; py++) {
    for (let px = 0; px < w; px++) {
      const tx = (px * LAWN_CELL) / T, ty = (py * LAWN_CELL) / T;
      let v = 0;
      for (const o of octaves) v += o.n(tx / o.size, ty / o.size) * o.weight;
      v = Math.min(1, Math.max(0, (v - 0.5) * 1.6 + 0.5)); // more contrast
      const i = (py * w + px) * 4;
      for (let c = 0; c < 3; c++) img.data[i + c] = dark[c] + (light[c] - dark[c]) * v;
      img.data[i + 3] = 255;
    }
  }
  lctx.putImageData(img, 0, 0);
  lawn = { look, canvas };
  return canvas;
}
