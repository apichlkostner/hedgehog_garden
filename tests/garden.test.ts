import { describe, expect, it } from 'vitest';
import {
  attractiveness,
  canPlace,
  canFix,
  createGarden,
  FOOD_PORTIONS,
  insectCapacity,
  insectsLeft,
  ITEMS,
  placeItem,
  fix,
  isSafe,
  removeItem,
  removeRamp,
  tileAt,
  tilesBetween,
  waterSpots,
} from '../src/model/garden';
import type { Garden } from '../src/model/types';

describe('canPlace', () => {
  it('allows an item on free grass', () => {
    expect(canPlace(createGarden(), 5, 5, 'flowers')).toEqual({ ok: true });
  });

  it('refuses a tile that already holds an item', () => {
    const g = createGarden();
    placeItem(g, 5, 5, 'flowers');
    expect(canPlace(g, 5, 5, 'logs')).toEqual({ ok: false, reason: 'occupied' });
  });

  it('refuses the fence and existing holes for normal items', () => {
    const g = createGarden();
    expect(canPlace(g, 5, 0, 'shrub').reason).toBe('isFence');
    expect(canPlace(g, 0, 10, 'shrub').reason).toBe('isFence'); // starting hole
  });

  it('puts a hole only on the fence, not on a corner post', () => {
    const g = createGarden();
    expect(canPlace(g, 5, 0, 'hole')).toEqual({ ok: true });
    expect(canPlace(g, 5, 5, 'hole').reason).toBe('notOnFence');
    expect(canPlace(g, 0, 0, 'hole').reason).toBe('cornerPost');
  });

  it('refuses tiles outside the garden without a reason', () => {
    expect(canPlace(createGarden(), -1, 3, 'flowers')).toEqual({ ok: false });
  });
});

describe('placeItem and removeItem', () => {
  it('fills a new food bowl', () => {
    const g = createGarden();
    placeItem(g, 5, 5, 'food');
    expect(tileAt(g, 5, 5)!.portions).toBe(FOOD_PORTIONS);
  });

  it('refunds half the cost, rounded down, and restores grass', () => {
    const g = createGarden();
    placeItem(g, 5, 5, 'flowers');
    expect(removeItem(g, 5, 5)).toEqual({ old: 'flowers', refund: Math.floor(ITEMS.flowers.cost / 2) });
    expect(tileAt(g, 5, 5)!.type).toBe('grass');
  });

  it('clears leftover portions when a food bowl is removed', () => {
    const g = createGarden();
    placeItem(g, 5, 5, 'food');
    removeItem(g, 5, 5);
    expect(tileAt(g, 5, 5)!.portions).toBeUndefined();
  });

  it('turns a removed hole back into fence', () => {
    const g = createGarden();
    expect(removeItem(g, 0, 10)?.old).toBe('hole');
    expect(tileAt(g, 0, 10)!.type).toBe('fence');
  });

  it('returns null for tiles without an item', () => {
    const g = createGarden();
    expect(removeItem(g, 5, 5)).toBeNull(); // grass
    expect(removeItem(g, 5, 0)).toBeNull(); // fence
  });
});

describe('insect populations', () => {
  it('gives richer habitat a larger capacity, and none to lawn, fence or other items', () => {
    expect(insectCapacity('compost')).toBeGreaterThan(insectCapacity('logs'));
    expect(insectCapacity('logs')).toBeGreaterThan(insectCapacity('shrub'));
    for (const type of ['grass', 'fence', 'pond', 'house'] as const) expect(insectCapacity(type)).toBe(0);
  });

  it('starts new habitat at a third of its capacity', () => {
    const g = createGarden();
    placeItem(g, 5, 5, 'logs');
    expect(tileAt(g, 5, 5)!.insects).toBeCloseTo(insectCapacity('logs') / 3);
  });

  it('starts the first shrubs full', () => {
    expect(tileAt(createGarden(), 1, 1)).toMatchObject({ type: 'shrub', insects: insectCapacity('shrub') });
  });

  it('stores no population on tiles that cannot hold one', () => {
    const g = createGarden();
    placeItem(g, 5, 5, 'water');
    expect(tileAt(g, 5, 5)).not.toHaveProperty('insects');
    expect(tileAt(g, 6, 5)).not.toHaveProperty('insects');
  });

  it('removes the population with the item', () => {
    const g = createGarden();
    placeItem(g, 5, 5, 'logs');
    removeItem(g, 5, 5);
    expect(tileAt(g, 5, 5)).not.toHaveProperty('insects');
  });

  it('takes the eaten insects off, but never below zero', () => {
    const g = createGarden();
    placeItem(g, 5, 5, 'logs');
    const t = tileAt(g, 5, 5)!;
    t.insects = 5;
    expect(insectsLeft(t)).toBe(5);
    expect(insectsLeft(t, 2)).toBe(3);
    expect(insectsLeft(t, 8)).toBe(0);
    expect(t.insects).toBe(5); // only reads the tile
  });

  it('counts no insects on a tile without a population', () => {
    const lawn = tileAt(createGarden(), 5, 5)!;
    expect(insectsLeft(lawn)).toBe(0);
    expect(insectsLeft(lawn, 2)).toBe(0);
  });
});

describe('attractiveness', () => {
  it('is the same with a bird feeder, which is only for passing animals', () => {
    const g = createGarden();
    const bare = attractiveness(g);
    placeItem(g, 5, 5, 'birdfeeder');
    expect(attractiveness(g)).toBe(bare);
  });

  it('rises with habitat', () => {
    const g = createGarden();
    const bare = attractiveness(g);
    placeItem(g, 5, 5, 'logs');
    expect(attractiveness(g)).toBeGreaterThan(bare);
  });

  it('caps the bonus for water at three dishes', () => {
    const g = createGarden();
    for (let x = 5; x < 8; x++) placeItem(g, x, 5, 'water');
    const three = attractiveness(g);
    placeItem(g, 8, 5, 'water');
    expect(attractiveness(g)).toBe(three);
  });

  it('caps the bonus for food at three bowls', () => {
    const g = createGarden();
    for (let x = 5; x < 8; x++) placeItem(g, x, 5, 'food');
    const three = attractiveness(g);
    placeItem(g, 8, 5, 'food');
    expect(attractiveness(g)).toBe(three);
  });
});

describe('waterSpots', () => {
  it('uses a water dish itself as the drinking spot', () => {
    const g = createGarden();
    placeItem(g, 5, 5, 'water');
    expect(waterSpots(g)).toEqual([{ x: 5, y: 5 }]);
  });

  it('puts the drinking spots of a pond on its walkable neighbours', () => {
    const g = createGarden();
    placeItem(g, 5, 5, 'pond');
    placeItem(g, 6, 5, 'pond');
    const spots = waterSpots(g)
      .map(({ x, y }) => `${x},${y}`)
      .sort();
    expect(spots).toEqual(['4,5', '5,4', '5,6', '6,4', '6,6', '7,5'].sort());
  });

  it('never makes a fence hole a drinking spot', () => {
    const g = createGarden();
    placeItem(g, 1, 10, 'pond'); // next to the starting hole at (0,10)
    expect(waterSpots(g).map(({ x, y }) => `${x},${y}`)).not.toContain('0,10');
  });

  it('names the pond tile to fall into, unless the pond has a ramp', () => {
    const g = createGarden();
    pond(g, [5, 5]);
    expect(waterSpots(g)).toContainEqual({ x: 4, y: 5, pond: { x: 5, y: 5 } });
    fix(g, 5, 5);
    expect(waterSpots(g).every((s) => !s.pond)).toBe(true);
  });

  // Both orders, since the tiles are read from left to right.
  it.each([
    [4, 6],
    [6, 4],
  ])('is safe between a steep pond at x=%i and safe water at x=%i', (steep, safe) => {
    for (const water of ['pond', 'water'] as const) {
      const g = createGarden();
      pond(g, [steep, 5]);
      const x = water === 'water' ? 5 : safe; // a dish is drunk from on its own tile
      placeItem(g, x, 5, water);
      if (water === 'pond') fix(g, x, 5);
      expect(waterSpots(g)).toContainEqual({ x: 5, y: 5 });
    }
  });
});

describe('ramps', () => {
  it('are missing from a new pond, which is unsafe', () => {
    const g = createGarden();
    pond(g, [5, 5]);
    expect(tileAt(g, 5, 5)!.fixed).toBe(false);
    expect(isSafe(g, 5, 5)).toBe(false);
  });

  it('make all connected pond tiles safe, but not a pond that only touches at a corner', () => {
    const g = createGarden();
    pond(g, [5, 5], [6, 5], [6, 6], [7, 7]);
    fix(g, 5, 5);
    expect(isSafe(g, 6, 6)).toBe(true);
    expect(isSafe(g, 7, 7)).toBe(false);
  });

  it('count for both ponds when these are joined, and for one when they are split again', () => {
    const g = createGarden();
    pond(g, [5, 5], [7, 5]);
    fix(g, 5, 5);
    expect(isSafe(g, 7, 5)).toBe(false);
    pond(g, [6, 5]);
    expect(isSafe(g, 7, 5)).toBe(true);
    removeItem(g, 6, 5);
    expect(isSafe(g, 7, 5)).toBe(false);
  });

  it('go only on a pond that is still unsafe', () => {
    const g = createGarden();
    pond(g, [5, 5], [6, 5]);
    expect(canFix(g, 4, 5)).toEqual({ ok: false, reason: 'nothingToFix' });
    expect(canFix(g, 5, 5)).toEqual({ ok: true });
    fix(g, 5, 5);
    expect(canFix(g, 6, 5)).toEqual({ ok: false, reason: 'alreadySafe' });
  });

  it('need a bank, and stop working when the pond grows around them', () => {
    const g = createGarden();
    pond(g, [5, 5]);
    fix(g, 5, 5);
    pond(g, [4, 5], [6, 5], [5, 4], [5, 6]);
    expect(isSafe(g, 5, 5)).toBe(false);
    expect(canFix(g, 5, 5)).toEqual({ ok: false, reason: 'needsBank' });
    expect(canFix(g, 4, 5)).toEqual({ ok: true });
  });

  it('refund half their cost, and go when the pond is removed', () => {
    const g = createGarden();
    pond(g, [5, 5]);
    expect(removeRamp(g, 5, 5)).toBeNull();
    fix(g, 5, 5);
    expect(removeRamp(g, 5, 5)).toBe(2);
    expect(isSafe(g, 5, 5)).toBe(false);
    fix(g, 5, 5);
    removeItem(g, 5, 5);
    expect(tileAt(g, 5, 5)).not.toHaveProperty('fixed');
  });
});

function pond(g: Garden, ...tiles: [number, number][]): void {
  for (const [x, y] of tiles) placeItem(g, x, y, 'pond');
}

describe('tilesBetween', () => {
  it('fills a straight line, without the first tile', () => {
    expect(tilesBetween({ x: 2, y: 5 }, { x: 5, y: 5 })).toEqual([
      { x: 3, y: 5 },
      { x: 4, y: 5 },
      { x: 5, y: 5 },
    ]);
  });

  it('works backwards and upwards', () => {
    expect(tilesBetween({ x: 3, y: 3 }, { x: 1, y: 1 })).toEqual([
      { x: 2, y: 2 },
      { x: 1, y: 1 },
    ]);
  });

  it('leaves no gap on a slanted line', () => {
    const from = { x: 1, y: 2 };
    const to = { x: 12, y: 6 };
    const line = [from, ...tilesBetween(from, to)];
    expect(line.at(-1)).toEqual(to);
    for (let i = 1; i < line.length; i++) {
      expect(Math.max(Math.abs(line[i].x - line[i - 1].x), Math.abs(line[i].y - line[i - 1].y))).toBe(1);
    }
  });

  it('is empty while the pointer stays on its tile', () => {
    expect(tilesBetween({ x: 4, y: 4 }, { x: 4, y: 4 })).toEqual([]);
  });
});
