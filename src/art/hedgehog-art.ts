// How the hedgehog looks: a European hedgehog, seen from above and facing right. Its pictures
// (sprites) are drawn in code once, kept in small offscreen canvases and then only copied.
// Units are the garden's pixels (TILE = 24) with the origin at the hedgehog's centre.

import { type Ctx, blob, hair, mix, rng, shade } from './draw';
import type { Tone } from './hedgehog-look';

/** Side length of the square a hedgehog sprite covers, at size 1. */
export const HOG_SPRITE = 34;
/** Leg positions from one end of a step to the other; the middle one is standing still. */
const POSES = 5;
/** Pictures from the usual look to the spines over the face, and as many again to the ball. */
const CURL_STEPS = 10;
/** Sprites are drawn larger than shown, so they stay smooth when rotated. */
const OVERSAMPLE = 2;
/** Fixed, so the spines stay in place from one pose to the next. */
const SEED = 1.10629e-5;
const SPINES = 110;

/** What is laid over the picture, so that light parts change and dark ones such as the eyes hardly do. */
const TINTS: Record<Exclude<Tone, 'usual'>, { mode: GlobalCompositeOperation; color: string }> = {
  dark: { mode: 'multiply', color: 'rgb(178,164,156)' },
  light: { mode: 'overlay', color: 'rgba(255,236,196,0.5)' },
  blond: { mode: 'color-dodge', color: 'rgb(112,100,78)' },
};

const cache = new Map<string, HTMLCanvasElement>();
let cacheScale = 0;

/**
 * The hedgehog's picture for a moment of its walk. `step` runs from -1 to 1 (0 = standing).
 * `curl` runs from 0 (as usual) over 1 (spines pulled over the face, as in a quarrel) to 2 (rolled up).
 * `pxScale` is the number of screen pixels per garden pixel; a new value clears the cache.
 */
export function hedgehogSprite(
  hoglet: boolean,
  step: number,
  curl: number,
  pxScale: number,
  tone: Tone = 'usual',
): HTMLCanvasElement {
  if (pxScale !== cacheScale) {
    cache.clear();
    cacheScale = pxScale;
  }
  const curled = Math.round(curl * CURL_STEPS) / CURL_STEPS;
  // The feet of one that rolls up are out of sight.
  const pose = Math.round((((curled > 1 ? 0 : step) + 1) / 2) * (POSES - 1));
  const id = `${hoglet},${pose},${curled},${tone}`;
  let sprite = cache.get(id);
  if (!sprite) {
    sprite = document.createElement('canvas');
    sprite.width = sprite.height = Math.ceil(HOG_SPRITE * pxScale * OVERSAMPLE);
    const ctx = sprite.getContext('2d')!;
    const k = sprite.width / HOG_SPRITE;
    ctx.setTransform(k, 0, 0, k, sprite.width / 2, sprite.height / 2);
    const ball = Math.max(0, curled - 1);
    if (ball < 1) {
      ctx.save();
      ctx.scale(1 - ball * 0.3, 1 + ball * 0.05); // it gets shorter and rounder
      paintHedgehog(ctx, hoglet, (pose / (POSES - 1)) * 2 - 1, Math.min(1, curled), ball);
      ctx.restore();
    }
    if (ball) {
      ctx.globalAlpha = ball;
      paintBall(ctx, hoglet);
    }
    if (tone !== 'usual') sprite = tinted(sprite, TINTS[tone]);
    cache.set(id, sprite);
  }
  return sprite;
}

function tinted(
  sprite: HTMLCanvasElement,
  { mode, color }: { mode: GlobalCompositeOperation; color: string },
): HTMLCanvasElement {
  const result = document.createElement('canvas');
  result.width = result.height = sprite.width;
  const ctx = result.getContext('2d')!;
  ctx.drawImage(sprite, 0, 0);
  ctx.globalCompositeOperation = mode;
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, sprite.width, sprite.height);
  ctx.globalCompositeOperation = 'destination-in'; // the colour also fell beside the hedgehog
  ctx.drawImage(sprite, 0, 0);
  return result;
}

// ---------------------------------------------------------------- hedgehog

/** Bottom to top: what is painted later lies above. `hood` and `ball`, 0 to 1: how far it is on the way there. */
function paintHedgehog(ctx: Ctx, hoglet: boolean, step: number, hood: number, ball: number): void {
  const r = rng(SEED);
  // The head is larger than in nature, for hoglets even more: at game size the face would get lost.
  const head = hoglet ? 1.4 : 1.18;
  ctx.lineCap = 'round';
  if (!ball) paintFeet(ctx, step);
  paintFurFringe(ctx, r);
  ctx.save();
  ctx.translate(4.6 - 1.4 * hood - 5 * ball, 0); // drawn in under the hood
  ctx.scale(head, head);
  ctx.rotate(step * 0.05);
  paintHead(ctx, r);
  ctx.restore();
  paintSpines(ctx, r, hoglet);
  if (hood < 1) paintForehead(ctx, r, head);
  if (hood) paintHood(ctx, hood);
}

/** The spines of the forehead, pulled forward over the eyes: only the snout still shows. It slides there from the back. */
function paintHood(ctx: Ctx, hood: number): void {
  const r = rng(SEED); // its own, so that the spines are the same in every picture
  ctx.save();
  ctx.translate(-4.5 * (1 - hood), 0);
  blob(ctx, 4.2, 0, 4.2, 5, '#38281d');
  const roots = Array.from({ length: 85 }, () => ({ x: -1.2 + r() * 8.3, v: r() * 2 - 1 }));
  // The foremost first, so that the others lie on them.
  roots.sort((a, b) => b.x - a.x);
  for (const { x, v } of roots) {
    const y = v * (5.6 - Math.max(0, x - 3) * 0.55);
    paintSpine(ctx, x, y, v * 0.75 + (r() - 0.5) * 0.5, 2.6 + r() * 0.8, 1.15 - v * v * 0.35 + (r() - 0.5) * 0.2);
  }
  ctx.restore();
}

/** Rolled up: nothing but spines, standing out in all directions. */
function paintBall(ctx: Ctx, hoglet: boolean): void {
  const r = rng(SEED);
  const skin = ctx.createRadialGradient(-1, -1, 1, 0, 0, 7.6);
  skin.addColorStop(0, '#5d4735');
  skin.addColorStop(1, '#38281d');
  blob(ctx, 0, 0, 7.2, 7, skin);
  // Evenly spread from the rim to the middle, so that each spine lies on those further out.
  for (let i = 0; i < SPINES; i++) {
    const d = Math.sqrt(1 - (i + 0.5) / SPINES);
    const a = i * 2.4 + (r() - 0.5) * 0.5;
    const light = 1.15 - d * d * 0.5 + (r() - 0.5) * 0.2;
    // In the middle they point at the viewer, so they look short.
    const len = (hoglet ? 2.8 : 3.4) * (0.55 + 0.45 * d) + r() * 0.8;
    paintSpine(ctx, Math.cos(a) * d * 6.8, Math.sin(a) * d * 6.8, a + (r() - 0.5) * 0.7, len, light);
  }
}

function paintFeet(ctx: Ctx, step: number): void {
  // Diagonal pairs move together: x, y, direction.
  for (const [fx, y, dir] of [
    [4.2, 5.6, 1],
    [4.2, -5.6, -1],
    [-5.2, 5.7, -1],
    [-5.2, -5.7, 1],
  ]) {
    const x = fx + step * dir * 1.7;
    const side = Math.sign(y);
    blob(ctx, x, y, 1.7, 1.05, '#6d4f3c', side * 0.25);
    for (const toe of [-0.45, 0, 0.45]) {
      hair(ctx, x + 1.1, y + toe * 1.3, toe * 0.6 + side * 0.2, 1.2, 0.42, '#54392b');
    }
  }
}

function paintFurFringe(ctx: Ctx, r: () => number): void {
  blob(ctx, -1.6, 0, 9, 6.6, '#75583f');
  for (let i = 0; i < 400; i++) {
    const a = r() * Math.PI * 2;
    const c = Math.cos(a);
    const s = Math.sin(a);
    const color = shade(mix([104, 76, 53], [186, 152, 112], r()));
    hair(ctx, -1.6 + c * 8.4, s * 6.2, Math.atan2(s * 1.1, c - 0.5), 0.9 + r() * 1.1, 0.25, color);
  }
}

/** The head on its own: the neck is at 0, the tip of the nose near 7.7. */
function paintHead(ctx: Ctx, r: () => number): void {
  for (const side of [-1, 1]) {
    blob(ctx, 0.95, side * 3.7, 1.3, 1.4, '#6b4c39');
    blob(ctx, 1.2, side * 3.78, 0.78, 0.9, '#c29680');
  }

  const face = new Path2D(
    'M-2.5-4 C.4-4.4 2.7-3.4 4-2 C5-1.1 6.3-.95 6.8-.75 C7.3-.5 7.3 .5 6.8 .75 C6.3 .95 5 1.1 4 2 C2.7 3.4 .4 4.4-2.5 4Z',
  );
  const fur = ctx.createLinearGradient(-1, 0, 9, 0);
  fur.addColorStop(0, '#c9a57c');
  fur.addColorStop(0.45, '#b48a62');
  fur.addColorStop(0.75, '#80593f');
  fur.addColorStop(1, '#5c3f2e');
  ctx.fillStyle = fur;
  ctx.fill(face);
  ctx.save();
  ctx.clip(face);
  for (const side of [-1, 1]) blob(ctx, 3.4, side * 1.75, 2, 0.85, 'rgba(74,48,34,0.55)', -side * 0.5);
  ctx.globalAlpha = 0.6;
  for (let i = 0; i < 230; i++) {
    const x = -1.5 + r() * 7;
    const y = (r() - 0.5) * 7;
    const dark = Math.min(1, Math.max(0, x / 9 + (r() - 0.5) * 0.6));
    hair(ctx, x, y, Math.PI + Math.atan2(-y * 0.5, 3), 0.8, 0.2, shade(mix([226, 196, 152], [92, 63, 44], dark)));
  }
  ctx.restore();

  for (const side of [-1, 1]) {
    for (const a of [0.6, 0.95, 1.3]) hair(ctx, 5.4, side * 0.8, side * a, 1.9, 0.12, 'rgba(60,42,32,0.7)');
    blob(ctx, 2.95, side * 1.95, 1.29, 1.11, 'rgba(70,45,32,0.8)', -side * 0.5);
    blob(ctx, 2.95, side * 1.98, 1, 0.9, '#120c09', -side * 0.5);
    blob(ctx, 3.15, side * 1.98 - 0.18, 0.32, 0.32, '#fff');
  }
  blob(ctx, 7, 0, 0.9, 1, '#1c1412');
  blob(ctx, 7.12, -0.26, 0.26, 0.2, 'rgba(255,255,255,0.75)');
}

function paintSpines(ctx: Ctx, r: () => number, hoglet: boolean): void {
  const skin = ctx.createRadialGradient(-2, 0, 1, -2, 0, 8.6);
  skin.addColorStop(0, '#5d4735');
  skin.addColorStop(1, '#38281d');
  blob(ctx, -2.2, 0, 7.7, 6, skin);

  // Random roots all over the back, `d` = distance from its middle (0..1).
  const roots: { x: number; y: number; d: number }[] = [];
  while (roots.length < SPINES) {
    const u = r() * 2 - 1;
    const v = r() * 2 - 1;
    const d = Math.hypot(u, v);
    if (d < 1) roots.push({ x: -1.7 + u * 8.1, y: v * 6, d });
  }
  // Tail first, so that each spine lies on the ones behind it.
  roots.sort((a, b) => a.x - b.x);

  for (const { x, y, d } of roots) {
    const front = Math.max(0, (x - 2) / 4.5);
    const ang = Math.atan2(y * (0.75 + front * 0.3), -3.6 + front) + (r() - 0.5) * 0.3;
    const len = (hoglet ? 3.2 : 3.9) + r() * 0.9 - front * 0.9;
    // Dark towards the edge makes the back look round.
    const light = 1.15 - d * d * 0.5 + (r() - 0.5) * 0.2;
    paintSpine(ctx, x, y, ang, len, light);
  }
}

/** One banded spine with its root at x, y. */
function paintSpine(ctx: Ctx, x: number, y: number, angle: number, len: number, light: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  spinePart(ctx, len, -0.05, 1.04, 0.75, shade([44, 31, 23], light)); // edge that separates the spines
  spinePart(ctx, len, 0, 0.5, 0.43, shade([160, 128, 92], light));
  spinePart(ctx, len, 0.5, 0.74, 0.48, shade([80, 56, 40], light));
  spinePart(ctx, len, 0.74, 1, 0.58, shade([240, 220, 186], light));
  ctx.restore();
}

/** The part of a spine from fraction `a` to `b` of its length; it gets thinner towards the tip. */
function spinePart(ctx: Ctx, len: number, a: number, b: number, width: number, color: string): void {
  const wa = width * (1 - a * 0.85);
  const wb = width * (1 - b * 0.85);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(len * a, -wa);
  ctx.lineTo(len * b, -wb);
  ctx.lineTo(len * b, wb);
  ctx.lineTo(len * a, wa);
  ctx.fill();
}

/** Soft fur over the roots of the first spines. */
function paintForehead(ctx: Ctx, r: () => number, head: number): void {
  for (let i = 0; i < 150; i++) {
    const y = (r() - 0.5) * 8.4 * head;
    const x = 6.4 - Math.abs(y) * 0.32 + (r() - 0.5) * 1.3;
    const ang = Math.PI + Math.atan2(-y * 0.35, 3) + (r() - 0.5) * 0.5;
    hair(ctx, x, y, ang, 0.9 + r() * 0.5, 0.2, shade(mix([232, 203, 160], [150, 112, 78], r())));
  }
}
