// What a hedgehog is like: two traits, partly from its parents, and a quirk. Only for the player to read: nothing in the simulation
// depends on it. The texts are in the dictionaries (src/lang/).
import { pick } from './numbers';

export const TRAITS = [
  'bolts',
  'standsFirm',
  'huffs',
  'calm',
  'staysCurled',
  'uncurlsSoon',
  'climber',
  'grounded',
  'shoves',
  'careful',
  'curious',
  'gourmet',
  'greedy',
  'sleepy',
  'lively',
  'leisurely',
  'noisy',
  'stubborn',
  'clumsy',
] as const;
export type Trait = (typeof TRAITS)[number];

export const QUIRKS = [
  'sniffsTheWind',
  'rain',
  'earwigs',
  'leafOnSpines',
  'sneezes',
  'smacks',
  'sameWay',
  'secretPaths',
  'rustles',
  'flowers',
  'snores',
  'puddles',
  'compost',
  'watchesMower',
  'hides',
  'blackbird',
  'hearsBeetles',
  'sniffsTwice',
  'stretches',
  'sticks',
] as const;
export type Quirk = (typeof QUIRKS)[number];

/** Traits that nobody has together. */
const OPPOSITES: readonly (readonly [Trait, Trait])[] = [
  ['bolts', 'standsFirm'],
  ['bolts', 'calm'],
  ['bolts', 'leisurely'],
  ['huffs', 'calm'],
  ['staysCurled', 'uncurlsSoon'],
  ['staysCurled', 'curious'],
  ['staysCurled', 'standsFirm'],
  ['climber', 'grounded'],
  ['climber', 'clumsy'],
  ['shoves', 'careful'],
  ['shoves', 'calm'],
  ['careful', 'clumsy'],
  ['gourmet', 'greedy'],
  ['sleepy', 'lively'],
  ['leisurely', 'lively'],
  ['calm', 'lively'],
  ['calm', 'noisy'],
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

/** For hedgehogs from before there were characters. The same id always gives the same one. */
export function characterOfId(id: number): { traits: [Trait, Trait]; quirk: Quirk } {
  const first = TRAITS[(id * 7) % TRAITS.length];
  const matching = TRAITS.filter((trait) => goTogether(trait, first));
  return { traits: [first, matching[(id * 5) % matching.length]], quirk: QUIRKS[(id * 3) % QUIRKS.length] };
}
