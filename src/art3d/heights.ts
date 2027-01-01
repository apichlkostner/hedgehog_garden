// How high things in the garden are, in tiles: for all that walks over them, sits on them, or is pointed at.
import type { Garden, TileType } from '../model/types';
import { FENCE_HEIGHT, HOUSE_DEPTH } from './house3d';
import { tileAt } from '../model/garden';
import { ABOVE_GARDEN } from '../sim/search-drone';

/** The top of a thing. What is not listed is flat. */
const TOPS: Partial<Record<TileType, number>> = {
  fence: FENCE_HEIGHT,
  hole: FENCE_HEIGHT,
  wall: 1.5,
  house: 0.82,
  shrub: 0.7,
  logs: 0.54,
  compost: 0.44,
  leaves: 0.27,
  flowers: 0.3,
  mower: 0.35,
  ratpoison: 0.3,
  birdfeeder: 0.95,
};
export const topOf = (g: Garden, x: number, y: number): number =>
  TOPS[tileAt(g, Math.floor(x), Math.floor(y))?.type ?? 'grass'] ?? 0;

/** How much room a thing leaves at the sides of its tile. */
const ROOM = 0.06;
/** Half the thickness of a fence, a little more than it has, so that it is easy to point at. */
const FENCE = 0.1;

/** How high the roof of the player's house is, `back` tiles behind its front: it rises to the ridge in the middle and falls again. */
const roofAt = (back: number): number => 1.5 + 0.7 * Math.min(back, HOUSE_DEPTH - back);

/** How high something stands at exactly this spot, to find out what is pointed at. Only the house goes on behind the garden. */
export function standingAt(g: Garden, x: number, y: number): number {
  if (y < 0) return y > 1 - HOUSE_DEPTH && tileAt(g, Math.floor(x), 0)?.type === 'wall' ? roofAt(1 - y) : 0;
  const type = tileAt(g, Math.floor(x), Math.floor(y))?.type;
  const fx = x - Math.floor(x);
  const fy = y - Math.floor(y);
  if (type === 'wall') return roofAt(1 - fy);
  if (type === 'fence' || type === 'hole') {
    const upright = Math.floor(x) === 0 || Math.floor(x) === g.w - 1;
    const across = Math.floor(y) === 0 || Math.floor(y) === g.h - 1;
    return (upright && Math.abs(fx - 0.5) < FENCE) || (across && Math.abs(fy - 0.5) < FENCE) ? FENCE_HEIGHT : 0;
  }
  return Math.min(fx, fy, 1 - fx, 1 - fy) > ROOM ? topOf(g, x, y) : 0;
}

/** What one climbs over instead of walking through it. */
const CLIMBED: Partial<Record<TileType, number>> = { logs: 0.52, compost: 0.42, leaves: 0.24 };
/** How far from the edge of a tile its top begins. */
const SLOPE = 0.22;

/** The height of the ground at a spot. It rises softly towards the top of what lies there, also across tiles of the same type. */
export function floorAt(g: Garden, x: number, y: number): number {
  const tx = Math.floor(x);
  const ty = Math.floor(y);
  const type = tileAt(g, tx, ty)?.type;
  const top = type && CLIMBED[type];
  if (!top) return 0;
  const goesOn = (dx: number, dy: number): boolean => tileAt(g, tx + dx, ty + dy)?.type === type;
  const edge = Math.min(
    goesOn(-1, 0) ? 1 : x - tx,
    goesOn(1, 0) ? 1 : tx + 1 - x,
    goesOn(0, -1) ? 1 : y - ty,
    goesOn(0, 1) ? 1 : ty + 1 - y,
  );
  const f = Math.min(1, edge / SLOPE);
  return top * f * f * (3 - 2 * f);
}

/** How much higher than elsewhere drones fly at `z`: they come and go over the roof and the chimney of the player's house. */
export function overRoof(z: number): number {
  const f = Math.min(1, Math.max(0, (4.5 - z) / 5));
  return 3 * f * f * (3 - 2 * f);
}

/** Where the simulation takes out a drone that flies away: at night, and in winter (`ABOVE` in `winter.ts`). */
export const GONE = { night: ABOVE_GARDEN, winter: -3 } as const;
/** How many tiles before that a drone begins to fade into the distance. */
const DISTANCE = 2.5;
/** How large a drone and its load are drawn at `z`, 0 to 1. The street is in the picture, so they must not vanish all at once. */
export function presence(z: number, gone: number): number {
  const f = Math.min(1, Math.max(0, (z - gone) / DISTANCE));
  return f * f * (3 - 2 * f);
}

/** How far a drone would have flown while it hoists its load, in tiles. */
const HOIST = 2;

/**
 * The simulation carries a hedgehog away at once. Here it is hoisted first, or it would go through the walls of a pit and of the house;
 * then it catches up. `from` is where it lay, `startY` and `y` where the simulation began and is now. `up` goes from 0 to 1.
 * `gone`: see GONE.
 */
export function hoisted(from: number, startY: number, y: number, gone: number): { z: number; up: number } {
  const flown = startY - y;
  const all = startY - gone;
  const hoist = Math.min(HOIST, all * 0.45);
  const f = Math.min(1, flown / hoist);
  return {
    z: flown <= hoist ? from : from + ((gone - from) * (flown - hoist)) / (all - hoist),
    up: f * f * (3 - 2 * f),
  };
}
