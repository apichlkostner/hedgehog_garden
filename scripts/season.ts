// Runs whole seasons without a browser. Shared by the smoke test (tests/season.test.ts)
// and the balance report (npm run sim).
import { endNight, newGame, NIGHTS_PER_MONTH, SEASON_NIGHTS, insectMultiplier, type SeasonSummary } from '../src/game';
import { withSeed } from '../src/demo';
import { insectCapacity } from '../src/garden';
import type { Msg, MsgKey } from '../src/messages';
import { Night, STEP } from '../src/night';
import type { GameState } from '../src/types';

/** How full the garden's habitat items are with insects, 0 to 1, all items together. */
export function insectFill(game: GameState): number {
  let insects = 0, capacity = 0;
  for (const t of game.garden.tiles) {
    insects += t.insects ?? 0;
    capacity += insectCapacity(t.type);
  }
  return capacity ? insects / capacity : 0;
}

/** First night index of June: by then the insects in newly placed items have settled. */
export const SETTLED_NIGHT = 2 * NIGHTS_PER_MONTH;

export interface SeasonResult {
  game: GameState;
  /** Visits summed over all nights. */
  visits: number;
  /** Litter and other report lines, plus night events, in order. */
  messages: Msg[];
  /** This season's young, with the night they were born (0 to 23). */
  born: { name: string; night: number }[];
  /** Falls into a pond without a ramp; each one is a drone flight. */
  rescues: number;
  /** Second flights, for the young of a rescued mother. */
  searches: number;
  coinsEarned: number;
  /** insectFill() at each dusk, one value per night. */
  insectFill: number[];
  season: SeasonSummary;
}

const count = (messages: Msg[], key: MsgKey): number => messages.filter((m) => m.key === key).length;

/** Plays one season (24 nights) from a new game, with Math.random seeded. */
export function runSeason(seed: number, setup: (game: GameState) => void = () => {}): SeasonResult {
  return withSeed(seed, () => {
    const game = newGame();
    setup(game);
    const startCoins = game.coins;
    const messages: Msg[] = [];
    const fill: number[] = [];
    const born: SeasonResult['born'] = [];
    let visits = 0;
    for (let i = 0; i < SEASON_NIGHTS; i++) {
      fill.push(insectFill(game));
      const night = new Night(game, (m) => messages.push(m), insectMultiplier(game));
      while (!night.done) night.update(STEP);
      const report = endNight(game, night);
      visits += report.visitors.length;
      messages.push(...report.lines);
      for (const l of report.lines) if (l.key === 'litter') born.push(...l.params.names.map((name) => ({ name, night: i })));
      if (report.seasonEnd) {
        return {
          game, visits, messages, born, rescues: count(messages, 'fellIn'),
          searches: count(messages, 'searchYoung'),
          coinsEarned: game.coins - startCoins, insectFill: fill,
          season: report.seasonEnd,
        };
      }
    }
    throw new Error(`season did not end after ${SEASON_NIGHTS} nights`);
  });
}
