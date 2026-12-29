// How plants grow together across the borders of their tiles.
import { describe, expect, it } from 'vitest';
import { type Ctx } from '../src/art/draw';
import { drawMeadow, drawUndergrowth, hasUndergrowth } from '../src/art/flowers-art';
import { drawObject } from '../src/art/items-art';
import { joins, signature } from '../src/art/joins';
import { MONTH_LOOKS, type SeasonLook, WINTER_LOOK } from '../src/art/season-art';
import { TILE } from '../src/model/garden';
import type { Garden, TileType } from '../src/model/types';

/** Three by three tiles, row by row. */
function garden(types: TileType[], seed = 0.1): Garden {
  return { w: 3, h: 3, tiles: types.map((type, i) => ({ type, seed: (seed + i * 0.137) % 1 })) };
}
const full = (type: TileType, seed?: number): Garden => garden(Array<TileType>(9).fill(type), seed);

/** Collects the points a drawing reaches, and the dry stems by their line width. */
function record(draw: (ctx: Ctx) => void): { points: number[][]; stems: number[][] } {
  const points: number[][] = [], stems: number[][] = [];
  const ctx: Record<string, unknown> = { createRadialGradient: () => ({ addColorStop: () => {} }) };
  for (const name of ['beginPath', 'fill', 'stroke']) ctx[name] = () => {};
  ctx.moveTo = ctx.lineTo = (x: number, y: number) => {
    points.push([x, y]);
    if (ctx.lineWidth === 0.7) stems.push([x, y]);
  };
  ctx.quadraticCurveTo = (_cx: number, _cy: number, x: number, y: number) => points.push([x, y]);
  ctx.ellipse = (x: number, y: number, rx: number, ry: number) => {
    const r = Math.max(rx, ry);
    points.push([x - r, y - r], [x + r, y + r]);
  };
  draw(ctx as unknown as Ctx);
  return { points, stems };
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
    const before = full('shrub'), after = full('shrub');
    after.tiles[0].type = 'grass';
    const changed = after.tiles.map((_, i) => [i % 3, Math.floor(i / 3)]).filter(([x, y]) => signature(before, x, y) !== signature(after, x, y));
    expect(changed).toEqual([[0, 0], [1, 0], [0, 1], [1, 1]]);
  });
});

describe('undergrowth', () => {
  it('grows between plants and beside habitat, but not on the lawn, at water, or where no plant is', () => {
    const beside = (left: TileType, own: TileType): boolean =>
      hasUndergrowth(garden(['grass', 'grass', 'grass', left, own, 'grass', 'grass', 'grass', 'grass']), 1, 1);
    expect(beside('shrub', 'flowers')).toBe(true);
    expect(beside('logs', 'shrub')).toBe(true);
    expect(beside('flowers', 'house')).toBe(true);
    for (const other of ['grass', 'pond', 'water', 'food', 'fence', 'mower'] as const) expect(beside('shrub', other)).toBe(false);
    expect(beside('logs', 'leaves')).toBe(false);
  });
});

describe('grown together', () => {
  const REACH = 10; // TILE_MARGIN in render.ts, which would cut off anything beyond it
  it.each(['shrub', 'flowers'] as const)('%s stay within the margin of their picture', (type) => {
    for (const look of [...MONTH_LOOKS, WINTER_LOOK]) for (let seed = 0; seed < 1; seed += 0.09) {
      const g = full(type, seed);
      for (const paint of [drawObject, drawUndergrowth]) {
        const reached = record((ctx) => paint(ctx, g, 1, 1, look)).points.flat();
        expect(Math.min(...reached)).toBeGreaterThanOrEqual(TILE - REACH);
        expect(Math.max(...reached)).toBeLessThanOrEqual(2 * TILE + REACH);
      }
    }
  });

  it('keep their place when the snow falls', () => {
    const g = full('flowers');
    for (const paint of [drawMeadow, drawUndergrowth]) {
      const stems = (look: SeasonLook): number[][] => record((ctx) => paint(ctx, g, 1, 1, look)).stems;
      expect(stems(MONTH_LOOKS[7]).length).toBeGreaterThan(0);
      expect(stems(WINTER_LOOK)).toEqual(stems(MONTH_LOOKS[7]));
    }
  });
});
