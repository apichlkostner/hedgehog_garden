// Game state, season calendar, end-of-night bookkeeping and reading saves.
import {
  DANGERS,
  addDangers,
  canFix,
  createGarden,
  findTiles,
  houseDangers,
  insectCapacity,
  insectsLeft,
  isHedgehogFriendly,
  key,
  parseKey,
  poisonedTiles,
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
import { type GameDate, type Msg, msg } from '../model/messages';
import { discharge, illnessLoss, inherited, overwinter, spreadIllness } from './illness';
import { health } from '../model/health';
import type { Actor, Night, PreyActivity, PreyKind } from './night';
import type { GameState, Garden, HedgehogRecord, Tile, TileType, Weather } from '../model/types';

/** Insect multiplier per month of the season, April to November. */
const INSECT_SEASON = [0.7, 0.9, 1.1, 1.2, 1.2, 1.0, 0.8, 0.6];
/** Average night temperature in °C, April to November, and how far a night can be from it. */
const NIGHT_TEMPERATURE = [4, 8, 12, 14, 13, 10, 6, 2];
const TEMPERATURE_SPREAD = 4;

export const WEATHERS: Weather[] = ['mild', 'rain', 'dry'];
/** Chance per night of rain, and that a dry spell begins, April to November. */
const RAIN_CHANCE = [0.3, 0.3, 0.3, 0.3, 0.3, 0.25, 0.3, 0.3];
const DRY_CHANCE = [0.05, 0.05, 0.08, 0.2, 0.2, 0.12, 0, 0];
/** How many nights a dry spell lasts, at least and at most. */
const DRY_SPELL = [2, 4];
export const MAX_DRY_NIGHTS = DRY_SPELL[1];
/** Prey that needs a wet ground, and how active it is in each weather. The rest of the prey cares less. */
const MOIST_PREY: PreyKind[] = ['worm', 'slug'];
const MOIST_ACTIVITY: Record<Weather, number> = { mild: 1, rain: 2.5, dry: 0.1 };
const OTHER_ACTIVITY: Record<Weather, number> = { mild: 1, rain: 0.9, dry: 0.85 };
/** How much less active prey is per °C that a night is colder than usual in its month. */
const COLD_MOIST = 0.02;
const COLD_OTHER = 0.1;
/** Chance per night that a mother who is ready has her litter. Most come in August and September. */
const LITTER_CHANCE = [0, 0, 0.03, 0.06, 0.35, 0.35, 0, 0];
export const SEASON_MONTHS = INSECT_SEASON.length;
export const NIGHTS_PER_MONTH = 3;
export const SEASON_NIGHTS = SEASON_MONTHS * NIGHTS_PER_MONTH;

/** Insects breeding: growth per night of a small population. It slows as the tile fills up. */
const INSECT_GROWTH = 0.3;
/** Insects moving in from next door: the share of the free space filled per night. */
const INSECT_SETTLING = 0.03;
/** The share of the insects that slug pellets nearby kill per night. */
const PELLET_LOSS = 0.3;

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

/** From this month on (September), a light hedgehog nobody has seen before was born this year. */
const YOUNG_NEWCOMERS_FROM = 5;
export const newcomersAreYoung = (night: number): boolean => night >= YOUNG_NEWCOMERS_FROM * NIGHTS_PER_MONTH;

/** The share of her own winter goal that a mother must weigh to have a litter, and what it costs her in grams. */
const MOTHER_SHAPE = 0.95;
const LITTER_COST = 120;
/** How many hoglets a litter has, at least and at most. */
const LITTER_SIZE = [2, 4];
/** June and July: grown males look for females instead of food, and burn this much more. */
const MATING_MONTHS = [2, 3];
const MATING_COST = 1.15;

/** The share of its thirst that a dry night in other gardens quenches, and what is left of that for one that only found water after a long search. */
const WATER_ELSEWHERE = 0.6;
const FOUND_LATE = 0.25;
/** The share of its weight that the worst thirst costs in a night. */
const THIRST_LOSS = 0.08;

/** The share of its weight a hedgehog loses during hibernation. */
const WINTER_LOSS = 0.25;

/** Coins for a visit, and on top of them for one that ends well fed, for one that found water, and for one that moves in. */
const VISIT_COINS = 2;
const WELL_FED_COINS = 2;
const DRANK_COINS = 1;
const RESIDENT_COINS = 8;
/** Below this hunger a hedgehog counts as well fed. */
const WELL_FED = 0.45;
/** For a visit that ended early because there was no water, instead of all these. */
const THIRSTY_COINS = 1;
/** Coins for each hoglet born, and in November for each hedgehog that is ready for the winter. */
const HOGLET_COINS = 5;
const READY_COINS = 10;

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

export interface NightReport {
  /** The night that just ended, counted from 1. */
  night: number;
  visitors: VisitorSummary[];
  lines: Msg[];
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
    coins: 60,
    night: 0,
    year: 1,
    temperature: NIGHT_TEMPERATURE[0],
    weather: 'mild',
    dryNights: 0,
    knownAccidents: [],
    hedgehogs: [],
    nextId: 1,
    log: [],
  };
}

export const monthIndex = (game: GameState): number =>
  Math.min(SEASON_MONTHS - 1, Math.floor(game.night / NIGHTS_PER_MONTH));
export const averageTemperature = (game: GameState): number => NIGHT_TEMPERATURE[monthIndex(game)];

/** A random temperature for the coming night, in whole degrees around the month's average. */
const drawTemperature = (game: GameState): number =>
  averageTemperature(game) + Math.round((Math.random() * 2 - 1) * TEMPERATURE_SPREAD);

/** The weather of the coming night. A dry spell lasts for some nights, and then something else follows. */
function drawWeather(game: GameState): void {
  if (game.dryNights > 1) {
    game.dryNights--;
    return;
  }
  const month = monthIndex(game);
  const dryChance = game.weather === 'dry' ? 0 : DRY_CHANCE[month];
  const luck = Math.random();
  if (luck < dryChance) game.weather = 'dry';
  else if (luck < dryChance + RAIN_CHANCE[month]) game.weather = 'rain';
  else game.weather = 'mild';
  const [least, most] = DRY_SPELL;
  game.dryNights = game.weather === 'dry' ? least + Math.floor(Math.random() * (most - least + 1)) : 0;
}

/** How active each kind of prey is in the coming night: from the month, the weather, and how cold it is for the month. */
export function preyActivity(game: GameState): PreyActivity {
  const cold = Math.max(0, averageTemperature(game) - game.temperature);
  const at = (kind: PreyKind): number => {
    const moist = MOIST_PREY.includes(kind);
    return (
      INSECT_SEASON[monthIndex(game)] *
      (moist ? MOIST_ACTIVITY : OTHER_ACTIVITY)[game.weather] *
      Math.max(0, 1 - cold * (moist ? COLD_MOIST : COLD_OTHER))
    );
  };
  return {
    worm: at('worm'),
    slug: at('slug'),
    beetle: at('beetle'),
    caterpillar: at('caterpillar'),
    woodlouse: at('woodlouse'),
    earwig: at('earwig'),
  };
}

export const gameDate = (game: GameState): GameDate => ({
  year: game.year,
  month: monthIndex(game),
  night: game.night + 1,
  nights: SEASON_NIGHTS,
});

const OLD_SAVE_WORMS = 0.2;
/** The age of a grown hedgehog in a save from before ages: the one with the lower goal, so that the update costs nobody a hedgehog. */
const OLD_SAVE_WINTERS = 1;

/** Reads a saved game and brings an old one up to date. Null if it can't be read. Storage is in saves.ts. */
export function parseGame(text: string): GameState | null {
  try {
    const game = JSON.parse(text) as GameState;
    if (game?.version !== 1) return null;
    updateOldGarden(game.garden);
    for (const hedgehog of game.hedgehogs) updateOldHedgehog(hedgehog, game.night);
    game.temperature ??= averageTemperature(game); // saves from before temperatures
    game.weather ??= 'mild'; // saves from before the weather
    game.dryNights ??= 0;
    game.knownAccidents ??= []; // saves from before the free first flight
    return game;
  } catch {
    return null;
  }
}

function updateOldGarden(garden: Garden): void {
  for (const tile of garden.tiles as (Tile & { ramp?: boolean })[]) {
    // Saves from before insect populations: that habitat is established, so it is full.
    const capacity = insectCapacity(tile.type);
    if (capacity) tile.insects ??= capacity;
    // Saves from when a pond was the only danger: its ramp had a field of its own.
    if (tile.ramp !== undefined) tile.fixed ??= tile.ramp;
    delete tile.ramp;
  }
  // Saves from before ramps: ponds were always safe, so each gets one. The first tile with a
  // bank takes it; the pond's other tiles are then safe and get none.
  for (const { x, y, t: pond } of findTiles(garden, (tile) => tile.type === 'pond')) {
    pond.fixed ??= canFix(garden, x, y).ok;
  }
}

function updateOldHedgehog(hedgehog: HedgehogRecord & { bornThisYear?: boolean }, night: number): void {
  hedgehog.awayNights ??= 0;
  // Saves from before illness: everybody starts with a load that doesn't show.
  hedgehog.worms ??= OLD_SAVE_WORMS;
  hedgehog.germs ??= 0;
  // Saves from before the age: some only knew who was born this year, older ones not even that.
  const young = hedgehog.bornThisYear ?? wasBornThisYear(hedgehog, night);
  hedgehog.winters ??= young ? 0 : OLD_SAVE_WINTERS;
  delete hedgehog.bornThisYear;
  hedgehog.frame ??= 1;
  hedgehog.thirst ??= 0;
}

/** A guess for saves that don't say it: young are those born here or met in autumn, if that was this year. */
function wasBornThisYear(hedgehog: HedgehogRecord, night: number): boolean {
  if (hedgehog.hoglet) return true;
  // A first night still to come, or more visits than nights since, means an earlier year.
  const metThisYear = hedgehog.firstSeen < night && hedgehog.visits <= night - hedgehog.firstSeen;
  const bornHere = hedgehog.mother !== null;
  return metThisYear && (bornHere || newcomersAreYoung(hedgehog.firstSeen));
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

/** The part of its capacity below which a population near slug pellets makes the morning report hint at them. */
const FEW_INSECTS = 1 / 2;

const isHabitat = (tile: Tile): boolean => insectCapacity(tile.type) > 0;

/**
 * Take the eaten insects from their tiles, then let every population grow for a day, or shrink near slug pellets.
 * Returns the items where slug pellets have just brought it below FEW_INSECTS: once each, as it only shrinks there.
 */
function regrowInsects(garden: Garden, eaten: Night['eaten']): TileType[] {
  const poisoned = poisonedTiles(garden);
  const dying: TileType[] = [];
  for (const { x, y, t: tile } of findTiles(garden, isHabitat)) {
    const capacity = insectCapacity(tile.type);
    const left = insectsLeft(tile, eaten.get(key(x, y)));
    if (poisoned.has(key(x, y))) {
      const few = capacity * FEW_INSECTS;
      const before = tile.insects ?? 0;
      tile.insects = left * (1 - PELLET_LOSS);
      if (before >= few && tile.insects < few) dying.push(tile.type);
      continue;
    }
    const born = INSECT_GROWTH * left * (1 - left / capacity);
    const settled = INSECT_SETTLING * (capacity - left);
    tile.insects = Math.min(capacity, left + born + settled);
  }
  return dying;
}

/** Fill every habitat item: nothing hunts the insects over the winter. Near slug pellets they stay as they are. */
function refillInsects(garden: Garden): void {
  const poisoned = poisonedTiles(garden);
  for (const { x, y, t: tile } of findTiles(garden, isHabitat)) {
    if (!poisoned.has(key(x, y))) tile.insects = insectCapacity(tile.type);
  }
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

/** Apply the results of a night and return the morning report. */
export function endNight(game: GameState, night: Night): NightReport {
  const lines: Msg[] = [];
  let coins = 0;

  const visitors = night.actors.filter((actor) => actor.appeared);
  const visitorIds = new Set(visitors.map((visitor) => visitor.rec.id));
  for (const visitor of visitors) {
    applyVisit(game, visitor, visitorIds);
    coins += visitCoins(visitor);
    if (movedIn(visitor)) lines.push(movedInMessage(game.garden, visitor.rec));
  }

  // Not only visitors: the drone also fetches hoglets that had not come out yet.
  const rescued = night.actors.filter((actor) => actor.rescued);
  const admittedIds = admitToCentre(game, night, rescued);
  const back = spendNightElsewhere(game, visitorIds, admittedIds);
  back.forEach(discharge);
  if (back.length === 1) lines.push(msg('backAgain', { name: back[0].name }));
  else if (back.length) lines.push(msg('allBackAgain', { names: back.map((hedgehog) => hedgehog.name) }));

  // After the weights, which decide how well a hedgehog fights off what it caught.
  const ailing = spreadIllness(game, night);
  lines.push(...growUp(game));

  for (const { mother, names } of bearLitters(game)) {
    coins += HOGLET_COINS * names.length;
    lines.push(msg('litter', { mother, names }));
  }

  if (night.quarrels >= MANY_QUARRELS) lines.push(msg('quarrels', { count: night.quarrels }));

  // Not on the last morning: the winter follows at once, and endSeason() sees to the sick.
  if (game.night + 1 < SEASON_NIGHTS) lines.push(...ailing);

  const [dying] = regrowInsects(game.garden, night.eaten);
  if (dying) lines.push(msg('insectsDying', { item: dying }));

  game.coins += coins;
  lines.push(...payRescues(game, rescued));
  game.night++;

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

/** Hoglets that are heavy enough leave their mother's nest. */
function growUp(game: GameState): Msg[] {
  const grown = game.hedgehogs.filter(
    (hedgehog) => hedgehog.hoglet && !hedgehog.awayNights && hedgehog.weight >= ADULT_WEIGHT,
  );
  for (const hedgehog of grown) {
    hedgehog.hoglet = false;
    hedgehog.nest = null;
  }
  return grown.map(({ name, weight }) => msg('grownUp', { name, weight }));
}

/** Whether she is a well-fed mother living in a hedgehog house, without a litter this year. */
function canHaveLitter(garden: Garden, hedgehog: HedgehogRecord): boolean {
  if (hedgehog.sex !== 'f' || hedgehog.hoglet || isYoung(hedgehog) || hedgehog.hadLitter) return false;
  if (hedgehog.awayNights || health(hedgehog) === 'sick') return false;
  if (hedgehog.weight < MOTHER_SHAPE * hibernationWeight(hedgehog)) return false;
  return hedgehog.nest !== null && tileAt(garden, ...parseKey(hedgehog.nest))?.type === 'house';
}

/** Lets mothers have their young, by the chance of the month. Returns the names of each litter. */
function bearLitters(game: GameState): { mother: string; names: string[] }[] {
  const chance = LITTER_CHANCE[monthIndex(game)];
  if (!chance) return [];
  const mothers = game.hedgehogs.filter((hedgehog) => canHaveLitter(game.garden, hedgehog));
  const litters: { mother: string; names: string[] }[] = [];
  for (const mother of mothers) {
    if (Math.random() >= chance) continue;
    mother.hadLitter = true;
    mother.weight -= LITTER_COST;
    const [least, most] = LITTER_SIZE;
    const size = least + Math.floor(Math.random() * (most - least + 1));
    const hoglets = Array.from({ length: size }, () => addHoglet(game, mother));
    litters.push({ mother: mother.name, names: hoglets.map((hoglet) => hoglet.name) });
  }
  return litters;
}

function addHoglet(game: GameState, mother: HedgehogRecord): HedgehogRecord {
  const hoglet = newHedgehog(game, {
    weight: HOGLET_WEIGHT + Math.round(Math.random() * HOGLET_WEIGHT_SPREAD),
    hoglet: true,
    mother: mother.id,
    nest: mother.nest,
    frame: inheritedFrame(mother),
    ...inherited(mother),
  });
  game.hedgehogs.push(hoglet);
  return hoglet;
}

/**
 * One flight for each hedgehog that had an accident or lay ill in the garden, and one for each family of hoglets left in a nest. The first night with an
 * accident at a danger is free: the game doesn't tell the player about its dangers, so the accident is how they may learn of one.
 */
function payRescues(game: GameState, rescued: Actor[]): Msg[] {
  const lines: Msg[] = [];
  const namesOf = (actors: Actor[]): string[] => actors.map((actor) => actor.rec.name);
  // The drone always comes, even if the player can't pay all of it.
  const pay = (flights: number): number => {
    const coins = Math.min(game.coins, DRONE_COST * flights);
    game.coins -= coins;
    return coins;
  };

  const free = DANGERS.filter(
    (danger) => !game.knownAccidents.includes(danger) && rescued.some((actor) => actor.rescued === danger),
  );
  game.knownAccidents.push(...free);
  for (const danger of DANGERS) {
    const names = namesOf(rescued.filter((actor) => actor.rescued === danger));
    if (!names.length) continue;
    if (free.includes(danger)) lines.push(msg('droneRescue', { names, coins: 0, danger, nextCost: DRONE_COST }));
    else lines.push(msg('droneRescue', { names, coins: pay(names.length), danger }));
  }

  const overlooked = namesOf(rescued.filter((actor) => actor.rescued === 'sick'));
  if (overlooked.length) lines.push(msg('sickRescue', { names: overlooked, coins: pay(overlooked.length) }));

  for (const { rec: mother, rescued: reason } of rescued) {
    if (!reason || reason === 'nest') continue;
    const names = namesOf(rescued.filter((actor) => actor.rescued === 'nest' && actor.rec.mother === mother.id));
    if (!names.length) continue;
    const isFree = reason !== 'sick' && free.includes(reason);
    if (isFree) lines.push(msg('youngRescue', { mother: mother.name, names, coins: 0, free: true }));
    else lines.push(msg('youngRescue', { mother: mother.name, names, coins: pay(1) }));
  }
  return lines;
}

/** Decides who is fit for the winter, lets it pass, and starts a new year. */
function endSeason(game: GameState): SeasonSummary {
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

const clamp = (value: number, min: number, max: number): number => Math.max(min, Math.min(max, value));
