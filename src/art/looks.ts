// What both views of the garden agree on: how months and weather look, how large a hedgehog is, what its sign says, and where
// fireflies and butterflies are. Nothing here draws, so neither Renderer (render.ts) nor View3d (art3d/) needs the other.
import type { Actor } from '../sim/actor';
import { DAWN } from '../sim/night';
import { DRY_LOOKS, MONTH_LOOKS, type SeasonLook, THAW_LOOK, WINTER_LOOK } from './season-art';
import type { Garden, HedgehogRecord, Tile, TileType } from '../model/types';
import { type Rgb, rng } from './draw';
import type { WinterHog, WinterStage } from '../sim/winter';
import { type Illness, health, illnessOf } from '../model/health';
import { MAX_WEIGHT } from '../model/hedgehog';
import type { Moment } from './view';
import { type SickHog, lyingAt } from '../sim/illness';
import { type Tone, hedgehogLook } from './hedgehog-look';
import type { Sign } from './signs-art';
import { FOOD_PORTIONS, findTiles } from '../model/garden';
import { monthIndex } from '../sim/calendar';

/** Seconds in which snow comes or goes. */
export const LOOK_FADE = 1.2;
const WINTER_LOOKS: Record<WinterStage, SeasonLook> = {
  frost: MONTH_LOOKS[MONTH_LOOKS.length - 1],
  snow: WINTER_LOOK,
  thaw: THAW_LOOK,
};

/** How the garden looks in this month, or at this stage of the winter. `snowed`: in the snow, whatever the month. */
export function lookOf({ game, winter }: Moment, snowed: boolean): SeasonLook {
  if (winter) return WINTER_LOOKS[winter.stage];
  if (snowed) return WINTER_LOOK;
  const looks = game.weather === 'dry' ? DRY_LOOKS : MONTH_LOOKS;
  return looks[monthIndex(game)];
}

export const DUSK = 0.08; // fraction of the night that is dusk
/** By day it only drizzles, so that it doesn't get in the way of building. */
const DAY_RAIN = 0.4;

/** How strong the rain is, from 0 for none to 1. */
export function rainOf({ game, night, winter }: Moment, snowed: boolean): number {
  if (winter || snowed || game.weather !== 'rain') return 0;
  return night ? 1 : DAY_RAIN;
}

/** What is left in a feeder: by day it is full, and in winter there is none. */
export function portionsIn({ portions = 0 }: Tile, { night, winter }: Pick<Moment, 'night' | 'winter'>): number {
  if (winter) return 0;
  return night ? portions : FOOD_PORTIONS;
}

// ---------------------------------------------------------------- hedgehogs

/** A hedgehog as far as it is drawn: one of the night, or one of the winter. */
export interface Walker
  extends Pick<Actor, 'x' | 'y' | 'facing' | 'moving' | 'path' | 'timer'>, Partial<Pick<Actor, 'curl'>> {
  rec: Pick<HedgehogRecord, 'id' | 'name' | 'weight' | 'hoglet'> & Partial<Pick<HedgehogRecord, Illness | 'seed'>>;
  state: Actor['state'] | WinterHog['state'];
  rescued: Actor['rescued'] | WinterHog['rescued'];
}

/** How large a hedgehog is drawn; 1 is a grown one of average weight. */
export const hogSize = (r: Walker['rec']): number =>
  r.hoglet ? 0.45 + (r.weight - 150) / 900 : 0.8 + 0.35 * Math.max(0, (r.weight - 300) / (MAX_WEIGHT - 300));

/** A stranger of the winter has no seed, and looks like most. */
export const toneOfHog = ({ seed }: Walker['rec']): Tone => (seed === undefined ? 'usual' : hedgehogLook(seed).tone);

/** Whether it has its head down over food, also over the bait for rats. */
export const isEating = (state: Walker['state']): boolean => state === 'eat' || state === 'feed' || state === 'atBait';

/** What stands above a hedgehog. All in trouble share a sign: the tooltip says what happened. */
export const STATE_SIGN: Partial<Record<Walker['state'], Sign>> = {
  eat: 'beetle',
  feed: 'bowl',
  drink: 'drop',
  atBait: 'warning',
  toNest: 'house',
  quarrel: 'exclamation',
  courting: 'heartSmall',
  paired: 'heart',
  scared: 'exclamation',
  inPond: 'warning',
  trapped: 'warning',
  hurt: 'warning',
  sick: 'warning',
  weak: 'warning',
};

/** How deep a hedgehog is in the water or in a pit: 0 on the edge, 1 once it is in the middle of that tile. */
export function sinking(a: Walker): number {
  if (a.state !== 'inPond' && a.state !== 'trapped') return 0;
  const [target] = a.path;
  return target ? 1 - Math.min(1, Math.hypot(target[0] - a.x, target[1] - a.y)) : 1;
}

/** A hedgehog that lies ill in the garden by day. */
export const lyingIll = (sick: SickHog): Walker => ({
  rec: sick.rec,
  ...lyingAt(sick),
  facing: sick.facing,
  moving: false,
  path: [],
  timer: 0,
  state: 'sick',
  rescued: null,
});

/** The nests in which someone sleeps by day. */
export function nestsByDay({ game, sick }: Pick<Moment, 'game' | 'sick'>): Set<string> {
  const lyingOut = new Set(sick.map(({ rec }) => rec));
  const atHome = game.hedgehogs.filter((hedgehog) => !hedgehog.awayNights && !lyingOut.has(hedgehog));
  return new Set(atHome.flatMap(({ nest }) => nest ?? []));
}

/** How far the middle of a light well's shaft lies above the middle of its tile, in pixels. */
export const SHAFT_OFFSET = 4.6;

/** Seconds from one fit of coughing to the next, and how long one lasts: two coughs. */
const COUGH_EVERY = 4.5;
const COUGH_TIME = 1;

/** How far into a fit of coughing one with too many worms is: 0 to 1, or null between them. */
export function coughing(r: Walker['rec'], time: number): number | null {
  if (r.worms === undefined || r.germs === undefined || r.poison === undefined) return null;
  const load = { worms: r.worms, germs: r.germs, poison: r.poison };
  if (health(load) === 'fit' || illnessOf(load) !== 'worms') return null;
  const t = (time + r.id * 1.9) % COUGH_EVERY;
  return t < COUGH_TIME ? t / COUGH_TIME : null;
}

// ---------------------------------------------------------------- other animals

/** An animal's home tile and its own random seed. */
export interface Flier {
  x: number;
  y: number;
  seed: number;
}

export const FIREFLY_HOMES: TileType[] = ['shrub', 'flowers', 'pond', 'leaves', 'logs'];

/** Anchors on tiles of the given types: on average `perTile` each, at most `max`. */
export function fliersNear(g: Garden, types: TileType[], perTile: number, max: number): Flier[] {
  const out: Flier[] = [];
  for (const { x, y, tile: t } of findTiles(g, (t) => types.includes(t.type))) {
    if (rng((t.seed + 0.75) % 1)() < perTile) out.push({ x, y, seed: (t.seed + 0.6) % 1 });
  }
  // Keep a random but stable subset: in row order the first `max` would all sit in the top rows.
  return out.sort((a, b) => a.seed - b.seed).slice(0, max);
}

/** Fireflies come out after dusk and are gone before dawn ends. */
export function fireflyAlpha(phase: number): number {
  const rise = (phase - DUSK) / 0.08;
  const fall = (DAWN + 0.06 - phase) / 0.06;
  return Math.max(0, Math.min(1, rise, fall));
}

export const BUTTERFLY_COLORS: Rgb[] = [
  [246, 240, 224],
  [240, 208, 92],
  [222, 130, 66],
  [134, 168, 226],
];

/** Where a butterfly is at a moment, in tiles. It flutters around its flower bed. */
export function butterflyAt(f: Flier, t: number): { x: number; y: number } {
  const r = rng(f.seed);
  const speed = 0.25 + r() * 0.2;
  const ph = r() * 100;
  return {
    x: f.x + 0.5 + Math.sin(t * speed + ph) * 1.6 + Math.sin(t * speed * 3.1 + ph) * 0.3,
    y: f.y + 0.5 + Math.cos(t * speed * 0.7 + ph) * 1.2 + Math.sin(t * speed * 2.3) * 0.3,
  };
}

/** The notes over a singing blackbird: how many for a phrase, and the seconds from one to the next and until one is gone. */
export const NOTES = 4;
export const NOTE_EVERY = 0.45;
export const NOTE_LIFE = 0.95; // the last one is gone when the phrase ends
