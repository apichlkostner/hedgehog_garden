// Persistent hedgehog records (what survives between nights).
import type { GameState, HedgehogRecord } from './types';

// Names for new hedgehogs. The UI sets them from the current language (tr().hogNames);
// a name is kept once given, so a hedgehog keeps it when the language changes.
let namePool: string[] = [];

export function setNamePool(names: string[]): void {
  namePool = names;
}

export const MIN_WEIGHT = 100;
export const MAX_WEIGHT = 1500;
/** What a hedgehog should weigh when winter begins. The young make it through with less. */
export const YOUNG_HIBERNATION_WEIGHT = 500;
export const ADULT_HIBERNATION_WEIGHT = 800;
export const ADULT_WEIGHT = 450;
/**
 * A hoglet's weight on its first night out, at about 25 days: this, or up to HOGLET_WEIGHT_SPREAD more.
 * The game leaves out the weeks before, so a litter is announced at this age.
 */
export const HOGLET_WEIGHT = 120;
export const HOGLET_WEIGHT_SPREAD = 40;
/** Hoglets below this weight are still nursed. The rescue centre feeds them up to it. */
export const WEANED_WEIGHT = 300;
/** Up to this weight a hoglet follows its mother at night. Then it goes out alone, from the same nest. */
export const INDEPENDENT_WEIGHT = 350;

/** Grams a hedgehog of 1,000 g burns in a night at REFERENCE_TEMPERATURE. */
const NIGHTLY_LOSS = 90;
const REFERENCE_TEMPERATURE = 10;
const BODY_TEMPERATURE = 35;
/** Energy use grows more slowly than weight (Kleiber's law): small animals lose more per gram. */
const LOSS_EXPONENT = 0.75;

/**
 * Above this weight, this year's young burn more than adults, in step with their weight. A game rule:
 * it keeps them below about 700 g in their first autumn without slowing down the small ones.
 */
const GROWTH_COST_FROM = 500;

export const hibernationWeight = (r: HedgehogRecord): number =>
  r.bornThisYear ? YOUNG_HIBERNATION_WEIGHT : ADULT_HIBERNATION_WEIGHT;

/** Grams burned in a night: more for a heavy hedgehog, and more the colder it is. */
export function nightlyLoss(weight: number, temperature: number, bornThisYear = false): number {
  const cold = (BODY_TEMPERATURE - temperature) / (BODY_TEMPERATURE - REFERENCE_TEMPERATURE);
  const growth = bornThisYear ? Math.max(1, weight / GROWTH_COST_FROM) : 1;
  return NIGHTLY_LOSS * (weight / 1000) ** LOSS_EXPONENT * cold * growth;
}

/**
 * Grams of food a hedgehog finds in a night outside the garden: what one of 800 g burns at
 * 10 °C. Lighter ones gain there and heavier ones lose.
 */
export const FOOD_ELSEWHERE = nightlyLoss(800, REFERENCE_TEMPERATURE);

function pickName(game: GameState): string {
  const used = new Set(game.hedgehogs.map((h) => h.name));
  const free = namePool.filter((n) => !used.has(n));
  if (free.length) return free[Math.floor(Math.random() * free.length)];
  if (!namePool.length) return `#${game.nextId}`;
  return `${namePool[Math.floor(Math.random() * namePool.length)]} ${game.nextId}`;
}

/** The loads of a hedgehog nobody has met before, at most. Worms are common in the wild. */
const NEWCOMER_WORMS = 0.45;
const NEWCOMER_GERMS = 0.15;

export function newHedgehog(
  game: GameState,
  opts: { weight?: number; nest?: string | null; hoglet?: boolean; bornThisYear?: boolean; mother?: number | null; worms?: number; germs?: number } = {},
): HedgehogRecord {
  return {
    id: game.nextId++,
    name: pickName(game),
    sex: Math.random() < 0.5 ? 'f' : 'm',
    weight: opts.weight ?? Math.round(380 + Math.random() * 240),
    visits: 0,
    nest: opts.nest ?? null,
    hoglet: !!opts.hoglet,
    bornThisYear: opts.bornThisYear ?? !!opts.hoglet,
    mother: opts.mother ?? null,
    hadLitter: false,
    awayNights: 0,
    worms: opts.worms ?? Math.random() * NEWCOMER_WORMS,
    germs: opts.germs ?? Math.random() * NEWCOMER_GERMS,
    firstSeen: game.night,
    last: null,
  };
}

/**
 * The hedgehogs as the list shows them: residents before visitors, each in the order they first came. Hoglets stand
 * right after their mother, in one group with her; everyone else is a group of one. Grown young are on their own.
 */
export function hogGroups(hogs: readonly HedgehogRecord[]): HedgehogRecord[][] {
  // Only grown ones count as mothers: an imported file may name any, and everyone must be listed exactly once.
  const mothers = new Set(hogs.filter((r) => !r.hoglet).map((r) => r.id));
  const withMother = (r: HedgehogRecord): boolean => r.hoglet && r.mother !== null && mothers.has(r.mother);
  const sorted = [...hogs].sort((a, b) => Number(!!b.nest) - Number(!!a.nest) || a.id - b.id);
  return sorted.filter((r) => !withMother(r))
    .map((r) => [r, ...sorted.filter((y) => withMother(y) && y.mother === r.id)]);
}
