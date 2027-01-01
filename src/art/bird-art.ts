// How blackbirds and sparrows look: seen from above and facing right, with pictures kept as for the cat. Units are the
// garden's pixels (TILE = 24), the origin is the middle of its body.

import { type Ctx, type Rgb, blob, circle, hair, mix, rng, shade } from './draw';
import { type Looking, lookAngle, pose, stamp } from './guest-art';
import type { Guest, GuestKind } from '../sim/guest';

const SIZE = 44;
const WING_POSES = 7;
const NECK = 4.6;
export const LOOKING: Looking = { angle: 0.9, every: 0.8, turn: 0.12 };
/** It pecks twice at the end of every period, in seconds: now and then on the ground, busily at a feeder. */
const PECK_EVERY = { sit: 3.3, feed: 1.3 };
const PECK_TIME = 0.7;

/** How far its head is down to peck at this time of its own, 0 to 1. Null if it isn't pecking. */
export function peckDepth({ state }: Guest, t: number): number | null {
  if (state !== 'sit' && state !== 'feed') return null;
  const every = PECK_EVERY[state];
  const left = every - (t % every);
  return left < PECK_TIME ? Math.abs(Math.sin((left / PECK_TIME) * Math.PI * 2)) : null;
}

/** Whether it turns its head: between two pecks, and between two phrases of its song. */
export function looksAround(a: Guest, t: number): boolean {
  if (a.state === 'sing') return a.phrase === null;
  return (a.state === 'sit' || a.state === 'feed') && peckDepth(a, t) === null;
}

export interface Plumage {
  fur: Rgb;
  dark: Rgb;
  light: Rgb;
  bill: string;
  /** How long its bill and its tail are, compared with a blackbird. */
  billLength: number;
  tailLength: number;
  ring: string;
  crown: Rgb;
  /** Half of it, in pixels: the cheeks show beside a narrow one. */
  crownWidth: number;
  cheek: Rgb;
  /** Dark stripes along the back, and a light bar on the wing. */
  streaks: boolean;
}

export type BirdKind = Extract<GuestKind, 'blackbird' | 'sparrow'>;

const BLACKBIRD = { billLength: 1, tailLength: 1, crownWidth: 2.65, streaks: false };
const SPARROW = { billLength: 0.62, tailLength: 0.72, crownWidth: 1.65, streaks: true };

/** As many of each as its `coats` in guest.ts: male and female. */
export const PLUMAGES: Record<BirdKind, Plumage[]> = {
  blackbird: [
    {
      ...BLACKBIRD,
      fur: [44, 42, 47],
      dark: [18, 17, 21],
      light: [98, 96, 110],
      bill: '#f0a01e',
      ring: '#f2b632',
      crown: [44, 42, 47],
      cheek: [44, 42, 47],
    },
    {
      ...BLACKBIRD,
      fur: [104, 78, 56],
      dark: [58, 42, 31],
      light: [156, 124, 92],
      bill: '#a87c3c',
      ring: '#7c6040',
      crown: [104, 78, 56],
      cheek: [104, 78, 56],
    },
  ],
  sparrow: [
    {
      ...SPARROW,
      fur: [158, 100, 56],
      dark: [66, 42, 28],
      light: [216, 178, 130],
      bill: '#35302e',
      ring: '#3a2a20',
      crown: [128, 126, 126],
      cheek: [222, 216, 204],
    },
    {
      ...SPARROW,
      fur: [160, 128, 92],
      dark: [84, 62, 42],
      light: [212, 186, 146],
      bill: '#8d7450',
      ring: '#5a4632',
      crown: [142, 116, 86],
      cheek: [206, 184, 150],
    },
  ],
};

type BirdPainter = (ctx: Ctx, a: Guest, time: number, dark: number, pxScale: number) => void;

/** What draws this kind of bird at the origin. `dark` is 0 by day and 1 in the middle of the night. */
export const birdPainter =
  (kind: BirdKind): BirdPainter =>
  (ctx, a, time, dark, pxScale) =>
    drawBird(ctx, { kind, a, t: time + a.rhythm, dark, pxScale });

/** One picture of a bird. `t` is its own time. */
interface BirdPicture {
  kind: BirdKind;
  a: Guest;
  t: number;
  dark: number;
  pxScale: number;
}

function drawBird(ctx: Ctx, { kind, a, t, dark, pxScale }: BirdPicture): void {
  const p = PLUMAGES[kind][a.coat];
  const part = (id: string, paint: (ctx: Ctx) => void): void =>
    stamp(ctx, { id: `${kind},${a.coat},${id}`, size: SIZE, paint }, dark, pxScale);

  if (isFlying(a)) {
    const { n, at } = pose(Math.sin(t * 24), WING_POSES);
    part(`fly${n}`, (c) => paintFlying(c, p, at));
  } else part('stand', (c) => paintStanding(c, p));

  // Listening with the head turned, then two quick pecks. It looks ahead while it hops or flies.
  const peck = peckDepth(a, t) ?? 0;
  ctx.save();
  const singing = a.phrase !== null;
  ctx.translate(NECK + peck * 1.8 + (singing ? Math.sin(t * 40) * 0.35 : 0), 0); // its throat trembles
  if (looksAround(a, t)) ctx.rotate(lookAngle(t, LOOKING));
  ctx.scale(1 - peck * 0.25 - (singing ? 0.12 : 0), 1); // bent down or raised, the head looks shorter from above
  part('head', (c) => paintHead(c, p));
  ctx.restore();
}

/** In the air, and not on a perch or at a feeder. */
export const isFlying = ({ up, state }: Guest): boolean => up > 0 && state !== 'sing' && state !== 'feed';

function paintStanding(ctx: Ctx, p: Plumage): void {
  paintTail(ctx, p, 1);
  paintBody(ctx, p);
  if (p.streaks) paintStreaks(ctx, p);
  // The folded wings meet over the back.
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.scale(1, side);
    const wing = new Path2D('M3.6 2.2 C2 4.3-3 4.4-9 1.1 C-6 .4-1 .2 3.6 2.2Z');
    ctx.fillStyle = shade(mix(p.fur, p.light, 0.12));
    ctx.fill(wing);
    ctx.strokeStyle = shade(p.dark);
    ctx.lineWidth = 0.45;
    ctx.stroke(wing);
    for (let i = 0; i < 3; i++) hair(ctx, 0.5 - i * 1.3, 3 - i * 0.35, Math.PI + 0.22, 5, 0.3, shade(p.light, 0.8));
    if (p.streaks) hair(ctx, 1.9, 3.3, Math.PI * 0.62, 1.5, 0.9, '#efe6d2');
    ctx.restore();
  }
}

/** `beat` runs from -1 (wings raised or lowered, so they look short) to 1 (spread). */
function paintFlying(ctx: Ctx, p: Plumage, beat: number): void {
  paintTail(ctx, p, 1.5);
  const span = 0.7 + beat * 0.3;
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.scale(1, side * span);
    const wing = new Path2D('M4.5 1.5 C6 6 4 12-1.5 17.5 C-4 16.5-5.5 11-5.2 7.5 C-5.2 5-5 3-4.5 1.5Z');
    ctx.fillStyle = shade(mix(p.fur, p.light, 0.15));
    ctx.fill(wing);
    ctx.strokeStyle = shade(p.dark);
    ctx.lineWidth = 0.5;
    ctx.stroke(wing);
    for (let i = 0; i < 6; i++) hair(ctx, 1.6 - i * 0.3, 4 + i * 1.9, 2.75 - i * 0.14, 4.2, 0.35, shade(p.dark));
    ctx.restore();
  }
  paintBody(ctx, p);
  if (p.streaks) paintStreaks(ctx, p);
}

/** The striped back of a sparrow. */
function paintStreaks(ctx: Ctx, p: Plumage): void {
  for (const y of [-1.7, -0.6, 0.6, 1.7]) hair(ctx, 2.6, y, Math.PI, 5.5, 0.6, shade(p.dark));
}

function paintTail(ctx: Ctx, p: Plumage, spread: number): void {
  const w = 1.9 * spread;
  const end = -4.5 - 9.1 * p.tailLength;
  ctx.fillStyle = shade(mix(p.fur, p.dark, 0.5));
  ctx.beginPath();
  ctx.moveTo(-4.5, -1.6);
  ctx.lineTo(end, -w);
  ctx.quadraticCurveTo(end - 1, 0, end, w);
  ctx.lineTo(-4.5, 1.6);
  ctx.fill();
  for (const y of [-0.5, 0, 0.5]) hair(ctx, -7, y, Math.PI - y * 0.12, 6.4 * p.tailLength, 0.25, shade(p.light, 0.7));
}

function paintBody(ctx: Ctx, p: Plumage): void {
  const r = rng(0.52);
  blob(ctx, -0.8, 0, 6.7, 4.1, shade(p.dark));
  const back = ctx.createRadialGradient(0.5, -1, 0.5, -0.8, 0, 6.4);
  back.addColorStop(0, shade(mix(p.fur, p.light, 0.4)));
  back.addColorStop(1, shade(p.fur));
  blob(ctx, -0.8, 0, 6.3, 3.7, back);
  ctx.globalAlpha = 0.4;
  for (let i = 0; i < 50; i++) {
    const ang = r() * Math.PI * 2;
    const d = Math.sqrt(r());
    hair(ctx, -0.8 + Math.cos(ang) * d * 5.4, Math.sin(ang) * d * 3.2, Math.PI, 0.9, 0.25, shade(p.light));
  }
  ctx.globalAlpha = 1;
}

/** The head on its own, with the neck at 0. */
function paintHead(ctx: Ctx, p: Plumage): void {
  // The bill is larger than in nature: at game size it is what makes a blackbird.
  ctx.fillStyle = p.bill;
  ctx.strokeStyle = 'rgba(40,24,8,0.6)';
  ctx.lineWidth = 0.3;
  ctx.beginPath();
  const tip = 4 + 4.4 * p.billLength;
  const middle = 4 + 2.6 * p.billLength;
  ctx.moveTo(4, -1.25);
  ctx.quadraticCurveTo(middle, -0.8, tip, 0);
  ctx.quadraticCurveTo(middle, 0.8, 4, 1.25);
  ctx.fill();
  ctx.stroke();
  blob(ctx, 1.9, 0, 3.35, 3, shade(p.dark));
  blob(ctx, 1.9, 0, 3, 2.65, shade(p.cheek));
  const crown = ctx.createRadialGradient(1.7, -0.8, 0.3, 1.9, 0, 3);
  crown.addColorStop(0, shade(mix(p.crown, p.light, 0.4)));
  crown.addColorStop(1, shade(p.crown));
  blob(ctx, 1.9, 0, 3, p.crownWidth, crown);
  for (const side of [-1, 1]) {
    ctx.fillStyle = p.ring;
    circle(ctx, 3, side * 1.85, 0.85);
    ctx.fillStyle = '#0c0a0a';
    circle(ctx, 3.05, side * 1.88, 0.52);
  }
}
