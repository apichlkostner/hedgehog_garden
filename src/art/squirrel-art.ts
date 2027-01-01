// How a squirrel looks: seen from above and facing right, with pictures kept as for the cat. Units are the
// garden's pixels (TILE = 24), the origin is the middle of its body. Its tail is what one knows it by.

import { type Ctx, type Rgb, blob, circle, hair, mix, rng, shade } from './draw';
import { type Looking, lookAngle, pose, stamp } from './guest-art';
import { type Guest, isResting } from '../sim/guest';

const SIZE = 52;
const POSES = 5;
/** Where its neck is, stretched out and sitting. */
const NECK = { running: 7, sitting: 3.6 };
export const LOOKING: Looking = { angle: 0.8, every: 0.9, turn: 0.1 };
/** How fast it runs, digs and gnaws, in radians per second. */
export const PACE = { run: 17, dig: 15, gnaw: 22 };

export interface Fur {
  fur: Rgb;
  dark: Rgb;
  light: Rgb;
}

/** As many as `coats` of the squirrel in guest.ts: red and dark brown, both of the same native kind. */
export const FURS: Fur[] = [
  { fur: [186, 92, 40], dark: [116, 50, 22], light: [232, 148, 82] },
  { fur: [92, 62, 46], dark: [48, 32, 26], light: [146, 104, 76] },
];

/** Draws a squirrel at the origin. `dark` is 0 by day and 1 in the middle of the night. */
export function drawSquirrel(ctx: Ctx, a: Guest, time: number, dark: number, pxScale: number): void {
  const f = FURS[a.coat];
  const t = time + a.rhythm;
  const part = (id: string, paint: (ctx: Ctx) => void): void =>
    stamp(ctx, { id: `squirrel,${a.coat},${id}`, size: SIZE, paint }, dark, pxScale);
  const isSitting = isResting(a);
  const isDigging = a.state === 'bury';
  if (isSitting) {
    const { n, at } = pose(isDigging ? Math.sin(t * PACE.dig) : 0, POSES);
    part(`sit${n}`, (c) => paintSitting(c, f, at));
  } else {
    const { n, at } = pose(a.moving ? Math.sin(t * PACE.run) : 0, POSES);
    part(`run${n}`, (c) => paintRunning(c, f, at));
  }
  ctx.save();
  const gnawing = a.state === 'feed' ? Math.sin(t * PACE.gnaw) * 0.25 : 0;
  ctx.translate((isSitting ? NECK.sitting : NECK.running) + gnawing, 0);
  if (a.state === 'sit') ctx.rotate(lookAngle(t, LOOKING));
  part('head', (c) => paintHead(c, f));
  ctx.restore();
}

/** Bounding along: `step` runs from -1, drawn together, to 1, stretched out. */
function paintRunning(ctx: Ctx, f: Fur, step: number): void {
  const reach = 1 + step * 0.1;
  for (const side of [-1, 1]) {
    paw(ctx, f, 6 + step * 2.4, side * 2.3);
    paw(ctx, f, -5 - step * 2.2, side * 3.2);
  }
  paintTail(ctx, f, [
    [-5, 0, 2],
    [-9, step * 0.5, 3],
    [-13, step, 3.7],
    [-17, step * 1.2, 3.3],
    [-20.5, step, 2],
  ]);
  paintBody(ctx, f, -0.5, 7.4 * reach, 3.5);
}

/** Upright, so short from above, with the tail raised behind its back. `step`: its digging front paws. */
function paintSitting(ctx: Ctx, f: Fur, step: number): void {
  for (const side of [-1, 1]) {
    paw(ctx, f, 5.6 + side * step * 1.3, side * 1.5);
    paw(ctx, f, 0.5, side * 4);
  }
  paintBody(ctx, f, -1, 5, 4);
  paintTail(ctx, f, [
    [-4.5, 0, 2.2],
    [-7, 0.5, 3.4],
    [-9.5, 1.2, 4],
    [-11.5, 2.4, 3.4],
  ]);
}

function paw(ctx: Ctx, f: Fur, x: number, y: number): void {
  blob(ctx, x, y, 1.8, 0.95, shade(f.dark));
}

function paintBody(ctx: Ctx, f: Fur, x: number, length: number, width: number): void {
  blob(ctx, x, 0, length + 0.4, width + 0.4, shade(f.dark));
  const back = ctx.createRadialGradient(x + 1, -1, 0.5, x, 0, length);
  back.addColorStop(0, shade(mix(f.fur, f.light, 0.4)));
  back.addColorStop(1, shade(f.fur));
  blob(ctx, x, 0, length, width, back);
}

/** Thick hair to both sides of a line. `line`: points with the width there. */
function paintTail(ctx: Ctx, f: Fur, line: [x: number, y: number, width: number][]): void {
  const r = rng(0.41);
  for (const [x, y, width] of line) blob(ctx, x, y, 2.7, width, shade(mix(f.fur, f.dark, 0.35)));
  for (const [x, y, width] of line) {
    for (let i = 0; i < 16; i++) {
      const side = r() * 2 - 1;
      const colour = mix(f.fur, r() < 0.5 ? f.light : f.dark, r() * 0.7);
      hair(ctx, x + r() * 2.5, y + side * width * 0.7, Math.PI - side * 0.9, 3, 0.45, shade(colour));
    }
  }
}

/** The head on its own, with the neck at 0. */
function paintHead(ctx: Ctx, f: Fur): void {
  blob(ctx, 2.2, 0, 3.7, 2.9, shade(f.dark));
  const crown = ctx.createRadialGradient(2, -0.8, 0.3, 2.2, 0, 3.4);
  crown.addColorStop(0, shade(mix(f.fur, f.light, 0.5)));
  crown.addColorStop(1, shade(f.fur));
  blob(ctx, 2.2, 0, 3.4, 2.6, crown);
  blob(ctx, 5.1, 0, 1, 0.9, shade(f.light));
  blob(ctx, 5.9, 0, 0.45, 0.45, '#2a1a14');
  for (const side of [-1, 1]) {
    // Ears with tufts
    blob(ctx, 0.7, side * 2.2, 1.2, 0.9, shade(f.dark), side * 0.5);
    for (const turn of [-0.25, 0, 0.25]) hair(ctx, 0.5, side * 2.4, side * 2.1 + turn, 2.4, 0.45, shade(f.dark));
    ctx.fillStyle = '#120d0b';
    circle(ctx, 3.6, side * 1.9, 0.62);
  }
}
