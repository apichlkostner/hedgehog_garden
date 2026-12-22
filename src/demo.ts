// A well-stocked garden and seeded randomness, shared by the season simulation (scripts/)
// and the tests.
import { canPlace, placeItem } from './garden';
import type { GameState, ItemType } from './types';

/** Small seeded generator (mulberry32): the same seed gives the same numbers. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Runs fn with Math.random replaced by a seeded generator, then restores it. */
export function withSeed<T>(seed: number, fn: () => T): T {
  const original = Math.random;
  Math.random = mulberry32(seed);
  try { return fn(); } finally { Math.random = original; }
}

/** A well-stocked garden: habitat, two houses, water, food and a second hole. */
export function stockGarden(game: GameState): void {
  const items: [number, number, ItemType][] = [
    [5, 4, 'logs'], [6, 4, 'logs'], [5, 5, 'compost'], [6, 5, 'leaves'], [7, 5, 'leaves'],
    [10, 8, 'flowers'], [11, 8, 'flowers'], [12, 8, 'flowers'], [10, 9, 'shrub'], [11, 9, 'shrub'],
    [20, 12, 'logs'], [21, 12, 'compost'], [22, 12, 'leaves'], [20, 13, 'flowers'], [21, 13, 'flowers'],
    [8, 14, 'house'], [24, 6, 'house'],
    [15, 10, 'pond'], [16, 10, 'pond'], [14, 5, 'water'],
    [17, 14, 'food'], [12, 3, 'food'],
    [31, 10, 'hole'],
  ];
  for (const [x, y, type] of items) {
    if (!canPlace(game.garden, x, y, type).ok) throw new Error(`cannot place ${type} at ${x},${y}`);
    placeItem(game.garden, x, y, type);
  }
}
