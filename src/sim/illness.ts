// Illness: how hedgehogs catch worms and germs, or eat rat poison, get rid of them or fall ill, how feeding places get dirty, and what the
// rescue centre does. Called by endNight() in the morning, and by the player's clicks by day.
import { DIRTY, type Illness, health, illnessOf, isDirty } from '../model/health';
import { WEANED_WEIGHT, dehydration, hibernationWeight } from '../model/hedgehog';
import { findTiles, key, nearestOf, parseKey, tileAt } from '../model/garden';
import { type Msg, msg } from '../model/messages';
import { clamp } from '../model/numbers';
import type { GameState, Garden, HedgehogRecord, PreyKind, TilePos } from '../model/types';
import type { Actor } from './actor';
import type { Night } from './night';

/** Prey that carries worms. The same share everywhere: a hedgehog's own droppings don't make the garden's slugs worse. */
export const WORMY_PREY: PreyKind[] = ['worm', 'slug'];

// All loads run from 0 to 1. These figures are tuning: no study has measured them (see hedgehog-facts.md).
/** What one worm or slug adds. */
const WORMS_PER_PREY = 0.028;
/** What a whole night in other gardens adds. */
const WORMS_ELSEWHERE = 0.07;
const GERMS_ELSEWHERE = 0.03;
/** What a meal adds at the dirtiest feeder. Up to DIRTY it adds nothing. */
const GERMS_PER_MEAL = 0.25;
/** How strongly a hedgehog in good shape fights them off, see nextLoad(). Worms go slowly, germs fast. */
const WORM_DEFENCE = 0.35;
const GERM_DEFENCE = 0.5;
/** How well the thinnest still fights them off, and the fattest: 1 is one that weighs what it needs for the winter. */
const FITNESS = [0.5, 1.15];
/** How much some hedgehogs differ from others by nature, up and down. So a few fall ill where most stay well. */
const CONSTITUTION = 0.4;
/** The share of its defence that a hedgehog loses at the worst thirst. */
const THIRST_WEAKENS = 0.4;
/** Loads up to this cost nothing. Above it, up to ILLNESS_LOSS grams per night. */
const HARMLESS = 0.55;
const ILLNESS_LOSS = 60;

/** Dirt per meal: more if the one that eats is ill. */
const DIRT_PER_MEAL = 0.05;
/** The share of the dirt that rain and sun take away per night, also where the feeder is gone. */
const DIRT_FADES = 0.1;
/** The share that is left after cleaning: the ground around the bowl. */
const DIRT_LEFT = 0.2;
/** Less dirt than this is not worth saving. */
const CLEAN = 0.01;
/** From here on the morning report points out a feeder. */
const VERY_DIRTY = 0.6;

/** The loads of one that comes home from the rescue centre, at most. */
const TREATED = 0.1;
/** The share of a mother's loads that her hoglets start with: from her milk and the nest. */
const FROM_MOTHER = 0.5;
/** The share of the loads that is left after the winter. */
const AFTER_WINTER = 0.5;

/** Between 1 - CONSTITUTION and 1 + CONSTITUTION, and the same for all its life: it follows from the id. */
const constitution = ({ id }: HedgehogRecord): number => 1 + CONSTITUTION * (((id * 0.618034) % 1) * 2 - 1);

/** How well it fights off worms and germs. A thin or thirsty one does badly, which makes it thinner still. Milk protects hoglets. */
export function fitness(hedgehog: HedgehogRecord): number {
  const [least, most] = FITNESS;
  const shape = hedgehog.hoglet ? 1 : clamp(hedgehog.weight / hibernationWeight(hedgehog), least, most);
  return constitution(hedgehog) * (1 - THIRST_WEAKENS * dehydration(hedgehog)) * shape;
}

/** Grams an illness costs in a night, on top of nightlyLoss(). */
export function illnessLoss(hedgehog: HedgehogRecord): number {
  const load = hedgehog[illnessOf(hedgehog)];
  return ILLNESS_LOSS * clamp((load - HARMLESS) / (1 - HARMLESS), 0, 1);
}

/** How many germs a meal at this place brings. */
const germsPerMeal = (dirt: number): number => (GERMS_PER_MEAL * Math.max(0, dirt - DIRTY)) / (1 - DIRTY);

/** What a hedgehog met tonight. */
interface Exposure {
  wormy: number;
  /** The share of the night it spent in other gardens. */
  elsewhere: number;
  /** Where it ate, as keys of the tiles, once per meal. */
  feeders: string[];
}

function infect(garden: Garden, hedgehog: HedgehogRecord, { wormy, elsewhere, feeders }: Exposure): void {
  const strength = fitness(hedgehog);
  const germsAt = (feeder: string): number => germsPerMeal(tileAt(garden, ...parseKey(feeder))?.dirt ?? 0);
  const germs = feeders.reduce((sum, feeder) => sum + germsAt(feeder), 0);
  hedgehog.worms = nextLoad(
    hedgehog.worms,
    WORM_DEFENCE * strength,
    wormy * WORMS_PER_PREY + elsewhere * WORMS_ELSEWHERE,
  );
  hedgehog.germs = nextLoad(hedgehog.germs, GERM_DEFENCE * strength, germs + elsewhere * GERMS_ELSEWHERE);
}

/**
 * A load the next morning. The more a hedgehog carries, the weaker it gets: it gets rid of `defence × load × (1 - load)`. That is
 * most at a load of one half. So there is a tipping point: if it catches less than a quarter of `defence` per night, the
 * load settles below one half, where nobody notices it. If it catches more, nothing holds the load back.
 */
const nextLoad = (load: number, defence: number, caught: number): number =>
  clamp(load - defence * load * (1 - load) + caught, 0, 1);

/** What the player can notice in the morning. */
export interface IllnessNews {
  /** Those that show signs since tonight, and all that are sick. */
  ailing: { name: string; health: 'signs' | 'sick'; illness: Illness }[];
  /** A feeder has just become very dirty. */
  feederDirty: boolean;
}

/**
 * The morning after: new loads for everyone who is around, then the dirt that last night's meals left. Returns what the
 * player can notice. Those who weren't in the garden show their signs elsewhere. One that is sick is always reported: it may have
 * fallen ill elsewhere, and it lies here now.
 */
export function spreadIllness(game: GameState, night: Pick<Night, 'actors' | 'meals'>): IllnessNews {
  const ailing: IllnessNews['ailing'] = [];
  const { garden } = game;
  const actors = new Map(night.actors.filter(({ appeared }) => appeared).map((actor) => [actor.rec.id, actor]));

  for (const hedgehog of game.hedgehogs) {
    if (hedgehog.awayNights) continue;
    const actor = actors.get(hedgehog.id);
    const before = health(hedgehog);
    infect(garden, hedgehog, actor ? exposureHere(actor, night.meals) : exposureElsewhere(hedgehog));
    // The bleeding begins days later, which is before the next night: three nights of the game are a month.
    if (actor?.ateBait) hedgehog.poison = 1;
    const now = health(hedgehog);
    if (!actor) continue;
    if (now === 'sick' || (now === 'signs' && before === 'fit')) {
      ailing.push({ name: hedgehog.name, health: now, illness: illnessOf(hedgehog) });
    }
  }
  return { ailing, feederDirty: soil(garden, night.meals) };
}

function exposureHere({ rec, wormy, elsewhere }: Actor, meals: Night['meals']): Exposure {
  const feeders = meals.filter((meal) => meal.rec.id === rec.id).map(({ feeder }) => feeder);
  return { wormy, elsewhere, feeders };
}

/** One that wasn't in the garden: a hoglet stayed in its nest, everyone else spent the whole night in other gardens. */
const exposureElsewhere = ({ hoglet }: HedgehogRecord): Exposure => ({
  wormy: 0,
  elsewhere: hoglet ? 0 : 1,
  feeders: [],
});

/** Fades the old dirt and adds the new. True if a feeder has just become very dirty. */
function soil(garden: Garden, meals: Night['meals']): boolean {
  const added = new Map<string, number>();
  for (const { rec, feeder } of meals) {
    added.set(feeder, (added.get(feeder) ?? 0) + DIRT_PER_MEAL * (1 + rec.germs));
  }
  let isNewlyDirty = false;
  for (const { x, y, tile } of findTiles(garden, ({ type, dirt }) => type === 'food' || dirt !== undefined)) {
    const before = tile.dirt ?? 0;
    const dirt = Math.min(1, before * (1 - DIRT_FADES) + (added.get(key(x, y)) ?? 0));
    if (dirt < CLEAN) delete tile.dirt;
    else tile.dirt = dirt;
    if (before < VERY_DIRTY && dirt >= VERY_DIRTY) isNewlyDirty = true;
  }
  return isNewlyDirty;
}

/** The player washes the bowl and clears the droppings away. False if there is no feeder that needs it. */
export function cleanFeeder(garden: Garden, x: number, y: number): boolean {
  const tile = tileAt(garden, x, y);
  if (tile?.type !== 'food' || !isDirty(tile)) return false;
  tile.dirt = (tile.dirt ?? 0) * DIRT_LEFT;
  return true;
}

/** The loads a newborn starts with. */
export const inherited = (mother: HedgehogRecord): Pick<HedgehogRecord, 'worms' | 'germs'> => ({
  worms: mother.worms * FROM_MOTHER,
  germs: mother.germs * FROM_MOTHER,
});

/** Comes home from the rescue centre: without parasites or poison, and one that was ill is well fed again. */
export function discharge(hedgehog: HedgehogRecord): void {
  if (hedgehog.hoglet) hedgehog.weight = Math.max(hedgehog.weight, WEANED_WEIGHT); // not before it can do without milk
  else if (health(hedgehog) === 'sick') hedgehog.weight = Math.max(hedgehog.weight, hibernationWeight(hedgehog));
  hedgehog.worms = Math.min(hedgehog.worms, TREATED);
  hedgehog.germs = Math.min(hedgehog.germs, TREATED);
  hedgehog.poison = 0;
  hedgehog.thirst = 0;
}

/** Over the winter nobody catches anything new. */
export function overwinter(hedgehog: HedgehogRecord): void {
  hedgehog.worms *= AFTER_WINTER;
  hedgehog.germs *= AFTER_WINTER;
}

// ---------------------------------------------------------------- by day

/** A hedgehog that lies in the garden by day, in the middle of tile (x, y). */
export interface SickHog extends TilePos {
  rec: HedgehogRecord;
  facing: number;
}

/** How far from its nest a resident gets, in tiles. */
const NEAR_NEST = 3;
/** How far from the edge of the garden the random spot of all others is at least, in tiles. */
const OFF_EDGE = 3;
/** Tiles around a mower's station where nobody lies: it would drive out over them. */
const STATION_GAP = 2;

/**
 * Those that were here last night and are too ill to leave. Where they lie follows from their id and the night, so that
 * nothing needs to be saved: the free piece of lawn next to a random spot, for a resident near its nest.
 */
export function sickByDay(game: GameState): SickHog[] {
  const sick = game.hedgehogs.filter((rec) => rec.last && !rec.awayNights && health(rec) === 'sick');
  if (!sick.length) return [];
  let free: TilePos[] = lawnToLieOn(game.garden);
  const lying: SickHog[] = [];
  for (const rec of sick) {
    const { spot, facing } = whereItLies(rec, game);
    const place = nearestOf(spot, free);
    if (!place) continue; // no lawn left: it hides, and is up again tonight
    free = free.filter((tile) => tile !== place);
    lying.push({ rec, x: place.x, y: place.y, facing });
  }
  return lying;
}

/** Where exactly a sick hedgehog lies: in the middle of its tile. */
export const lyingAt = ({ x, y }: SickHog): { x: number; y: number } => ({ x: x + 0.5, y: y + 0.5 });

function lawnToLieOn(garden: Garden): TilePos[] {
  const stations = findTiles(garden, ({ type }) => type === 'mower');
  const isFree = ({ x, y }: TilePos): boolean =>
    !stations.some((station) => Math.hypot(station.x - x, station.y - y) < STATION_GAP);
  return findTiles(garden, ({ type }) => type === 'grass').filter(isFree);
}

/** The point where it would lie if there were lawn everywhere. The same whenever it is asked on that day. */
function whereItLies(rec: HedgehogRecord, { garden, night }: GameState): { spot: TilePos; facing: number } {
  // Three numbers from 0 to 1 that look random. The factors have no meaning.
  const [across, down, turn] = [1, 2, 3].map((n) => ((rec.id * 0.754877 + night * 0.56984 + n * 0.324718) * n) % 1);
  const facing = turn * Math.PI * 2;
  if (!rec.nest) {
    const x = OFF_EDGE + across * (garden.w - 2 * OFF_EDGE);
    const y = OFF_EDGE + down * (garden.h - 2 * OFF_EDGE);
    return { spot: { x: x + 0.5, y: y + 0.5 }, facing };
  }
  const [nestX, nestY] = parseKey(rec.nest);
  const x = nestX + (across * 2 - 1) * NEAR_NEST;
  const y = nestY + (down * 2 - 1) * NEAR_NEST;
  return { spot: { x: x + 0.5, y: y + 0.5 }, facing };
}

/** The rescue centre comes for a sick hedgehog, for free, and takes a mother's hoglets along. */
export function callCentre(game: GameState, sick: HedgehogRecord, nights: number): Msg {
  const young = game.hedgehogs.filter(({ hoglet, mother }) => hoglet && mother === sick.id);
  const fetched = young.filter(({ awayNights }) => !awayNights); // the others are there already, and stay until she goes home
  for (const hedgehog of [sick, ...young]) hedgehog.awayNights = Math.max(hedgehog.awayNights, nights);
  return msg('centreCalled', {
    name: sick.name,
    young: fetched.map(({ name }) => name),
    ...(illnessOf(sick) === 'poison' && { poisoned: true }),
  });
}
