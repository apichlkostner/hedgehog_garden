// Illness: how hedgehogs catch worms and germs, get rid of them or fall ill, how feeding places get dirty, and what the
// rescue centre does. Called by endNight() in the morning, and by the player's clicks by day.
import { DIRTY, type Illness, health, illnessOf, isDirty } from '../model/health';
import { WEANED_WEIGHT, dehydration, hibernationWeight } from '../model/hedgehog';
import { findTiles, key, parseKey, tileAt } from '../model/garden';
import { type Msg, msg } from '../model/messages';
import { clamp } from '../model/numbers';
import type { Night } from './night';
import type { GameState, Garden, HedgehogRecord, PreyKind, TilePos } from '../model/types';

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
/** How strongly a hedgehog in good shape fights them off, see next(). Worms go slowly, germs fast. */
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
/** From here on the morning report points out a feeder. */
const VERY_DIRTY = 0.6;

/** The loads of one that comes home from the rescue centre, at most. */
const TREATED = 0.1;
/** The share of a mother's loads that her hoglets start with: from her milk and the nest. */
const FROM_MOTHER = 0.5;
/** The share of the loads that is left after the winter. */
const AFTER_WINTER = 0.5;

/** Between 1 - CONSTITUTION and 1 + CONSTITUTION, and the same for all its life: it follows from the id. */
const constitution = (r: HedgehogRecord): number => 1 + CONSTITUTION * (((r.id * 0.618034) % 1) * 2 - 1);

/** How well it fights off worms and germs. A thin or thirsty one does badly, which makes it thinner still. Milk protects hoglets. */
export const fitness = (r: HedgehogRecord): number =>
  constitution(r) *
  (1 - THIRST_WEAKENS * dehydration(r)) *
  (r.hoglet ? 1 : clamp(r.weight / hibernationWeight(r), FITNESS[0], FITNESS[1]));

/** Grams an illness costs in a night, on top of nightlyLoss(). */
export const illnessLoss = (r: HedgehogRecord): number =>
  ILLNESS_LOSS * clamp((r[illnessOf(r)] - HARMLESS) / (1 - HARMLESS), 0, 1);

/** How many germs a meal at this place brings. */
const germsPerMeal = (dirt: number): number => (GERMS_PER_MEAL * Math.max(0, dirt - DIRTY)) / (1 - DIRTY);

/** What a hedgehog met tonight. `elsewhere` is the share of the night it spent in other gardens. */
interface Exposure {
  wormy: number;
  elsewhere: number;
  feeders: string[];
}

function infect(garden: Garden, r: HedgehogRecord, { wormy, elsewhere, feeders }: Exposure): void {
  const f = fitness(r);
  const germs = feeders.reduce((sum, k) => sum + germsPerMeal(tileAt(garden, ...parseKey(k))?.dirt ?? 0), 0);
  r.worms = next(r.worms, WORM_DEFENCE * f, wormy * WORMS_PER_PREY + elsewhere * WORMS_ELSEWHERE);
  r.germs = next(r.germs, GERM_DEFENCE * f, germs + elsewhere * GERMS_ELSEWHERE);
}

/**
 * A load the next morning. The more a hedgehog carries, the weaker it gets: it gets rid of `defence × load × (1 - load)`. That is
 * most at a load of one half. So there is a tipping point: if it catches less than a quarter of `defence` per night, the
 * load settles below one half, where nobody notices it. If it catches more, nothing holds the load back.
 */
const next = (load: number, defence: number, caught: number): number =>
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
  const actors = new Map(night.actors.filter((a) => a.appeared).map((a) => [a.rec.id, a]));
  const eaters = new Map<number, string[]>();
  for (const { rec, feeder } of night.meals) eaters.set(rec.id, [...(eaters.get(rec.id) ?? []), feeder]);

  for (const r of game.hedgehogs) {
    if (r.awayNights) continue;
    const a = actors.get(r.id);
    const before = health(r);
    infect(
      garden,
      r,
      a
        ? { wormy: a.wormy, elsewhere: a.elsewhere, feeders: eaters.get(r.id) ?? [] }
        : { wormy: 0, elsewhere: r.hoglet ? 0 : 1, feeders: [] },
    );
    const now = health(r);
    if (!a) continue;
    if (now === 'sick' || (now === 'signs' && before === 'fit')) {
      ailing.push({ name: r.name, health: now, illness: illnessOf(r) });
    }
  }
  return { ailing, feederDirty: soil(garden, night.meals) };
}

/** Fades the old dirt and adds the new. True if a feeder has just become very dirty. */
function soil(garden: Garden, meals: Night['meals']): boolean {
  let worse = false;
  const added = new Map<string, number>();
  for (const { rec, feeder } of meals) added.set(feeder, (added.get(feeder) ?? 0) + DIRT_PER_MEAL * (1 + rec.germs));
  for (const { x, y, t } of findTiles(garden, (t) => t.type === 'food' || t.dirt !== undefined)) {
    const before = t.dirt ?? 0;
    const dirt = Math.min(1, before * (1 - DIRT_FADES) + (added.get(key(x, y)) ?? 0));
    if (dirt < 0.01) delete t.dirt;
    else t.dirt = dirt;
    worse ||= before < VERY_DIRTY && dirt >= VERY_DIRTY;
  }
  return worse;
}

/** The player washes the bowl and clears the droppings away. False if there is no feeder that needs it. */
export function cleanFeeder(garden: Garden, x: number, y: number): boolean {
  const t = tileAt(garden, x, y);
  if (t?.type !== 'food' || !isDirty(t)) return false;
  t.dirt! *= DIRT_LEFT;
  return true;
}

/** The loads a newborn starts with. */
export const inherited = (mother: HedgehogRecord): Pick<HedgehogRecord, 'worms' | 'germs'> => ({
  worms: mother.worms * FROM_MOTHER,
  germs: mother.germs * FROM_MOTHER,
});

/** Comes home from the rescue centre: without parasites, and one that was ill is well fed again. */
export function discharge(r: HedgehogRecord): void {
  if (r.hoglet) r.weight = Math.max(r.weight, WEANED_WEIGHT); // not before it can do without milk
  else if (health(r) === 'sick') r.weight = Math.max(r.weight, hibernationWeight(r));
  r.worms = Math.min(r.worms, TREATED);
  r.germs = Math.min(r.germs, TREATED);
  r.thirst = 0;
}

/** Over the winter nobody catches anything new. */
export function overwinter(r: HedgehogRecord): void {
  r.worms *= AFTER_WINTER;
  r.germs *= AFTER_WINTER;
}

// ---------------------------------------------------------------- by day

/** A hedgehog that lies in the garden by day, in the middle of tile (x, y). */
export interface SickHog extends TilePos {
  rec: HedgehogRecord;
  facing: number;
}

/** How far from its nest a resident gets, in tiles. */
const NEAR_NEST = 3;

/**
 * Those that were here last night and are too ill to leave. Where they lie follows from their id and the night, so that
 * nothing needs to be saved: the free piece of lawn next to a random spot, for a resident near its nest.
 */
export function sickByDay(game: GameState): SickHog[] {
  const { garden } = game;
  const taken = new Set<string>();
  const out: SickHog[] = [];
  const ill = game.hedgehogs.filter((r) => r.last && !r.awayNights && health(r) === 'sick');
  if (!ill.length) return out;
  const stations = findTiles(garden, (t) => t.type === 'mower');
  const lawn = findTiles(garden, (t) => t.type === 'grass').filter(
    (p) => !stations.some((s) => Math.hypot(s.x - p.x, s.y - p.y) < 2),
  ); // a mower would drive out over it
  for (const rec of ill) {
    const [a, b, c] = [1, 2, 3].map((n) => ((rec.id * 0.754877 + game.night * 0.56984 + n * 0.324718) * n) % 1);
    const [nx, ny] = rec.nest ? parseKey(rec.nest) : [0, 0];
    const x = rec.nest ? nx + (a * 2 - 1) * NEAR_NEST : 3 + a * (garden.w - 6);
    const y = rec.nest ? ny + (b * 2 - 1) * NEAR_NEST : 3 + b * (garden.h - 6);
    let best: TilePos | null = null;
    let nearest = Infinity;
    for (const p of lawn) {
      const d = (p.x - x) ** 2 + (p.y - y) ** 2;
      if (d < nearest && !taken.has(key(p.x, p.y))) {
        nearest = d;
        best = p;
      }
    }
    if (!best) continue; // no lawn left: it hides, and is up again tonight
    taken.add(key(best.x, best.y));
    out.push({ rec, x: best.x, y: best.y, facing: c * Math.PI * 2 });
  }
  return out;
}

/** The rescue centre comes for a sick hedgehog, for free, and takes a mother's hoglets along. */
export function callCentre(game: GameState, sick: HedgehogRecord, nights: number): Msg {
  const young = game.hedgehogs.filter((r) => r.hoglet && r.mother === sick.id);
  const fetched = young.filter((r) => !r.awayNights); // the others are there already, and stay until she goes home
  for (const r of [sick, ...young]) r.awayNights = Math.max(r.awayNights, nights);
  return msg('centreCalled', { name: sick.name, young: fetched.map((r) => r.name) });
}
