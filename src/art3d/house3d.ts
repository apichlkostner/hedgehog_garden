// Models of what people have built: fence and holes, hedgehog houses, bowls, the house with light well and stairs, the mower's station.
import {
  ARCH,
  BALL,
  BOX,
  CHIP,
  CLAY_BOX,
  CONCRETE_BOX,
  CONCRETE_CHIP,
  CONCRETE_PIT,
  DISH,
  EARTH_DISC,
  ICE_DISC,
  LUMP,
  PANE,
  PIT_BOX,
  PLASTER_BOX,
  PLASTER_GABLE,
  type Point,
  ROOF_BOX,
  SHINGLE_BOX,
  STEEL_BOX,
  STONE_BOX,
  WOOD_BOX,
  WOOD_GABLE,
  type Window,
  shade,
} from './shapes';
import { FEEDER_ROOF, FEEDER_WOOD, GRAINS } from '../art/birdfeeder-art';
import { CONCRETE, PLASTER, PLINTH, ROOF, drawPlaque } from '../art/house-art';
import { Mesh, MeshStandardMaterial, PlaneGeometry } from 'three';
import { type Rgb, mix } from '../art/draw';
import { STAIRS_DEPTH, STAIRS_OPENING, WELL_DEPTH, flight } from './ground3d';
import { isCorner, isHedgehogFriendly, isSafe, plaquePlace, tileAt } from '../model/garden';
import { DISH_WATER } from './water3d';
import type { Builder } from './plants3d';
import type { Garden } from '../model/types';
import { ROOF_ROW } from './relief';
import { paintTexture } from './textures';

/** How high the fence is. Any higher, and the one in front would hide hedgehogs that walk along it. */
export const FENCE_HEIGHT = 0.7;

export const FENCE_WOOD: [Rgb, Rgb] = [
  [120, 86, 57],
  [142, 104, 70],
];
const PLANED: Rgb = [204, 164, 112];

/** Four boards per tile and a rail behind them. Around a hole the boards end above the passage. */
export const fence: Builder = (batch, g, x, y, r) => {
  const cx = x + 0.5;
  const cz = y + 0.5;
  const corner = isCorner(x, y);
  const hole = tileAt(g, x, y)!.type === 'hole';
  if (corner) {
    batch.add(WOOD_BOX, { at: [cx, 0.41, cz], size: [0.24, 0.82, 0.24] }, FENCE_WOOD[0]);
    batch.add(WOOD_BOX, { at: [cx, 0.84, cz], size: [0.32, 0.06, 0.32] }, FENCE_WOOD[1]);
  }
  // The directions in which the fence goes on: from a corner two halves.
  const runs: [number, number][] = corner
    ? [
        [x === 0 ? 1 : -1, 0],
        [0, y === 0 ? 1 : -1],
      ]
    : [x === 0 || x === g.w - 1 ? [0, 1] : [1, 0]];
  for (const [dx, dz] of runs) {
    const angle = dx ? 0 : Math.PI / 2;
    const at = (u: number, h: number, out = 0): Point => [
      cx + u * dx + out * Math.abs(dz),
      h,
      cz + u * dz + out * Math.abs(dx),
    ];
    for (let i = corner ? 2 : 0; i < 4; i++) {
      const top = FENCE_HEIGHT - 0.05 + r() * 0.05;
      const foot = hole ? 0.5 : 0;
      batch.add(
        WOOD_BOX,
        {
          at: at((i + 0.5) / 4 - 0.5, (top + foot) / 2),
          size: [0.235, top - foot, 0.05],
          turn: [0, angle, (r() - 0.5) * 0.02],
        },
        mix(...FENCE_WOOD, r()),
        0.9 + r() * 0.25,
      );
    }
    // The rail is on the outside of the garden.
    const outside = (dx ? y === 0 : x === 0) ? -0.05 : 0.05;
    batch.add(
      WOOD_BOX,
      { at: at(corner ? 0.25 : 0, 0.58, outside), size: [corner ? 0.5 : 1, 0.07, 0.05], turn: [0, angle, 0] },
      FENCE_WOOD[0],
      0.85,
    );
    if (!hole) continue;
    for (const side of [-1, 1]) {
      batch.add(WOOD_BOX, { at: at(side * 0.41, 0.3), size: [0.18, 0.6, 0.05], turn: [0, angle, 0] }, FENCE_WOOD[1]);
      batch.add(WOOD_BOX, { at: at(side * 0.3, 0.26), size: [0.09, 0.52, 0.13], turn: [0, angle, 0] }, PLANED);
    }
    batch.add(WOOD_BOX, { at: at(0, 0.53), size: [0.78, 0.1, 0.13], turn: [0, angle, 0] }, PLANED);
    batch.add(EARTH_DISC, { at: [cx, 0.012, cz], size: dx ? [0.27, 1, 0.62] : [0.62, 1, 0.27] }, [112, 92, 58]);
  }
};

const HOUSE_WOOD: Rgb = [168, 126, 84];
const SHINGLE: Rgb = [122, 84, 58];

/** A small wooden house. Its gable with the entrance looks to the front, as in the 2D drawing. */
export const house: Builder = (batch, _g, x, y, r) => {
  const cx = x + 0.5;
  const cz = y + 0.55;
  const wide = 0.76;
  const deep = 0.72;
  const wall = 0.42;
  const roof = 0.36;
  shade(batch, cx, cz, 1.45, 1.4);
  for (let i = 0; i < 4; i++) {
    batch.add(
      WOOD_BOX,
      {
        at: [cx, (i + 0.5) * (wall / 4), cz],
        size: [wide - (i % 2) * 0.012, wall / 4 - 0.006, deep - (i % 2) * 0.012],
      },
      HOUSE_WOOD,
      0.88 + r() * 0.2,
    );
  }
  batch.add(WOOD_GABLE, { at: [cx, wall, cz], size: [wide, roof, deep - 0.02] }, HOUSE_WOOD, 0.95);
  const front = cz + deep / 2;
  for (const [size, rgb, out] of [
    [0.215, [122, 84, 52], 0.004],
    [0.175, [27, 17, 10], 0.008],
  ] as [number, Rgb, number][]) {
    batch.add(ARCH, { at: [cx, 0.17, front + out], size }, rgb);
    batch.add(BOX, { at: [cx, 0.085, front + out - 0.005], size: [size * 2, 0.17, 0.01] }, rgb);
  }
  const slope = Math.atan2(roof, wide / 2);
  const length = Math.hypot(roof, wide / 2) + 0.1;
  const rows = 5;
  for (const side of [-1, 1])
    for (let row = 0; row < rows; row++)
      for (let i = 0; i < 6; i++) {
        const down = ((row + 0.5) / rows) * length;
        const at: Point = [
          cx + side * Math.cos(slope) * down,
          wall + roof + 0.035 - Math.sin(slope) * down,
          cz + ((i + 0.5) / 6 - 0.5) * (deep + 0.14),
        ];
        const moss = row > 2 && r() < 0.25;
        batch.add(
          SHINGLE_BOX,
          { at, size: [length / rows + 0.03, 0.03, 0.137], turn: [0, 0, -side * (slope - 0.12)] },
          moss ? [112, 128, 66] : SHINGLE,
          0.85 + r() * 0.35,
        );
      }
  batch.add(SHINGLE_BOX, { at: [cx, wall + roof + 0.045, cz], size: [0.09, 0.04, deep + 0.15] }, SHINGLE, 0.75);
};

/** A shallow glazed dish. Its water is in water3d.ts, and only its ice is here. */
export const water: Builder = (batch, _g, x, y, _r, look) => {
  batch.add(DISH, { at: [x + 0.5, 0, y + 0.5], size: [0.31, 0.11, 0.31] }, [196, 188, 172]);
  if (look.ice)
    batch.add(ICE_DISC, { at: [x + 0.5, DISH_WATER.height, y + 0.5], size: DISH_WATER.radius }, [196, 218, 230]);
  shade(batch, x + 0.5, y + 0.5, 0.95, 0.95);
};

/** How high the board of a bird feeder is. Its guests stand on it: `feeds.up` in guest.ts says the same in the units of Guest.up. */
export const FEEDER_BOARD = 0.515;

/** A board with grains on a post, open on all sides, below a gable roof. The gable looks to the front, as in the 2D drawing. */
export const birdfeeder: Builder = (batch, _g, x, y, r) => {
  const cx = x + 0.5;
  const cz = y + 0.55;
  const wide = 0.84;
  const deep = 0.56;
  const eaves = FEEDER_BOARD + 0.46; // a squirrel fits below
  shade(batch, cx, cz, 0.95, 0.85);
  batch.add(WOOD_BOX, { at: [cx, FEEDER_BOARD / 2, cz], size: [0.09, FEEDER_BOARD, 0.09] }, FEEDER_WOOD, 0.75);
  batch.add(WOOD_BOX, { at: [cx, FEEDER_BOARD - 0.02, cz], size: [wide, 0.04, deep] }, FEEDER_WOOD);
  for (const side of [-1, 1]) {
    const edge = cx + side * (wide / 2 - 0.02);
    batch.add(WOOD_BOX, { at: [edge, FEEDER_BOARD + 0.02, cz], size: [0.03, 0.05, deep] }, FEEDER_WOOD, 0.9);
    for (const end of [-1, 1]) {
      const at: Point = [edge, (FEEDER_BOARD + eaves) / 2, cz + end * (deep / 2 - 0.03)];
      batch.add(WOOD_BOX, { at, size: [0.04, eaves - FEEDER_BOARD, 0.04] }, FEEDER_WOOD, 0.85);
    }
  }
  for (let i = 0; i < 45; i++) {
    const at: Point = [cx + (r() - 0.5) * 0.72, FEEDER_BOARD + 0.006, cz + (r() - 0.5) * 0.48];
    const grain = GRAINS[Math.floor(r() * GRAINS.length)];
    batch.add(BALL, { at, size: [0.018, 0.012, 0.013], turn: [0, r() * 3, 0] }, grain);
  }
  const rise = 0.3;
  const slope = Math.atan2(rise, wide / 2);
  const length = Math.hypot(rise, wide / 2) + 0.08;
  for (const side of [-1, 1]) {
    const at: Point = [
      cx + (side * Math.cos(slope) * length) / 2,
      eaves + rise - (Math.sin(slope) * length) / 2 + 0.015,
      cz,
    ];
    batch.add(SHINGLE_BOX, { at, size: [length, 0.03, deep + 0.1], turn: [0, 0, -side * slope] }, FEEDER_ROOF);
  }
};

/** A bowl on a stone slab. The food in it changes at night: see updateFood() in life3d.ts. */
export const food: Builder = (batch, _g, x, y, r) => {
  batch.add(STONE_BOX, { at: [x + 0.5, 0.025, y + 0.5], size: [0.82, 0.05, 0.82] }, [163, 156, 140], 0.95 + r() * 0.1);
  shade(batch, x + 0.5, y + 0.5, 0.75, 0.75, 0.056);
  batch.add(DISH, { at: [x + 0.5, 0.05, y + 0.5], size: [0.29, 0.13, 0.29] }, [196, 112, 74]);
};

/** Blue grains strewn over the grass, and the packet they came from. */
export const pellets: Builder = (batch, _g, x, y, r) => {
  for (let i = 0; i < 40; i++) {
    const a = r() * Math.PI * 2;
    const d = Math.sqrt(r()) * 0.47;
    batch.add(
      BALL,
      {
        at: [x + 0.5 + Math.cos(a) * d, 0.03, y + 0.5 + Math.sin(a) * d],
        size: [0.035, 0.025, 0.028],
        turn: [0, r() * 3, 0],
      },
      [70, 136, 206],
      0.85 + r() * 0.4,
    );
  }
  const turn = 0.5 - r() * 0.3;
  const at = (h: number): Point => [x + 0.38, h, y + 0.38];
  batch.add(BOX, { at: at(0.17), size: [0.3, 0.34, 0.14], turn: [0, turn, 0] }, [233, 198, 63]);
  batch.add(BOX, { at: at(0.36), size: [0.305, 0.09, 0.145], turn: [0, turn, 0] }, [63, 125, 60]);
  batch.add(
    LUMP,
    {
      at: [x + 0.38 + Math.sin(turn) * 0.07, 0.16, y + 0.38 + Math.cos(turn) * 0.07],
      size: [0.07, 0.065, 0.015],
      turn: [0, turn, 0],
    },
    [138, 79, 44],
  );
};

/** The houses of the village are built to the same measure: how high their walls are, and how far they reach back. */
export const WALL_HEIGHT = 1.45;
export const HOUSE_DEPTH = 5;
export const GLASS: Rgb = [110, 146, 162];
export const FRAME: Rgb = [244, 239, 226];
/** Which light a window has. `where` is any number that differs between windows. */
export const windowOf = (where: number): Window =>
  (['late', 'early', 'dark', 'early', 'dark'] as const)[Math.floor(Math.abs(where) * 7.3) % 5];

/**
 * One tile's width of the player's house. Only its front stands in the garden; behind the fence it goes on to its back, with the ridge of
 * the roof in the middle and a gable at each end.
 */
export const wall: Builder = (batch, g, x, y, r) => {
  const cx = x + 0.5;
  const front = y + 1;
  const back = front - HOUSE_DEPTH;
  const middle = front - HOUSE_DEPTH / 2;
  batch.add(
    PLASTER_BOX,
    { at: [cx, WALL_HEIGHT / 2, middle], size: [1, WALL_HEIGHT, HOUSE_DEPTH] },
    PLASTER,
    0.99 + r() * 0.02,
  );
  batch.add(CONCRETE_BOX, { at: [cx, 0.14, middle + 0.01], size: [1, 0.28, HOUSE_DEPTH + 0.02] }, PLINTH);
  const pane = (at: Point, w: number, h: number): void => {
    batch.add(CHIP, { at, size: [w + 0.1, h + 0.1, 0.03] }, FRAME);
    for (const side of [-1, 1])
      batch.add(
        PANE[windowOf(at[0])],
        { at: [at[0] + side * (w / 4 + 0.01), at[1], at[2] + 0.012], size: [w / 2 - 0.03, h, 0.03] },
        GLASS,
      );
  };
  // The path from the back door to the street, half on this tile and half on the one before. Old gardens have no house and so no path.
  if (x === 15 || x === 16)
    batch.add(
      CONCRETE_CHIP,
      { at: [x === 15 ? 15.75 : 16.25, 0.015, back - 2.3], size: [0.5, 0.03, 4.6] },
      [176, 172, 162],
    );
  if (tileAt(g, x, y + 1)?.type === 'lightwell') pane([cx, 0.14, front + 0.03], 0.55, 0.14);
  else if (x % 3 === 0) {
    pane([cx, 0.82, front], 0.52, 0.5);
    batch.add(BOX, { at: [cx, 0.52, front + 0.04], size: [0.7, 0.04, 0.12] }, FRAME, 0.92);
  }
  // Rows of tiles, from the eaves up to the ridge, in front and at the back.
  const slope = 0.62;
  const rows = Math.ceil((HOUSE_DEPTH / 2 + 0.14) / Math.cos(slope) / 0.22);
  for (let row = 0; row < rows; row++)
    for (let i = 0; i < 4; i++) {
      const up = row * 0.22;
      batch.add(
        CLAY_BOX,
        {
          at: [x + (i + 0.5) / 4, WALL_HEIGHT - 0.02 + Math.sin(slope) * up, front + 0.14 - Math.cos(slope) * up],
          size: [0.242, 0.045, 0.27],
          turn: [slope - 0.1, 0, 0],
        },
        ROOF,
        0.82 + r() * 0.35,
      );
    }
  // The back is hardly seen, so it consists of a few strips. The relief shows four rows of tiles on each, and an even number of them is
  // whole: see `roof` in relief.ts.
  const wide = 4 * ROOF_ROW;
  const strips = Math.ceil((rows * 0.22) / wide);
  for (let row = 0; row < strips; row++) {
    const up = (row + 0.5) * wide - 0.11;
    batch.add(
      ROOF_BOX,
      {
        at: [cx, WALL_HEIGHT - 0.02 + Math.sin(slope) * up, back - 0.14 + Math.cos(slope) * up],
        size: [1, 0.045, wide * 1.05],
        turn: [slope, Math.PI, 0],
      },
      ROOF,
      0.82 + r() * 0.35,
    );
  }
  for (const side of [-1, 1]) {
    if (tileAt(g, x + side, y)?.type === 'wall') continue;
    const out = cx + side * 0.5;
    batch.add(
      PLASTER_GABLE,
      {
        at: [cx, WALL_HEIGHT, middle],
        size: [HOUSE_DEPTH, (HOUSE_DEPTH / 2) * Math.tan(slope), 1],
        turn: [0, Math.PI / 2, 0],
      },
      PLASTER,
    );
    for (const [v, h] of [
      [-1.2, 0.82],
      [1.2, 0.82],
      [0, WALL_HEIGHT + 0.55],
    ]) {
      batch.add(CHIP, { at: [out, h, middle + v], size: [0.05, 0.6, 0.62] }, FRAME);
      batch.add(PANE[windowOf(v + side)], { at: [out + side * 0.012, h, middle + v], size: [0.05, 0.5, 0.52] }, GLASS);
    }
    if (side > 0)
      batch.add(CLAY_BOX, { at: [cx - 2, WALL_HEIGHT + 1.75, middle - 0.4], size: [0.6, 1, 0.6] }, [150, 96, 76]);
  }
};

const STEEL: Rgb = [170, 180, 184];

export const lightwell: Builder = (batch, g, x, y) => {
  const cx = x + 0.5;
  const d = WELL_DEPTH;
  const deep = 17 / 24;
  const thick = 0.09;
  const wide = 20 / 24;
  batch.add(PIT_BOX, { at: [cx, -d - 0.02, y + deep / 2], size: [wide, 0.04, deep] }, [58, 58, 54]);
  for (const side of [-1, 1])
    batch.add(
      CONCRETE_PIT,
      { at: [cx + side * (wide / 2 - thick / 2), -d / 2 + 0.012, y + deep / 2], size: [thick, d + 0.02, deep] },
      CONCRETE,
      0.9,
    );
  batch.add(CONCRETE_PIT, { at: [cx, -d / 2 + 0.012, y + deep - thick / 2], size: [wide, d + 0.02, thick] }, CONCRETE);
  batch.add(CONCRETE_PIT, { at: [cx, -d / 2, y - 0.01], size: [wide, d, 0.04] }, PLINTH, 0.7);
  const inner = wide - 2 * thick;
  const safe = isSafe(g, x, y);
  // An ordinary grating leaves a gap at the wall. The cover of a safe one has none, and goes on up the wall over the window.
  const gap = safe ? 0.02 : 0.23;
  const bars = safe ? 10 : 7;
  const long = deep - 0.04 - gap;
  for (let i = 0; i <= bars; i++) {
    const bx = cx + (i / bars - 0.5) * inner;
    batch.add(STEEL_BOX, { at: [bx, 0.035, y + gap + long / 2], size: [0.022, 0.025, long] }, STEEL);
    if (safe) batch.add(STEEL_BOX, { at: [bx, 0.17, y + 0.075], size: [0.018, 0.3, 0.018] }, STEEL);
  }
  for (const z of [gap, gap + long])
    batch.add(STEEL_BOX, { at: [cx, 0.04, y + z], size: [inner + 0.06, 0.035, 0.04] }, STEEL, 1.1);
  if (safe) {
    for (let i = 1; i < 6; i++)
      batch.add(STEEL_BOX, { at: [cx, 0.037, y + gap + (i / 6) * long], size: [inner, 0.02, 0.016] }, STEEL);
    batch.add(STEEL_BOX, { at: [cx, 0.32, y + 0.075], size: [inner + 0.06, 0.035, 0.04] }, STEEL, 1.1);
  }
};

/** Steps that lead down from right to left. Safe ones have a brick on each, as a way out. */
export const stairs: Builder = (batch, g, x, y, r) => {
  const { before, tiles } = flight(g, x, y);
  const steps = tiles * 4;
  const deep = STAIRS_OPENING[3];
  const safe = isSafe(g, x, y);
  for (let i = 0; i < 4; i++) {
    const n = before * 4 + i;
    const top = -STAIRS_DEPTH * (1 - n / steps);
    const foot = -STAIRS_DEPTH - 0.1;
    const cx = x + (i + 0.5) / 4;
    batch.add(
      CONCRETE_PIT,
      { at: [cx, (top + foot) / 2, y + deep / 2], size: [0.25, top - foot, deep] },
      CONCRETE,
      0.88 + (n % 2) * 0.07,
    );
    if (safe && n)
      batch.add(
        PIT_BOX,
        { at: [cx - 0.02, top + 0.028, y + deep - 0.26], size: [0.17, 0.056, 0.24] },
        [196, 98, 66],
        0.9 + r() * 0.2,
      );
  }
  batch.add(
    CONCRETE_PIT,
    { at: [x + 0.5, -STAIRS_DEPTH / 2, y + deep + 0.02], size: [1, STAIRS_DEPTH + 0.06, 0.08] },
    CONCRETE,
  );
  batch.add(CONCRETE_PIT, { at: [x + 0.5, -STAIRS_DEPTH / 2, y - 0.01], size: [1, STAIRS_DEPTH, 0.04] }, PLINTH, 0.75);
  if (!before)
    batch.add(
      CONCRETE_PIT,
      { at: [x + 0.02, -STAIRS_DEPTH / 2, y + deep / 2], size: [0.08, STAIRS_DEPTH + 0.06, deep] },
      CONCRETE,
    );
};

/** The mower's station: a plate and a post. With a timer, a small clock stands beside it. */
export const station: Builder = (batch, g, x, y) => {
  shade(batch, x + 0.5, y + 0.5, 1.2, 1.3);
  batch.add(BOX, { at: [x + 0.5, 0.025, y + 0.52], size: [0.76, 0.05, 0.88] }, [74, 80, 84]);
  batch.add(BOX, { at: [x + 0.5, 0.2, y + 0.12], size: [0.56, 0.4, 0.16] }, [43, 47, 50]);
  if (!isSafe(g, x, y)) return;
  const at = (h: number, out: number): Point => [x + 0.94, h, y + 0.2 + out];
  batch.add(BOX, { at: at(0.2, 0), size: [0.05, 0.4, 0.05] }, [58, 63, 66]);
  batch.add(LUMP, { at: at(0.48, 0), size: [0.19, 0.19, 0.05] }, [58, 63, 66]);
  batch.add(LUMP, { at: at(0.48, 0.025), size: [0.155, 0.155, 0.04] }, [246, 242, 228]);
  batch.add(CHIP, { at: at(0.53, 0.07), size: [0.022, 0.11, 0.01] }, [35, 40, 44]);
  batch.add(CHIP, { at: at(0.475, 0.07), size: [0.08, 0.022, 0.01], turn: [0, 0, -0.3] }, [200, 69, 47]);
};

let plaqueMesh: Mesh | null = null;

/** The plaque of a hedgehog-friendly garden on the house wall, or null if there is none. Always the same one. */
export function plaque(g: Garden): Mesh | null {
  const place = isHedgehogFriendly(g) && plaquePlace(g);
  if (!place) return null;
  plaqueMesh ??= new Mesh(
    new PlaneGeometry(1, 0.7),
    new MeshStandardMaterial({
      transparent: true,
      roughness: 0.4,
      map: paintTexture(400, 280, (ctx) => {
        ctx.scale(20, 20);
        drawPlaque(ctx, 10, 7, 1);
      }),
    }),
  );
  plaqueMesh.position.set(place.x + 0.5, 0.85, place.y + 1.03);
  return plaqueMesh;
}
