// What lies around the garden: a village. Our garden is one of several that lie side by side, each with its house at the same street. Only
// scenery: it is the same for every garden, nothing in it can be clicked, and the simulation knows nothing about it. Our own house is a
// part of the garden: see `wall` in house3d.ts. What lies beside the garden and in front of it stays low, because the view turns, and it
// would hide the hedgehogs.
import {
  BOX,
  CLAY_BOX,
  CONCRETE_BOX,
  CONCRETE_FLAT,
  DRY_LEAF,
  EARTH_DISC,
  EARTH_FLAT,
  FAR_BUNCH,
  FLAT,
  FLAT_PANE,
  GRAVEL_DISC,
  GRAVEL_FLAT,
  LEAF,
  LEAFY_CORE,
  NO_MIRROR_LAYER,
  PLASTER_BOX,
  PLASTER_GABLE,
  ROOF_FLAT,
  TRUNK,
  TUFT,
  WOOD_BOX,
  shade as patch,
} from './shapes';
import { Batch, type Shape, disposeBatch } from './batch';
import { FENCE_HEIGHT, FENCE_WOOD, FRAME, GLASS, HOUSE_DEPTH, WALL_HEIGHT, windowOf } from './house3d';
import { BoxGeometry, type Group, SphereGeometry } from 'three';
import { H, W } from '../model/garden';
import { PLASTER, PLINTH, ROOF } from '../art/house-art';
import { type Range, type SeasonLook, WINTER_LOOK } from '../art/season-art';
import { type Rgb, mix, rng } from '../art/draw';
import { RIM } from './ground3d';
import { ROOF_ROW } from './relief';
import { leafyLump } from './plants3d';

type Area = readonly [x0: number, z0: number, x1: number, z1: number];
type Spot = readonly [x: number, z: number];

/** How far the fields reach. The haze hides their end. */
const FAR = 90;
/** The street runs from left to right behind our house, between the fences of the gardens on both sides. */
const STREET = { back: -12.6, front: -9.2 } as const;
const FENCES = { back: -13.6, front: -8.2 } as const;
/** How wide a garden beside ours is, and where the gardens on our side of the street end in front. */
const PLOT = 16;
const FRONT = H - RIM;
/** Where the village ends. */
const EDGE: Area = [RIM - 2 * PLOT, -30, W - RIM + 2 * PLOT, H + 12];
/** The farm track in front of the garden: its middle, and how far its ruts are from it. */
const TRACK = H + 1.8;
const RUT = 0.42;

const EARTH: Rgb = [128, 106, 76];
const GRAVEL: Rgb = [158, 146, 122];
const ASPHALT: Rgb = [122, 122, 124];
const PAVEMENT: Rgb = [176, 172, 162];

/** A piece of hedge: half a ball of radius 1 that stands on the ground. */
const MOUND: Shape = {
  geometry: new SphereGeometry(1, 8, 3, 0, Math.PI * 2, 0, Math.PI / 2),
  material: LEAFY_CORE.material,
};
/** A board of a fence: a box of which only front, back and top are drawn, for there are hundreds. */
const BOARD: Shape = { geometry: new BoxGeometry(1, 1, 1), material: BOX.material };
{
  const faces = [...BOARD.geometry.index!.array]; // six numbers for each side: right, left, top, bottom, front, back
  BOARD.geometry.setIndex([...faces.slice(12, 18), ...faces.slice(24)]);
}
const WOOD_BOARD: Shape = { ...BOARD, material: WOOD_BOX.material, simple: BOARD };
/** What grows on a field. Its colours follow the reeds, which turn from green to straw. The lawn's would not do: they become white at once. */
type Crop = 'corn' | 'grass' | 'ploughed';
const FIELDS: readonly { area: Area; crop: Crop }[] = [
  { area: [-FAR, -44, -4, EDGE[1]], crop: 'grass' },
  { area: [-4, -52, 34, EDGE[1]], crop: 'corn' },
  { area: [34, -46, W + FAR, EDGE[1]], crop: 'ploughed' },
  { area: [-FAR, EDGE[3], 10, H + 50], crop: 'corn' },
  { area: [10, EDGE[3], W + FAR, H + 50], crop: 'grass' },
];

function cropColour(crop: Crop, look: SeasonLook): Rgb {
  if (crop === 'ploughed') return mix(EARTH, look.reeds, 0.25);
  return crop === 'corn' ? mix(look.reeds, [206, 184, 104], 0.45) : mix(look.reeds, [150, 184, 92], 0.4);
}

/** A flat piece of ground. Its height `h` keeps pieces that lie on each other apart. */
function plot(batch: Batch, shape: Shape, [x0, z0, x1, z1]: Area, rgb: Rgb, h: number, light = 1): void {
  batch.add(shape, { at: [(x0 + x1) / 2, h, (z0 + z1) / 2], size: [x1 - x0, 1, z1 - z0] }, rgb, light);
}

function roads(batch: Batch): void {
  plot(batch, CONCRETE_FLAT, [-FAR, STREET.back - 0.6, W + FAR, STREET.front + 0.6], PAVEMENT, 0.02);
  plot(batch, CONCRETE_FLAT, [-FAR, STREET.back, W + FAR, STREET.front], ASPHALT, 0.04);
  for (const side of [-1, 1])
    plot(batch, GRAVEL_FLAT, [-FAR, TRACK + side * RUT - 0.24, W + FAR, TRACK + side * RUT + 0.24], GRAVEL, 0.03);
}

function tuft(batch: Batch, x: number, z: number, height: number, rgb: Rgb, r: () => number): void {
  batch.add(
    TUFT,
    { at: [x, 0, z], size: [0.4, height * (0.7 + r() * 0.6), 0.4], turn: [0, (r() - 0.5) * 1.6, 0] },
    rgb,
    0.82 + r() * 0.36,
  );
}

/** Longer grass where no mower goes: along the fence in front, between the ruts, and on the meadow behind the track. */
function wildGrass(batch: Batch, look: SeasonLook): void {
  const r = rng(0.37);
  const blade = mix(look.reeds, [150, 196, 84], 0.35); // see Crop
  for (let i = 0; i < 130; i++) tuft(batch, -PLOT + r() * (W + 2 * PLOT), H - 0.4 + r() * 0.9, 0.18, blade, r);
  for (let i = 0; i < 90; i++) tuft(batch, -8 + r() * (W + 16), TRACK + (r() - 0.5) * 0.3, 0.1, blade, r);
  for (let i = 0; i < 320; i++) {
    const x = -10 + r() * (W + 20);
    const z = TRACK + 1 + r() * 7;
    tuft(batch, x, z, 0.1 + 0.2 * look.growth, blade, r);
    if (r() < look.daisies * 2)
      batch.add(
        DRY_LEAF,
        { at: [x, 0.12 + 0.16 * look.growth, z], size: 0.16, turn: [1.3, r() * 6, 0] },
        r() < 0.5 ? [250, 250, 240] : [240, 208, 84],
      );
  }
}

/** From one end to the other. `gates`: where on a fence from left to right there is a gap for a path. `boards` per tile. */
interface Fence {
  from: Spot;
  to: Spot;
  gates?: readonly number[];
  boards: number;
}

/** Its ridge runs along the street. `at` is its middle. */
interface House {
  at: Spot;
  wide: number;
  walls: Rgb;
  roof: Rgb;
  floors: 1 | 2;
}
/** On our side of the street the houses stand in a line with ours, with their gardens in front of them, as we see it. */
const LINE = 1 - HOUSE_DEPTH / 2;
const ACROSS = -18.4;
const WHITE: Rgb = [228, 224, 214];
const OCHRE: Rgb = [218, 188, 140];
const SLATE: Rgb = [112, 106, 108];
const RUST: Rgb = [146, 78, 58];
const HOUSES: readonly House[] = [
  { at: [-7.2, LINE], wide: 8.6, walls: WHITE, roof: SLATE, floors: 1 },
  { at: [39.4, LINE], wide: 9, walls: OCHRE, roof: RUST, floors: 1 },
  { at: [-23, LINE], wide: 9, walls: PLASTER, roof: ROOF, floors: 1 },
  { at: [55.4, LINE], wide: 8.6, walls: WHITE, roof: ROOF, floors: 1 },
  { at: [-20, ACROSS], wide: 8.4, walls: OCHRE, roof: RUST, floors: 2 },
  { at: [-7, ACROSS - 0.6], wide: 8, walls: PLASTER, roof: ROOF, floors: 1 },
  { at: [5.6, ACROSS], wide: 8.6, walls: WHITE, roof: RUST, floors: 2 },
  { at: [30, ACROSS - 0.4], wide: 8.4, walls: PLASTER, roof: SLATE, floors: 1 },
  { at: [43, ACROSS], wide: 8.4, walls: [206, 200, 186], roof: ROOF, floors: 2 },
];
/** Where the path from our own house meets the street. The path belongs to the house: see `wall` in house3d.ts. */
const HOME = 16;
/** The round place in the middle of a small park between the houses, open to the street and to the fields. */
const PARK: Spot = [17.8, -19.6];
const PLACE = 2.7;
/** The lamps beside its path: the middle of their light. */
export const PARK_LAMPS: readonly [number, number, number][] = [-1, 1].map((side) => [
  PARK[0] + side,
  2.1,
  PARK[1] + 4.2,
]);

const gatesOf = (row: number): number[] => HOUSES.filter(({ at }) => Math.abs(at[1] - row) < 1).map(({ at }) => at[0]);
const [LEFT, RIGHT] = [RIM - PLOT, W - RIM + PLOT];
/** Fences of the same wood and height as ours, which the neighbours share with us. */
const WOOD: readonly Fence[] = [
  { from: [LEFT - PLOT, FENCES.front], to: [RIGHT + PLOT, FENCES.front], gates: [...gatesOf(LINE), HOME], boards: 1.5 },
  ...[RIM, W - RIM].map((x): Fence => ({ from: [x, FENCES.front], to: [x, RIM], boards: 4 })),
  ...[LEFT, RIGHT].map((x): Fence => ({ from: [x, FENCES.front], to: [x, FRONT], boards: 2 })),
  { from: [LEFT, FRONT], to: [RIM, FRONT], boards: 4 },
  { from: [W - RIM, FRONT], to: [RIGHT, FRONT], boards: 4 },
  { from: [LEFT - PLOT, FRONT], to: [LEFT, FRONT], boards: 1 },
  { from: [RIGHT, FRONT], to: [RIGHT + PLOT, FRONT], boards: 1 },
  { from: [-26, FENCES.back], to: [12.2, FENCES.back], gates: gatesOf(ACROSS).filter((x) => x < PARK[0]), boards: 1 },
  { from: [23.4, FENCES.back], to: [49, FENCES.back], gates: gatesOf(ACROSS).filter((x) => x > PARK[0]), boards: 1 },
  ...[-13.4, -0.4, 35.8].map((x): Fence => ({ from: [x, -28], to: [x, FENCES.back], boards: 1 })),
];

function fence(batch: Batch, { from, to, gates = [], boards }: Fence, r: () => number): void {
  const along = to[0] !== from[0];
  const long = along ? to[0] - from[0] : to[1] - from[1];
  const angle = along ? 0 : Math.PI / 2;
  const at = (u: number, h: number): [number, number, number] =>
    along ? [from[0] + u, h, from[1]] : [from[0], h, from[1] + u];
  const open = (u: number): boolean => gates.some((x) => Math.abs(from[0] + u - x) < 0.8);
  const n = Math.round(long * boards);
  const step = long / n;
  for (let i = 0; i < n; i++) {
    const u = (i + 0.5) * step;
    const top = FENCE_HEIGHT - 0.05 + r() * 0.05;
    if (open(u)) continue;
    batch.add(
      WOOD_BOARD,
      { at: at(u, top / 2), size: [step * 0.94, top, 0.05], turn: [0, angle, 0] },
      mix(...FENCE_WOOD, r()),
      0.9 + r() * 0.25,
    );
  }
  for (const u of [0, long, ...gates.flatMap((x) => [x - from[0] - 0.85, x - from[0] + 0.85])]) {
    batch.add(WOOD_BOX, { at: at(u, 0.41), size: [0.2, 0.82, 0.2] }, FENCE_WOOD[0]);
  }
}

/** From one end to the other, how high, and which of the three colours of shrubs it has. A short one is a shrub. */
interface Hedge {
  from: Spot;
  to: Spot;
  height: number;
  kind: 0 | 1 | 2;
}
const HEDGES: readonly Hedge[] = [
  { from: [-26, -28], to: [12, -28], height: 1.2, kind: 0 },
  { from: [23.6, -28], to: [49, -28], height: 1.2, kind: 1 },
  { from: [12.2, -27.4], to: [12.2, -14.4], height: 0.9, kind: 1 },
  { from: [23.4, -27.4], to: [23.4, -14.4], height: 0.9, kind: 0 },
  // Shrubs in the gardens beside ours.
  { from: [-14.2, 8.4], to: [-14, 11.4], height: 0.8, kind: 2 },
  { from: [-3.6, 17.8], to: [-1.2, 18.2], height: 0.8, kind: 0 },
  { from: [-1.2, 5], to: [-1, 6.6], height: 0.7, kind: 1 },
  { from: [33.4, 3], to: [33.6, 5], height: 0.8, kind: 2 },
  { from: [44.8, 17.8], to: [46, 17.6], height: 0.8, kind: 0 },
  { from: [34, 17.6], to: [36.4, 18], height: 0.7, kind: 1 },
];

/** `size` is about its height in tiles. */
interface Tree {
  at: Spot;
  size: number;
  kind: 0 | 1 | 2;
  fruit?: boolean;
}
const TREES: readonly Tree[] = [
  { at: [4.6, -4.6], size: 3, kind: 0, fruit: true },
  { at: [27, -4.4], size: 3.2, kind: 2, fruit: true },
  { at: [-13, -5.4], size: 3.2, kind: 1 },
  { at: [33.4, -5.6], size: 2.8, kind: 1, fruit: true },
  { at: [13.8, -23.6], size: 3.8, kind: 1 },
  { at: [22, -16.2], size: 3.4, kind: 2 },
  { at: [21.6, -24.4], size: 3.8, kind: 0 },
  { at: [36.8, -24.4], size: 3.8, kind: 0 },
];

/** Beds for vegetables, and patios of stone, in the gardens beside ours. */
const BEDS: readonly Area[] = [
  [-12.6, 13, -8.6, 14.4],
  [-12.6, 15.4, -8.6, 16.8],
  [38, 10.4, 42.4, 11.8],
  [38, 12.8, 42.4, 14.2],
  [38, 15.2, 42.4, 16.6],
];
const PATIOS: readonly Area[] = [
  [-9.4, 1, -5, 3.4],
  [37, 1, 42, 3.2],
];
/** Garden paths that lead from the patios to the beds. */
const PATHS: readonly Area[] = [
  [-7.6, 3.4, -6.8, 17],
  [36.4, 3.2, 37.2, 17],
];

function beds(batch: Batch, look: SeasonLook): void {
  const r = rng(0.53);
  for (const area of PATIOS) plot(batch, CONCRETE_FLAT, area, PAVEMENT, 0.02);
  for (const area of PATHS) plot(batch, GRAVEL_FLAT, area, GRAVEL, 0.02);
  for (const [x0, z0, x1, z1] of BEDS) {
    plot(batch, EARTH_FLAT, [x0, z0, x1, z1], EARTH, 0.03, 0.85);
    for (let x = x0 + 0.35; x < x1; x += 0.5)
      for (const z of [z0 + 0.4, z1 - 0.4])
        for (let k = 0; k < 5; k++) {
          batch.add(
            LEAF,
            {
              at: [x, 0.03, z],
              size: (0.3 + r() * 0.12) * look.growth,
              turn: [0.75 + r() * 0.3, k * 1.26 + r() * 0.4, 0],
            },
            mix(...look.foliage, 0.3 + r() * 0.7),
          );
        }
  }
}

const BARK: Rgb = [98, 78, 60];
const BLOSSOM: Range = [
  [206, 160, 176],
  [255, 246, 248],
];
const APPLE: Range = [
  [150, 40, 34],
  [214, 74, 52],
];

/** In place of a real shadow. Higher than the street and the paths. */
const shade = (batch: Batch, x: number, z: number, width: number, depth: number): void =>
  patch(batch, x, z, width, depth, 0.06);

/** On each piece of a hedge. */
const HEDGE_LEAVES = 10;

function hedge(batch: Batch, { from, to, height, kind }: Hedge, r: () => number, look: SeasonLook): void {
  const long = Math.hypot(to[0] - from[0], to[1] - from[1]);
  const n = Math.round(long / 0.9);
  shade(
    batch,
    (from[0] + to[0]) / 2 + 0.2,
    (from[1] + to[1]) / 2 + 0.1,
    Math.abs(to[0] - from[0]) + 1.8,
    Math.abs(to[1] - from[1]) + 1.8,
  );
  for (let i = 0; i <= n; i++) {
    const f = i / n;
    const tall = height * (0.85 + r() * 0.25);
    const wide = 0.6 + r() * 0.12;
    const x = from[0] + (to[0] - from[0]) * f + (r() - 0.5) * 0.2;
    const z = from[1] + (to[1] - from[1]) * f + (r() - 0.5) * 0.2;
    batch.add(
      MOUND,
      { at: [x, 0, z], size: [wide, tall, wide], turn: [0, r() * 3, 0] },
      mix(...look.shrubs[kind], 0.2 + r() * 0.15),
    );
    for (let k = 0; k < HEDGE_LEAVES; k++) {
      const up = 0.95 - 0.8 * (k / HEDGE_LEAVES);
      const a = k * 2.4 + r();
      const out = Math.sqrt(1 - up * up) * wide * 0.95;
      batch.add(
        FAR_BUNCH,
        {
          at: [x + Math.cos(a) * out * 0.94, up * tall * 0.92, z + Math.sin(a) * out * 0.94],
          size: 0.28 + r() * 0.08,
          turn: [Math.acos(up) + (r() - 0.5) * 0.5, Math.PI / 2 - a, 0],
        },
        mix(...look.shrubs[kind], 0.2 + up * 0.3 + r() * 0.3),
      );
    }
  }
}

/** Branches that reach out from the top of the trunk, each with a few twigs. */
function branches(batch: Batch, x: number, z: number, size: number, r: () => number): void {
  const limb = (
    at: readonly [number, number, number],
    long: number,
    thick: number,
    lean: number,
    yaw: number,
  ): [number, number, number] => {
    batch.add(TRUNK, { at: [...at], size: [thick, long, thick], turn: [lean, yaw, 0] }, BARK, 0.85 + r() * 0.3);
    return [
      at[0] + Math.sin(lean) * Math.sin(yaw) * long,
      at[1] + Math.cos(lean) * long,
      at[2] + Math.sin(lean) * Math.cos(yaw) * long,
    ];
  };
  for (let i = 0; i < 9; i++) {
    const yaw = i * 2.4 + r() * 0.5;
    const lean = 0.2 + (i / 9) * 0.8;
    const from = size * (0.42 - (i / 9) * 0.1);
    const end = limb([x, from, z], size * (0.34 + r() * 0.1), size * 0.018, lean, yaw);
    for (let k = 0; k < 4; k++)
      limb(end, size * (0.14 + r() * 0.1), size * 0.009, lean * (0.3 + r() * 1.1), yaw + (r() - 0.5) * 2.4);
  }
}

function tree(batch: Batch, { at: [x, z], size, kind, fruit }: Tree, r: () => number, look: SeasonLook): void {
  shade(batch, x + 0.3, z, size * 1.05, size * 0.9);
  batch.add(TRUNK, { at: [x, 0, z], size: [size * 0.04, size * 0.45, size * 0.04] }, BARK);
  // All winter long, shrubs have the same colours: those of twigs.
  if (look.shrubs === WINTER_LOOK.shrubs) {
    branches(batch, x, z, size, r);
    return;
  }
  const leaves = (): Range => {
    const chance = r();
    if (fruit && look.blossom && chance < 0.55) return BLOSSOM;
    return fruit && look.berries && chance < 0.08 ? APPLE : look.shrubs[kind];
  };
  const around = z < STREET.back ? 3 : 5; // far away, less is enough
  for (let i = 0; i <= around; i++) {
    const top = i === around;
    const a = (i / around) * Math.PI * 2 + r() * 0.6;
    const out = top ? 0 : size * 0.2;
    leafyLump(
      batch,
      {
        x: x + Math.cos(a) * out,
        y: size * (top ? 0.76 : 0.52 + r() * 0.08),
        z: z + Math.sin(a) * out,
        s: size * (top ? 0.24 : 0.2 + r() * 0.03),
        far: true,
      },
      leaves,
      r,
    );
  }
}

const DOOR: Rgb = [92, 74, 58];
const FLOOR = 1.15;

function house(batch: Batch, { at: [x, z], wide, walls, roof, floors }: House, r: () => number): void {
  const deep = HOUSE_DEPTH;
  const high = WALL_HEIGHT + (floors - 1) * FLOOR;
  const across = z < STREET.back;
  shade(batch, x + 0.4, z - 0.2, wide * 1.35, deep * 1.6);
  batch.add(PLASTER_BOX, { at: [x, high / 2, z], size: [wide, high, deep] }, walls);
  batch.add(CONCRETE_BOX, { at: [x, 0.14, z], size: [wide + 0.06, 0.28, deep + 0.06] }, PLINTH);
  roofed(batch, x, z, wide, deep, high, walls, roof, r);
  batch.add(CLAY_BOX, { at: [x + wide * 0.26, high + deep * 0.36, z - 0.4], size: [0.6, 1, 0.6] }, [150, 96, 76]);
  const window = (u: number, h: number): void => {
    const glass = FLAT_PANE[windowOf(x + u * 3.7 + h)];
    batch.add(BOX, { at: [x + u, h, z + deep / 2], size: [0.86, 0.74, 0.06] }, FRAME);
    for (const s of [-1, 1])
      batch.add(glass, { at: [x + u + s * 0.19, h, z + deep / 2 + 0.04], size: [0.33, 0.6, 1] }, GLASS);
  };
  for (let floor = 0; floor < floors; floor++)
    for (const u of [-0.36, -0.14, 0.14, 0.36]) window(u * wide, 0.86 + floor * FLOOR);
  for (const side of [-1, 1])
    for (const v of [-1.2, 1.2]) {
      batch.add(BOX, { at: [x + (side * wide) / 2, 0.86, z + v], size: [0.06, 0.74, 0.86] }, FRAME);
      batch.add(
        FLAT_PANE[windowOf(x + side + v)],
        { at: [x + side * (wide / 2 + 0.04), 0.86, z + v], size: [0.7, 0.6, 1], turn: [0, (side * Math.PI) / 2, 0] },
        GLASS,
      );
    }
  // A door on the side that we see. The path to the street begins there, or at the back.
  batch.add(WOOD_BOX, { at: [x, 0.62, z + deep / 2], size: [0.7, 1.2, 0.08] }, DOOR);
  plot(
    batch,
    CONCRETE_FLAT,
    across ? [x - 0.5, z + deep / 2, x + 0.5, STREET.back - 0.6] : [x - 0.5, STREET.front + 0.6, x + 0.5, z - deep / 2],
    PAVEMENT,
    0.03,
  );
}

/** Gables on the left and right, and tiles in strips from the ridge down to the eaves, a little beyond the walls. Each strip has two rows of tiles. */
function roofed(
  batch: Batch,
  x: number,
  z: number,
  wide: number,
  deep: number,
  high: number,
  walls: Rgb,
  roof: Rgb,
  r: () => number,
): void {
  const rise = deep * 0.357;
  const slope = Math.atan2(rise, deep / 2);
  const long = Math.hypot(rise, deep / 2) + 0.3;
  const strip = 2 * ROOF_ROW;
  const rows = Math.ceil(long / strip);
  const columns = 3;
  batch.add(PLASTER_GABLE, { at: [x, high, z], size: [deep, rise, wide], turn: [0, Math.PI / 2, 0] }, walls);
  for (const side of [-1, 1])
    for (let i = 0; i < rows; i++)
      for (let k = 0; k < columns; k++) {
        const down = (i + 0.5) * strip;
        const w = (wide + 0.4) / columns;
        batch.add(
          ROOF_FLAT,
          {
            at: [
              x + (k - (columns - 1) / 2) * w,
              high + rise + 0.05 - Math.sin(slope) * down,
              z + side * Math.cos(slope) * down,
            ],
            size: [w, 1, strip * 1.03],
            turn: [slope, side < 0 ? Math.PI : 0, 0],
          },
          roof,
          0.86 + r() * 0.24,
        );
      }
}

const BENCH: Rgb = [150, 104, 62];
const IRON: Rgb = [62, 66, 68];

/** A round place with a flower bed, benches that look at it, and two lamps beside the path from the street to the fields. */
function park(batch: Batch, look: SeasonLook, r: () => number): void {
  const [x, z] = PARK;
  plot(batch, GRAVEL_FLAT, [x - 0.6, z, x + 0.6, STREET.back - 0.6], GRAVEL, 0.02);
  plot(batch, GRAVEL_FLAT, [x - 0.4, EDGE[1], x + 0.4, z], GRAVEL, 0.02);
  batch.add(GRAVEL_DISC, { at: [x, 0.04, z], size: PLACE }, GRAVEL);
  batch.add(EARTH_DISC, { at: [x, 0.06, z], size: 1.05 }, EARTH, 0.85);
  for (let i = 0; i < 60; i++) {
    const a = i * 2.4;
    const out = Math.sqrt(i / 60);
    const flower = i % 3 === 0 && look.daisies > 0.01;
    const rgb: Rgb = flower ? PETALS[i % PETALS.length] : mix(...look.foliage, 0.3 + r() * 0.7);
    batch.add(
      flower ? DRY_LEAF : LEAF,
      {
        at: [x + Math.cos(a) * out, flower ? 0.34 : 0.06, z + Math.sin(a) * out],
        size: flower ? 0.24 : 0.42 * look.growth,
        turn: [flower ? 1.2 : 0.5 + r() * 0.4, r() * 6, 0],
      },
      rgb,
    );
  }
  for (const angle of [0.9, 2.24, 4.04, 5.38])
    bench(batch, x + Math.sin(angle) * (PLACE - 0.4), z + Math.cos(angle) * (PLACE - 0.4), angle + Math.PI);
  for (const [lx, h, lz] of PARK_LAMPS) {
    batch.add(BOX, { at: [lx, 1, lz], size: [0.08, 2, 0.08] }, IRON);
    batch.add(BOX, { at: [lx, h, lz], size: [0.26, 0.32, 0.26] }, [236, 226, 196]);
    batch.add(BOX, { at: [lx, h + 0.19, lz], size: [0.36, 0.06, 0.36] }, IRON);
  }
}
const PETALS: readonly Rgb[] = [
  [222, 92, 142],
  [250, 244, 232],
  [240, 190, 60],
  [160, 124, 218],
];

/** Whoever sits on it looks along `turn`: 0 is to the front. */
function bench(batch: Batch, x: number, z: number, turn: number): void {
  const part = (u: number, h: number, v: number, size: [number, number, number], rgb: Rgb, lean = 0): void =>
    batch.add(
      rgb === BENCH ? WOOD_BOX : BOX,
      {
        at: [x + u * Math.cos(turn) + v * Math.sin(turn), h, z - u * Math.sin(turn) + v * Math.cos(turn)],
        size,
        turn: [lean, turn, 0],
      },
      rgb,
    );
  for (const v of [-0.1, 0.12]) part(0, 0.4, v, [1.5, 0.06, 0.19], BENCH);
  for (const h of [0.56, 0.76]) part(0, h, -0.27 - (h - 0.56) * 0.25, [1.5, 0.15, 0.05], BENCH, -0.25);
  for (const u of [-0.6, 0.6]) part(u, 0.2, 0, [0.07, 0.4, 0.4], IRON);
}

/** The models of the surroundings. They depend only on the look. `fine`: see Batch.build(). */
export function buildVillage(look: SeasonLook, fine: boolean): Group {
  const batch = new Batch();
  for (const { area, crop } of FIELDS)
    plot(batch, crop === 'ploughed' ? EARTH_FLAT : FLAT, area, cropColour(crop, look), 0.02);
  roads(batch);
  wildGrass(batch, look);
  beds(batch, look);
  WOOD.forEach((f, i) => fence(batch, f, rng(0.19 + i * 0.05)));
  HEDGES.forEach((h, i) => hedge(batch, h, rng(0.11 + i * 0.07), look));
  TREES.forEach((t, i) => tree(batch, t, rng(0.13 + i * 0.07), look));
  HOUSES.forEach((h, i) => house(batch, h, rng(0.17 + i * 0.07)));
  park(batch, look, rng(0.71));
  const group = batch.build(fine);
  // Shadows are half of the work of a frame, and most of the village lies outside the light that casts them.
  for (const mesh of group.children) {
    mesh.castShadow = false;
    mesh.layers.set(NO_MIRROR_LAYER);
  }
  return group;
}

export const disposeVillage = disposeBatch;
