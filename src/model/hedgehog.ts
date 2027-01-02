// Persistent hedgehog records (what survives between nights).
import { drawQuirk, drawTraits } from './character';
import { everyone } from './kinship';
import { between, pick } from './numbers';
import type { GameState, HedgehogRecord } from './types';

// Names for new hedgehogs. The UI sets them from the current language (tr().hogNames);
// a name is kept once given, so a hedgehog keeps it when the language changes.
let namePool: string[] = [];

export function setNamePool(names: string[]): void {
  namePool = names;
}

export const MIN_WEIGHT = 100;
export const MAX_WEIGHT = 1500;
/**
 * What a hedgehog should weigh when winter begins, by the winters behind it; the last one goes for all older ones. For the
 * young it is the rule of thumb of the rescue centres. From the second autumn on it is the weight of an average build.
 */
const HIBERNATION_WEIGHT = [500, 750, 950];
/** How far a build can be from the average, up and down. */
export const FRAME_SPREAD = 0.15;
/** From this far from the average on, a hedgehog counts as small or large. */
const NOTICEABLE = 0.05;
/** The weight at which a hoglet leaves the nest. */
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

/** Its first winter is still ahead. */
export const isYoung = ({ winters }: Pick<HedgehogRecord, 'winters'>): boolean => winters === 0;

/** What this hedgehog should weigh when winter begins. */
export function hibernationWeight(hedgehog: Pick<HedgehogRecord, 'winters' | 'frame'>): number {
  if (isYoung(hedgehog)) return HIBERNATION_WEIGHT[0];
  const age = Math.min(hedgehog.winters, HIBERNATION_WEIGHT.length - 1);
  return Math.round(HIBERNATION_WEIGHT[age] * hedgehog.frame);
}

export type Build = 'small' | 'medium' | 'large';
export function buildOf({ frame }: HedgehogRecord): Build {
  if (frame < 1 - NOTICEABLE) return 'small';
  return frame > 1 + NOTICEABLE ? 'large' : 'medium';
}

// Hunger and thirst run from 0 (content) to 1. What a hedgehog does changes at these levels, and so does the word the player reads.
/** Hunts insects. */
export const HUNGRY = 0.25;
/** Also walks to a feeder. */
export const VERY_HUNGRY = 0.5;
/** Looks for water. Above it in the morning, the thirst does harm. */
export const THIRSTY = 0.6;
/** Gives up on a garden without water. */
export const PARCHED = 1;
/** For the words only: from here on it will soon give up. */
const VERY_THIRSTY = 0.85;

/** 0: content, 1: in need, 2: in great need. */
export type Need = 0 | 1 | 2;
export const foodNeed = (hunger: number): Need => needFrom(hunger, HUNGRY, VERY_HUNGRY);
export const waterNeed = (thirst: number): Need => needFrom(thirst, THIRSTY, VERY_THIRSTY);

function needFrom(level: number, need: number, greatNeed: number): Need {
  if (level > greatNeed) return 2;
  return level > need ? 1 : 0;
}

/** How badly a hedgehog suffers from the thirst it went to bed with, 0 to 1. */
export const dehydration = ({ thirst }: Pick<HedgehogRecord, 'thirst'>): number =>
  Math.max(0, (thirst - THIRSTY) / (1 - THIRSTY));

/** How much hungrier a hedgehog sets out that weighs next to nothing, compared with one that has reached its goal. */
const HUNGER_WHEN_THIN = 0.4;
/** What being thin adds to the hunger at dusk. Hoglets are spared: they are far from the goal because they are small. */
export const hungerFromWeight = (hedgehog: HedgehogRecord): number =>
  hedgehog.hoglet ? 0 : HUNGER_WHEN_THIN * Math.max(0, 1 - hedgehog.weight / hibernationWeight(hedgehog));

/** Grams burned in a night: more for a heavy hedgehog, and more the colder it is. */
export function nightlyLoss(weight: number, temperature: number, young = false): number {
  const cold = (BODY_TEMPERATURE - temperature) / (BODY_TEMPERATURE - REFERENCE_TEMPERATURE);
  const growth = young ? Math.max(1, weight / GROWTH_COST_FROM) : 1;
  return NIGHTLY_LOSS * (weight / 1000) ** LOSS_EXPONENT * cold * growth;
}

/** An average hedgehog in its second year. This year's young find as much food as it does. */
const USUAL_WEIGHT = HIBERNATION_WEIGHT[1];
/** The weight that the food elsewhere is enough for, as a multiple of the winter goal. */
const FOOD_FOR = 0.9;
/** How much more food than such a hedgehog this one finds in the same time: a large body eats more and walks further. */
export const foraging = (hedgehog: HedgehogRecord): number =>
  isYoung(hedgehog) ? 1 : (hibernationWeight(hedgehog) / USUAL_WEIGHT) ** LOSS_EXPONENT;

/**
 * Grams of food a hedgehog finds in a night outside the garden: what it would burn at 10 °C a little
 * below its winter goal. This year's young find more than their goal needs, because they have to grow. Lighter ones gain there and heavier ones lose. So few reach the goal without a good garden.
 */
export const foodElsewhere = (hedgehog: HedgehogRecord): number =>
  nightlyLoss(FOOD_FOR * USUAL_WEIGHT, REFERENCE_TEMPERATURE) * foraging(hedgehog);

function pickName(game: GameState): string {
  const unusedBy = (hedgehogs: HedgehogRecord[]): string[] => {
    const used = new Set(hedgehogs.map(({ name }) => name));
    return namePool.filter((name) => !used.has(name));
  };
  const neverUsed = unusedBy(everyone(game));
  if (neverUsed.length) return pick(neverUsed);
  const freeAgain = unusedBy(game.hedgehogs);
  if (freeAgain.length) return pick(freeAgain);
  if (!namePool.length) return `#${game.nextId}`;
  return `${pick(namePool)} ${game.nextId}`;
}

/** A build at random: average ones are the most common. */
const randomFrame = (): number => 1 + FRAME_SPREAD * (Math.random() + Math.random() - 1);
/** Half from the parents, half by chance, so that siblings differ. */
export const inheritedFrame = (mother: HedgehogRecord, father: HedgehogRecord): number =>
  ((mother.frame + father.frame) / 2 + randomFrame()) / 2;

/** Of those that have survived a winter, this share survives the next one too. Few hedgehogs get old. */
const GETS_OLDER = 0.5;
const OLDEST_NEWCOMER = 7;
function randomWinters(): number {
  let winters = 1;
  while (winters < OLDEST_NEWCOMER && Math.random() < GETS_OLDER) winters++;
  return winters;
}

/** A newcomer's weight if it is young or in its second year, at least and at most. Older ones weigh more. */
const NEWCOMER_WEIGHT = [380, 620];
const OLDER_NEWCOMER = 1.5;

function newcomerWeight(winters: number, frame: number): number {
  const weight = between(NEWCOMER_WEIGHT);
  if (winters === 0) return Math.round(weight);
  return Math.round(weight * ((winters > 1 ? OLDER_NEWCOMER : 1) * frame));
}

/** The loads of a hedgehog nobody has met before, at most. Worms are common in the wild. */
const NEWCOMER_WORMS = 0.45;
const NEWCOMER_GERMS = 0.15;

/** What isn't given is drawn at random. */
export function newHedgehog(
  game: GameState,
  given: Partial<
    Pick<
      HedgehogRecord,
      'weight' | 'nest' | 'hoglet' | 'winters' | 'frame' | 'mother' | 'father' | 'traits' | 'worms' | 'germs'
    >
  > = {},
): HedgehogRecord {
  const winters = given.winters ?? (given.hoglet ? 0 : randomWinters());
  const frame = given.frame ?? randomFrame();
  return {
    id: game.nextId++,
    name: pickName(game),
    sex: Math.random() < 0.5 ? 'f' : 'm',
    weight: newcomerWeight(winters, frame),
    visits: 0,
    nest: null,
    hoglet: false,
    winters,
    frame,
    mother: null,
    father: null,
    hadLitter: false,
    mate: null,
    awayNights: 0,
    worms: Math.random() * NEWCOMER_WORMS,
    germs: Math.random() * NEWCOMER_GERMS,
    poison: 0,
    thirst: 0,
    firstSeen: game.night,
    firstYear: game.year,
    weights: [],
    seed: Math.random(),
    traits: drawTraits(),
    quirk: drawQuirk(),
    last: null,
    ...given,
  };
}

/**
 * The hedgehogs as the list shows them: residents before visitors, each in the order they first came. Hoglets stand
 * right after their mother, in one group with her; everyone else is a group of one. Grown young are on their own.
 */
export function hogGroups(hedgehogs: readonly HedgehogRecord[]): HedgehogRecord[][] {
  // Only grown ones count as mothers: an imported file may name any, and everyone must be listed exactly once.
  const mothers = new Set(hedgehogs.filter(({ hoglet }) => !hoglet).map(({ id }) => id));
  const hasMother = ({ hoglet, mother }: HedgehogRecord): boolean => hoglet && mother !== null && mothers.has(mother);
  const sorted = [...hedgehogs].sort((one, other) => Number(!!other.nest) - Number(!!one.nest) || one.id - other.id);
  const young = sorted.filter(hasMother);
  return sorted
    .filter((hedgehog) => !hasMother(hedgehog))
    .map((hedgehog) => [hedgehog, ...young.filter(({ mother }) => mother === hedgehog.id)]);
}
