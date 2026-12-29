// How high things in the garden are, in tiles: for all that walks over them, sits on them, or is pointed at.
import type { Garden, TileType } from '../model/types';
import { tileAt } from '../model/garden';

/** The top of a thing. What is not listed is flat. */
const TOPS: Partial<Record<TileType, number>> = {
  fence: 0.7, hole: 0.7, wall: 1.5, house: 0.82, shrub: 0.7, logs: 0.54, compost: 0.44, leaves: 0.27, flowers: 0.3, mower: 0.35,
};
export const topOf = (g: Garden, x: number, y: number): number => TOPS[tileAt(g, Math.floor(x), Math.floor(y))?.type ?? 'grass'] ?? 0;

/** What one climbs over instead of walking through it. */
const CLIMBED: Partial<Record<TileType, number>> = { logs: 0.52, compost: 0.42, leaves: 0.24 };
/** How far from the edge of a tile its top begins. */
const SLOPE = 0.22;

/** The height of the ground at a spot. It rises softly towards the top of what lies there, also across tiles of the same type. */
export function floorAt(g: Garden, x: number, y: number): number {
  const tx = Math.floor(x), ty = Math.floor(y), type = tileAt(g, tx, ty)?.type, top = type && CLIMBED[type];
  if (!top) return 0;
  const goesOn = (dx: number, dy: number): boolean => tileAt(g, tx + dx, ty + dy)?.type === type;
  const edge = Math.min(goesOn(-1, 0) ? 1 : x - tx, goesOn(1, 0) ? 1 : tx + 1 - x, goesOn(0, -1) ? 1 : y - ty, goesOn(0, 1) ? 1 : ty + 1 - y);
  const f = Math.min(1, edge / SLOPE);
  return top * f * f * (3 - 2 * f);
}
