// The wildflowers of the flower beds, with stems and leaves, seen slightly from the side like the house. Which plants
// stand in a bed in which month is in season-art.ts. Each is drawn from its foot upwards, lit from the top left.
import type { Plant, SeasonLook } from './season-art';
import { type Ctx, type Rgb, blob, hair, leaf, mix, rng, shade } from './draw';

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

const crocus: Head = (ctx, x, y, s) => {
  const violet: Rgb = [150, 112, 210];
  blob(ctx, x, y - 0.6 * s, 0.6 * s, 1.5 * s, '#f0a030');
  leaf(ctx, x, y + 1.6 * s, -Math.PI / 2 + 0.4, 4 * s, 1.9 * s, shade(violet, 0.8));
  leaf(ctx, x, y + 1.6 * s, -Math.PI / 2 - 0.4, 4 * s, 1.9 * s, shade(violet, 1.15));
  leaf(ctx, x, y + 1.6 * s, -Math.PI / 2, 3.4 * s, 1.5 * s, shade(violet, 1));
};

/** Small bells that hang to all sides. */
const cowslip: Head = (ctx, x, y, s) => {
  for (const [dx, dy] of [[-1.7, 0.6], [1.7, 0.7], [-0.7, 1.2], [0.8, 1.3], [0, 0]]) {
    blob(ctx, x + dx * s, y + (dy - 0.6) * s, 0.65 * s, 1 * s, '#a9bf6a');
    blob(ctx, x + dx * s, y + (dy + 0.4) * s, 0.95 * s, 0.8 * s, shade([244, 208, 66], 1 - dx * 0.07));
  }
};

/** Several open blossoms with five petals each, on short stalks. */
const cluster = (color: Rgb, size: number, middle: string, places: readonly [number, number][]): Head => (ctx, x, y, s, r) => {
  for (const [dx, dy] of places) {
    const cx = x + dx * s, cy = y + dy * s;
    blob(ctx, cx + 0.3, cy + 0.5, size * s, size * 0.75 * s, 'rgba(30,50,20,0.3)');
    rays(ctx, cx, cy, 5, size * s, size * 0.36 * s, color, r() * 6);
    blob(ctx, cx, cy, size * 0.24 * s, size * 0.2 * s, middle);
  }
};

/** Many tiny blossoms in a plate, on ribs that spread from the stem. */
const umbel = (color: Rgb, width: number, dome: number, rib: Rgb): Head => (ctx, x, y, s, r) => {
  for (let i = -2; i <= 2; i++) hair(ctx, x, y + 2.4 * s, Math.atan2(-2.4, i * width * 0.36), Math.hypot(2.4, i * width * 0.36) * s, 0.4, shade(rib));
  for (let i = 0; i < 24; i++) {
    const a = r() * Math.PI * 2, d = Math.sqrt(r());
    const dx = Math.cos(a) * d, dy = Math.sin(a) * d;
    blob(ctx, x + dx * width * s, y + (dy * 0.9 - (1 - d * d) * dome) * s, 0.6 * s, 0.5 * s, shade(color, 0.97 - (dx + dy) * 0.12));
  }
};

/** A scaly bud with a brush of petals on top. */
const knapweed: Head = (ctx, x, y, s) => {
  for (let i = 0; i < 9; i++) {
    const a = -Math.PI * 1.02 + (i / 8) * Math.PI * 1.04;
    leaf(ctx, x, y + 0.3 * s, a, (2.5 + (i % 2) * 0.5) * s, 0.9 * s, shade([184, 82, 164], 1.15 - (i / 8) * 0.35));
  }
  blob(ctx, x, y + 0.9 * s, 1.15 * s, 1.2 * s, '#5a4a30');
  blob(ctx, x - 0.35 * s, y + 0.6 * s, 0.4 * s, 0.4 * s, '#86714a');
};

const poppySeeds: Head = (ctx, x, y, s) => {
  blob(ctx, x, y, 1.15 * s, 1.45 * s, '#8a7450');
  blob(ctx, x - 0.35 * s, y - 0.3 * s, 0.45 * s, 0.7 * s, '#b89f74');
  blob(ctx, x, y - 1.4 * s, 1.35 * s, 0.4 * s, '#64512f');
};

const knapweedSeeds: Head = (ctx, x, y, s) => {
  for (let i = 0; i < 5; i++) leaf(ctx, x, y + 0.2 * s, -Math.PI * (0.2 + i * 0.15), 1.9 * s, 0.7 * s, shade([196, 172, 126], 0.9 + i * 0.05));
  blob(ctx, x, y + 0.6 * s, 1.1 * s, 1.1 * s, '#5e4730');
  blob(ctx, x - 0.3 * s, y + 0.3 * s, 0.4 * s, 0.4 * s, '#8d7350');
};

const aster: Head = (ctx, x, y, s, r) => {
  for (const [dx, dy, k] of [[1.6, 1.4, 0.75], [-1, -0.2, 1]]) {
    const cx = x + dx * s, cy = y + dy * s, size = s * k;
    rays(ctx, cx, cy, 12, 2.7 * size, 0.5 * size, [160, 128, 208], r());
    blob(ctx, cx, cy, 0.9 * size, 0.75 * size, '#d9a02c');
    blob(ctx, cx - 0.2, cy - 0.2, 0.45 * size, 0.35 * size, '#f3cd5c');
  }
};

const DRY: Rgb = [142, 112, 74];
const CAMPION: readonly [number, number][] = [[1.7, 0.9], [-1.6, 0.3], [0.4, -1.1]];
const MALLOW: readonly [number, number][] = [[1.6, 2.4], [-1.3, 0]];

/** How high each plant grows, in garden pixels, and its head. Dry plants have brown stems. */
const PLANTS: Record<Plant, { height: number; head: Head; dry?: true }> = {
  crocus: { height: 4, head: crocus },
  cowslip: { height: 8, head: cowslip },
  campion: { height: 10, head: cluster([226, 88, 142], 1.7, '#f6d9e4', CAMPION) },
  daisy: { height: 11, head: daisy },
  poppy: { height: 12, head: poppy },
  cornflower: { height: 13, head: cornflower },
  mallow: { height: 11, head: cluster([206, 128, 192], 2.3, '#f3e3ee', MALLOW) },
  yarrow: { height: 11, head: umbel([240, 226, 222], 2.8, 0.4, [104, 128, 70]) },
  carrot: { height: 13, head: umbel([244, 246, 236], 3.3, 1.3, [104, 128, 70]) },
  knapweed: { height: 12, head: knapweed },
  aster: { height: 10, head: aster },
  poppySeeds: { height: 12, head: poppySeeds, dry: true },
  umbelSeeds: { height: 12, head: umbel([126, 96, 62], 2.5, 0.5, DRY), dry: true },
  knapweedSeeds: { height: 11, head: knapweedSeeds, dry: true },
};

const SNOW = 'rgb(244,248,253)';

/** The places in a bed, from the back to the front, so that the plants in front cover those behind. */
const PLACES = 9;

export function drawFlowers(ctx: Ctx, px: number, py: number, r: () => number, look: SeasonLook): void {
  const [dark, light] = look.foliage, snow = look.white > 0.5;
  // A soft patch, a little larger than the tile, so neighbouring beds merge.
  const patch = ctx.createRadialGradient(px + 12, py + 13, 3, px + 12, py + 13, 14);
  const ground = snow ? '176,190,212' : dark.map((c) => Math.round(c * 0.8)).join(',');
  patch.addColorStop(0, `rgba(${ground},${0.25 + look.growth * 0.5})`); // short leaves hide less of the lawn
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
    tuft(ctx, x, y, dark, light, look.growth, own);
    if (snow) blob(ctx, x, y + 1.4, 4, 1.9, SNOW);          // drifted around the foot
    if (!plant) continue;
    const { height, head, dry } = PLANTS[plant];
    const top = y - height * grown;
    stem(ctx, x, y, x + lean, top, shade(dry ? DRY : mix(dark, light, 0.55)));
    head(ctx, x + lean, top, size, own);
    if (snow) blob(ctx, x + lean, top - 1.1 * size, 1.9 * size, 0.9 * size, SNOW);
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
function tuft(ctx: Ctx, x: number, y: number, dark: Rgb, light: Rgb, growth: number, r: () => number): void {
  const n = 13;
  for (let i = 0; i < n; i++) {
    const side = (r() - 0.5) * 2;
    const tone = (i / n) * 0.75 + r() * 0.25 - side * 0.12; // those on the left lie in the light
    leaf(ctx, x + side * 2.6, y + r() * 1.5, -Math.PI / 2 + side * 0.9, (4 + r() * 4) * growth, 1,
      shade(mix(dark, light, Math.min(1, Math.max(0, tone)))));
  }
}
