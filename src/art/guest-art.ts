// What the pictures of passing animals share: they are drawn in code once and kept, with a darker
// version for the night, and an animal at rest looks around.

import { type Ctx, rng } from './draw';

/** Sprites are drawn larger than shown, so they stay smooth when rotated. */
const OVERSAMPLE = 2;
/** Laid over the night picture, so that these animals are calmer than the hedgehogs. */
const NIGHT = 'rgba(14,22,52,0.42)';

const cache = new Map<string, HTMLCanvasElement>();
let cacheScale = 0;

/** A square picture with its own `id`. `pxScale` is the number of screen pixels per garden pixel. */
export interface Picture {
  id: string;
  size: number;
  paint: (ctx: Ctx) => void;
}

function sprite({ id, size, paint }: Picture, night: boolean, pxScale: number): HTMLCanvasElement {
  if (pxScale !== cacheScale) {
    cache.clear();
    cacheScale = pxScale;
  }
  const key = `${id},${night}`;
  let canvas = cache.get(key);
  if (!canvas) {
    canvas = document.createElement('canvas');
    canvas.width = canvas.height = Math.ceil(size * pxScale * OVERSAMPLE);
    const ctx = canvas.getContext('2d')!;
    const k = canvas.width / size;
    ctx.setTransform(k, 0, 0, k, canvas.width / 2, canvas.height / 2);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    paint(ctx);
    if (night) {
      ctx.globalCompositeOperation = 'source-atop'; // only where the animal is
      ctx.fillStyle = NIGHT;
      ctx.fillRect(-size / 2, -size / 2, size, size);
    }
    cache.set(key, canvas);
  }
  return canvas;
}

/** Draws a picture around the origin. `dark` is 0 by day and 1 in the middle of the night. */
export function stamp(ctx: Ctx, picture: Picture, dark: number, pxScale: number): void {
  const { size } = picture;
  const draw = (night: boolean): void =>
    ctx.drawImage(sprite(picture, night, pxScale), -size / 2, -size / 2, size, size);
  ctx.imageSmoothingQuality = 'high';
  if (dark < 1) draw(false);
  if (dark <= 0) return;
  ctx.globalAlpha = Math.min(1, dark); // the night picture fades in at dusk and out at dawn
  draw(true);
  ctx.globalAlpha = 1;
}

/** The nearest of `poses` pictures for a movement that runs from -1 to 1, and the value it stands for. */
export function pose(step: number, poses: number): { n: number; at: number } {
  const n = Math.round(((step + 1) / 2) * (poses - 1));
  return { n, at: (n / (poses - 1)) * 2 - 1 };
}

/** How an animal at rest looks around: how far (in radians), how often, and how fast it turns, in seconds. */
export interface Looking {
  angle: number;
  every: number;
  turn: number;
}

/** Where it looks at a moment: it turns its head quickly, then watches that spot for a while. */
export function lookAngle(t: number, { angle, every, turn }: Looking): number {
  const n = Math.floor(t / every);
  const spot = (i: number): number => (rng((i * 0.618) % 1)() * 2 - 1) * angle;
  const f = Math.min(1, (t - n * every) / turn);
  return spot(n - 1) + (spot(n) - spot(n - 1)) * f * f * (3 - 2 * f);
}
