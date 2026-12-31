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

/** For a visit that ended early because there was no water, instead of the 2 to 5 coins of a usual one. */
const THIRSTY_COINS = 1;

/** From this many quarrels in a night on, the morning report recommends feeders far apart and natural food. */
const MANY_QUARRELS = 2;

/** What one drone flight costs the player. More than a fix, so that prevention pays. */
const DRONE_COST = 15;
/** How long a rescued hedgehog stays at the rescue centre: a month. */
export const RESCUE_NIGHTS = NIGHTS_PER_MONTH;
/** The same for one that lay ill in the garden and was overlooked by the player. */
const OVERLOOKED_NIGHTS = 2 * RESCUE_NIGHTS;

/** How long one that was rescued tonight stays at the centre. Hoglets stay at least as long as their mother. */
export function nightsAtCentre(a: Actor, actors: readonly Actor[]): number {
  const mother = a.rec.hoglet && actors.find((m) => m.rec.id === a.rec.mother);
  return a.rescued === 'sick' || (mother && mother.rescued === 'sick') ? OVERLOOKED_NIGHTS : RESCUE_NIGHTS;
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
  game.weather = luck < dryChance ? 'dry' : luck < dryChance + RAIN_CHANCE[month] ? 'rain' : 'mild';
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
// oxlint-disable-next-line complexity
export function parseGame(text: string): GameState | null {
  try {
    const g = JSON.parse(text) as GameState;
    if (g?.version !== 1) return null;
    // Saves from before insect populations: that habitat is established, so it is full.
    for (const t of g.garden.tiles) {
      const capacity = insectCapacity(t.type);
      if (capacity) t.insects ??= capacity;
    }
    // Saves from when a pond was the only danger: its ramp had a field of its own.
    for (const t of g.garden.tiles as (Tile & { ramp?: boolean })[]) {
      if (t.ramp !== undefined) t.fixed ??= t.ramp;
      delete t.ramp;
    }
    // Saves from before ramps: ponds were always safe, so each gets one. The first tile with a
    // bank takes it; the pond's other tiles are then safe and get none.
    for (const { x, y, t } of findTiles(g.garden, (t) => t.type === 'pond')) {
      t.fixed ??= canFix(g.garden, x, y).ok;
    }
    for (const r of g.hedgehogs as (HedgehogRecord & { bornThisYear?: boolean })[]) {
      r.awayNights ??= 0;
      // Saves from before illness: everybody starts with a load that doesn't show.
      r.worms ??= OLD_SAVE_WORMS;
      r.germs ??= 0;
      // Saves from before the age: some only knew who was born this year, older ones not even that.
      // Young are those born here or met in autumn, if that was this year. A first night still to come, or more visits than nights since, means an earlier year.
      const thisYear = r.firstSeen < g.night && r.visits <= g.night - r.firstSeen;
      const young = r.bornThisYear ?? (r.hoglet || (thisYear && (r.mother !== null || newcomersAreYoung(r.firstSeen))));
      r.winters ??= young ? 0 : OLD_SAVE_WINTERS;
      delete r.bornThisYear;
      r.frame ??= 1;
      r.thirst ??= 0;
    }
    g.temperature ??= averageTemperature(g); // saves from before temperatures
    g.weather ??= 'mild'; // saves from before the weather
    g.dryNights ??= 0;
    g.knownAccidents ??= []; // saves from before the free first flight
    return g;
  } catch {
    return null;
  }
}

/** What the player gets for the last danger of the house: a little more than all its fixes cost. */
const SAFE_HOUSE_COINS = 15;

/**
 * Pays the player if the house has just become safe. `before` is what houseDangers() said before the last change. Happens only
 * once in a garden, without anything to remember, because the house's dangers don't come back.
 */
export function rewardSafeHouse(game: GameState, before: ReturnType<typeof houseDangers>): Msg | null {
  const now = houseDangers(game.garden);
  if (!before || !now || before.done === before.total || now.done < now.total) return null;
  game.coins += SAFE_HOUSE_COINS;
  return msg('houseSafe', { coins: SAFE_HOUSE_COINS, plaque: isHedgehogFriendly(game.garden) });
}

/** Residents of a nest that was removed during the day lose their home. */
export function evictResidents(game: GameState, x: number, y: number): HedgehogRecord[] {
  const k = key(x, y);
  const evicted = game.hedgehogs.filter((r) => r.nest === k);
  for (const r of evicted) r.nest = null;
  return evicted;
}

/** The part of its capacity below which a population near slug pellets makes the morning report hint at them. */
const FEW_INSECTS = 1 / 2;

/**
 * Take the eaten insects from their tiles, then let every population grow for a day, or shrink near slug pellets.
 * Returns the items where slug pellets have just brought it below FEW_INSECTS: once each, as it only shrinks there.
 */
function regrowInsects(garden: Garden, eaten: Night['eaten']): TileType[] {
  const poisoned = poisonedTiles(garden);
  const dying: TileType[] = [];
  for (const { x, y, t } of findTiles(garden, (t) => insectCapacity(t.type) > 0)) {
    const capacity = insectCapacity(t.type);
    const left = insectsLeft(t, eaten.get(key(x, y)));
    if (poisoned.has(key(x, y))) {
      const few = capacity * FEW_INSECTS;
      const before = t.insects ?? 0;
      t.insects = left * (1 - PELLET_LOSS);
      if (before >= few && t.insects < few) dying.push(t.type);
      continue;
    }
    const born = INSECT_GROWTH * left * (1 - left / capacity);
    const settled = INSECT_SETTLING * (capacity - left);
    t.insects = Math.min(capacity, left + born + settled);
  }
  return dying;
}

/** Fill every habitat item: nothing hunts the insects over the winter. Near slug pellets they stay as they are. */
function refillInsects(garden: Garden): void {
  const poisoned = poisonedTiles(garden);
  for (const { x, y, t } of findTiles(garden, (t) => insectCapacity(t.type) > 0)) {
    if (!poisoned.has(key(x, y))) t.insects = insectCapacity(t.type);
  }
}

/** Grams that tonight costs this hedgehog. Its thirst must be the one of the morning. */
function nightCost(game: GameState, r: HedgehogRecord): number {
  const mating = r.sex === 'm' && !isYoung(r) && MATING_MONTHS.includes(monthIndex(game));
  return (
    nightlyLoss(r.weight, game.temperature, isYoung(r)) * (mating ? MATING_COST : 1) +
    illnessLoss(r) +
    THIRST_LOSS * dehydration(r) * r.weight
  );
}

/** The thirst left after a night, of which it spent the share `elsewhere` outside. Only dry nights leave one: on others there is dew, and a puddle somewhere. */
const thirstLeft = (game: GameState, thirst: number, elsewhere: number): number =>
  game.weather === 'dry' ? thirst * (1 - WATER_ELSEWHERE * elsewhere) : 0;

/** The thirst a hedgehog that was here takes to bed. One that drank here knows where the water is, and drinks again before dawn. */
function thirstAtDawn(game: GameState, a: Actor): number {
  if (a.drank || a.rescued) return 0;
  return thirstLeft(game, a.thirst, a.leftThirsty && a.leavesGarden ? FOUND_LATE : a.elsewhere);
}

/** Apply the results of a night and return the morning report. */
// oxlint-disable-next-line complexity
export function endNight(game: GameState, night: Night): NightReport {
  const lines: Msg[] = [];
  let coins = 0;
  const present = night.actors.filter((a) => a.appeared);
  const presentIds = new Set(present.map((a) => a.rec.id));

  for (const a of present) {
    const r = a.rec;
    r.visits++;
    const nursed = r.hoglet && r.weight < WEANED_WEIGHT && r.mother !== null && presentIds.has(r.mother);
    const gain =
      a.ate * BUG_GRAMS +
      a.bowls * MEAL_GRAMS +
      (nursed ? MILK_GRAMS : 0) +
      a.elsewhere * FOOD_ON_THE_WAY * foraging(r);
    // "+ 0" turns a rounded -0 into 0: a save can't hold -0.
    r.thirst = nursed ? 0 : thirstAtDawn(game, a);
    const delta = Math.round(gain - nightCost(game, r)) + 0;
    r.weight = clamp(r.weight + delta, MIN_WEIGHT, MAX_WEIGHT);
    r.last = { ate: a.ate, bowls: a.bowls, drank: a.drank, delta };
    // Coins reward hedgehogs that went home, so a rescued one brings none.
    if (a.rescued) continue;
    if (a.leftThirsty) {
      coins += THIRSTY_COINS;
      continue;
    }
    coins += 2;
    if (a.hunger < 0.45) coins += 2;
    if (a.drank) coins += 1;
    if (a.newResident && r.nest) {
      coins += 8;
      lines.push(msg('movedIn', { name: r.name, item: tileAt(game.garden, ...parseKey(r.nest))!.type }));
    }
  }

  // Not only those present: the drone also fetches hoglets that had not come out yet.
  const rescued = night.actors.filter((a) => a.rescued);
  const rescuedIds = new Set(rescued.map((a) => a.rec.id));
  // A hoglet that is there already, after an accident of its own, stays until its mother goes home too.
  const staying = game.hedgehogs.filter(
    (r) => r.awayNights && r.hoglet && r.mother !== null && rescuedIds.has(r.mother),
  );
  const mothersStay = (r: HedgehogRecord): number =>
    nightsAtCentre(
      rescued.find((a) => a.rec.id === r.mother)!,
      night.actors,
    );
  for (const a of rescued) a.rec.awayNights = nightsAtCentre(a, night.actors);
  for (const r of staying) r.awayNights = Math.max(r.awayNights, mothersStay(r));
  const back: HedgehogRecord[] = [];

  // Hedgehogs that did not visit fend for themselves elsewhere, less well than in a good garden.
  for (const r of game.hedgehogs) {
    if (presentIds.has(r.id)) continue;
    r.last = null;
    if (rescuedIds.has(r.id) || staying.includes(r)) continue;
    if (r.awayNights) {
      // cared for at the rescue centre: the weight stays as it is
      if (--r.awayNights === 0) back.push(r);
      continue;
    }
    const luck = (Math.random() * 2 - 1) * LUCK_ELSEWHERE;
    r.thirst = thirstLeft(game, r.thirst, 1);
    const delta = Math.round(foodElsewhere(r) + luck - nightCost(game, r));
    r.weight = clamp(r.weight + delta, MIN_WEIGHT, MAX_WEIGHT);
  }

  back.forEach(discharge);
  if (back.length === 1) lines.push(msg('backAgain', { name: back[0].name }));
  else if (back.length) lines.push(msg('allBackAgain', { names: back.map((r) => r.name) }));

  // After the weights, which decide how well a hedgehog fights off what it caught.
  const ailing = spreadIllness(game, night);

  // Hoglets grow up and leave their mother's nest.
  for (const r of game.hedgehogs) {
    if (r.hoglet && !r.awayNights && r.weight >= ADULT_WEIGHT) {
      r.hoglet = false;
      r.nest = null;
      lines.push(msg('grownUp', { name: r.name, weight: r.weight }));
    }
  }

  // Litters for well-fed mothers living in a hedgehog house.
  const litterChance = LITTER_CHANCE[monthIndex(game)];
  if (litterChance) {
    // A copy, since the hoglets are added to the list meanwhile.
    // oxlint-disable-next-line unicorn/no-useless-spread
    for (const mum of [...game.hedgehogs]) {
      if (
        mum.sex !== 'f' ||
        mum.hoglet ||
        isYoung(mum) ||
        mum.hadLitter ||
        !mum.nest ||
        mum.awayNights ||
        health(mum) === 'sick' ||
        mum.weight < MOTHER_SHAPE * hibernationWeight(mum)
      )
        continue;
      const t = tileAt(game.garden, ...parseKey(mum.nest));
      if (t?.type !== 'house' || Math.random() >= litterChance) continue;
      mum.hadLitter = true;
      mum.weight -= LITTER_COST;
      const n = 2 + Math.floor(Math.random() * 3);
      const names: string[] = [];
      for (let i = 0; i < n; i++) {
        const h = newHedgehog(game, {
          weight: HOGLET_WEIGHT + Math.round(Math.random() * HOGLET_WEIGHT_SPREAD),
          hoglet: true,
          mother: mum.id,
          nest: mum.nest,
          frame: inheritedFrame(mum),
          ...inherited(mum),
        });
        game.hedgehogs.push(h);
        names.push(h.name);
      }
      coins += 5 * n;
      lines.push(msg('litter', { mother: mum.name, names }));
    }
  }

  if (night.quarrels >= MANY_QUARRELS) lines.push(msg('quarrels', { count: night.quarrels }));

  // Not on the last morning: the winter follows at once, and endSeason() sees to the sick.
  if (game.night + 1 < SEASON_NIGHTS) lines.push(...ailing);

  const [dying] = regrowInsects(game.garden, night.eaten);
  if (dying) lines.push(msg('insectsDying', { item: dying }));

  game.coins += coins;
  payRescues(game, rescued, lines);
  game.night++;

  const report: NightReport = {
    night: game.night,
    visitors: present.map((a) => ({
      name: a.rec.name,
      ate: a.ate,
      bowls: a.bowls,
      drank: a.drank,
      weight: a.rec.weight,
      delta: a.rec.last!.delta,
      hoglet: a.rec.hoglet,
    })),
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

/**
 * One flight for each hedgehog that had an accident or lay ill in the garden, and one for each family of hoglets left in a nest. The first night with an
 * accident at a danger is free: the game doesn't tell the player about its dangers, so the accident is how they may learn of one.
 */
function payRescues(game: GameState, rescued: Actor[], lines: Msg[]): void {
  // The drone always comes, even if the player can't pay all of it.
  const pay = (flights: number): number => {
    const coins = Math.min(game.coins, DRONE_COST * flights);
    game.coins -= coins;
    return coins;
  };
  const free = DANGERS.filter((d) => !game.knownAccidents.includes(d) && rescued.some((a) => a.rescued === d));
  game.knownAccidents.push(...free);
  for (const danger of DANGERS) {
    const names = rescued.filter((a) => a.rescued === danger).map((a) => a.rec.name);
    if (!names.length) continue;
    lines.push(
      msg(
        'droneRescue',
        free.includes(danger)
          ? { names, coins: 0, danger, nextCost: DRONE_COST }
          : { names, coins: pay(names.length), danger },
      ),
    );
  }
  const overlooked = rescued.filter((a) => a.rescued === 'sick').map((a) => a.rec.name);
  if (overlooked.length) lines.push(msg('sickRescue', { names: overlooked, coins: pay(overlooked.length) }));
  for (const { rec: mother, rescued: danger } of rescued) {
    if (danger === 'nest') continue;
    const young = rescued.filter((a) => a.rescued === 'nest' && a.rec.mother === mother.id);
    if (!young.length) continue;
    const names = young.map((a) => a.rec.name);
    lines.push(
      msg(
        'youngRescue',
        danger !== 'sick' && free.includes(danger!)
          ? { mother: mother.name, names, coins: 0, free: true }
          : { mother: mother.name, names, coins: pay(1) },
      ),
    );
  }
}

function endSeason(game: GameState): SeasonSummary {
  // Those that are ill now go there too, however heavy they are.
  const inCare = (r: HedgehogRecord): boolean => r.awayNights > 0 || health(r) === 'sick';
  const isReady = (r: HedgehogRecord): boolean =>
    r.weight >= hibernationWeight(r) && (r.awayNights > 0 || health(r) !== 'sick');
  const ready = game.hedgehogs.filter(isReady);
  const wintering = game.hedgehogs.filter((r) => !isReady(r) && inCare(r));
  const rescued = game.hedgehogs.filter((r) => !isReady(r) && !inCare(r));
  const summary: SeasonSummary = {
    ready: ready.map(hogWeight),
    wintering: wintering.map(hogWeight),
    rescued: rescued.map(hogWeight),
    bonus: ready.length * 10,
    asleep: ready.flatMap((r) => (r.nest && !r.awayNights ? [{ name: r.name, nest: r.nest }] : [])),
  };
  game.coins += summary.bonus;
  for (const r of [...ready, ...wintering]) {
    // The rescue centre feeds its hedgehogs over the winter, so they wake up in better shape.
    if (inCare(r)) {
      r.weight = Math.max(r.weight, hibernationWeight(r));
      discharge(r);
    } else {
      r.weight = Math.round(r.weight * (1 - WINTER_LOSS));
      overwinter(r);
    }
  }
  // Other underweight hedgehogs are taken to a rescue centre and do not return.
  game.hedgehogs = game.hedgehogs.filter((r) => !rescued.includes(r));
  const ids = new Set(game.hedgehogs.map((r) => r.id));
  for (const r of game.hedgehogs) {
    r.hadLitter = false;
    if (r.hoglet) r.nest = null; // grown up by spring, and the nest is its mother's
    r.hoglet = false;
    r.winters++; // only now: the winter goal depends on it
    r.thirst = 0;
    r.awayNights = 0;
    if (r.mother !== null && !ids.has(r.mother)) r.mother = null;
  }
  refillInsects(game.garden);
  for (const t of game.garden.tiles) delete t.dirt; // washed away by spring
  game.night = 0;
  game.year++;
  game.dryNights = 0; // no dry spell lasts over the winter
  return summary;
}

const hogWeight = (r: HedgehogRecord): HogWeight => ({ name: r.name, weight: r.weight, goal: hibernationWeight(r) });

const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));
