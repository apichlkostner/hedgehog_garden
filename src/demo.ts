// Demo mode for graphics checks (?demo, development only), and the seeded randomness and
// well-stocked garden it shares with the season simulation (scripts/) and the tests.
import { newGame } from './game';
import { canPlace, placeItem, placeRamp } from './garden';
import type { GameState, ItemType } from './types';

export interface Demo {
  seed: number;
  /** Fraction of the night to stop at, or null for the garden by day. */
  night: number | null;
  /** Leaves out the pond's ramp, so that hedgehogs can fall in. */
  steep: boolean;
}

/** Reads `?demo&night=0.4&seed=7&steep` from the URL's query; null without `demo`. */
export function readDemo(search: string): Demo | null {
  const params = new URLSearchParams(search);
  if (!params.has('demo')) return null;
  const seed = readNumber(params, 'seed') ?? 1;
  if (!Number.isInteger(seed)) throw new Error('demo: seed must be an integer');
  const night = readNumber(params, 'night');
  if (night !== null && !(night >= 0 && night < 1)) throw new Error('demo: night must be from 0 to below 1');
  return { seed, night, steep: params.has('steep') };
}

/** A parameter as a number: null if it is missing, NaN if it is empty or not a number. */
function readNumber(params: URLSearchParams, name: string): number | null {
  const raw = params.get(name);
  if (raw === null) return null;
  return raw.trim() === '' ? NaN : Number(raw);
}

/** A new game with the stocked garden; the same settings give the same garden. */
export function demoGame({ seed, steep }: Pick<Demo, 'seed' | 'steep'>): GameState {
  return withSeed(seed, () => {
    const game = newGame();
    stockGarden(game, !steep);
    return game;
  });
}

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

/** A well-stocked garden with every item: habitat, two houses, water, food and a second hole. */
export function stockGarden(game: GameState, ramp = true): void {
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
  if (ramp) placeRamp(game.garden, 15, 10);
}
