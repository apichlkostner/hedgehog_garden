// The ground: the lawn with openings for the pits, the ponds, and how deep it goes down where a hedgehog can fall in.
import {
  BufferGeometry,
  CircleGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  type Material,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
} from 'three';
import { BALL, DISC, type Point, RAYS, TUFT, WET_STONE, WOOD_CHIP, ice } from './shapes';
import { H, PELLET_REACH, W, banks, findTiles, tileAt } from '../model/garden';
import { type Rgb, rng } from '../art/draw';
import { addClouds } from './clouds3d';
import type { Batch } from './batch';
import type { Garden } from '../model/types';
import type { SeasonLook } from '../art/season-art';
import { colour } from './batch';
import { spot } from './textures';

/** How far the water stays from a side with a bank, and the radius of its outer corners, in tiles. */
const BANK = 0.1;
const CORNER = 0.3;
export const WATER = -0.07;
const BED = -0.42;
/** Openings of the other pits within their tile: left, top, right and bottom. The pits themselves are in house3d.ts. */
export const WELL_OPENING = [2 / 24, 0, 22 / 24, 17 / 24] as const;
export const STAIRS_OPENING = [0, 0, 1, 19 / 24] as const;
export const WELL_DEPTH = 0.95;
export const STAIRS_DEPTH = 0.9;

/** The lawn ends under the fence, in the middle of the outermost tiles. */
export const RIM = 0.5;

/** How many tiles of stairs lie to the left of (x, y), and how many the flight has. */
export function flight(g: Garden, x: number, y: number): { before: number; tiles: number } {
  const isStairs = (tx: number): boolean => tileAt(g, tx, y)?.type === 'stairs';
  let first = x;
  let last = x;
  while (isStairs(first - 1)) first--;
  while (isStairs(last + 1)) last++;
  return { before: x - first, tiles: last - first + 1 };
}

/** How deep a hedgehog lies that has fallen in at this tile, in tiles. 0 where it can't. */
export function pitDepth(g: Garden, x: number, y: number): number {
  switch (tileAt(g, x, y)?.type) {
    case 'pond':
      return 0.24; // it swims: only its back shows
    case 'lightwell':
      return WELL_DEPTH;
    case 'stairs': {
      const { before, tiles } = flight(g, x, y);
      return STAIRS_DEPTH * (1 - (before + 0.5) / tiles); // they lead down to the left
    }
    default:
      return 0;
  }
}

/** Collects flat pieces and walls. */
class Surface {
  private points: number[] = [];
  private normals: number[] = [];

  triangle(normal: Point, ...points: Point[]): void {
    for (const p of points) {
      this.points.push(...p);
      this.normals.push(...normal);
    }
  }

  /** A piece of flat ground. */
  flat(x0: number, z0: number, x1: number, z1: number, h: number): void {
    this.triangle([0, 1, 0], [x0, h, z0], [x0, h, z1], [x1, h, z1], [x0, h, z0], [x1, h, z1], [x1, h, z0]);
  }

  /** With texture coordinates that span the whole garden. */
  build(): BufferGeometry {
    const geometry = new BufferGeometry();
    const uv: number[] = [];
    for (let i = 0; i < this.points.length; i += 3) uv.push(this.points[i] / W, 1 - this.points[i + 2] / H);
    geometry.setAttribute('position', new Float32BufferAttribute(this.points, 3));
    geometry.setAttribute('normal', new Float32BufferAttribute(this.normals, 3));
    geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2));
    return geometry;
  }
}

export type Line = [x0: number, z0: number, x1: number, z1: number];

/** The water's edge of all ponds. */
export const shoreOf = (g: Garden): Line[] =>
  findTiles(g, (t) => t.type === 'pond').flatMap(({ x, y }) => pondEdge(g, x, y, new Surface()));

/** The water's edge in a pond tile, in short pieces, and the lawn that reaches into the tile. */
function pondEdge(g: Garden, x: number, y: number, lawn: Surface): Line[] {
  const open = (dx: number, dy: number): boolean => tileAt(g, x + dx, y + dy)?.type !== 'pond';
  const lines: Line[] = [];
  const [l, r, t, b] = [open(-1, 0), open(1, 0), open(0, -1), open(0, 1)];
  const x0 = x + (l ? BANK : 0);
  const x1 = x + 1 - (r ? BANK : 0);
  const z0 = y + (t ? BANK : 0);
  const z1 = y + 1 - (b ? BANK : 0);
  if (l) lawn.flat(x, y, x0, y + 1, 0);
  if (r) lawn.flat(x1, y, x + 1, y + 1, 0);
  if (t) lawn.flat(x, y, x + 1, z0, 0);
  if (b) lawn.flat(x, z1, x + 1, y + 1, 0);
  const cut = (a: boolean, c: boolean): number => (a && c ? CORNER : 0);
  if (t) lines.push([x0 + cut(l, t), z0, x1 - cut(r, t), z0]);
  if (b) lines.push([x0 + cut(l, b), z1, x1 - cut(r, b), z1]);
  if (l) lines.push([x0, z0 + cut(l, t), x0, z1 - cut(l, b)]);
  if (r) lines.push([x1, z0 + cut(r, t), x1, z1 - cut(r, b)]);
  for (const [sx, sz, side, end] of [
    [-1, -1, l, t],
    [1, -1, r, t],
    [1, 1, r, b],
    [-1, 1, l, b],
  ] as const) {
    const cx = sx < 0 ? x0 : x1;
    const cz = sz < 0 ? z0 : z1;
    if (side && end) {
      // round, with lawn in the corner
      const at = (i: number): [number, number] => {
        const a = (i / 4) * (Math.PI / 2);
        return [cx - sx * CORNER * (1 - Math.cos(a)), cz - sz * CORNER * (1 - Math.sin(a))];
      };
      for (let i = 0; i < 4; i++) {
        const p = at(i);
        const q = at(i + 1);
        const points: Point[] = [
          [cx, 0, cz],
          [p[0], 0, p[1]],
          [q[0], 0, q[1]],
        ];
        lawn.triangle([0, 1, 0], ...(sx * sz < 0 ? [points[0], points[2], points[1]] : points));
        lines.push([...p, ...q]);
      }
    } else if (!side && !end && open(sx, sz)) {
      // the lawn's own corner reaches in
      lawn.flat(
        Math.min(cx, cx - sx * BANK),
        Math.min(cz, cz - sz * BANK),
        Math.max(cx, cx - sx * BANK),
        Math.max(cz, cz - sz * BANK),
        0,
      );
      lines.push(
        [cx - sx * BANK, cz, cx - sx * BANK, cz - sz * BANK],
        [cx, cz - sz * BANK, cx - sx * BANK, cz - sz * BANK],
      );
    }
  }
  return lines;
}

const bedMaterial = new MeshLambertMaterial({ color: colour([70, 84, 66]) });
const wallMaterial = new MeshLambertMaterial({ color: colour([92, 78, 54]), side: DoubleSide });
bedMaterial.onBeforeCompile = wallMaterial.onBeforeCompile = addClouds;
/** Pale, sickly ground around slug pellets. */
const poisonMaterial = new MeshBasicMaterial({ transparent: true, depthWrite: false, opacity: 0.7 });
const poisonShape = new CircleGeometry(PELLET_REACH + 0.5, 32).rotateX(-Math.PI / 2);

const STONES: Rgb[] = [
  [168, 154, 130],
  [150, 150, 142],
  [150, 150, 142],
];

/** Lawn, the ponds without their water (see water3d.ts) but with their ice, and poisoned ground. Its geometries are its own: see disposeGround(). */
export function buildGround(batch: Batch, g: Garden, look: SeasonLook, lawnMaterial: Material): Group {
  const lawn = new Surface();
  const frozen = new Surface();
  const bed = new Surface();
  const walls = new Surface();
  const around = (x: number, y: number, [l, t, r, b]: readonly [number, number, number, number]): void => {
    lawn.flat(x, y, x + l, y + 1, 0);
    lawn.flat(x + r, y, x + 1, y + 1, 0);
    lawn.flat(x + l, y, x + r, y + t, 0);
    lawn.flat(x + l, y + b, x + r, y + 1, 0);
  };
  for (const { x, y, tile: t } of findTiles(g, () => true)) {
    if (t.type === 'lightwell') around(x, y, WELL_OPENING);
    else if (t.type === 'stairs') around(x, y, STAIRS_OPENING);
    else if (t.type !== 'pond')
      lawn.flat(Math.max(x, RIM), Math.max(y, RIM), Math.min(x + 1, W - RIM), Math.min(y + 1, H - RIM), 0);
    else {
      if (look.ice) frozen.flat(x, y, x + 1, y + 1, WATER + 0.03);
      bed.flat(x, y, x + 1, y + 1, BED);
      const lines = pondEdge(g, x, y, lawn);
      for (const [x0, z0, x1, z1] of lines) {
        const n: Point = [z1 - z0 ? 1 : 0, 0.4, x1 - x0 ? 1 : 0];
        walls.triangle(n, [x0, 0, z0], [x1, 0, z1], [x1, BED, z1], [x0, 0, z0], [x1, BED, z1], [x0, BED, z0]);
      }
      pondSide(batch, lines, rng((t.seed + 0.35) % 1), look);
      waterPlants(batch, x, y, rng((t.seed + 0.45) % 1), look);
      if (t.fixed) ramp(batch, g, x, y);
    }
  }

  ice.color.copy(colour([206, 226, 236]));
  const group = new Group();
  for (const [surface, material] of [
    [lawn, lawnMaterial],
    [bed, bedMaterial],
    [walls, wallMaterial],
    [frozen, ice],
  ] as const) {
    const mesh = new Mesh(surface.build(), material);
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  if (look.white <= 0.5)
    for (const { x, y } of findTiles(g, (t) => t.type === 'pellets')) {
      poisonMaterial.map ??= spot([
        [0, 'rgba(206,190,140,0.75)'],
        [0.55, 'rgba(204,192,138,0.5)'],
        [1, 'rgba(204,192,138,0)'],
      ]);
      const mesh = new Mesh(poisonShape, poisonMaterial);
      mesh.position.set(x + 0.5, 0.006, y + 0.5);
      mesh.userData.shared = true;
      group.add(mesh);
    }
  return group;
}

/** By night, the pale ground must not shine: it isn't lit. */
export function dimPoison(light: number): void {
  poisonMaterial.color.setScalar(light);
}

export function disposeGround(group: Group): void {
  for (const mesh of group.children) if (mesh instanceof Mesh && !mesh.userData.shared) mesh.geometry.dispose();
}

/** Stones along the water, and grass between them. */
function pondSide(batch: Batch, lines: Line[], r: () => number, look: SeasonLook): void {
  for (const [x0, z0, x1, z1] of lines) {
    const long = Math.hypot(x1 - x0, z1 - z0);
    const n = Math.max(1, Math.round(long / 0.2));
    const turn = -Math.atan2(z1 - z0, x1 - x0);
    for (let i = 0; i < n; i++) {
      const f = (i + 0.5) / n;
      const at: Point = [x0 + (x1 - x0) * f + (r() - 0.5) * 0.03, 0, z0 + (z1 - z0) * f + (r() - 0.5) * 0.03];
      batch.add(
        WET_STONE,
        {
          at,
          size: [0.105 + r() * 0.035, 0.05 + r() * 0.035, 0.075 + r() * 0.02],
          turn: [0, turn + (r() - 0.5) * 0.5, 0],
        },
        STONES[Math.floor(r() * 3)],
        0.85 + r() * 0.25,
      );
      if (r() < 0.16) {
        for (let k = 0; k < 4; k++)
          batch.add(
            TUFT,
            {
              at: [at[0] + (r() - 0.5) * 0.1, 0, at[2] + (r() - 0.5) * 0.1],
              size: [0.4, 0.22 + r() * 0.16, 0.4],
              turn: [0, r() * 3, 0],
            },
            look.reeds,
            0.8 + r() * 0.4,
          );
      }
    }
  }
}

function waterPlants(batch: Batch, x: number, y: number, r: () => number, look: SeasonLook): void {
  if (!look.lilyPads || r() >= 0.45) return;
  const cx = x + 0.4 + r() * 0.2;
  const cz = y + 0.4 + r() * 0.2;
  const n = 1 + Math.floor(r() * 3);
  for (let i = 0; i < n; i++) {
    const size = 0.13 - i * 0.02;
    batch.add(
      DISC,
      { at: [cx + [0, 0.19, -0.1][i], WATER + 0.008 + i * 0.002, cz + [0, 0.07, 0.17][i]], size: [size, 1, size] },
      [100, 150, 76],
      0.9 + r() * 0.2,
    );
  }
  if (!look.waterLilies || r() >= 0.6) return;
  batch.add(RAYS, { at: [cx, WATER + 0.025, cz], size: [0.12, 0.3, 0.12] }, [240, 206, 220]);
  batch.add(RAYS, { at: [cx, WATER + 0.035, cz], size: [0.085, 0.5, 0.085], turn: [0, 0.35, 0] }, [250, 224, 234]);
  batch.add(BALL, { at: [cx, WATER + 0.05, cz], size: 0.025 }, [236, 192, 76]);
}

/** A board with cross-slats from the bank into the water. Without a bank it just floats there. */
function ramp(batch: Batch, g: Garden, x: number, y: number): void {
  const [bank] = banks(g, x, y);
  const [dx, dz] = bank ? [x - bank.x, y - bank.y] : [1, 0];
  const turn = -Math.atan2(dz, dx);
  const from = bank ? -0.6 : -0.35;
  const long = 0.78;
  const slope = bank ? 0.36 : 0;
  const place = (along: number, lift: number): Point => {
    const u = from + along * Math.cos(slope);
    return [x + 0.5 + dx * u, (bank ? 0.09 : WATER + 0.02) - along * Math.sin(slope) + lift, y + 0.5 + dz * u];
  };
  batch.add(WOOD_CHIP, { at: place(long / 2, 0), size: [long, 0.035, 0.34], turn: [0, turn, -slope] }, [176, 134, 86]);
  for (let s = 0.08; s < long; s += 0.125)
    batch.add(WOOD_CHIP, { at: place(s, 0.025), size: [0.045, 0.03, 0.32], turn: [0, turn, -slope] }, [122, 84, 48]);
}
