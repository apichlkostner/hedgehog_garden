// The end of November: who is fit for the winter, what it costs them, and the start of a new year.
import { health } from '../model/health';
import { hibernationWeight } from '../model/hedgehog';
import type { GameState, HedgehogRecord } from '../model/types';
import { discharge, overwinter } from './illness';
import { refillInsects } from './insect-population';

/** The share of its weight a hedgehog loses during hibernation. */
const WINTER_LOSS = 0.25;

/** Coins in November for each hedgehog that is ready for the winter. */
const READY_COINS = 10;

/** `goal` is what it should weigh for the winter. */
export interface HogWeight {
  name: string;
  weight: number;
  goal: number;
}
export interface SeasonSummary {
  ready: HogWeight[];
  /** Too light but at the rescue centre already, or ill: cared for there, back in spring. */
  wintering: HogWeight[];
  /** Too light: taken to a rescue centre for good, so they leave the game. Not to be confused with those the drone rescues. */
  leaving: HogWeight[];
  bonus: number;
  /** Those of `ready` that spend the winter in one of the garden's nests ("x,y" key). */
  asleep: { name: string; nest: string }[];
}

/** What becomes of a hedgehog at the end of November: the lists of SeasonSummary. */
type Fate = 'ready' | 'wintering' | 'leaving';

function fateOf(hedgehog: HedgehogRecord): Fate {
  const atCentre = hedgehog.awayNights > 0;
  // One that lies ill in the garden now goes to the centre, however heavy it is.
  if (!atCentre && health(hedgehog) === 'sick') return 'wintering';
  if (hedgehog.weight >= hibernationWeight(hedgehog)) return 'ready';
  return atCentre ? 'wintering' : 'leaving';
}

/** Decides who is fit for the winter, lets it pass, and starts a new year. */
export function endSeason(game: GameState): SeasonSummary {
  const fates = new Map(game.hedgehogs.map((hedgehog) => [hedgehog, fateOf(hedgehog)]));
  const allWith = (fate: Fate): HedgehogRecord[] => game.hedgehogs.filter((hedgehog) => fates.get(hedgehog) === fate);
  const ready = allWith('ready');
  const wintering = allWith('wintering');
  const leaving = allWith('leaving');
  // Some that are ready are still at the centre: they stay there.
  const hibernating = ready.filter((hedgehog) => !hedgehog.awayNights);
  const atCentre = [...ready.filter((hedgehog) => hedgehog.awayNights), ...wintering];

  const summary: SeasonSummary = {
    ready: ready.map(hogWeight),
    wintering: wintering.map(hogWeight),
    leaving: leaving.map(hogWeight),
    bonus: ready.length * READY_COINS,
    asleep: hibernating.flatMap(({ name, nest }) => (nest ? [{ name, nest }] : [])),
  };
  game.coins += summary.bonus;

  hibernating.forEach(hibernate);
  atCentre.forEach(winterAtCentre);
  game.hedgehogs = game.hedgehogs.filter((hedgehog) => !leaving.includes(hedgehog));
  startNewYear(game);
  return summary;
}

function hibernate(hedgehog: HedgehogRecord): void {
  hedgehog.weight = Math.round(hedgehog.weight * (1 - WINTER_LOSS));
  overwinter(hedgehog);
}

/** The centre feeds its hedgehogs over the winter, so they wake up in better shape. */
function winterAtCentre(hedgehog: HedgehogRecord): void {
  hedgehog.weight = Math.max(hedgehog.weight, hibernationWeight(hedgehog));
  discharge(hedgehog);
}

function startNewYear(game: GameState): void {
  const ids = new Set(game.hedgehogs.map((hedgehog) => hedgehog.id));
  for (const hedgehog of game.hedgehogs) {
    hedgehog.hadLitter = false;
    if (hedgehog.hoglet) hedgehog.nest = null; // grown up by spring, and the nest is its mother's
    hedgehog.hoglet = false;
    hedgehog.winters++; // only now: the winter goal depends on it
    hedgehog.thirst = 0;
    hedgehog.awayNights = 0;
    if (hedgehog.mother !== null && !ids.has(hedgehog.mother)) hedgehog.mother = null;
  }
  refillInsects(game.garden);
  for (const tile of game.garden.tiles) delete tile.dirt; // washed away by spring
  game.night = 0;
  game.year++;
  game.dryNights = 0; // no dry spell lasts over the winter
}

const hogWeight = (hedgehog: HedgehogRecord): HogWeight => ({
  name: hedgehog.name,
  weight: hedgehog.weight,
  goal: hibernationWeight(hedgehog),
});
