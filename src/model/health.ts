// How ill a hedgehog is, and how dirty a feeding place. Only what can be read from the saved numbers: how they change
// from night to night is in sim/illness.ts.
import type { HedgehogRecord, Tile } from './types';

/** `signs`: an attentive player can tell. `sick`: too weak to hide, it lies in the garden by day. */
export type Health = 'fit' | 'signs' | 'sick';
/** Worms come with the prey, germs from dirty feeding places, and poison from bait boxes for rats. */
export type Illness = 'worms' | 'germs' | 'poison';

/** The loads run from 0 to 1. Every hedgehog carries some worms and germs, and below this nobody can tell. */
export const SIGNS_FROM = 0.5;
export const SICK_FROM = 0.8;

/** The heaviest of its loads: that is the one whose signs show. Poison outweighs all others. */
export function illnessOf({ worms, germs, poison }: Pick<HedgehogRecord, Illness>): Illness {
  if (poison > 0) return 'poison';
  return germs > worms ? 'germs' : 'worms';
}

/** Computed, never saved. One at the rescue centre keeps its loads until it comes home, so this also says why it is there. */
export function health(hedgehog: Pick<HedgehogRecord, Illness>): Health {
  const load = hedgehog[illnessOf(hedgehog)];
  if (load >= SICK_FROM) return 'sick';
  return load >= SIGNS_FROM ? 'signs' : 'fit';
}

/** Dirt on the ground runs from 0 to 1. Below this it does no harm, shows only faintly and needs no cleaning. */
export const DIRTY = 0.3;
export const isDirty = ({ dirt = 0 }: Tile): boolean => dirt >= DIRTY;
