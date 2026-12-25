// Game state, season calendar, end-of-night bookkeeping and reading saves.
import {
  DANGERS, addDangers, canFix, createGarden, findTiles, insectCapacity, insectsLeft, key, parseKey, poisonedTiles, tileAt,
} from './garden';
import {
  ADULT_WEIGHT, FOOD_ELSEWHERE, HOGLET_WEIGHT, HOGLET_WEIGHT_SPREAD, MAX_WEIGHT, MIN_WEIGHT, WEANED_WEIGHT,
  hibernationWeight, newHedgehog, nightlyLoss,
} from './hedgehog';
import { type GameDate, type Msg, msg } from './messages';
import type { Actor, Night } from './night';
import type { GameState, Garden, HedgehogRecord, Tile } from './types';

/** Insect multiplier per month of the season, April to November. */
const INSECT_SEASON = [0.7, 0.9, 1.1, 1.2, 1.2, 1.0, 0.8, 0.6];
/** Average night temperature in °C, April to November, and how far a night can be from it. */
const NIGHT_TEMPERATURE = [4, 8, 12, 14, 13, 10, 6, 2];
const TEMPERATURE_SPREAD = 4;
/** Chance per night that a mother who is ready has her litter. Most come in August and September. */
const LITTER_CHANCE = [0, 0, 0.03, 0.06, 0.35, 0.35, 0, 0];
export const SEASON_MONTHS = INSECT_SEASON.length;
export const NIGHTS_PER_MONTH = 3;
export const SEASON_NIGHTS = SEASON_MONTHS * NIGHTS_PER_MONTH;

/** Insects breeding: growth per night of a small population. It slows as the tile fills up. */
const INSECT_GROWTH = 0.6;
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
/** How much better or worse than usual a night outside the garden can go, in grams. */
const LUCK_ELSEWHERE = 10;

/** From this month on (September), a light hedgehog nobody has seen before was born this year. */
const YOUNG_NEWCOMERS_FROM = 5;
export const newcomersAreYoung = (night: number): boolean => night >= YOUNG_NEWCOMERS_FROM * NIGHTS_PER_MONTH;

/** A mother must weigh this much to have a litter, and it costs her some of it. */
const MOTHER_WEIGHT = 800;
const LITTER_COST = 120;
/** The share of its weight a hedgehog loses during hibernation. */
const WINTER_LOSS = 0.25;

/** What one drone flight costs the player. More than a fix, so that prevention pays. */
const DRONE_COST = 15;
/** How long a rescued hedgehog stays at the rescue centre: a month. */
export const RESCUE_NIGHTS = NIGHTS_PER_MONTH;

export interface VisitorSummary {
  name: string; ate: number; bowls: number; drank: boolean;
  weight: number; delta: number; hoglet: boolean;
}

export interface HogWeight { name: string; weight: number }
export interface SeasonSummary {
  ready: HogWeight[];
  /** Too light, but already at the rescue centre after an accident: fed up there, back in spring. */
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
    hedgehogs: [],
    nextId: 1,
    log: [],
  };
}

export const monthIndex = (game: GameState): number =>
  Math.min(SEASON_MONTHS - 1, Math.floor(game.night / NIGHTS_PER_MONTH));
export const insectMultiplier = (game: GameState): number => INSECT_SEASON[monthIndex(game)];

export const averageTemperature = (game: GameState): number => NIGHT_TEMPERATURE[monthIndex(game)];

/** A random temperature for the coming night, in whole degrees around the month's average. */
const drawTemperature = (game: GameState): number =>
  averageTemperature(game) + Math.round((Math.random() * 2 - 1) * TEMPERATURE_SPREAD);

export const gameDate = (game: GameState): GameDate => ({
  year: game.year, month: monthIndex(game), night: game.night + 1, nights: SEASON_NIGHTS,
});

/** Reads a saved game and brings an old one up to date. Null if it can't be read. Storage is in saves.ts. */
export function parseGame(text: string): GameState | null {
  try {
    const g = JSON.parse(text) as GameState;
    if (!g || g.version !== 1) return null;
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
    for (const r of g.hedgehogs) {
      r.awayNights ??= 0;
      // Saves from before this field: young are those born here or met in autumn, if that was this
      // year. A first night still to come, or more visits than nights since, means an earlier year.
      const thisYear = r.firstSeen < g.night && r.visits <= g.night - r.firstSeen;
      r.bornThisYear ??= r.hoglet || (thisYear && (r.mother !== null || newcomersAreYoung(r.firstSeen)));
    }
    g.temperature ??= averageTemperature(g); // saves from before temperatures
    return g;
  } catch { return null; }
}

/** Residents of a nest that was removed during the day lose their home. */
export function evictResidents(game: GameState, x: number, y: number): HedgehogRecord[] {
  const k = key(x, y);
  const evicted = game.hedgehogs.filter((r) => r.nest === k);
  for (const r of evicted) r.nest = null;
  return evicted;
}

/** Take the eaten insects from their tiles, then let every population grow for a day, or shrink near slug pellets. */
function regrowInsects(garden: Garden, eaten: Night['eaten']): void {
  const poisoned = poisonedTiles(garden);
  for (const { x, y, t } of findTiles(garden, (t) => insectCapacity(t.type) > 0)) {
    const capacity = insectCapacity(t.type);
    const left = insectsLeft(t, eaten.get(key(x, y)));
    if (poisoned.has(key(x, y))) { t.insects = left * (1 - PELLET_LOSS); continue; }
    const born = INSECT_GROWTH * left * (1 - left / capacity);
    const settled = INSECT_SETTLING * (capacity - left);
    t.insects = Math.min(capacity, left + born + settled);
  }
}

/** Fill every habitat item: nothing hunts the insects over the winter. Near slug pellets they stay as they are. */
function refillInsects(garden: Garden): void {
  const poisoned = poisonedTiles(garden);
  for (const { x, y, t } of findTiles(garden, (t) => insectCapacity(t.type) > 0)) {
    if (!poisoned.has(key(x, y))) t.insects = insectCapacity(t.type);
  }
}

/** Apply the results of a night and return the morning report. */
export function endNight(game: GameState, night: Night): NightReport {
  const lines: Msg[] = [];
  let coins = 0;
  const present = night.actors.filter((a) => a.appeared);
  const presentIds = new Set(present.map((a) => a.rec.id));

  for (const a of present) {
    const r = a.rec;
    r.visits++;
    const nursed = r.hoglet && r.weight < WEANED_WEIGHT && r.mother !== null && presentIds.has(r.mother);
    const gain = a.ate * BUG_GRAMS + a.bowls * MEAL_GRAMS + (nursed ? MILK_GRAMS : 0);
    // "+ 0" turns a rounded -0 into 0: a save can't hold -0.
    const delta = Math.round(gain - nightlyLoss(r.weight, game.temperature, r.bornThisYear)) + 0;
    r.weight = clamp(r.weight + delta, MIN_WEIGHT, MAX_WEIGHT);
    r.last = { ate: a.ate, bowls: a.bowls, drank: a.drank, delta };
    // Coins reward hedgehogs that went home, so a rescued one brings none.
    if (a.rescued) continue;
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
  const staying = game.hedgehogs.filter((r) =>
    r.awayNights && r.hoglet && r.mother !== null && rescuedIds.has(r.mother));
  for (const r of [...rescued.map((a) => a.rec), ...staying]) r.awayNights = RESCUE_NIGHTS;
  const back: HedgehogRecord[] = [];

  // Hedgehogs that did not visit fend for themselves elsewhere, less well than in a good garden.
  for (const r of game.hedgehogs) {
    if (presentIds.has(r.id)) continue;
    r.last = null;
    if (rescuedIds.has(r.id) || staying.includes(r)) continue;
    if (r.awayNights) { // cared for at the rescue centre: the weight stays as it is
      if (--r.awayNights === 0) back.push(r);
      continue;
    }
    const luck = (Math.random() * 2 - 1) * LUCK_ELSEWHERE;
    const delta = Math.round(FOOD_ELSEWHERE + luck - nightlyLoss(r.weight, game.temperature, r.bornThisYear));
    r.weight = clamp(r.weight + delta, MIN_WEIGHT, MAX_WEIGHT);
  }

  // The centre does not send hoglets home that still need nursing.
  for (const r of back) if (r.hoglet) r.weight = Math.max(r.weight, WEANED_WEIGHT);
  if (back.length === 1) lines.push(msg('backAgain', { name: back[0].name }));
  else if (back.length) lines.push(msg('allBackAgain', { names: back.map((r) => r.name) }));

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
    for (const mum of [...game.hedgehogs]) {
      if (mum.sex !== 'f' || mum.hoglet || mum.hadLitter || !mum.nest || mum.awayNights || mum.weight < MOTHER_WEIGHT) continue;
      const t = tileAt(game.garden, ...parseKey(mum.nest));
      if (!t || t.type !== 'house' || Math.random() >= litterChance) continue;
      mum.hadLitter = true;
      mum.weight -= LITTER_COST;
      const n = 2 + Math.floor(Math.random() * 3);
      const names: string[] = [];
      for (let i = 0; i < n; i++) {
        const h = newHedgehog(game, {
          weight: HOGLET_WEIGHT + Math.round(Math.random() * HOGLET_WEIGHT_SPREAD),
          hoglet: true, mother: mum.id, nest: mum.nest,
        });
        game.hedgehogs.push(h);
        names.push(h.name);
      }
      coins += 5 * n;
      lines.push(msg('litter', { mother: mum.name, names }));
    }
  }

  regrowInsects(game.garden, night.eaten);

  game.coins += coins;
  payRescues(game, rescued, lines);
  game.night++;

  const report: NightReport = {
    night: game.night,
    visitors: present.map((a) => ({
      name: a.rec.name, ate: a.ate, bowls: a.bowls, drank: a.drank,
      weight: a.rec.weight, delta: a.rec.last!.delta, hoglet: a.rec.hoglet,
    })),
    lines,
    coins,
    seasonEnd: null,
  };
  if (game.night >= SEASON_NIGHTS) report.seasonEnd = endSeason(game);
  game.temperature = drawTemperature(game); // after endSeason(), so that a new year starts in April
  return report;
}

/** One flight for each hedgehog that had an accident, and one for each family of hoglets left in a nest. */
function payRescues(game: GameState, rescued: Actor[], lines: Msg[]): void {
  // The drone always comes, even if the player can't pay all of it.
  const pay = (flights: number): number => {
    const coins = Math.min(game.coins, DRONE_COST * flights);
    game.coins -= coins;
    return coins;
  };
  for (const danger of DANGERS) {
    const names = rescued.filter((a) => a.rescued === danger).map((a) => a.rec.name);
    if (names.length) lines.push(msg('droneRescue', { names, coins: pay(names.length), danger }));
  }
  for (const { rec: mother } of rescued.filter((a) => a.rescued !== 'nest')) {
    const young = rescued.filter((a) => a.rescued === 'nest' && a.rec.mother === mother.id);
    if (!young.length) continue;
    lines.push(msg('youngRescue', { mother: mother.name, names: young.map((a) => a.rec.name), coins: pay(1) }));
  }
}

function endSeason(game: GameState): SeasonSummary {
  const ready = game.hedgehogs.filter((r) => r.weight >= hibernationWeight(r));
  const light = game.hedgehogs.filter((r) => r.weight < hibernationWeight(r));
  const wintering = light.filter((r) => r.awayNights);
  const rescued = light.filter((r) => !r.awayNights);
  const summary: SeasonSummary = {
    ready: ready.map(hogWeight), wintering: wintering.map(hogWeight), rescued: rescued.map(hogWeight),
    bonus: ready.length * 10,
    asleep: ready.flatMap((r) => (r.nest && !r.awayNights ? [{ name: r.name, nest: r.nest }] : [])),
  };
  game.coins += summary.bonus;
  for (const r of [...ready, ...wintering]) {
    // The rescue centre feeds its hedgehogs over the winter, so they wake up in better shape.
    r.weight = r.awayNights ? Math.max(r.weight, hibernationWeight(r)) : Math.round(r.weight * (1 - WINTER_LOSS));
  }
  // Other underweight hedgehogs are taken to a rescue centre and do not return.
  game.hedgehogs = game.hedgehogs.filter((r) => !rescued.includes(r));
  const ids = new Set(game.hedgehogs.map((r) => r.id));
  for (const r of game.hedgehogs) {
    r.hadLitter = false;
    if (r.hoglet) r.nest = null; // grown up by spring, and the nest is its mother's
    r.hoglet = false;
    r.bornThisYear = false; // only now: the winter goal depends on it
    r.awayNights = 0;
    if (r.mother !== null && !ids.has(r.mother)) r.mother = null;
  }
  refillInsects(game.garden);
  game.night = 0;
  game.year++;
  return summary;
}

const hogWeight = (r: HedgehogRecord): HogWeight => ({ name: r.name, weight: r.weight });

const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));
