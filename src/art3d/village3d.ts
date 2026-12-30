// What lies around the garden: the edge of a village. Only scenery: it is the same for every garden, nothing in it can be clicked, and the
// simulation knows nothing about it. Behind the garden (z < 0) things may be tall. Beside it and in front they stay low, because the
// view turns, and they would hide the hedgehogs.
import { BOX, DISC, GABLE, LEAF, RAYS, STEM, TUFT } from './shapes';
import { Batch, type Shape, disposeBatch } from './batch';
import { FRAME, GLASS } from './house3d';
import { type Group, MeshBasicMaterial, MeshLambertMaterial, PlaneGeometry, SphereGeometry } from 'three';
import { H, W } from '../model/garden';
import { PLASTER, PLINTH, ROOF } from '../art/house-art';
import { type Range, type SeasonLook, WINTER_LOOK } from '../art/season-art';
import { type Rgb, mix, rng } from '../art/draw';
import { leafyLump } from './plants3d';
import { spot } from './textures';

type Area = readonly [x0: number, z0: number, x1: number, z1: number];

/** How far the fields reach. The haze hides their end. */
const FAR = 90;
/** Where the neighbours' gardens and the meadow end, and the fields begin. */
export const EDGE: Area = [-9, -12, W + 10, H + 4];
/** The farm track in front of the garden: its middle, and how far its ruts are from it. */
const TRACK = H + 1.8;
const RUT = 0.42;

const EARTH: Rgb = [128, 106, 76];
const GRAVEL: Rgb = [158, 146, 122];

/** One tile of flat ground, and a piece of hedge: half a ball of radius 1 that stands on the ground. */
const FLAT: Shape = { geometry: new PlaneGeometry(1, 1).rotateX(-Math.PI / 2), material: BOX.material };
const MOUND: Shape = { geometry: new SphereGeometry(1, 8, 3, 0, Math.PI * 2, 0, Math.PI / 2), material: BOX.material };

/** What grows on a field. Its colours follow the reeds, which turn from green to straw. The lawn's would not do: they become white at once. */
type Crop = 'corn' | 'grass' | 'ploughed';
const FIELDS: readonly { area: Area; crop: Crop }[] = [
  { area: [-FAR, EDGE[1], EDGE[0], EDGE[3]], crop: 'corn' },
  { area: [EDGE[2], EDGE[1], W + FAR, EDGE[3]], crop: 'grass' },
  { area: [-FAR, -32, 3, EDGE[1]], crop: 'grass' },
  { area: [3, -28, 21, EDGE[1]], crop: 'corn' },
  { area: [21, -34, W + FAR, EDGE[1]], crop: 'ploughed' },
  { area: [-FAR, EDGE[3], 12, H + 40], crop: 'ploughed' },
  { area: [12, EDGE[3], W + FAR, H + 40], crop: 'corn' },
];

function cropColour(crop: Crop, look: SeasonLook): Rgb {
  if (crop === 'ploughed') return mix(EARTH, look.reeds, 0.25);
  return crop === 'corn' ? mix(look.reeds, [206, 184, 104], 0.45) : mix(look.reeds, [150, 184, 92], 0.4);
}

/** A flat piece of ground. Its height `h` keeps pieces that lie on each other apart. */
function plot(batch: Batch, [x0, z0, x1, z1]: Area, rgb: Rgb, h: number, light = 1): void {
  batch.add(FLAT, { at: [(x0 + x1) / 2, h, (z0 + z1) / 2], size: [x1 - x0, 1, z1 - z0] }, rgb, light);
}

function fields(batch: Batch, look: SeasonLook): void {
  for (const { area, crop } of FIELDS) {
    const [x0, z0, x1, z1] = area, rgb = cropColour(crop, look);
    plot(batch, area, rgb, 0.02);
    // Rows show that it is a field. They run from left to right, so that they don't flicker in the distance.
    for (let z = z0 + 0.8; z < z1 - 0.4; z += 1.1) plot(batch, [x0 + 0.5, z, x1 - 0.5, z + 0.45], rgb, 0.04, 0.955);
  }
}

function track(batch: Batch): void {
  for (const side of [-1, 1]) {
    const z = TRACK + side * RUT;
    plot(batch, [-FAR, z - 0.24, W + FAR, z + 0.24], GRAVEL, 0.03);
  }
}

function tuft(batch: Batch, x: number, z: number, height: number, rgb: Rgb, r: () => number): void {
  batch.add(TUFT, { at: [x, 0, z], size: [0.4, height * (0.7 + r() * 0.6), 0.4], turn: [0, (r() - 0.5) * 1.6, 0] }, rgb, 0.82 + r() * 0.36);
}

/** Longer grass where no mower goes: along the fence, between the ruts, and on the meadow to the left. */
function wildGrass(batch: Batch, look: SeasonLook): void {
  const r = rng(0.37), blade = mix(...look.lawn, 0.6);
  for (let i = 0; i < 260; i++) tuft(batch, r() * W, H - 0.4 + r() * 0.9, 0.18, blade, r);
  for (let i = 0; i < 90; i++) {
    tuft(batch, r() * W, 0.35 - r() * 0.5, 0.2, blade, r);
    tuft(batch, W - 0.4 + r() * 0.5, r() * H, 0.18, blade, r);
  }
  for (let i = 0; i < 160; i++) tuft(batch, -10 + r() * (W + 20), TRACK + (r() - 0.5) * 0.3, 0.1, blade, r);
  for (let i = 0; i < 500; i++) {
    const x = EDGE[0] + r() * (0.4 - EDGE[0]), z = r() * (EDGE[3] - 3);
    tuft(batch, x, z, 0.1 + 0.2 * look.growth, blade, r);
    if (r() < look.daisies * 1.5) batch.add(RAYS, { at: [x, 0.1 + 0.16 * look.growth, z], size: 0.09 }, r() < 0.5 ? [250, 250, 240] : [240, 208, 84]);
  }
}

/** From one end to the other, how high, and which of the three colours of shrubs it has. */
interface Hedge { from: readonly [number, number]; to: readonly [number, number]; height: number; kind: 0 | 1 | 2 }
export const HEDGES: readonly Hedge[] = [
  // Behind the neighbours' gardens, open towards the fields in the middle.
  { from: [-9, -11.6], to: [9, -11.6], height: 1.1, kind: 0 },
  { from: [22, -11.6], to: [W + 10, -11.6], height: 1.1, kind: 1 },
  { from: [9.6, -11], to: [9.6, -2.2], height: 0.9, kind: 1 },
  { from: [21.6, -11], to: [21.6, -2.2], height: 0.9, kind: 0 },
  { from: [EDGE[0], -10.6], to: [EDGE[0], 5], height: 0.6, kind: 2 },
  { from: [EDGE[0], 7.5], to: [EDGE[0], H], height: 0.6, kind: 0 },
  { from: [EDGE[2], -10.6], to: [EDGE[2], H], height: 0.6, kind: 1 },
  // Shrubs in the garden to the right.
  { from: [35.4, 3], to: [37, 3.5], height: 0.7, kind: 2 },
  { from: [38.6, 11], to: [38.8, 12.8], height: 0.7, kind: 0 },
  { from: [34.6, 16.6], to: [35.8, 16.4], height: 0.6, kind: 1 },
];

/** `size` is about its height in tiles. */
interface Tree { at: readonly [number, number]; size: number; kind: 0 | 1 | 2; fruit?: boolean }
export const TREES: readonly Tree[] = [
  { at: [-4.6, -3.4], size: 2.9, kind: 2 },
  { at: [-0.6, -2.4], size: 2.2, kind: 0, fruit: true },
  { at: [8, -3.2], size: 2.3, kind: 1, fruit: true },
  { at: [11.3, -8.6], size: 3, kind: 1 },
  { at: [20.2, -5.4], size: 2.3, kind: 2, fruit: true },
  { at: [22.9, -2.6], size: 2.1, kind: 0, fruit: true },
  { at: [32.8, -3.4], size: 2.7, kind: 1 },
  // Lonely ones between the fields.
  { at: [3, -21], size: 3.4, kind: 0 },
  { at: [21.5, -25], size: 3.6, kind: 2 },
];

const BARK: Rgb = [98, 78, 60];
const BLOSSOM: Range = [[206, 160, 176], [255, 246, 248]];
const APPLE: Range = [[150, 40, 34], [214, 74, 52]];

/** A soft dark patch, in place of a real shadow. Made when first needed, because it is painted on a canvas. */
let patch: Shape | null = null;
function shade(batch: Batch, x: number, z: number, width: number, depth: number): void {
  patch ??= {
    geometry: DISC.geometry,
    material: new MeshBasicMaterial({ map: spot([[0, 'rgba(255,255,255,0.42)'], [0.55, 'rgba(255,255,255,0.3)'], [1, 'rgba(255,255,255,0)']]), transparent: true, depthWrite: false }),
  };
  batch.add(patch, { at: [x, 0.06, z], size: [width / 2, 1, depth / 2] }, [10, 24, 16]);
}

/** On each piece of a hedge. */
const HEDGE_LEAVES = 16;

function hedge(batch: Batch, { from, to, height, kind }: Hedge, r: () => number, look: SeasonLook): void {
  const long = Math.hypot(to[0] - from[0], to[1] - from[1]), n = Math.round(long / 0.8);
  shade(batch, (from[0] + to[0]) / 2 + 0.2, (from[1] + to[1]) / 2 + 0.1, Math.abs(to[0] - from[0]) + 1.8, Math.abs(to[1] - from[1]) + 1.8);
  for (let i = 0; i <= n; i++) {
    const f = i / n, tall = height * (0.85 + r() * 0.25), wide = 0.6 + r() * 0.12;
    const x = from[0] + (to[0] - from[0]) * f + (r() - 0.5) * 0.2, z = from[1] + (to[1] - from[1]) * f + (r() - 0.5) * 0.2;
    batch.add(MOUND, { at: [x, 0, z], size: [wide, tall, wide], turn: [0, r() * 3, 0] }, mix(...look.shrubs[kind], 0.2 + r() * 0.15));
    for (let k = 0; k < HEDGE_LEAVES; k++) {
      const up = 0.95 - 0.8 * (k / HEDGE_LEAVES), a = k * 2.4 + r(), out = Math.sqrt(1 - up * up) * wide * 0.95;
      batch.add(LEAF, {
        at: [x + Math.cos(a) * out, up * tall * 0.97, z + Math.sin(a) * out], size: 0.3 + r() * 0.12, turn: [Math.acos(up) + 0.7 + r() * 0.5, Math.PI / 2 - a, 0],
      }, mix(...look.shrubs[kind], Math.min(1, 0.25 + up * 0.35 + r() * 0.4)));
    }
  }
}

/** Branches that reach out from the top of the trunk, each with a few twigs. */
function branches(batch: Batch, x: number, z: number, size: number, r: () => number): void {
  const limb = (at: readonly [number, number, number], long: number, thick: number, lean: number, yaw: number): [number, number, number] => {
    batch.add(STEM, { at: [...at], size: [thick, long, thick], turn: [lean, yaw, 0] }, BARK, 0.85 + r() * 0.3);
    return [at[0] + Math.sin(lean) * Math.sin(yaw) * long, at[1] + Math.cos(lean) * long, at[2] + Math.sin(lean) * Math.cos(yaw) * long];
  };
  for (let i = 0; i < 9; i++) {
    const yaw = i * 2.4 + r() * 0.5, lean = 0.2 + (i / 9) * 0.8, from = size * (0.42 - (i / 9) * 0.1);
    const end = limb([x, from, z], size * (0.34 + r() * 0.1), size * 0.018, lean, yaw);
    for (let k = 0; k < 4; k++) limb(end, size * (0.14 + r() * 0.1), size * 0.009, lean * (0.3 + r() * 1.1), yaw + (r() - 0.5) * 2.4);
  }
}

function tree(batch: Batch, { at: [x, z], size, kind, fruit }: Tree, r: () => number, look: SeasonLook): void {
  shade(batch, x + 0.3, z, size * 1.05, size * 0.9);
  batch.add(STEM, { at: [x, 0, z], size: [size * 0.04, size * 0.45, size * 0.04] }, BARK);
  // All winter long, shrubs have the same colours: those of twigs.
  if (look.shrubs === WINTER_LOOK.shrubs) { branches(batch, x, z, size, r); return; }
  const leaves = (): Range => {
    const chance = r();
    if (fruit && look.blossom && chance < 0.55) return BLOSSOM;
    return fruit && look.berries && chance < 0.08 ? APPLE : look.shrubs[kind];
  };
  for (let i = 0; i < 6; i++) {
    const top = i === 5, a = (i / 5) * Math.PI * 2 + r() * 0.6, out = top ? 0 : size * 0.2;
    leafyLump(batch, {
      x: x + Math.cos(a) * out, y: size * (top ? 0.76 : 0.52 + r() * 0.08), z: z + Math.sin(a) * out, s: size * (top ? 0.24 : 0.2 + r() * 0.03), leaf: size * 0.65,
    }, leaves, r);
  }
}

/** The long side with the eaves looks along `turn`: 0 is to the front. `wide` is measured along the ridge. */
interface House { at: readonly [number, number]; wide: number; deep: number; turn: number; walls: Rgb; roof: Rgb }
export const HOUSES: readonly House[] = [
  { at: [3.4, -6.6], wide: 5.2, deep: 3.4, turn: 0.12, walls: PLASTER, roof: ROOF },
  { at: [27.8, -6.8], wide: 5, deep: 3.4, turn: -0.1, walls: [226, 222, 212], roof: [112, 104, 104] },
  { at: [37.4, -7.4], wide: 4.6, deep: 3.4, turn: Math.PI / 2, walls: [212, 186, 150], roof: [148, 78, 58] },
];
const WALLS = 1.5;
const RISE = 1.35;
const DOOR: Rgb = [92, 74, 58];
/** Its own material, so that the windows can be lit at night. It faces forwards. */
const PANE: Shape = { geometry: new PlaneGeometry(1, 1), material: new MeshLambertMaterial() };

function house(batch: Batch, { at: [x, z], wide, deep, turn, walls, roof }: House, r: () => number): void {
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
  /** From the house's own directions: `u` along the ridge, `v` towards its front. */
  const at = (u: number, h: number, v: number): [number, number, number] => [x + u * cos + v * sin, h, z - u * sin + v * cos];
  const [w, d] = Math.abs(cos) > 0.7 ? [wide, deep] : [deep, wide];
  shade(batch, x + 0.3, z + 0.2, w * 1.6, d * 1.7);
  batch.add(BOX, { at: at(0, WALLS / 2, 0), size: [wide, WALLS, deep], turn: [0, turn, 0] }, walls);
  batch.add(BOX, { at: at(0, 0.12, 0), size: [wide + 0.06, 0.24, deep + 0.06], turn: [0, turn, 0] }, PLINTH);
  batch.add(GABLE, { at: at(0, WALLS, 0), size: [deep, RISE, wide], turn: [0, turn + Math.PI / 2, 0] }, walls);
  // Strips from the ridge down to the eaves, a little beyond the walls.
  const slope = Math.atan2(RISE, deep / 2), long = Math.hypot(RISE, deep / 2) + 0.3, rows = 7;
  for (const side of [-1, 1]) for (let i = 0; i < rows; i++) {
    const down = ((i + 0.5) / rows) * long;
    batch.add(BOX, {
      at: at(0, WALLS + RISE + 0.05 - Math.sin(slope) * down, side * Math.cos(slope) * down), size: [wide + 0.5, 0.07, (long / rows) * 1.08], turn: [side * slope, turn, 0],
    }, roof, 0.86 + r() * 0.24);
  }
  batch.add(BOX, { at: at(wide * 0.28, WALLS + RISE, -deep * 0.12), size: [0.42, 0.9, 0.42], turn: [0, turn, 0] }, [150, 96, 76]);
  /** On the wall that looks along `to`, `u` to the side of its middle. */
  const window = (to: number, u: number, h: number, high = 0.6): void => {
    const quarter = to % 2 === 1, away = (quarter ? wide : deep) / 2, a = (to * Math.PI) / 2;
    const place = (out: number, aside = 0): [number, number, number] => at((u + aside) * Math.cos(a) + (away + out) * Math.sin(a), h, (away + out) * Math.cos(a) - (u + aside) * Math.sin(a));
    batch.add(BOX, { at: place(0), size: [0.72, high + 0.12, 0.05], turn: [0, turn + a, 0] }, FRAME);
    for (const side of [-1, 1]) batch.add(PANE, { at: place(0.035, side * 0.155), size: [0.27, high, 1], turn: [0, turn + a, 0] }, GLASS);
  };
  for (const u of [-0.34, 0.06, 0.34]) window(0, u * wide, 0.88);
  for (const to of [1, 3]) { window(to, -0.75, 0.88); window(to, 0.75, 0.88); window(to, 0, WALLS + 0.45, 0.45); }
  batch.add(BOX, { at: at(-0.14 * wide, 0.62, deep / 2), size: [0.6, 1.1, 0.08], turn: [0, turn, 0] }, DOOR);
}

/** The models of the surroundings. They depend only on the look. */
export function buildVillage(look: SeasonLook): Group {
  const batch = new Batch();
  fields(batch, look);
  track(batch);
  wildGrass(batch, look);
  HEDGES.forEach((h, i) => hedge(batch, h, rng(0.11 + i * 0.07), look));
  TREES.forEach((t, i) => tree(batch, t, rng(0.13 + i * 0.07), look));
  HOUSES.forEach((h, i) => house(batch, h, rng(0.17 + i * 0.07)));
  const group = batch.build();
  // Shadows are half of the work of a frame, and most of the village lies outside the light that casts them.
  for (const mesh of group.children) mesh.castShadow = false;
  return group;
}

export const disposeVillage = disposeBatch;
