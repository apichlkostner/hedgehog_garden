// How plants grow together across the borders of their tiles.
import { describe, expect, it } from 'vitest';
import { type Ctx } from '../src/art/draw';
import { drawMeadow, drawUndergrowth, hasUndergrowth } from '../src/art/flowers-art';
import { drawObject } from '../src/art/items-art';
import { joins, signature } from '../src/art/joins';
import { MONTH_LOOKS, type SeasonLook, WINTER_LOOK, drawWhite } from '../src/art/season-art';
import { TILE } from '../src/model/garden';
import type { Garden, Tile, TileType } from '../src/model/types';

/** Three by three tiles, row by row. */
function garden(types: TileType[], seed = 0.1): Garden {
  return { w: 3, h: 3, tiles: types.map((type, i) => ({ type, seed: (seed + i * 0.137) % 1 })) };
}
const full = (type: TileType, seed?: number): Garden => garden(Array<TileType>(9).fill(type), seed);

/** Collects the points a drawing reaches, among them the tips and feet of leaves, the dry stems by their line width, and the middles of blobs. */
function record(draw: (ctx: Ctx) => void): Record<'points' | 'leaves' | 'stems' | 'blobs', number[][]> {
  const points: number[][] = [];
  const leaves: number[][] = [];
  const stems: number[][] = [];
  const blobs: number[][] = [];
  const ctx: Record<string, unknown> = { createRadialGradient: () => ({ addColorStop: () => {} }) };
  for (const name of ['beginPath', 'fill', 'stroke', 'save', 'restore']) ctx[name] = () => {};
  ctx.moveTo = ctx.lineTo = (x: number, y: number) => {
    points.push([x, y]);
    if (ctx.lineWidth === 0.7) stems.push([x, y]);
  };
  ctx.quadraticCurveTo = (_cx: number, _cy: number, x: number, y: number) => {
    points.push([x, y]);
    leaves.push([x, y]);
  };
  ctx.ellipse = (x: number, y: number, rx: number, ry: number) => {
    const r = Math.max(rx, ry);
    points.push([x - r, y - r], [x + r, y + r]);
    blobs.push([x, y]);
  };
  draw(ctx as unknown as Ctx);
  return { points, leaves, stems, blobs };
}

describe('joins', () => {
  it('are painted once each, by the later tile', () => {
    const g = full('shrub');
    const all = g.tiles.flatMap((_, i) => joins(g, i % 3, Math.floor(i / 3), ['shrub']));
    expect(all).toHaveLength(6 + 6 + 4); // sides, and corners where four tiles meet
    expect(new Set(all.map((j) => `${j.x},${j.y}`)).size).toBe(all.length);
  });

  it('need the same plants for a hedge, and all four tiles for a corner', () => {
    const g = garden(['grass', 'shrub', 'grass', 'shrub', 'shrub', 'grass', 'grass', 'grass', 'grass']);
    expect(joins(g, 1, 1, ['shrub']).map((j) => j.tiles.length)).toEqual([2, 2]);
    expect(joins(g, 1, 1, ['flowers'])).toEqual([]);
  });

  it('change the pictures of four tiles when one changes', () => {
    const before = full('shrub');
    const after = full('shrub');
    after.tiles[0].type = 'grass';
    const changed = after.tiles
      .map((_, i) => [i % 3, Math.floor(i / 3)])
      .filter(([x, y]) => signature(before, x, y) !== signature(after, x, y));
    expect(changed).toEqual([
      [0, 0],
      [1, 0],
      [0, 1],
      [1, 1],
    ]);
  });

  it('change the pictures too when another plant of the same kind stands there', () => {
    const before = full('shrub');
    const after = full('shrub');
    after.tiles[0].seed = 0.99;
    expect(signature(after, 1, 1)).not.toBe(signature(before, 1, 1));
    expect(signature(after, 2, 2)).toBe(signature(before, 2, 2));
  });
});

describe('undergrowth', () => {
  it('grows between plants and beside habitat, but not on the lawn, at water, or where no plant is', () => {
    const beside = (left: TileType, own: TileType): boolean =>
      hasUndergrowth(garden(['grass', 'grass', 'grass', left, own, 'grass', 'grass', 'grass', 'grass']), 1, 1);
    expect(beside('shrub', 'flowers')).toBe(true);
    expect(beside('logs', 'shrub')).toBe(true);
    expect(beside('flowers', 'house')).toBe(true);
    for (const other of ['grass', 'pond', 'water', 'food', 'fence', 'mower'] as const)
      expect(beside('shrub', other)).toBe(false);
    expect(beside('logs', 'leaves')).toBe(false);
    expect(beside('shrub', 'shrub')).toBe(false); // there the hedge covers the ground
  });

  it('has flowers only at the edge of a flower bed', () => {
    const stems = (left: TileType, own: TileType): number => {
      const g = garden(['grass', 'grass', 'grass', left, own, 'grass', 'grass', 'grass', 'grass']);
      return record((ctx) => drawUndergrowth(ctx, g, 1, 1, MONTH_LOOKS[7])).stems.length;
    };
    expect(stems('flowers', 'shrub')).toBeGreaterThan(0);
    expect(stems('logs', 'shrub')).toBe(0);
    expect(stems('flowers', 'flowers')).toBe(0); // drawMeadow() paints them there
  });
});

describe('grown together', () => {
  const REACH = 10; // TILE_MARGIN in render.ts, which would cut off anything beyond it
  it.each(['shrub', 'flowers'] as const)('%s stay within the margin of their picture', (type) => {
    for (const look of [...MONTH_LOOKS, WINTER_LOOK])
      for (let seed = 0; seed < 1; seed += 0.09) {
        const g = full(type, seed);
        for (const paint of [drawObject, drawUndergrowth]) {
          const reached = record((ctx) => paint(ctx, g, 1, 1, look)).points.flat();
          expect(Math.min(...reached)).toBeGreaterThanOrEqual(TILE - REACH);
          expect(Math.max(...reached)).toBeLessThanOrEqual(2 * TILE + REACH);
        }
      }
  });

  it.each(['shrub', 'flowers'] as const)('%s fill the border to the tiles before them', (type) => {
    const alone = garden(['grass', 'grass', 'grass', 'grass', type, 'grass', 'grass', 'grass', 'grass']);
    alone.tiles[4].seed = full(type).tiles[4].seed;
    const beyond = (g: Garden): number =>
      record((ctx) => drawObject(ctx, g, 1, 1, MONTH_LOOKS[2])).blobs.filter(([x, y]) => x < TILE + 2 || y < TILE + 2)
        .length;
    expect(beyond(full(type))).toBeGreaterThan(beyond(alone) + 4);
  });

  it('keep every leaf of a hedge in its place all year', () => {
    const leaves = (look: SeasonLook): number[][] => record((ctx) => drawObject(ctx, full('shrub'), 1, 1, look)).leaves;
    const june = leaves(MONTH_LOOKS[2]);
    for (const look of [...MONTH_LOOKS, WINTER_LOOK]) expect(leaves(look)).toEqual(june);
  });

  it('have the snow spread over a hedge, not in a stripe along each row', () => {
    const height = (hedge: boolean): number => {
      const shrub: Tile = { type: 'shrub', seed: 0.3 };
      const { blobs } = record((ctx) => drawWhite(ctx, 0, 0, shrub, 1, hedge));
      return blobs.reduce((sum, [, y]) => sum + y, 0) / blobs.length;
    };
    expect(height(true)).toBeGreaterThan(height(false) + 2);
  });

  it('keep their place when the snow falls', () => {
    const edge = full('flowers');
    edge.tiles[1].type = edge.tiles[3].type = 'shrub';
    for (const [paint, g] of [
      [drawMeadow, full('flowers')],
      [drawUndergrowth, edge],
    ] as const) {
      const stems = (look: SeasonLook): number[][] => record((ctx) => paint(ctx, g, 1, 1, look)).stems;
      expect(stems(MONTH_LOOKS[7]).length).toBeGreaterThan(0);
      expect(stems(WINTER_LOOK)).toEqual(stems(MONTH_LOOKS[7]));
    }
  });
});
