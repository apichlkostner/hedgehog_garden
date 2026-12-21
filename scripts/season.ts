// Runs whole seasons without a browser. Shared by the smoke test (tests/season.test.ts)
// and the balance report (npm run sim).
import { endNight, newGame, SEASON_NIGHTS, insectMultiplier, type SeasonSummary } from '../src/game';
import { canPlace, placeItem } from '../src/garden';
import type { Msg } from '../src/messages';
import { Night } from '../src/night';
import type { GameState, ItemType } from '../src/types';

/** Simulation step, the same as the game loop in main.ts. */
export const STEP = 1 / 20;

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

export interface SeasonResult {
  game: GameState;
  /** Visits summed over all nights. */
  visits: number;
  /** Litter and other report lines, plus night events, in order. */
  messages: Msg[];
  hogletsBorn: number;
  coinsEarned: number;
  season: SeasonSummary;
}

/** Plays one season (24 nights) from a new game, with Math.random seeded. */
export function runSeason(seed: number, setup: (game: GameState) => void = () => {}): SeasonResult {
  return withSeed(seed, () => {
    const game = newGame();
    setup(game);
    const startCoins = game.coins;
    const messages: Msg[] = [];
    let visits = 0, hogletsBorn = 0;
    for (let i = 0; i < SEASON_NIGHTS; i++) {
      const night = new Night(game, (m) => messages.push(m), insectMultiplier(game));
      while (!night.done) night.update(STEP);
      const report = endNight(game, night);
      visits += report.visitors.length;
      messages.push(...report.lines);
      for (const l of report.lines) if (l.key === 'litter') hogletsBorn += l.params.names.length;
      if (report.seasonEnd) {
        return { game, visits, messages, hogletsBorn, coinsEarned: game.coins - startCoins, season: report.seasonEnd };
      }
    }
    throw new Error(`season did not end after ${SEASON_NIGHTS} nights`);
  });
}
