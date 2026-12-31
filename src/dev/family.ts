// Measures how a family moves: the figures shown by the debug view and by npm run sim.
import { type Actor, distance, isOut } from '../sim/actor';
import { followFrom, leash } from '../sim/family';
import type { Night } from '../sim/night';

/** Two hoglets closer than this look like one, in tiles. */
export const OVERLAP = 0.4;

export interface HogletFigures {
  hoglet: Actor;
  toMother: number;
  /** How far it may stray from her. */
  leash: number;
  /** The distance at which it follows her right now; shorter than the leash while she walks. */
  followFrom: number;
  /** Distances to the siblings that are out too. */
  toSiblings: number[];
}

/** The hoglets out with their mother. Empty for everyone else, and when she isn't about. */
export function measureFamily(mother: Actor): HogletFigures[] {
  if (!isOut(mother)) return [];
  const young = mother.young.filter(isOut);
  return young.map((hoglet) => ({
    hoglet,
    toMother: distance(hoglet, mother),
    leash: leash(hoglet.rec.weight),
    followFrom: followFrom(hoglet, mother),
    toSiblings: young.filter((o) => o !== hoglet).map((o) => distance(o, hoglet)),
  }));
}

/** All families that are out, as pairs of the mother and her hoglets' figures. */
export const familiesOut = (night: Night): [Actor, HogletFigures[]][] =>
  night.actors.map((a): [Actor, HogletFigures[]] => [a, measureFamily(a)]).filter(([, young]) => young.length > 0);
