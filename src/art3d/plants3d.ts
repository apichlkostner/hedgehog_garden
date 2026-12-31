// Models of what grows and lies in the garden: grass, shrubs, flower beds, logs, leaves and compost.
import { AUTUMN, leavesOf } from '../art/items-art';
import {
  BALL,
  BARK_LOG,
  BERRY,
  BUNCH,
  CHIP,
  CORE,
  CUP,
  CUT_LOG,
  DISC,
  DRY_LEAF,
  EARTH_BOX,
  EARTH_LUMP,
  FAR_BUNCH,
  LEAF,
  LEAFY_CORE,
  LUMP,
  RAYS,
  STEM,
  TUFT,
  WOOD_BOX,
  shade,
} from './shapes';
import type { Batch, Shape } from './batch';
import type { Plant, Range, SeasonLook } from '../art/season-art';
import { type Rgb, mix, rng } from '../art/draw';
import type { Garden } from '../model/types';
import { TILE as T, tileAt } from '../model/garden';
import { joins } from '../art/joins';

/** Adds the models of the tile (x, y). `r` is the tile's own randomness. */
export type Builder = (batch: Batch, g: Garden, x: number, y: number, r: () => number, look: SeasonLook) => void;

const pick = <V>(list: readonly V[], r: () => number): V => list[Math.floor(r() * list.length)];

/** A leaf lying about, on the lawn or on a pile. */
function fallenLeaf(batch: Batch, x: number, h: number, z: number, r: () => number, light = 1): void {
  batch.add(
    DRY_LEAF,
    { at: [x, h, z], size: 0.16 + r() * 0.07, turn: [1.25 + r() * 0.4, r() * Math.PI * 2, 0] },
    pick(AUTUMN, r),
    light * (0.85 + r() * 0.3),
  );
}

export const grass: Builder = (batch, g, x, y, r, look) => {
  const blade: Rgb = mix(...look.lawn, 0.75);
  for (let i = 0; i < 7; i++) {
    batch.add(
      TUFT,
      { at: [x + r(), 0, y + r()], size: [0.3, 0.07 + r() * 0.07, 0.3], turn: [0, (r() - 0.5) * 1.6, 0] },
      blade,
      0.82 + r() * 0.36,
    );
  }
  if (r() < look.daisies) {
    const at: [number, number] = [x + 0.2 + r() * 0.6, y + 0.2 + r() * 0.6];
    batch.add(RAYS, { at: [at[0], 0.07, at[1]], size: 0.075 }, [250, 250, 240]);
    batch.add(BALL, { at: [at[0], 0.075, at[1]], size: 0.025 }, [242, 201, 76]);
  }
  if (!look.fallen) return;
  const own = rng((tileAt(g, x, y)!.seed + 0.65) % 1);
  const besideShrub = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
  ].some(([dx, dy]) => tileAt(g, x + dx, y + dy)?.type === 'shrub');
  const n = Math.floor(look.fallen * (besideShrub ? 4 : 1) * own() * 2 + own());
  for (let i = 0; i < n; i++) fallenLeaf(batch, x + own(), 0.02, y + own(), own);
};

/** Bunches of leaves on each lump of a shrub, and of a tree in the village. */
const BUNCHES = { near: 26, far: 18 } as const;

/** `s` is its radius. */
interface Lump {
  x: number;
  y: number;
  z: number;
  s: number;
  far?: boolean;
}

/** A ball of leaves: bunches all over it that point outwards, around a dark core. */
export function leafyLump(
  batch: Batch,
  l: Lump,
  leaves: () => Range,
  r: () => number,
  dress?: (at: [number, number, number], i: number) => void,
): void {
  batch.add(LEAFY_CORE, { at: [l.x, l.y, l.z], size: l.s * 0.8 }, mix(...leaves(), 0), 0.6);
  const n = l.far ? BUNCHES.far : BUNCHES.near;
  const wide = l.far ? 1.2 : 1;
  const own = r() * 0.16; // no lump is quite like the next
  for (let i = 0; i < n; i++) {
    // Evenly over the upper part of the lump.
    const up = 1 - ((i + 0.5) / n) * 1.45;
    const a = i * 2.4 + r() * 0.5;
    const out = Math.sqrt(1 - up * up);
    const far = l.s * (0.8 + r() * 0.16);
    const [nx, nz] = [Math.cos(a) * out, Math.sin(a) * out];
    const size = l.s * wide * (0.4 + r() * 0.12);
    const flip = (): number => (r() < 0.5 ? -size : size);
    batch.add(
      l.far ? FAR_BUNCH : BUNCH,
      {
        at: [l.x + nx * far, Math.max(0.05, l.y + up * far), l.z + nz * far],
        size: [flip(), size, flip()],
        turn: [Math.acos(up) + (r() - 0.5) * 0.5, Math.PI / 2 - a, (r() - 0.5) * 0.5],
      },
      mix(...leaves(), Math.min(1, 0.2 + own + Math.max(0, up) * 0.3 + r() * 0.3)),
    );
    dress?.([l.x + nx * l.s * 1.1, l.y + up * l.s * 1.1, l.z + nz * l.s * 1.1], i);
  }
}

export const shrub: Builder = (batch, g, x, y, r, look) => {
  const leaves = leavesOf(tileAt(g, x, y)!, look);
  const bears = r() < 0.5;
  shade(batch, x + 0.5, y + 0.5, 1.6, 1.6);
  const begin = r() * Math.PI * 2;
  for (let i = 0; i < 6; i++) {
    // four around, and two above them, side by side
    const top = i >= 4;
    const a = begin + (top ? i * Math.PI + 0.8 : (i / 4) * Math.PI * 2 + r() * 0.5);
    const d = top ? 0.1 : 0.21 + r() * 0.06;
    const l = {
      x: x + 0.5 + Math.cos(a) * d,
      y: top ? 0.4 + (i - 4) * 0.08 : 0.2 + r() * 0.12,
      z: y + 0.5 + Math.sin(a) * d,
      s: top ? 0.27 : 0.23 + r() * 0.06,
    };
    leafyLump(
      batch,
      l,
      () => leaves,
      r,
      (at, n) => {
        if (n < 14 && r() < 0.35 && bears && (look.blossom || look.berries))
          batch.add(BERRY, { at, size: 0.027 }, look.blossom ? [248, 238, 240] : [184, 48, 58]);
      },
    );
  }
  // Where shrubs meet they grow into a hedge, with leaves of both.
  const own = rng((tileAt(g, x, y)!.seed + 0.95) % 1);
  for (const j of joins(g, x, y, ['shrub'])) {
    const ranges = j.tiles.map((t) => leavesOf(t, look));
    leafyLump(batch, { x: j.x / T, y: 0.32 + own() * 0.08, z: j.y / T, s: 0.29 }, () => pick(ranges, own), own);
  }
};

/** How the head of a plant looks. `size` is its radius and `height` its stem in summer, in tiles. `heads`: more than one, close together. */
interface Head {
  shape: Shape;
  rgb: Rgb;
  heart?: Rgb;
  size: number;
  height: number;
  heads?: number;
  flat?: number;
}
const HEADS: Record<Plant, Head> = {
  crocus: { shape: CUP, rgb: [160, 124, 218], heart: [240, 160, 48], size: 0.085, height: 0.12 },
  cowslip: { shape: CUP, rgb: [240, 208, 84], size: 0.05, height: 0.26, heads: 5 },
  campion: { shape: RAYS, rgb: [222, 92, 142], heart: [246, 217, 228], size: 0.07, height: 0.34, heads: 3 },
  daisy: { shape: RAYS, rgb: [244, 242, 232], heart: [240, 190, 60], size: 0.115, height: 0.32 },
  poppy: { shape: CUP, rgb: [226, 62, 44], heart: [42, 21, 18], size: 0.12, height: 0.38 },
  cornflower: { shape: RAYS, rgb: [84, 114, 224], heart: [90, 67, 150], size: 0.105, height: 0.38 },
  mallow: { shape: RAYS, rgb: [212, 136, 198], heart: [243, 227, 238], size: 0.095, height: 0.36, heads: 2 },
  yarrow: { shape: LUMP, rgb: [238, 228, 220], size: 0.035, height: 0.36, heads: 8, flat: 0.6 },
  carrot: { shape: LUMP, rgb: [244, 246, 238], size: 0.038, height: 0.42, heads: 10, flat: 0.6 },
  knapweed: { shape: CUP, rgb: [192, 92, 172], heart: [150, 60, 134], size: 0.09, height: 0.38 },
  aster: { shape: RAYS, rgb: [158, 126, 214], heart: [230, 180, 60], size: 0.1, height: 0.32 },
  poppySeeds: { shape: LUMP, rgb: [160, 136, 92], size: 0.05, height: 0.38 },
  umbelSeeds: { shape: LUMP, rgb: [134, 102, 66], size: 0.03, height: 0.4, heads: 8, flat: 0.6 },
  knapweedSeeds: { shape: CUP, rgb: [190, 164, 118], size: 0.06, height: 0.36 },
};
const DRY: Rgb = [142, 112, 74];

function flower(batch: Batch, x: number, z: number, plant: Plant, r: () => number, look: SeasonLook): void {
  const h = HEADS[plant];
  const dry = plant.endsWith('Seeds');
  const stem = dry ? DRY : mix(...look.foliage, 0.45);
  const n = h.heads ?? 1;
  const grown = 0.8 + r() * 0.4;
  const small = Boolean(h.flat); // an umbel: one stem that carries a plate of many bunches
  const height = h.height * grown;
  const lean = 0.05 + r() * 0.16;
  const way = r() * Math.PI * 2;
  const top = (k: number): [number, number, number] => {
    const a = k * 2.4 + way;
    const d = n === 1 ? 0 : small ? 0.105 * Math.sqrt((k + 0.4) / n) : 0.085;
    return [
      x + Math.cos(way) * height * lean + Math.cos(a) * d,
      height + (small ? 0 : (k % 3) * 0.025),
      z + Math.sin(way) * height * lean + Math.sin(a) * d,
    ];
  };
  for (let k = 0; k < (small ? 1 : n); k++) {
    const [tx, th, tz] = top(k);
    const out = Math.hypot(tx - x, tz - z);
    batch.add(
      STEM,
      {
        at: [x, 0, z],
        size: [0.009, Math.hypot(th, out), 0.009],
        turn: [Math.atan2(out, th), Math.atan2(tx - x, tz - z), 0],
      },
      stem,
    );
  }
  for (let k = 0; k < n; k++) {
    const at = top(k);
    const size = h.size * (0.9 + r() * 0.2);
    batch.add(
      h.shape,
      { at, size: [size, size * (h.flat ?? 1), size], turn: [0.35, way + k, 0] },
      h.rgb,
      0.9 + r() * 0.2,
    );
    if (h.heart) batch.add(BALL, { at: [at[0], at[1] + size * 0.12, at[2]], size: size * 0.32 }, h.heart);
  }
}

/** A plant with its rosette of leaves. `plant` is null in months in which it has only leaves. */
function rosette(batch: Batch, x: number, z: number, plant: Plant | null, r: () => number, look: SeasonLook): void {
  for (let i = 0; i < 6; i++) {
    const a = i * 1.05 + r() * 0.7;
    batch.add(
      LEAF,
      { at: [x, 0.01, z], size: (0.2 + r() * 0.1) * (0.5 + look.growth * 0.6), turn: [0.6 + r() * 0.65, a, 0] },
      mix(...look.foliage, 0.2 + r() * 0.8),
    );
  }
  if (plant) flower(batch, x, z, plant, r, look);
}

const PLACES = 9;

export const flowers: Builder = (batch, g, x, y, r, look) => {
  // Beds differ, but a plant stays in its place all year: only the look decides what grows there.
  const first = Math.floor(r() * look.plants.length);
  const turn = r() * Math.PI * 2;
  for (let i = 0; i < PLACES; i++) {
    const a = turn + i * 2.4;
    const d = Math.sqrt((i + 0.4) / PLACES) * 0.46;
    const own = rng((r() * 997) % 1);
    rosette(
      batch,
      x + 0.5 + Math.cos(a) * d,
      y + 0.5 + Math.sin(a) * d,
      look.plants[(first + i) % look.plants.length],
      own,
      look,
    );
  }
  const between = rng((tileAt(g, x, y)!.seed + 0.95) % 1);
  joins(g, x, y, ['flowers']).forEach((j, i) => {
    rosette(batch, j.x / T, j.y / T, look.plants[(first + i * 5) % look.plants.length], between, look);
  });
};

const BARK: Rgb = [112, 80, 55];
const CUT: Rgb = [200, 162, 114];
const MOSS: Rgb = [110, 142, 66];

export const logs: Builder = (batch, _g, x, y, r) => {
  shade(batch, x + 0.5, y + 0.48, 1.35, 1.25);
  // The upper log lies on the two others.
  for (const [z, h, rad] of [
    [0.24, 0.15, 0.15],
    [0.72, 0.15, 0.15],
    [0.48, 0.385, 0.16],
  ]) {
    const long = 0.76 + r() * 0.16;
    const cx = x + 0.5 + (r() - 0.5) * 0.08;
    const turn = (r() - 0.5) * 0.08;
    batch.add(
      BARK_LOG,
      { at: [cx, h, y + z], size: [long, rad, rad], turn: [r() * 6, turn, 0] },
      BARK,
      0.85 + r() * 0.3,
    );
    batch.add(CUT_LOG, { at: [cx, h, y + z], size: [long + 0.012, rad * 0.86, rad * 0.86], turn: [0, turn, 0] }, CUT);
    batch.add(CUT_LOG, { at: [cx, h, y + z], size: [long + 0.02, rad * 0.5, rad * 0.5], turn: [0, turn, 0] }, CUT, 0.8);
    for (let i = 0; i < 7; i++) {
      // strips of bark
      const a = r() * Math.PI * 1.6 - 0.8 * Math.PI;
      batch.add(
        CHIP,
        {
          at: [cx + (r() - 0.5) * long * 0.7, h + Math.cos(a) * rad, y + z + Math.sin(a) * rad],
          size: [0.12 + r() * 0.15, 0.015, 0.035],
          turn: [a, turn, 0],
        },
        BARK,
        0.6 + r() * 0.8,
      );
    }
  }
  for (let i = 0; i < 4; i++)
    batch.add(
      CORE,
      { at: [x + 0.2 + r() * 0.6, 0.53, y + 0.48 + (r() - 0.5) * 0.1], size: [0.09, 0.03, 0.06] },
      MOSS,
      0.85 + r() * 0.3,
    );
  if (r() < 0.6) {
    const mx = x + 0.25 + r() * 0.5;
    for (const [dx, s] of [
      [0, 0.05],
      [0.08, 0.036],
      [-0.06, 0.03],
    ]) {
      batch.add(STEM, { at: [mx + dx, 0, y + 0.93], size: [s * 0.3, s * 1.8, s * 0.3] }, [232, 220, 196]);
      batch.add(CORE, { at: [mx + dx, s * 1.8, y + 0.93], size: [s, s * 0.6, s] }, [201, 138, 82]);
    }
  }
};

export const leaves: Builder = (batch, _g, x, y, r) => {
  shade(batch, x + 0.5, y + 0.5, 1.1, 1);
  batch.add(LUMP, { at: [x + 0.5, 0, y + 0.5], size: [0.36, 0.25, 0.32] }, [118, 78, 46]);
  for (let i = 0; i < 90; i++) {
    const a = i * 2.4 + r();
    const d = Math.sqrt((i + 0.5) / 90);
    fallenLeaf(
      batch,
      x + 0.5 + Math.cos(a) * d * 0.4,
      0.27 * Math.sqrt(1 - d * d * 0.96) + 0.01,
      y + 0.5 + Math.sin(a) * d * 0.36,
      r,
      1.1 - d * 0.2,
    );
  }
  for (let i = 0; i < 6; i++) {
    // blown away from the pile
    const a = r() * Math.PI * 2;
    const d = 0.48 + r() * 0.14;
    fallenLeaf(batch, x + 0.5 + Math.cos(a) * d, 0.02, y + 0.5 + Math.sin(a) * d * 0.9, r);
  }
};

const COMPOST_WOOD: Rgb = [146, 110, 74];
const SCRAPS: Rgb[] = [
  [122, 150, 70],
  [94, 124, 56],
  [190, 146, 76],
  [170, 92, 48],
  [233, 224, 207],
];

export const compost: Builder = (batch, _g, x, y, r) => {
  const cx = x + 0.5;
  const cz = y + 0.5;
  const half = 0.41;
  shade(batch, cx, cz, 1.45, 1.45);
  for (const [sx, sz] of [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ]) {
    batch.add(WOOD_BOX, { at: [cx + sx * half, 0.23, cz + sz * half], size: [0.11, 0.46, 0.11] }, COMPOST_WOOD, 1.12);
  }
  for (let row = 0; row < 3; row++)
    for (const side of [-1, 1]) {
      const h = 0.07 + row * 0.145;
      batch.add(
        WOOD_BOX,
        { at: [cx, h, cz + side * half], size: [half * 2, 0.115, 0.045] },
        COMPOST_WOOD,
        0.85 + r() * 0.25,
      );
      batch.add(
        WOOD_BOX,
        { at: [cx + side * half, h, cz], size: [0.045, 0.115, half * 2] },
        COMPOST_WOOD,
        0.85 + r() * 0.25,
      );
    }
  batch.add(EARTH_LUMP, { at: [cx, 0.24, cz], size: [0.4, 0.2, 0.4] }, [84, 60, 40]);
  batch.add(EARTH_BOX, { at: [cx, 0.14, cz], size: [0.78, 0.28, 0.78] }, [70, 50, 34]);
  for (let i = 0; i < 40; i++) {
    const a = r() * Math.PI * 2;
    const d = Math.sqrt(r());
    const h = 0.24 + 0.2 * Math.sqrt(1 - d * d * 0.9);
    const at: [number, number, number] = [cx + Math.cos(a) * d * 0.34, h, cz + Math.sin(a) * d * 0.34];
    if (i % 3) batch.add(BALL, { at, size: 0.02 + r() * 0.025 }, [98, 70, 46], 0.7 + r() * 0.6);
    else batch.add(DRY_LEAF, { at, size: 0.12 + r() * 0.06, turn: [1.2 + r() * 0.5, r() * 6.3, 0] }, pick(SCRAPS, r));
  }
};

/** Dirt around a feeder, or on the lawn where one stood; see drawDirt(). */
export function dirt(batch: Batch, x: number, y: number, amount: number, seed: number): void {
  const r = rng((seed * 0.53 + 0.21) % 1);
  for (let i = 0; i < amount * 46; i++) {
    const a = r() * Math.PI * 2;
    const d = (7.4 + r() * 5.2) / T;
    const at: [number, number, number] = [x + 0.5 + Math.cos(a) * d, 0.012, y + 0.5 + Math.sin(a) * d];
    if (i % 4 === 0) batch.add(BALL, { at, size: [0.07, 0.03, 0.035], turn: [0, r() * 3, 0] }, [58, 58, 28]);
    else
      batch.add(
        DISC,
        { at, size: [0.03 + r() * 0.05, 1, 0.03 + r() * 0.03], turn: [0, r() * 3, 0] },
        i % 2 ? [92, 66, 36] : [116, 102, 50],
      );
  }
}
