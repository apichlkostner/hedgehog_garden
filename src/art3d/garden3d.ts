// Everything in the garden that stands still, as models: fence, holes, shrubs, hedgehog houses and tufts of grass. All other tiles
// are plain blocks for now, so that one can build with everything.
import {
  BoxGeometry, BufferGeometry, CircleGeometry, CylinderGeometry, DoubleSide, Float32BufferAttribute, type Group, IcosahedronGeometry, MeshLambertMaterial,
} from 'three';
import type { Garden, TileType } from '../model/types';
import { type Rgb, mix, rng } from '../art/draw';
import { Batch, type Shape } from './batch';
import { findTiles, isCorner, isSafe } from '../model/garden';
import type { SeasonLook } from '../art/season-art';

/** How high the fence is. Any higher, and the one in front would hide hedgehogs that walk along it. */
export const FENCE_HEIGHT = 0.7;

const plain = new MeshLambertMaterial();
const leafy = new MeshLambertMaterial({ side: DoubleSide });

function triangles(...points: [number, number, number][]): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(points.flat(), 3));
  geometry.computeVertexNormals();
  return geometry;
}

const BOX: Shape = { geometry: new BoxGeometry(1, 1, 1), material: plain };
const LUMP: Shape = { geometry: new IcosahedronGeometry(1, 2), material: plain };
/** Under the leaves of a shrub, so it can be coarse: a full garden has hundreds. */
const CORE: Shape = { geometry: new IcosahedronGeometry(1, 1), material: plain };
const BALL: Shape = { geometry: new IcosahedronGeometry(1, 1), material: plain, castShadow: false };
const DRUM: Shape = { geometry: new CylinderGeometry(1, 1, 1, 20), material: plain };
/** Lies on the ground. */
const DISC: Shape = { geometry: new CircleGeometry(1, 28).rotateX(-Math.PI / 2), material: plain, castShadow: false };
/** A leaf with its stem end at the origin and a fold along the middle, pointing up. */
const LEAF: Shape = {
  geometry: triangles([0, 0, 0], [0.32, 0.5, 0.12], [0, 1, 0], [0, 0, 0], [0, 1, 0], [-0.32, 0.5, 0.12]), material: leafy, castShadow: false,
};
/** Three blades. Their normals point up, so that a tuft is as bright as the lawn around it. */
const TUFT: Shape = {
  geometry: triangles(
    [-0.05, 0, 0], [0.05, 0, 0], [0.04, 1, 0.1], [-0.12, 0, 0.05], [-0.03, 0, 0.05], [-0.25, 0.75, 0.1], [0.03, 0, 0.05], [0.12, 0, 0.05], [0.3, 0.8, 0],
  ), material: leafy, castShadow: false,
};
TUFT.geometry.setAttribute('normal', new Float32BufferAttribute(Array.from({ length: 9 }, () => [0, 1, 0]).flat(), 3));
/** The wall under a gable, with its foot at the origin: 1 wide, 1 high and 1 deep. */
const GABLE: Shape = {
  geometry: triangles([-0.5, 0, 0.5], [0.5, 0, 0.5], [0, 1, 0.5], [0.5, 0, -0.5], [-0.5, 0, -0.5], [0, 1, -0.5]), material: plain,
};
/** The upright half disc of a doorway, facing forwards. */
const ARCH: Shape = { geometry: new CircleGeometry(1, 16, 0, Math.PI), material: plain, castShadow: false };

type Builder = (batch: Batch, g: Garden, x: number, y: number, r: () => number, look: SeasonLook) => void;

const FENCE_WOOD: [Rgb, Rgb] = [[120, 86, 57], [142, 104, 70]];
const PLANED: Rgb = [204, 164, 112];

/** Four boards per tile and a rail behind them. Around a hole the boards end above the passage. */
const fence: Builder = (batch, g, x, y, r) => {
  const cx = x + 0.5, cz = y + 0.5;
  if (isCorner(x, y)) {
    batch.add(BOX, { at: [cx, 0.41, cz], size: [0.24, 0.82, 0.24] }, FENCE_WOOD[0]);
    batch.add(BOX, { at: [cx, 0.84, cz], size: [0.32, 0.06, 0.32] }, FENCE_WOOD[1]);
  }
  const hole = g.tiles[y * g.w + x].type === 'hole';
  // The directions in which the fence goes on: all four neighbours can only be fence, wall or lawn.
  const runs: [number, number][] = [];
  if (!isCorner(x, y)) runs.push(x === 0 || x === g.w - 1 ? [0, 1] : [1, 0]);
  else runs.push([x === 0 ? 1 : -1, 0], [0, y === 0 ? 1 : -1]);
  for (const [dx, dz] of runs) {
    const from = isCorner(x, y) ? 2 : 0, angle = dx ? 0 : Math.PI / 2, half = isCorner(x, y);
    const at = (u: number, h: number, out = 0): [number, number, number] => [cx + u * dx + out * Math.abs(dz), h, cz + u * dz + out * Math.abs(dx)];
    for (let i = from; i < 4; i++) {
      const top = FENCE_HEIGHT - 0.05 + r() * 0.05, u = (i + 0.5) / 4 - 0.5;
      const foot = hole ? 0.5 : 0;
      batch.add(BOX, { at: at(u, (top + foot) / 2), size: [0.235, top - foot, 0.05], turn: [0, angle, (r() - 0.5) * 0.02] }, mix(...FENCE_WOOD, r()), 0.9 + r() * 0.25);
    }
    // The rail is on the outside of the garden.
    const outside = x === 0 || y === 0 ? -0.05 : 0.05;
    batch.add(BOX, { at: at(half ? 0.25 : 0, 0.58, outside), size: [half ? 0.5 : 1, 0.07, 0.05], turn: [0, angle, 0] }, FENCE_WOOD[0], 0.85);
    if (!hole) continue;
    for (const side of [-1, 1]) {
      batch.add(BOX, { at: at(side * 0.41, 0.3), size: [0.18, 0.6, 0.05], turn: [0, angle, 0] }, FENCE_WOOD[1]);
      batch.add(BOX, { at: at(side * 0.3, 0.26), size: [0.09, 0.52, 0.13], turn: [0, angle, 0] }, PLANED);
    }
    batch.add(BOX, { at: at(0, 0.53), size: [0.78, 0.1, 0.13], turn: [0, angle, 0] }, PLANED);
    batch.add(DISC, { at: [cx, 0.012, cz], size: [dx ? 0.3 : 0.75, 1, dx ? 0.75 : 0.3] }, [98, 74, 48]);
  }
};

/** On each lump of a shrub. */
const LEAVES = 44;

/** Some lumps, covered with leaves that stand out in all directions. They reach a little beyond the tile, so a row becomes a hedge. */
const shrub: Builder = (batch, _g, x, y, r, look) => {
  const leaves = look.shrubs[Math.floor(r() * look.shrubs.length)];
  const lumps = Array.from({ length: 5 }, (_, i) => {
    const a = (i / 4) * Math.PI * 2 + r(), d = i === 4 ? 0 : 0.2 + r() * 0.06, s = i === 4 ? 0.36 : 0.26 + r() * 0.06;
    return { x: x + 0.5 + Math.cos(a) * d, y: i === 4 ? 0.42 : 0.24 + r() * 0.1, z: y + 0.5 + Math.sin(a) * d, s };
  });
  for (const l of lumps) batch.add(CORE, { at: [l.x, l.y, l.z], size: l.s * 0.92 }, mix(...leaves, 0.12));
  const bears = r() < 0.5;
  for (const l of lumps) {
    for (let i = 0; i < LEAVES; i++) {
      // Evenly over the upper part of the lump.
      const up = 1 - ((i + 0.5) / LEAVES) * 1.35, a = i * 2.4 + r() * 0.6, out = Math.sqrt(1 - up * up);
      const [nx, nz] = [Math.cos(a) * out, Math.sin(a) * out];
      const at: [number, number, number] = [l.x + nx * l.s * 0.88, Math.max(0.03, l.y + up * l.s * 0.88), l.z + nz * l.s * 0.88];
      // Like shingles: along the lump and downwards, with the tip a little off it.
      const lean = Math.acos(up) + 0.85 + r() * 0.45;
      batch.add(LEAF, { at, size: 0.17 + r() * 0.07, turn: [lean, Math.PI / 2 - a, 0] }, mix(...leaves, Math.min(1, 0.25 + up * 0.35 + r() * 0.45)));
      if (bears && i < 12 && r() < 0.35 && (look.blossom || look.berries)) {
        const berry: [number, number, number] = [l.x + nx * l.s * 1.12, l.y + up * l.s * 1.12, l.z + nz * l.s * 1.12];
        batch.add(BALL, { at: berry, size: 0.035 }, look.blossom ? [248, 238, 240] : [184, 48, 58]);
      }
    }
  }
};

const HOUSE_WOOD: Rgb = [168, 126, 84];
const SHINGLE: Rgb = [122, 84, 58];

/** A small wooden house. Its gable with the entrance looks to the front, as in the 2D drawing. */
const house: Builder = (batch, _g, x, y, r) => {
  const cx = x + 0.5, cz = y + 0.55, wide = 0.76, deep = 0.72, wall = 0.42, roof = 0.36;
  for (let i = 0; i < 4; i++) {
    batch.add(BOX, { at: [cx, (i + 0.5) * (wall / 4), cz], size: [wide - (i % 2) * 0.012, wall / 4 - 0.006, deep - (i % 2) * 0.012] }, HOUSE_WOOD, 0.88 + r() * 0.2);
  }
  batch.add(GABLE, { at: [cx, wall, cz], size: [wide, roof, deep - 0.02] }, HOUSE_WOOD, 0.95);
  const front = cz + deep / 2;
  for (const [size, rgb, out] of [[0.215, [122, 84, 52], 0.004], [0.175, [27, 17, 10], 0.008]] as [number, Rgb, number][]) {
    batch.add(ARCH, { at: [cx, 0.17, front + out], size }, rgb);
    batch.add(BOX, { at: [cx, 0.085, front + out - 0.005], size: [size * 2, 0.17, 0.01] }, rgb);
  }
  const slope = Math.atan2(roof, wide / 2), length = Math.hypot(roof, wide / 2) + 0.1, rows = 5;
  for (const side of [-1, 1]) {
    for (let row = 0; row < rows; row++) for (let i = 0; i < 6; i++) {
      const down = ((row + 0.5) / rows) * length;
      const at: [number, number, number] = [
        cx + side * Math.cos(slope) * down, wall + roof + 0.035 - Math.sin(slope) * down, cz + ((i + 0.5) / 6 - 0.5) * (deep + 0.14),
      ];
      const moss = row > 2 && r() < 0.25;
      batch.add(BOX, { at, size: [length / rows + 0.03, 0.03, 0.137], turn: [0, 0, -side * (slope - 0.12)] }, moss ? [112, 128, 66] : SHINGLE, 0.85 + r() * 0.35);
    }
  }
  batch.add(BOX, { at: [cx, wall + roof + 0.045, cz], size: [0.09, 0.04, deep + 0.15] }, SHINGLE, 0.75);
};

/** The tiles without a model yet. */
interface Block { shape: Shape; size: [number, number, number]; rgb: Rgb }
const BLOCKS: Partial<Record<TileType, Block>> = {
  flowers: { shape: LUMP, size: [0.46, 0.16, 0.46], rgb: [116, 160, 78] },
  logs: { shape: BOX, size: [0.85, 0.32, 0.7], rgb: [116, 84, 58] },
  leaves: { shape: LUMP, size: [0.47, 0.24, 0.42], rgb: [156, 100, 50] },
  compost: { shape: BOX, size: [0.84, 0.36, 0.84], rgb: [96, 72, 48] },
  water: { shape: DRUM, size: [0.3, 0.1, 0.3], rgb: [120, 160, 180] },
  food: { shape: DRUM, size: [0.3, 0.1, 0.3], rgb: [176, 104, 70] },
  wall: { shape: BOX, size: [1, 1.7, 0.98], rgb: [226, 210, 178] },
  mower: { shape: BOX, size: [0.6, 0.2, 0.7], rgb: [90, 96, 100] },
};
/** The same for those in the ground. */
const PATCHES: Partial<Record<TileType, { shape: Shape; size: number; rgb: Rgb; fixed?: Rgb }>> = {
  pond: { shape: DISC, size: 0.56, rgb: [64, 116, 140] },
  lightwell: { shape: BOX, size: 0.8, rgb: [34, 32, 30], fixed: [130, 132, 134] },
  stairs: { shape: BOX, size: 0.92, rgb: [44, 42, 40], fixed: [150, 134, 108] },
  pellets: { shape: DISC, size: 0.32, rgb: [60, 110, 190] },
};

const block: Builder = (batch, g, x, y, r) => {
  const { type } = g.tiles[y * g.w + x], b = BLOCKS[type], p = PATCHES[type];
  if (b) {
    const foot = b.shape === LUMP ? 0 : b.size[1] / 2;
    batch.add(b.shape, { at: [x + 0.5, foot, y + 0.5], size: b.size }, b.rgb, 0.95 + r() * 0.1);
  } else if (p) {
    const rgb = p.fixed && isSafe(g, x, y) ? p.fixed : p.rgb;
    batch.add(p.shape, { at: [x + 0.5, 0.015, y + 0.5], size: [p.size, p.shape === BOX ? 0.02 : 1, p.size] }, rgb);
    if (type === 'pond' && isSafe(g, x, y)) batch.add(BOX, { at: [x + 0.5, 0.05, y + 0.8], size: [0.2, 0.04, 0.5], turn: [0.12, 0, 0] }, PLANED);
  }
};

const BUILDERS: Partial<Record<TileType, Builder>> = { fence, hole: fence, shrub, house };

/** The models of the whole garden. Like the drawings, they depend only on the look and on the tiles with their seeds. */
export function buildGarden(g: Garden, look: SeasonLook): Group {
  const batch = new Batch();
  const blade: Rgb = mix(...look.lawn, 0.75);
  for (const { x, y, t } of findTiles(g, () => true)) {
    const r = rng(t.seed);
    if (t.type !== 'grass') { (BUILDERS[t.type] ?? block)(batch, g, x, y, r, look); continue; }
    for (let i = 0; i < 7; i++) {
      batch.add(TUFT, { at: [x + r(), 0, y + r()], size: [0.3, 0.07 + r() * 0.07, 0.3], turn: [0, (r() - 0.5) * 1.6, 0] }, blade, 0.82 + r() * 0.36);
    }
  }
  return batch.build();
}
