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
  /** Too light: they leave the game. */
  rescued: HogWeight[];
  bonus: number;
  /** Those of `ready` that spend the winter in one of the garden's nests ("x,y" key). */
  asleep: { name: string; nest: string }[];
}

/** Decides who is fit for the winter, lets it pass, and starts a new year. */
export function endSeason(game: GameState): SeasonSummary {
  // Those that are ill now go there too, however heavy they are.
  const inCare = (hedgehog: HedgehogRecord): boolean => hedgehog.awayNights > 0 || health(hedgehog) === 'sick';
  const isReady = (hedgehog: HedgehogRecord): boolean =>
    hedgehog.weight >= hibernationWeight(hedgehog) && (hedgehog.awayNights > 0 || health(hedgehog) !== 'sick');
  const ready = game.hedgehogs.filter(isReady);
  const tooLight = game.hedgehogs.filter((hedgehog) => !isReady(hedgehog));
  const wintering = tooLight.filter(inCare);
  const rescued = tooLight.filter((hedgehog) => !inCare(hedgehog));
  const summary: SeasonSummary = {
    ready: ready.map(hogWeight),
    wintering: wintering.map(hogWeight),
    rescued: rescued.map(hogWeight),
    bonus: ready.length * READY_COINS,
    asleep: ready.flatMap(({ name, nest, awayNights }) => (nest && !awayNights ? [{ name, nest }] : [])),
  };
  game.coins += summary.bonus;

  for (const hedgehog of [...ready, ...wintering]) {
    // The rescue centre feeds its hedgehogs over the winter, so they wake up in better shape.
    if (inCare(hedgehog)) {
      hedgehog.weight = Math.max(hedgehog.weight, hibernationWeight(hedgehog));
      discharge(hedgehog);
    } else {
      hedgehog.weight = Math.round(hedgehog.weight * (1 - WINTER_LOSS));
      overwinter(hedgehog);
    }
  }
  // Other underweight hedgehogs are taken to a rescue centre and do not return.
  game.hedgehogs = game.hedgehogs.filter((hedgehog) => !rescued.includes(hedgehog));
  startNewYear(game);
  return summary;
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
