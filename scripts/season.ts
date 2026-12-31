// Runs whole seasons without a browser. Shared by the smoke test (tests/season.test.ts),
// the balance report (npm run sim) and the CSV export (npm run sim:csv).
import { NIGHTS_PER_MONTH, SEASON_NIGHTS, preyActivity } from '../src/sim/calendar';
import { endNight, newGame, RESCUE_NIGHTS } from '../src/sim/game';
import type { SeasonSummary } from '../src/sim/season-end';
import { withSeed } from '../src/dev/demo';
import { findTiles, insectCapacity } from '../src/model/garden';
import { hibernationWeight, isYoung } from '../src/model/hedgehog';
import type { Msg, MsgKey } from '../src/model/messages';
import { callCentre, cleanFeeder, sickByDay } from '../src/sim/illness';
import { Night, STEP } from '../src/sim/night';
import type { GameState, HedgehogRecord, Weather } from '../src/model/types';

/** How full the garden's habitat items are with insects, 0 to 1, all items together. */
export function insectFill(game: GameState): number {
  let insects = 0;
  let capacity = 0;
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
  /** Accidents at a danger that is not safe, such as a pond without a ramp; each one is a drone flight. */
  rescues: number;
  /** Times a hedgehog found no water and left early. */
  thirsty: number;
  /** Second flights, for the young of a rescued mother. */
  searches: number;
  coinsEarned: number;
  /** insectFill() at each dusk, one value per night. */
  insectFill: number[];
  season: SeasonSummary;
}

/** One hedgehog in one night. The flags are those during the night, the weight is the one after it. */
export interface HogLog {
  id: number;
  name: string;
  sex: 'f' | 'm';
  weight: number;
  bornThisYear: boolean;
  winters: number;
  /** What it should weigh for the winter. */
  goal: number;
  /** The thirst it went to bed with. */
  thirst: number;
  hoglet: boolean;
  /** Above 0: at the rescue centre, so it took no part in this night. */
  awayNights: number;
  /** Insects eaten and weight change in the garden; null if it did not visit. */
  ate: number | null;
  delta: number | null;
}

/** What happened in one night, as plain values that later nights don't change. */
export interface NightLog {
  /** Counted from 1. */
  night: number;
  temperature: number;
  weather: Weather;
  visits: number;
  /** Earned by visits and litters, before the drone is paid and without the bonus in November. */
  coins: number;
  /** insectFill() at dusk. */
  insectFill: number;
  rescues: number;
  /** Hedgehogs that found no water and left early. */
  thirsty: number;
  /** Hoglets born at the end of this night; they are in `hogs` from the next one on. */
  births: number;
  hogs: HogLog[];
}

/** What an attentive player does every day: washes the feeders that need it, and calls the rescue centre for the sick. */
export function tend(game: GameState): Msg[] {
  for (const { x, y } of findTiles(game.garden, (t) => t.type === 'food')) cleanFeeder(game.garden, x, y);
  return sickByDay(game).map(({ rec }) => callCentre(game, rec, RESCUE_NIGHTS));
}
/** One who never looks. */
export const neglect = (): Msg[] => [];

const count = (messages: Msg[], ...keys: MsgKey[]): number => messages.filter((m) => keys.includes(m.key)).length;
const accidents = (messages: Msg[]): number => count(messages, 'fellIn', 'mowerHurt', 'trapHurt');
const thirsty = (messages: Msg[]): number => count(messages, 'thirstyLeft', 'thirstyHome');

function hogLogs(before: { rec: HedgehogRecord; during: HedgehogRecord }[], season: SeasonSummary | null): HogLog[] {
  // After the last night the records hold the weight in spring; the summary has the one in November.
  const november = new Map(
    season && [...season.ready, ...season.wintering, ...season.leaving].map((h) => [h.name, h.weight]),
  );
  return before.map(({ rec, during }) => ({
    id: rec.id,
    name: rec.name,
    sex: rec.sex,
    weight: november.get(rec.name) ?? rec.weight,
    bornThisYear: isYoung(during),
    winters: during.winters,
    goal: hibernationWeight(during),
    thirst: rec.thirst,
    hoglet: during.hoglet,
    awayNights: during.awayNights,
    ate: rec.last?.ate ?? null,
    delta: rec.last?.delta ?? null,
  }));
}

/**
 * Plays one season (24 nights) from a new game, with Math.random seeded. `onNight` is called after each
 * night, `onStep` after each update of a night, for what happens in between. They must not change anything.
 * `byDay` is what the player does before each night.
 */
export function runSeason(
  seed: number,
  setup: (game: GameState) => void = () => {},
  onNight?: (log: NightLog) => void,
  onStep?: (night: Night) => void,
  byDay: (game: GameState) => Msg[] = tend,
): SeasonResult {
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
      const firstMessage = messages.length;
      messages.push(...byDay(game));
      const night = new Night(game, (m) => messages.push(m), preyActivity(game));
      while (!night.done) {
        night.update(STEP);
        onStep?.(night);
      }
      // Copied before endNight(): in November it also plays the winter, which resets the flags
      // and removes hedgehogs that are too light.
      const before = game.hedgehogs.map((rec) => ({ rec, during: { ...rec } }));
      const { temperature, weather } = game;
      const report = endNight(game, night);
      visits += report.visitors.length;
      messages.push(...report.lines);
      const bornBefore = born.length;
      for (const l of report.lines)
        if (l.key === 'litter') born.push(...l.params.names.map((name) => ({ name, night: i })));
      onNight?.({
        night: i + 1,
        temperature,
        weather,
        visits: report.visitors.length,
        coins: report.coins,
        insectFill: fill[i],
        rescues: accidents(messages.slice(firstMessage)),
        thirsty: thirsty(messages.slice(firstMessage)),
        births: born.length - bornBefore,
        hogs: hogLogs(before, report.seasonEnd),
      });
      if (report.seasonEnd) {
        return {
          game,
          visits,
          messages,
          born,
          rescues: accidents(messages),
          thirsty: thirsty(messages),
          searches: count(messages, 'searchYoung'),
          coinsEarned: game.coins - startCoins,
          insectFill: fill,
          season: report.seasonEnd,
        };
      }
    }
    throw new Error(`season did not end after ${SEASON_NIGHTS} nights`);
  });
}
