// A new game, what a night does to it (endNight() and its steps), and what follows by day when the player makes the house safe or
// removes a nest.
import {
  DANGERS,
  addDangers,
  createGarden,
  houseDangers,
  isHedgehogFriendly,
  key,
  parseKey,
  tileAt,
} from '../model/garden';
import {
  ADULT_WEIGHT,
  HOGLET_WEIGHT,
  HOGLET_WEIGHT_SPREAD,
  MAX_WEIGHT,
  MIN_WEIGHT,
  WEANED_WEIGHT,
  dehydration,
  foodElsewhere,
  foraging,
  hibernationWeight,
  inheritedFrame,
  isYoung,
  newHedgehog,
  nightlyLoss,
} from '../model/hedgehog';
import { drawTraits } from '../model/character';
import { type Msg, msg } from '../model/messages';
import { findHedgehog } from '../model/kinship';
import { clamp } from '../model/numbers';
import { type IllnessNews, discharge, illnessLoss, inherited, spreadIllness } from './illness';
import { health } from '../model/health';
import type { DangerType, GameState, Garden, HedgehogRecord } from '../model/types';
import {
  NIGHTS_PER_MONTH,
  NIGHT_TEMPERATURE,
  SEASON_NIGHTS,
  drawTemperature,
  drawWeather,
  monthIndex,
} from './calendar';
import { finishFirstTasks } from './first-tasks';
import { regrowInsects } from './insect-population';
import type { Actor } from './actor';
import type { Night } from './night';
import { type SeasonSummary, endSeason } from './season-end';

/** What a player has at the start: enough for the first few items. */
const START_COINS = 60;

/** Chance per night that a mother who is ready has her litter. Most come in August and September. */
const LITTER_CHANCE = [0, 0, 0.03, 0.06, 0.35, 0.35, 0, 0];

/** Grams a hedgehog gains per insect and per meal at a feeder. */
const BUG_GRAMS = 25;
const MEAL_GRAMS = 60;
/**
 * Grams a hoglet that is still nursed gains from its mother's milk per night. Tuned: a family searches
 * one small area together, so without milk most of the young would be too light for the winter.
 */
const MILK_GRAMS = 85;
/**
 * Grams a hedgehog that visits also finds in other gardens, for a whole night there. Tuned: less than foodElsewhere(), so that
 * it matters what this garden offers.
 */
const FOOD_ON_THE_WAY = 60;
/** How much better or worse than usual a night outside the garden can go, in grams. */
const LUCK_ELSEWHERE = 10;

/** The share of her own winter goal that a mother must weigh to have a litter, and what it costs her in grams. */
const MOTHER_SHAPE = 0.95;
const LITTER_COST = 120;
/** From mating to the birth: about 35 days in nature. */
const PREGNANCY_NIGHTS = NIGHTS_PER_MONTH;
/** How many hoglets a litter has, at least and at most. */
const LITTER_SIZE = [2, 4];
/** June and July: grown males are on their feet for females in other gardens too, and burn this much more. */
const MATING_MONTHS = [2, 3];
const MATING_COST = 1.08;

/** The share of its thirst that a dry night in other gardens quenches, and what is left of that for one that only found water after a long search. */
const WATER_ELSEWHERE = 0.6;
const FOUND_LATE = 0.25;
/** The share of its weight that the worst thirst costs in a night. */
const THIRST_LOSS = 0.08;

/** Coins for a visit, and on top of them for one that ends well fed, for one that found water, and for one that moves in. */
const VISIT_COINS = 2;
const WELL_FED_COINS = 2;
const DRANK_COINS = 1;
const RESIDENT_COINS = 8;
/** Below this hunger a hedgehog counts as well fed. */
const WELL_FED = 0.45;
/** For a visit that ended early because there was no water, instead of all these. */
const THIRSTY_COINS = 1;
/** Coins for each hoglet born. */
const HOGLET_COINS = 5;

/** From this many quarrels in a night on, the morning report recommends feeders far apart and natural food. */
const MANY_QUARRELS = 2;

/** What one drone flight costs the player. More than a fix, so that prevention pays. */
const DRONE_COST = 15;
/** How long a rescued hedgehog stays at the rescue centre: a month. */
export const RESCUE_NIGHTS = NIGHTS_PER_MONTH;
/** The same for one that lay ill in the garden and was overlooked by the player. */
const OVERLOOKED_NIGHTS = 2 * RESCUE_NIGHTS;

/** How long one that was rescued tonight stays at the centre. Hoglets stay at least as long as their mother. */
export function nightsAtCentre(patient: Actor, actors: readonly Actor[]): number {
  const mother = patient.rec.hoglet && actors.find((actor) => actor.rec.id === patient.rec.mother);
  const overlooked = patient.rescued === 'sick' || (mother && mother.rescued === 'sick');
  return overlooked ? OVERLOOKED_NIGHTS : RESCUE_NIGHTS;
}

export interface VisitorSummary {
  name: string;
  ate: number;
  bowls: number;
  drank: boolean;
  weight: number;
  delta: number;
  hoglet: boolean;
}

export interface NightReport {
  /** The night that just ended, counted from 1. */
  night: number;
  visitors: VisitorSummary[];
  lines: Msg[];
  /** Earned by visits and litters. Leaves out what the drone cost and the bonus in November. */
  coins: number;
  /** What to expect of the next night's weather. Null if it is mild, or if the winter comes first. */
  forecast: Msg | null;
  seasonEnd: SeasonSummary | null;
}

export function newGame(): GameState {
  const garden = createGarden();
  addDangers(garden);
  return {
    version: 1,
    garden,
    coins: START_COINS,
    night: 0,
    year: 1,
    temperature: NIGHT_TEMPERATURE[0],
    weather: 'mild',
    dryNights: 0,
    knownAccidents: [],
    firstTasksDone: false,
    hedgehogs: [],
    former: [],
    nextId: 1,
    log: [],
  };
}

/** What the player gets for the last danger of the house: a little more than all its fixes cost. */
const SAFE_HOUSE_COINS = 15;

/**
 * Pays the player if the house has just become safe. `before` is what houseDangers() said before the last change. Happens only
 * once in a garden, without anything to remember, because the house's dangers don't come back.
 */
export function rewardSafeHouse(game: GameState, before: ReturnType<typeof houseDangers>): Msg | null {
  const now = houseDangers(game.garden);
  if (!before || !now) return null;
  const wasSafe = before.done === before.total;
  const isSafeNow = now.done >= now.total;
  if (wasSafe || !isSafeNow) return null;
  game.coins += SAFE_HOUSE_COINS;
  return msg('houseSafe', { coins: SAFE_HOUSE_COINS, plaque: isHedgehogFriendly(game.garden) });
}

/** Residents of a nest that was removed during the day lose their home. */
export function evictResidents(game: GameState, x: number, y: number): HedgehogRecord[] {
  const nest = key(x, y);
  const evicted = game.hedgehogs.filter((hedgehog) => hedgehog.nest === nest);
  for (const hedgehog of evicted) hedgehog.nest = null;
  return evicted;
}

/** Grams that tonight costs this hedgehog. Its thirst must be the one of the morning. */
function nightCost(game: GameState, hedgehog: HedgehogRecord): number {
  const young = isYoung(hedgehog);
  const mating = hedgehog.sex === 'm' && !young && MATING_MONTHS.includes(monthIndex(game));
  const usual = nightlyLoss(hedgehog.weight, game.temperature, young) * (mating ? MATING_COST : 1);
  return usual + illnessLoss(hedgehog) + THIRST_LOSS * dehydration(hedgehog) * hedgehog.weight;
}

/** The thirst left after a night, of which it spent the share `elsewhere` outside. Only dry nights leave one: on others there is dew, and a puddle somewhere. */
const thirstLeft = (game: GameState, thirst: number, elsewhere: number): number =>
  game.weather === 'dry' ? thirst * (1 - WATER_ELSEWHERE * elsewhere) : 0;

/** The thirst a hedgehog that was here takes to bed. One that drank here knows where the water is, and drinks again before dawn. */
function thirstAtDawn(game: GameState, visitor: Actor): number {
  if (visitor.drank || visitor.rescued) return 0;
  const searchedLong = visitor.leftThirsty && visitor.leavesGarden;
  return thirstLeft(game, visitor.thirst, searchedLong ? FOUND_LATE : visitor.elsewhere);
}

/** Adds what the night brought and takes what it cost. Returns the change before the limits of the weight. */
function changeWeight(game: GameState, hedgehog: HedgehogRecord, gain: number): number {
  // "+ 0" turns a rounded -0 into 0: a save can't hold -0.
  const delta = Math.round(gain - nightCost(game, hedgehog)) + 0;
  hedgehog.weight = clamp(hedgehog.weight + delta, MIN_WEIGHT, MAX_WEIGHT);
  return delta;
}

/**
 * Apply the results of a night and return the morning report. The steps return what happened, and only this function makes the
 * lines of the report from it.
 */
export function endNight(game: GameState, night: Night): NightReport {
  const lines: Msg[] = [];

  const visitors = night.actors.filter((actor) => actor.appeared);
  const visitorIds = new Set(visitors.map((visitor) => visitor.rec.id));
  for (const visitor of visitors) applyVisit(game, visitor, visitorIds);
  lines.push(...visitors.filter(movedIn).map((visitor) => movedInMessage(game.garden, visitor.rec)));

  // Not only visitors: the drone also fetches hoglets that had not come out yet.
  const rescued = night.actors.filter((actor) => actor.rescued);
  // Before spendNightElsewhere(), which must not count tonight as one of their nights at the centre
  const admittedIds = admitToCentre(game, night, rescued);
  const back = spendNightElsewhere(game, visitorIds, admittedIds);
  back.forEach(discharge);
  if (back.length) lines.push(backMessage(back));

  // After the weights, which decide how well a hedgehog fights off what it caught.
  const illnessNews = spreadIllness(game, night);
  // After spreadIllness(): tonight they were still hoglets, which are better protected
  lines.push(...growUp(game).map(({ name, weight }) => msg('grownUp', { name, weight })));

  rememberMates(game, night);
  const litters = bearLitters(game);
  lines.push(...litters.map((litter) => msg('litter', litter)));

  if (night.quarrels >= MANY_QUARRELS) lines.push(msg('quarrels', { count: night.quarrels }));

  // Not on the last morning: the winter follows at once, and endSeason() sees to the sick.
  if (game.night + 1 < SEASON_NIGHTS) lines.push(...illnessMessages(illnessNews));

  const [dying] = regrowInsects(game.garden, night.eaten);
  if (dying) lines.push(msg('insectsDying', { item: dying }));

  const coins = sum(visitors.map(visitCoins)) + sum(litters.map(({ names }) => HOGLET_COINS * names.length));
  game.coins += coins;
  // After tonight's coins, since they may pay for the drone
  lines.push(...payRescues(game, rescued).map(rescueMessage));
  for (const hedgehog of game.hedgehogs) hedgehog.weights.push(hedgehog.weight); // before the winter changes them
  game.night++;
  const tasksDone = finishFirstTasks(game);
  if (tasksDone) lines.push(tasksDone);

  const report: NightReport = {
    night: game.night,
    visitors: visitors.map(summarizeVisit), // before endSeason() changes the weights
    lines,
    coins,
    forecast: null,
    seasonEnd: null,
  };
  if (game.night >= SEASON_NIGHTS) report.seasonEnd = endSeason(game);
  // After endSeason(), so that a new year starts in April.
  game.temperature = drawTemperature(game);
  drawWeather(game);
  if (game.weather !== 'mild' && !report.seasonEnd) report.forecast = msg('forecast', { weather: game.weather });
  return report;
}

const sum = (values: number[]): number => values.reduce((total, value) => total + value, 0);

const backMessage = (back: HedgehogRecord[]): Msg =>
  back.length === 1
    ? msg('backAgain', { name: back[0].name })
    : msg('allBackAgain', { names: back.map((hedgehog) => hedgehog.name) });

function illnessMessages({ ailing, feederDirty }: IllnessNews): Msg[] {
  const messages = ailing.map(({ name, health: state, illness }) =>
    msg(state === 'sick' ? 'fellIll' : 'signs', { name, illness }),
  );
  return feederDirty ? [...messages, msg('feederDirty', {})] : messages;
}

/** What a night in the garden does to a hedgehog: thirst, weight, and what the list shows of its last visit. */
function applyVisit(game: GameState, visitor: Actor, visitorIds: ReadonlySet<number>): void {
  const { rec: hedgehog, ate, bowls, drank } = visitor;
  hedgehog.visits++;
  const motherIsHere = hedgehog.mother !== null && visitorIds.has(hedgehog.mother);
  const nursed = hedgehog.hoglet && hedgehog.weight < WEANED_WEIGHT && motherIsHere;
  const eatenHere = ate * BUG_GRAMS + bowls * MEAL_GRAMS;
  const milk = nursed ? MILK_GRAMS : 0;
  const eatenElsewhere = visitor.elsewhere * FOOD_ON_THE_WAY * foraging(hedgehog);
  hedgehog.thirst = nursed ? 0 : thirstAtDawn(game, visitor);
  const delta = changeWeight(game, hedgehog, eatenHere + milk + eatenElsewhere);
  hedgehog.last = { ate, bowls, drank, delta };
}

const movedIn = (visitor: Actor): boolean => visitor.newResident && !visitor.rescued && !visitor.leftThirsty;

function movedInMessage(garden: Garden, hedgehog: HedgehogRecord): Msg {
  const nest = tileAt(garden, ...parseKey(hedgehog.nest!))!; // a new resident has a nest
  return msg('movedIn', { name: hedgehog.name, item: nest.type });
}

/** Coins reward hedgehogs that went home, so a rescued one brings none. */
function visitCoins(visitor: Actor): number {
  if (visitor.rescued) return 0;
  if (visitor.leftThirsty) return THIRSTY_COINS;
  let coins = VISIT_COINS;
  if (visitor.hunger < WELL_FED) coins += WELL_FED_COINS;
  if (visitor.drank) coins += DRANK_COINS;
  if (movedIn(visitor)) coins += RESIDENT_COINS;
  return coins;
}

const summarizeVisit = ({ rec: hedgehog, ate, bowls, drank }: Actor): VisitorSummary => ({
  name: hedgehog.name,
  ate,
  bowls,
  drank,
  weight: hedgehog.weight,
  delta: hedgehog.last!.delta, // set by applyVisit()
  hoglet: hedgehog.hoglet,
});

/**
 * Decides how long the hedgehogs rescued tonight stay at the centre. A hoglet that is there already, after an accident of its own,
 * stays until its mother goes home too. Returns the ids of all these.
 */
function admitToCentre(game: GameState, night: Night, rescued: Actor[]): Set<number> {
  const rescuedById = new Map(rescued.map((actor) => [actor.rec.id, actor]));
  const alreadyThere = game.hedgehogs.filter((hedgehog) => hedgehog.hoglet && hedgehog.awayNights);
  const admitted = new Set(rescuedById.keys());

  for (const actor of rescued) actor.rec.awayNights = nightsAtCentre(actor, night.actors);
  for (const hoglet of alreadyThere) {
    const mother = hoglet.mother !== null && rescuedById.get(hoglet.mother);
    if (!mother) continue;
    hoglet.awayNights = Math.max(hoglet.awayNights, nightsAtCentre(mother, night.actors));
    admitted.add(hoglet.id);
  }
  return admitted;
}

/**
 * The night of the hedgehogs that did not visit: at the rescue centre, or fending for themselves, less well than in a good garden.
 * Returns those that come back from the centre.
 */
function spendNightElsewhere(
  game: GameState,
  visitorIds: ReadonlySet<number>,
  admittedIds: ReadonlySet<number>,
): HedgehogRecord[] {
  const back: HedgehogRecord[] = [];
  for (const hedgehog of game.hedgehogs) {
    if (visitorIds.has(hedgehog.id)) continue;
    hedgehog.last = null;
    if (admittedIds.has(hedgehog.id)) continue; // their nights at the centre begin tomorrow
    if (hedgehog.awayNights) {
      // Cared for at the rescue centre: the weight stays as it is.
      hedgehog.awayNights--;
      if (hedgehog.awayNights === 0) back.push(hedgehog);
      continue;
    }
    const luck = (Math.random() * 2 - 1) * LUCK_ELSEWHERE;
    hedgehog.thirst = thirstLeft(game, hedgehog.thirst, 1);
    changeWeight(game, hedgehog, foodElsewhere(hedgehog) + luck);
  }
  return back;
}

/** Hoglets that are heavy enough leave their mother's nest. Returns them. */
function growUp(game: GameState): HedgehogRecord[] {
  const grown = game.hedgehogs.filter(
    (hedgehog) => hedgehog.hoglet && !hedgehog.awayNights && hedgehog.weight >= ADULT_WEIGHT,
  );
  for (const hedgehog of grown) {
    hedgehog.hoglet = false;
    hedgehog.nest = null;
  }
  return grown;
}

function rememberMates(game: GameState, night: Night): void {
  for (const { mother, father } of night.matings) mother.mate = { id: father.id, night: game.night };
}

/** The father of the litter that is due now. Null if she hasn't mated this year, or not long enough ago. */
function expectedFather(game: GameState, { mate }: HedgehogRecord): HedgehogRecord | null {
  const isDue = mate !== null && game.night - mate.night >= PREGNANCY_NIGHTS;
  return isDue ? findHedgehog(game, mate.id) : null;
}

/** Whether she is well fed and lives in a hedgehog house, without a litter this year. */
function canHaveLitter(garden: Garden, hedgehog: HedgehogRecord): boolean {
  if (hedgehog.sex !== 'f' || hedgehog.hoglet || isYoung(hedgehog) || hedgehog.hadLitter) return false;
  if (hedgehog.awayNights || health(hedgehog) === 'sick') return false;
  if (hedgehog.weight < MOTHER_SHAPE * hibernationWeight(hedgehog)) return false;
  return hedgehog.nest !== null && tileAt(garden, ...parseKey(hedgehog.nest))?.type === 'house';
}

/** Lets mothers have their young, by the chance of the month. Returns the names of each litter. */
function bearLitters(game: GameState): { mother: string; father: string; names: string[] }[] {
  const chance = LITTER_CHANCE[monthIndex(game)];
  if (!chance) return [];
  const mothers = game.hedgehogs.filter((hedgehog) => canHaveLitter(game.garden, hedgehog));
  const litters: { mother: string; father: string; names: string[] }[] = [];
  for (const mother of mothers) {
    const father = expectedFather(game, mother);
    if (!father || Math.random() >= chance) continue;
    mother.hadLitter = true;
    mother.weight -= LITTER_COST;
    const [least, most] = LITTER_SIZE;
    const size = least + Math.floor(Math.random() * (most - least + 1));
    const hoglets = Array.from({ length: size }, () => addHoglet(game, mother, father));
    litters.push({ mother: mother.name, father: father.name, names: hoglets.map((hoglet) => hoglet.name) });
  }
  return litters;
}

function addHoglet(game: GameState, mother: HedgehogRecord, father: HedgehogRecord): HedgehogRecord {
  const hoglet = newHedgehog(game, {
    weight: HOGLET_WEIGHT + Math.round(Math.random() * HOGLET_WEIGHT_SPREAD),
    hoglet: true,
    mother: mother.id,
    father: father.id,
    nest: mother.nest,
    frame: inheritedFrame(mother, father),
    traits: drawTraits([...mother.traits, ...father.traits]),
    ...inherited(mother),
  });
  game.hedgehogs.push(hoglet);
  return hoglet;
}

/** Flights of the drone for one reason, and what the player paid for them. */
interface Rescue {
  /** An accident at a danger, or lying ill in the garden. */
  reason: DangerType | 'sick';
  names: string[];
  coins: number;
  /** It was the first night with an accident at this danger. */
  free: boolean;
  /** Set if this was the flight for the hoglets left in the nest: her name. `reason` is then what happened to her. */
  mother?: string;
}

/**
 * One flight for each hedgehog that had an accident or lay ill in the garden, and one for each family of hoglets left in a nest. The first night with an
 * accident at a danger is free: the game doesn't tell the player about its dangers, so the accident is how they may learn of one.
 */
function payRescues(game: GameState, rescued: Actor[]): Rescue[] {
  const rescues: Rescue[] = [];
  const freeDangers = DANGERS.filter(
    (danger) => !game.knownAccidents.includes(danger) && rescued.some((actor) => actor.rescued === danger),
  );
  game.knownAccidents.push(...freeDangers);

  const fly = (reason: Rescue['reason'], passengers: Actor[], flights: number, mother?: string): void => {
    if (!passengers.length) return;
    const free = reason !== 'sick' && freeDangers.includes(reason);
    // The drone always comes, even if the player can't pay all of it.
    const coins = free ? 0 : Math.min(game.coins, DRONE_COST * flights);
    game.coins -= coins;
    rescues.push({ reason, names: passengers.map((actor) => actor.rec.name), coins, free, mother });
  };

  for (const reason of [...DANGERS, 'sick'] as const) {
    const patients = rescued.filter((actor) => actor.rescued === reason);
    fly(reason, patients, patients.length);
  }
  for (const { rec: mother, rescued: reason } of rescued) {
    if (!reason || reason === 'nest') continue;
    const young = rescued.filter((actor) => actor.rescued === 'nest' && actor.rec.mother === mother.id);
    fly(reason, young, 1, mother.name);
  }
  return rescues;
}

function rescueMessage({ reason, names, coins, free, mother }: Rescue): Msg {
  if (mother !== undefined) return msg('youngRescue', { mother, names, coins, ...(free && { free }) });
  if (reason === 'sick') return msg('sickRescue', { names, coins });
  return msg('droneRescue', { names, coins, danger: reason, ...(free && { nextCost: DRONE_COST }) });
}
