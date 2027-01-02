// What a hedgehog is like: two traits, partly from its parents, and a quirk. Only for the player to read: nothing in the simulation
// depends on it. The texts are in the dictionaries (src/lang/).
import { pick } from './numbers';

/** Saved games hold these numbers: a new trait or quirk gets a new one, and that of a removed one is not used again. */
export const TRAIT = {
  bolts: 0,
  standsFirm: 1,
  huffs: 2,
  calm: 3,
  staysCurled: 4,
  uncurlsSoon: 5,
  climber: 6,
  grounded: 7,
  shoves: 8,
  careful: 9,
  curious: 10,
  gourmet: 11,
  greedy: 12,
  sleepy: 13,
  lively: 14,
  leisurely: 15,
  noisy: 16,
  persistent: 17,
  clumsy: 18,
} as const;
export type Trait = (typeof TRAIT)[keyof typeof TRAIT];
export const TRAITS: readonly Trait[] = Object.values(TRAIT);

export const QUIRK = {
  sniffsTheWind: 0,
  rain: 1,
  earwigs: 2,
  leafOnSpines: 3,
  sneezes: 4,
  smacks: 5,
  sameWay: 6,
  secretPaths: 7,
  rustles: 8,
  flowers: 9,
  snores: 10,
  drinksLong: 11,
  compost: 12,
  hides: 13,
  blackbird: 14,
  hearsBeetles: 15,
  sniffsTwice: 16,
  stretches: 17,
  nestLeaves: 18,
} as const;
export type Quirk = (typeof QUIRK)[keyof typeof QUIRK];
export const QUIRKS: readonly Quirk[] = Object.values(QUIRK);

/** Traits that nobody has together. */
const OPPOSITES: readonly (readonly [Trait, Trait])[] = [
  [TRAIT.bolts, TRAIT.standsFirm],
  [TRAIT.bolts, TRAIT.calm],
  [TRAIT.bolts, TRAIT.leisurely],
  [TRAIT.huffs, TRAIT.calm],
  [TRAIT.staysCurled, TRAIT.uncurlsSoon],
  [TRAIT.staysCurled, TRAIT.curious],
  [TRAIT.staysCurled, TRAIT.standsFirm],
  [TRAIT.climber, TRAIT.grounded],
  [TRAIT.climber, TRAIT.clumsy],
  [TRAIT.shoves, TRAIT.careful],
  [TRAIT.shoves, TRAIT.calm],
  [TRAIT.careful, TRAIT.clumsy],
  [TRAIT.gourmet, TRAIT.greedy],
  [TRAIT.sleepy, TRAIT.lively],
  [TRAIT.leisurely, TRAIT.lively],
  [TRAIT.calm, TRAIT.lively],
  [TRAIT.calm, TRAIT.noisy],
];

/** Whether one hedgehog can have both: they differ and don't contradict each other. */
export const goTogether = (one: Trait, other: Trait): boolean =>
  one !== other && !OPPOSITES.some((pair) => pair.includes(one) && pair.includes(other));

/** Chance for each trait of a hoglet that it comes from a parent. */
const INHERITED = 0.5;

/** `ofParents`: the traits of both parents, or nothing for a hedgehog whose parents nobody knows. */
export function drawTraits(ofParents: readonly Trait[] = []): [Trait, Trait] {
  const first = drawTrait(ofParents, TRAITS);
  const matching = TRAITS.filter((trait) => goTogether(trait, first));
  return [first, drawTrait(ofParents, matching)];
}

function drawTrait(ofParents: readonly Trait[], possible: readonly Trait[]): Trait {
  const inheritable = ofParents.filter((trait) => possible.includes(trait));
  const isInherited = inheritable.length > 0 && Math.random() < INHERITED;
  return pick(isInherited ? inheritable : possible);
}

export const drawQuirk = (): Quirk => pick(QUIRKS);
