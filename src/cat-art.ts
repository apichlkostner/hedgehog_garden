// How a cat looks: seen from above and facing right. Its pictures (sprites) are drawn in code once and
// kept, as in hedgehog-art.ts. Units are the garden's pixels (TILE = 24), the origin is the middle of its body.

import { type Ctx, type Rgb, blob, ellipse, hair, mix, rng, shade } from './draw';
import type { Guest } from './guests';

/** Side length of the square a cat sprite covers. */
const CAT_SPRITE = 64;
/** Leg positions from one end of a step to the other; the middle one is standing still. */
const POSES = 5;
/** Tail positions of a sitting cat; it moves slowly, so it needs more. */
const TAIL_POSES = 13;
/** Where the head of a sitting cat turns, how far (in radians), and how long it takes and rests, in seconds. */
const NECK = 7.5;
const LOOK_ANGLE = 0.85;
const LOOK_TIME = 1.9;
const TURN_TIME = 0.45;
const BLINK_EVERY = 3.7;
const OVERSAMPLE = 2;
/** Laid over the night picture, so that cats are calmer than the hedgehogs. */
const NIGHT = 'rgba(14,22,52,0.42)';

interface Coat {
  fur: Rgb;
  /** Stripes, and the shaded edge of the body. */
  dark: Rgb;
  light: Rgb;
  stripes: boolean;
  /** White paws, muzzle, shoulders and tip of the tail. */
  white: boolean;
}

/** As many as `coats` of the cat in guests.ts. */
const COATS: Coat[] = [
  { fur: [140, 130, 114], dark: [62, 56, 50], light: [188, 178, 158], stripes: true, white: false },  // grey tabby
  { fur: [208, 138, 72], dark: [150, 82, 34], light: [240, 188, 126], stripes: true, white: false },  // ginger
  { fur: [52, 49, 52], dark: [24, 22, 26], light: [98, 94, 100], stripes: false, white: false },      // black
  { fur: [54, 51, 54], dark: [26, 24, 28], light: [100, 96, 102], stripes: false, white: true },      // black and white
];
const WHITE: Rgb = [238, 234, 224];

/** What a picture shows. A sitting cat's head is a picture of its own, so that it can turn. */
type Part = 'walk' | 'sit' | 'head' | 'headBlinking';

const cache = new Map<string, HTMLCanvasElement>();
let cacheScale = 0;

/**
 * One picture. `step` runs from -1 to 1: the legs when walking, the tail when sitting. `pxScale` is the
 * number of screen pixels per garden pixel; a new value clears the cache.
 */
function sprite(coat: number, part: Part, step: number, night: boolean, pxScale: number): HTMLCanvasElement {
  if (pxScale !== cacheScale) {
    cache.clear();
    cacheScale = pxScale;
  }
  const poses = part === 'walk' ? POSES : TAIL_POSES;
  const pose = Math.round(((step + 1) / 2) * (poses - 1));
  const id = `${coat},${part},${pose},${night}`;
  let canvas = cache.get(id);
  if (!canvas) {
    canvas = document.createElement('canvas');
    canvas.width = canvas.height = Math.ceil(CAT_SPRITE * pxScale * OVERSAMPLE);
    const ctx = canvas.getContext('2d')!;
    const k = canvas.width / CAT_SPRITE;
    ctx.setTransform(k, 0, 0, k, canvas.width / 2, canvas.height / 2);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const c = COATS[coat], at = (pose / (poses - 1)) * 2 - 1;
    if (part === 'walk') paintWalking(ctx, c, at);
    else if (part === 'sit') paintSitting(ctx, c, at);
    else paintHead(ctx, c, rng(0.37), part === 'headBlinking');
    if (night) {
      ctx.globalCompositeOperation = 'source-atop'; // only where the cat is
      ctx.fillStyle = NIGHT;
      ctx.fillRect(-CAT_SPRITE / 2, -CAT_SPRITE / 2, CAT_SPRITE, CAT_SPRITE);
    }
    cache.set(id, canvas);
  }
  return canvas;
}

/** Draws a cat at the origin. `dark` is 0 by day and 1 in the middle of the night. */
export function drawCat(ctx: Ctx, a: Guest, time: number, dark: number, pxScale: number): void {
  ctx.imageSmoothingQuality = 'high';
  const stamp = (part: Part, step = 0): void => {
    const draw = (night: boolean): void =>
      ctx.drawImage(sprite(a.coat, part, step, night, pxScale), -CAT_SPRITE / 2, -CAT_SPRITE / 2, CAT_SPRITE, CAT_SPRITE);
    if (dark < 1) draw(false);
    if (dark <= 0) return;
    ctx.globalAlpha = Math.min(1, dark); // the night picture fades in at dusk and out at dawn
    draw(true);
    ctx.globalAlpha = 1;
  };
  if (a.state !== 'sit') {
    stamp('walk', a.moving ? Math.sin(time * 9) : 0);
    return;
  }
  const t = time + a.coat * 7.3; // cats of different coats don't move in step
  ctx.save();
  ctx.scale(1, 1 + 0.025 * Math.sin(t * 2.4)); // breathing
  stamp('sit', Math.sin(t * 1.7) * (0.65 + 0.35 * Math.sin(t * 0.6)));
  ctx.restore();
  ctx.save();
  ctx.translate(NECK, 0);
  ctx.rotate(lookAngle(t));
  ctx.translate(2, 0);
  stamp(t % BLINK_EVERY < 0.18 ? 'headBlinking' : 'head');
  ctx.restore();
}

/** Where a sitting cat looks: it turns its head quickly, then watches that spot for a while. */
function lookAngle(t: number): number {
  const n = Math.floor(t / LOOK_TIME);
  const spot = (i: number): number => (rng((i * 0.618) % 1)() * 2 - 1) * LOOK_ANGLE;
  const f = Math.min(1, (t - n * LOOK_TIME) / TURN_TIME);
  return spot(n - 1) + (spot(n) - spot(n - 1)) * f * f * (3 - 2 * f);
}

// Bottom to top: what is painted later lies above.

function paintWalking(ctx: Ctx, c: Coat, step: number): void {
  const r = rng(0.37);
  // Diagonal pairs move together: x, y, direction.
  for (const [x, y, dir] of [[8, 3.6, 1], [8, -3.6, -1], [-8.5, 3.9, -1], [-8.5, -3.9, 1]]) {
    paintPaw(ctx, c, x + step * dir * 3, y);
  }
  paintTail(ctx, c, [[-12, 0], [-17, step], [-21, step * 4.5], [-27, step * 2.5]]);
  const body = new Path2D(
    'M11-2.6 C9-4.6 6-4.9 3-4.3 C-1-3.7-4-4.2-7-4.9 C-11-5.4-13.6-3-13.6 0'
    + ' C-13.6 3-11 5.4-7 4.9 C-4 4.2-1 3.7 3 4.3 C6 4.9 9 4.6 11 2.6Z',
  );
  paintBody(ctx, c, r, body, { x: -1.5, length: 12, width: 5 });
  ctx.save();
  ctx.translate(14, 0);
  ctx.rotate(step * -0.05);
  paintHead(ctx, c, r);
  ctx.restore();
}

/**
 * From above, a sitting cat is short and wide at the hips, with the tail in a loose curve beside it.
 * Without the head, which drawCat() lays on top.
 */
function paintSitting(ctx: Ctx, c: Coat, swish: number): void {
  const r = rng(0.37);
  for (const y of [-1.9, 1.9]) paintPaw(ctx, c, 9, y);
  paintTail(ctx, c, [[-9, 1], [-17, 6], [-11 - swish, 14 + swish], [-1 - swish * 2, 11.5 + swish * 3]]);
  const body = new Path2D(
    'M8-2.8 C6-4.2 3-4.1 0-5 C-3-6.6-6-6.7-8-5.4 C-11-3.6-11-2-11 0'
    + ' C-11 2-11 3.6-8 5.4 C-6 6.7-3 6.6 0 5 C3 4.1 6 4.2 8 2.8Z',
  );
  paintBody(ctx, c, r, body, { x: -1.5, length: 9, width: 6 });
}

function paintPaw(ctx: Ctx, c: Coat, x: number, y: number): void {
  blob(ctx, x, y, 3, 1.75, shade(c.dark));
  blob(ctx, x + 0.3, y, 2.5, 1.35, shade(c.white ? WHITE : c.fur, 0.95));
}

type Point = [number, number];

/** A curve from the first to the last of four points, drawn in short pieces so that it can have rings. */
function paintTail(ctx: Ctx, c: Coat, [a, b, d, e]: Point[]): void {
  const at = (t: number): Point => {
    const u = 1 - t;
    const mixed = (i: 0 | 1) => u ** 3 * a[i] + 3 * u * u * t * b[i] + 3 * u * t * t * d[i] + t ** 3 * e[i];
    return [mixed(0), mixed(1)];
  };
  const PIECES = 24;
  const line = (width: number, color: (t: number) => string): void => {
    ctx.lineWidth = width;
    for (let i = 0; i < PIECES; i++) {
      ctx.strokeStyle = color(i / PIECES);
      ctx.beginPath();
      ctx.moveTo(...at(i / PIECES));
      ctx.lineTo(...at((i + 1) / PIECES));
      ctx.stroke();
    }
  };
  line(3.4, () => shade(c.dark));
  line(2.5, (t) => {
    if (c.white && t > 0.78) return shade(WHITE);
    return shade(c.stripes && (t > 0.88 || Math.floor(t * 12) % 3 === 2) ? c.dark : c.fur);
  });
}

function paintBody(
  ctx: Ctx, c: Coat, r: () => number, body: Path2D, back: { x: number; length: number; width: number },
): void {
  ctx.strokeStyle = shade(c.dark);
  ctx.lineWidth = 0.9;
  ctx.stroke(body);
  // Lit from above: the back is light, the flanks are dark.
  const fur = ctx.createLinearGradient(0, -back.width, 0, back.width);
  fur.addColorStop(0, shade(mix(c.fur, c.dark, 0.45)));
  fur.addColorStop(0.45, shade(mix(c.fur, c.light, 0.35)));
  fur.addColorStop(1, shade(mix(c.fur, c.dark, 0.6)));
  ctx.fillStyle = fur;
  ctx.fill(body);
  ctx.save();
  ctx.clip(body);
  if (c.stripes) {
    ctx.strokeStyle = shade(c.dark);
    ctx.globalAlpha = 0.75;
    for (let i = 0; i < 6; i++) {
      const x = back.x - back.length * 0.75 + (i * back.length * 1.5) / 5;
      for (const side of [-1, 1]) {
        ctx.lineWidth = 1.15;
        ctx.beginPath();
        ctx.moveTo(x + 0.9, side * 1.3);
        ctx.quadraticCurveTo(x + 0.4, side * back.width * 0.6, x - 1.3, side * back.width);
        ctx.stroke();
      }
    }
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(back.x - back.length, 0);
    ctx.lineTo(back.x + back.length * 0.8, 0);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  if (c.white) blob(ctx, back.x + back.length * 0.72, 0, 2.6, back.width * 1.1, shade(WHITE, 0.96));
  for (let i = 0; i < 260; i++) {
    const x = back.x + (r() * 2 - 1) * (back.length + 1), y = (r() * 2 - 1) * back.width;
    const color = shade(r() < 0.5 ? c.light : c.dark);
    ctx.globalAlpha = 0.3;
    hair(ctx, x, y, Math.PI + y * -0.06, 1.3, 0.25, color);
  }
  ctx.restore();
}

/** The head on its own, with its middle at 0. */
function paintHead(ctx: Ctx, c: Coat, r: () => number, blinking = false): void {
  blob(ctx, 0, 0, 4.9, 4.9, shade(c.dark));
  blob(ctx, 3.6, 0, 2.2, 2.4, shade(c.dark));
  const fur = ctx.createRadialGradient(-0.5, -0.5, 0.5, 0, 0, 4.8);
  fur.addColorStop(0, shade(mix(c.fur, c.light, 0.45)));
  fur.addColorStop(1, shade(c.fur));
  blob(ctx, 0, 0, 4.45, 4.45, fur);
  blob(ctx, 3.6, 0, 1.8, 2, shade(c.white ? WHITE : mix(c.fur, c.light, 0.6)));
  if (c.stripes) {
    for (const y of [-1.3, 0, 1.3]) hair(ctx, -2.6, y, 0, 3, 0.65, shade(c.dark));
  }
  for (let i = 0; i < 60; i++) {
    const ang = r() * Math.PI * 2, d = r() * 3.6;
    ctx.globalAlpha = 0.3;
    hair(ctx, Math.cos(ang) * d, Math.sin(ang) * d, Math.PI, 0.9, 0.2, shade(c.light));
  }
  ctx.globalAlpha = 1;
  for (const side of [-1, 1]) {
    // Whiskers, eye and ear.
    for (const a of [0.7, 1, 1.3]) hair(ctx, 4.2, side * 1.2, side * a, 3.4, 0.16, 'rgba(255,255,255,0.65)');
    if (blinking) hair(ctx, 2, side * 2.3, -side * 0.5, 1.2, 0.35, shade(c.dark));
    else {
      blob(ctx, 2.5, side * 2.05, 0.95, 0.75, '#c9c65a', -side * 0.5);
      ctx.fillStyle = '#14100c';
      ellipse(ctx, 2.65, side * 2.08, 0.6, 0.3, -side * 0.5);
    }
    paintEar(ctx, c, side);
  }
  blob(ctx, 5.2, 0, 0.55, 0.65, '#b06a62');
}

function paintEar(ctx: Ctx, c: Coat, side: number): void {
  const ear = (grow: number, color: string): void => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(1.4 * grow - 0.4, side * (3 - 1.5 * grow));
    ctx.lineTo(-0.9, side * (3 + 3 * grow));
    ctx.lineTo(-2.4 * grow - 0.4, side * (3 - 0.8 * grow));
    ctx.fill();
  };
  ear(1.12, shade(c.dark));
  ear(0.88, shade(c.fur));
  ear(0.5, shade(mix(c.fur, [206, 146, 132], 0.6)));
}
