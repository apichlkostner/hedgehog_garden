// The models of the 3D view, as far as they can be checked without a picture.
import { InstancedMesh, Matrix4, type Mesh, MeshBasicMaterial, MeshStandardMaterial } from 'three';
import { MONTH_LOOKS, WINTER_LOOK } from '../src/art/season-art';
import {
  RIM,
  STAIRS_DEPTH,
  STAIRS_OPENING,
  WELL_DEPTH,
  WELL_OPENING,
  buildGround,
  pitDepth,
} from '../src/art3d/ground3d';
import { H, W, findTiles, tileAt } from '../src/model/garden';
import { describe, expect, it, vi } from 'vitest';
import { Batch } from '../src/art3d/batch';
import { GardenModel, TileModels } from '../src/art3d/garden3d';
import { demoGame } from '../src/dev/demo';

// Textures are painted on a canvas. Here nobody looks at them, so anything can be called on it.
const anything: unknown = new Proxy(() => {}, { get: () => anything, apply: () => anything, set: () => true });
vi.stubGlobal('document', { createElement: () => ({ getContext: () => anything }) });

const LAWN = new MeshBasicMaterial();
const garden = (options = {}) => demoGame({ seed: 1, steep: false, dangers: true, family: false, ...options }).garden;

/** The area of the flat ground, and whether all of it faces up. */
function measure(mesh: Mesh): { area: number; up: boolean } {
  const p = mesh.geometry.getAttribute('position');
  let area = 0;
  let up = true;
  for (let i = 0; i < p.count; i += 3) {
    const [ax, az, bx, bz, cx, cz] = [0, 1, 2].flatMap((k) => [p.getX(i + k), p.getZ(i + k)]);
    const twice = (bz - az) * (cx - ax) - (bx - ax) * (cz - az);
    if (twice < -1e-9) up = false;
    area += Math.abs(twice) / 2;
  }
  return { area, up };
}

describe('the ground of the 3D view', () => {
  it('covers the garden up to its fence, except for its pits, and faces up everywhere', () => {
    const g = garden();
    const lawn = buildGround(new Batch(), g, MONTH_LOOKS[2], LAWN).children[0] as Mesh;
    const { area, up } = measure(lawn);
    const opening = ([l, t, r, b]: readonly number[]): number => (r - l) * (b - t);
    const count = (type: string): number => findTiles(g, (t) => t.type === type).length;
    const pits = count('lightwell') * opening(WELL_OPENING) + count('stairs') * opening(STAIRS_OPENING);
    const inside = (W - 2 * RIM) * (H - 2 * RIM);
    expect(up).toBe(true);
    // The rest of the ponds' tiles is lawn at their banks, some of it twice in the corners.
    expect(area).toBeGreaterThan(inside - pits - count('pond'));
    expect(area).toBeLessThan(inside - pits - count('pond') * 0.5);
  });

  it('is deep only where a hedgehog can fall in, and the stairs lead down to the left', () => {
    const g = garden();
    expect(pitDepth(g, 13, 1)).toBe(WELL_DEPTH);
    expect(pitDepth(g, 17, 1)).toBeCloseTo(STAIRS_DEPTH * 0.75);
    expect(pitDepth(g, 18, 1)).toBeCloseTo(STAIRS_DEPTH * 0.25);
    expect(pitDepth(g, 5, 10)).toBe(0);
    expect(pitDepth(g, -1, -1)).toBe(0);
  });
});

describe('the models of the garden', () => {
  it('can be built for every tile in every month, with real places only', () => {
    const g = garden({ full: true });
    tileAt(g, 16, 10)!.dirt = 0.8;
    for (const look of [...MONTH_LOOKS, WINTER_LOOK]) {
      const model = new GardenModel(g, look, LAWN, true);
      let copies = 0;
      model.group.traverse((o) => {
        if (!(o instanceof InstancedMesh)) return;
        copies += o.count;
        const m = new Matrix4();
        for (let i = 0; i < o.count; i++) {
          o.getMatrixAt(i, m);
          if (!m.elements.every(Number.isFinite)) throw new Error('not a number');
        }
      });
      expect(copies).toBeGreaterThan(5000);
      model.dispose();
    }
  });

  it('are as many at the simple quality, but matt and in fewer steps', () => {
    const count = (fine: boolean): { steps: number; copies: number; shining: number } => {
      const out = { steps: 0, copies: 0, shining: 0 };
      new GardenModel(garden({ full: true }), MONTH_LOOKS[2], LAWN, fine).group.traverse((o) => {
        if (!(o instanceof InstancedMesh)) return;
        out.steps++;
        out.copies += o.count;
        if (o.material instanceof MeshStandardMaterial) out.shining++;
      });
      return out;
    };
    const fine = count(true);
    const simple = count(false);
    expect(simple.copies).toBe(fine.copies);
    expect(simple.steps).toBeLessThan(fine.steps);
    expect(simple.shining).toBeLessThanOrEqual(6); // steel, wet stones, water in a bowl and the three kinds of windows
  });

  it('are the same for the same garden', () => {
    const matrices = (): number[] => {
      const out: number[] = [];
      new GardenModel(garden(), MONTH_LOOKS[6], LAWN, true).group.traverse((o) => {
        if (o instanceof InstancedMesh) out.push(...o.instanceMatrix.array.slice(0, 160));
      });
      return out;
    };
    expect(matrices()).toEqual(matrices());
  });

  it('are the same whether tiles are kept or made anew, after any change', () => {
    const g = garden();
    const kept = new TileModels();
    const look = MONTH_LOOKS[2];
    const numbers = (tiles?: TileModels): ArrayLike<number>[] => {
      const out: ArrayLike<number>[] = [];
      new GardenModel(g, look, LAWN, true, tiles).group.traverse((o) => {
        if (o instanceof InstancedMesh) out.push(o.instanceMatrix.array, o.instanceColor!.array);
      });
      return out;
    };
    const same = (): boolean => {
      const a = numbers(kept);
      const b = numbers();
      return (
        a.length === b.length &&
        a.every((list, i) => list.length === b[i].length && !Array.prototype.some.call(list, (v, k) => v !== b[i][k]))
      );
    };
    expect(same()).toBe(true);
    // Plants join in the corner of four tiles, so a tile also depends on a diagonal neighbour, and on the seeds of all.
    for (const type of ['shrub', 'flowers'] as const) {
      const block = [
        [4, 13],
        [5, 13],
        [4, 14],
        [5, 14],
      ].map(([x, y]) => tileAt(g, x, y)!);
      for (const t of block) t.type = type;
      expect(same(), `${type} planted`).toBe(true);
      block[0].seed = (block[0].seed + 0.4) % 1;
      expect(same(), `another ${type}`).toBe(true);
      block[0].type = 'grass';
      expect(same(), `${type} in the corner taken away`).toBe(true);
      block[0].type = type;
      expect(same(), `${type} in the corner planted`).toBe(true);
    }
    const types = [...new Set(findTiles(g, () => true).map(({ tile }) => tile.type))].filter(
      (type) => type !== 'fence' && type !== 'wall',
    );
    for (const type of types) {
      // the last one: that of a group also changes the look of the others
      const { tile: t } = findTiles(g, (tile) => tile.type === type).at(-1)!;
      t.fixed = !t.fixed;
      expect(same(), `${type} made safe`).toBe(true);
      if (type === 'hole') continue;
      t.type = type === 'grass' ? 'shrub' : 'grass';
      expect(same(), `${type} taken away`).toBe(true);
    }
  });
});
