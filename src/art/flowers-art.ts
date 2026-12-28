// The wildflowers of the flower beds, with stems and leaves, seen slightly from the side like the house. Which plants
// stand in a bed in which month is in season-art.ts. Each is drawn from its foot upwards, lit from the top left.
import type { Plant, SeasonLook } from './season-art';
import { type Ctx, type Rgb, blob, leaf, mix, rng, shade } from './draw';

/** What a head needs to know: where it sits, a size around 1 and its own randomness. */
type Head = (ctx: Ctx, x: number, y: number, s: number, r: () => number) => void;

/** Petals around a middle, a little flattened because they are seen from the side. */
function rays(ctx: Ctx, x: number, y: number, n: number, len: number, width: number, color: Rgb, turn: number): void {
  for (let i = 0; i < n; i++) {
    const a = turn + (i / n) * Math.PI * 2, dx = Math.cos(a), dy = Math.sin(a) * 0.75;
    blob(ctx, x + dx * len * 0.55, y + dy * len * 0.55, len * 0.5, width, shade(color, 1 - (dx + dy) * 0.1), Math.atan2(dy, dx));
  }
}

const daisy: Head = (ctx, x, y, s, r) => {
  blob(ctx, x + 0.3, y + 0.6, 2.7 * s, 2 * s, 'rgba(30,50,20,0.35)');
  rays(ctx, x, y, 11, 2.9 * s, 0.6 * s, [246, 243, 232], r());
  blob(ctx, x, y, 1.1 * s, 0.9 * s, '#cf9122');
  blob(ctx, x - 0.25, y - 0.25, 0.55 * s, 0.45 * s, '#f4cc52');
};

const poppy: Head = (ctx, x, y, s) => {
  const red: Rgb = [214, 58, 40];
  blob(ctx, x, y - 0.7 * s, 2.5 * s, 1.7 * s, shade(red, 0.72));           // the petal behind
  blob(ctx, x, y - 0.3 * s, 1 * s, 0.7 * s, '#2a1512');
  blob(ctx, x + 1.2 * s, y + 0.4 * s, 1.7 * s, 1.35 * s, shade(red, 0.88), -0.4);
  blob(ctx, x - 1.1 * s, y + 0.4 * s, 1.8 * s, 1.4 * s, shade(red, 1.08), 0.4);
  blob(ctx, x - 1.5 * s, y, 0.8 * s, 0.45 * s, 'rgba(255,190,160,0.5)', 0.4);
};

const cornflower: Head = (ctx, x, y, s) => {
  const blue: Rgb = [82, 112, 214];
  blob(ctx, x, y + 1.2 * s, 0.9 * s, 1.2 * s, '#5b6b3a');
  for (let i = 0; i < 9; i++) {
    const a = -Math.PI + (i / 8) * Math.PI;
    leaf(ctx, x, y + 0.4 * s, a, (2.6 + (i % 2) * 0.5) * s, 1.3 * s, shade(blue, 1.1 - (i / 8) * 0.3));
  }
  blob(ctx, x, y - 0.3 * s, 0.9 * s, 0.7 * s, '#59408f');
};

const HEADS: Record<Plant, { height: number; head: Head }> = {
  daisy: { height: 11, head: daisy },
  poppy: { height: 12, head: poppy },
  cornflower: { height: 13, head: cornflower },
};

/** The places in a bed, from the back to the front, so that the plants in front cover those behind. */
const PLACES = 9;

export function drawFlowers(ctx: Ctx, px: number, py: number, r: () => number, look: SeasonLook): void {
  const [dark, light] = look.foliage;
  // A soft patch, a little larger than the tile, so neighbouring beds merge.
  const patch = ctx.createRadialGradient(px + 12, py + 13, 3, px + 12, py + 13, 14);
  const ground = dark.map((c) => Math.round(c * 0.8)).join(',');
  patch.addColorStop(0, `rgba(${ground},0.75)`);
  patch.addColorStop(1, `rgba(${ground},0)`);
  blob(ctx, px + 12, py + 13, 14, 14, patch);
  // Beds differ, but a plant stays in its place all year: only the look decides what grows there.
  const first = Math.floor(r() * look.plants.length);
  for (let i = 0; i < PLACES; i++) {
    // Three rows of three, the middle one shifted, all a little uneven.
    const row = Math.floor(i / 3);
    const x = px + 4.5 + (i % 3) * 7 + (row % 2) * 2 + (r() - 0.5) * 4, y = py + 9 + row * 6.5 + (r() - 0.5) * 3;
    const size = 0.88 + r() * 0.24, grown = 0.65 + r() * 0.45, lean = (r() - 0.5) * 3, own = rng(r());
    // The order jumps through the list, so that the same kinds don't stand side by side.
    const plant = look.plants[(first + i * 5) % look.plants.length];
    tuft(ctx, x, y, dark, light, own);
    if (!plant) continue;
    const { height, head } = HEADS[plant];
    const top = y - height * grown;
    stem(ctx, x, y, x + lean, top, shade(mix(dark, light, 0.55)));
    head(ctx, x + lean, top, size, own);
  }
}

function stem(ctx: Ctx, x: number, y: number, tx: number, ty: number, color: string): void {
  ctx.strokeStyle = color;
  ctx.lineWidth = 0.7;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.quadraticCurveTo(x, (y + ty) / 2, tx, ty);
  ctx.stroke();
}

/** Narrow leaves that rise from one foot, the dark ones first. */
function tuft(ctx: Ctx, x: number, y: number, dark: Rgb, light: Rgb, r: () => number): void {
  const n = 13;
  for (let i = 0; i < n; i++) {
    const side = (r() - 0.5) * 2;
    const tone = (i / n) * 0.75 + r() * 0.25 - side * 0.12; // those on the left lie in the light
    leaf(ctx, x + side * 2.6, y + r() * 1.5, -Math.PI / 2 + side * 0.9, 4 + r() * 4, 1,
      shade(mix(dark, light, Math.min(1, Math.max(0, tone)))));
  }
}
