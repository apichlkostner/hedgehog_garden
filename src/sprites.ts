// Sprites: pictures that are drawn in code once, kept in small offscreen canvases and then
// only copied to the screen. So far the European hedgehog, seen from above and facing right.
// Units are the garden's pixels (TILE = 24) with the origin at the hedgehog's centre.

type Ctx = CanvasRenderingContext2D;
type Rgb = [number, number, number];

/** Side length of the square a hedgehog sprite covers, at size 1. */
export const HOG_SPRITE = 34;
/** Leg positions from one end of a step to the other; the middle one is standing still. */
const POSES = 5;
/** Sprites are drawn larger than shown, so they stay smooth when rotated. */
const OVERSAMPLE = 2;
/** Fixed, so the spines stay in place from one pose to the next. */
const SEED = 23758;
const SPINES = 110;

const cache = new Map<string, HTMLCanvasElement>();
let cacheScale = 0;

/**
 * The hedgehog's picture for a moment of its walk. `step` runs from -1 to 1 (0 = standing),
 * `pxScale` is the number of screen pixels per garden pixel; a new value clears the cache.
 */
export function hedgehogSprite(hoglet: boolean, step: number, pxScale: number): HTMLCanvasElement {
  if (pxScale !== cacheScale) {
    cache.clear();
    cacheScale = pxScale;
  }
  const pose = Math.round(((step + 1) / 2) * (POSES - 1));
  const id = `${hoglet},${pose}`;
  let sprite = cache.get(id);
  if (!sprite) {
    sprite = document.createElement('canvas');
    sprite.width = sprite.height = Math.ceil(HOG_SPRITE * pxScale * OVERSAMPLE);
    const ctx = sprite.getContext('2d')!;
    const k = sprite.width / HOG_SPRITE;
    ctx.setTransform(k, 0, 0, k, sprite.width / 2, sprite.height / 2);
    paintHedgehog(ctx, hoglet, (pose / (POSES - 1)) * 2 - 1);
    cache.set(id, sprite);
  }
  return sprite;
}

// ---------------------------------------------------------------- helpers

function rng(seed: number): () => number {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

const mix = (a: Rgb, b: Rgb, t: number): Rgb =>
  [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

const css = (c: Rgb, light = 1): string =>
  `rgb(${c.map((v) => Math.round(Math.min(255, v * light))).join(',')})`;

function blob(ctx: Ctx, x: number, y: number, rx: number, ry: number, fill: string | CanvasGradient, rot = 0): void {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
  ctx.fill();
}

/** One hair (or claw, or whisker) from a point in a direction. */
function hair(ctx: Ctx, x: number, y: number, ang: number, len: number, width: number, color: string): void {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
  ctx.stroke();
}

// ---------------------------------------------------------------- hedgehog

/** Bottom to top: what is painted later lies above. */
function paintHedgehog(ctx: Ctx, hoglet: boolean, step: number): void {
  const r = rng(SEED);
  // The head is larger than in nature, for hoglets even more: at game size the face would get lost.
  const head = hoglet ? 1.4 : 1.18;
  ctx.lineCap = 'round';
  paintFeet(ctx, step);
  paintFurFringe(ctx, r);
  ctx.save();
  ctx.translate(4.6, 0);
  ctx.scale(head, head);
  ctx.rotate(step * 0.05);
  paintHead(ctx, r);
  ctx.restore();
  paintSpines(ctx, r, hoglet);
  paintForehead(ctx, r, head);
}

function paintFeet(ctx: Ctx, step: number): void {
  // Diagonal pairs move together: x, y, direction.
  for (const [fx, y, dir] of [[4.2, 5.6, 1], [4.2, -5.6, -1], [-5.2, 5.7, -1], [-5.2, -5.7, 1]]) {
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
    const c = Math.cos(a), s = Math.sin(a);
    const color = css(mix([104, 76, 53], [186, 152, 112], r()));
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
    const x = -1.5 + r() * 7, y = (r() - 0.5) * 7;
    const dark = Math.min(1, Math.max(0, x / 9 + (r() - 0.5) * 0.6));
    hair(ctx, x, y, Math.PI + Math.atan2(-y * 0.5, 3), 0.8, 0.2, css(mix([226, 196, 152], [92, 63, 44], dark)));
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
    const u = r() * 2 - 1, v = r() * 2 - 1;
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
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(ang);
    spinePart(ctx, len, -0.05, 1.04, 0.75, css([44, 31, 23], light)); // edge that separates the spines
    spinePart(ctx, len, 0, 0.5, 0.43, css([160, 128, 92], light));
    spinePart(ctx, len, 0.5, 0.74, 0.48, css([80, 56, 40], light));
    spinePart(ctx, len, 0.74, 1, 0.58, css([240, 220, 186], light));
    ctx.restore();
  }
}

/** The part of a spine from fraction `a` to `b` of its length; it gets thinner towards the tip. */
function spinePart(ctx: Ctx, len: number, a: number, b: number, width: number, color: string): void {
  const wa = width * (1 - a * 0.85), wb = width * (1 - b * 0.85);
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
    hair(ctx, x, y, ang, 0.9 + r() * 0.5, 0.2, css(mix([232, 203, 160], [150, 112, 78], r())));
  }
}
