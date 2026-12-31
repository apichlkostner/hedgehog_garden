// Where plants grow across the borders of their tiles. A tile paints only its joins with the tiles drawn before it, to the left and
// above, so that every join is painted once, and a change in the garden concerns four tiles at most.
import { TILE as T, tileAt } from '../model/garden';
import type { Garden, Tile, TileType } from '../model/types';

/** The middle of a shared side, or a shared corner, in garden pixels. */
export interface Join {
  x: number;
  y: number;
  /** How far it runs from its middle in each direction, in pixels: 0 across a side, and both 0 for a corner. */
  dx: number;
  dy: number;
  /** The tiles that meet there: two at a side, four at a corner. */
  tiles: Tile[];
}

const EARLIER = [
  [-1, 0],
  [0, -1],
  [-1, -1],
] as const;

/** The joins of a tile with those before it where all tiles that meet are of the given types. */
export function joins(g: Garden, x: number, y: number, types: readonly TileType[]): Join[] {
  const own = tileAt(g, x, y)!;
  const [left, above, corner] = EARLIER.map(([dx, dy]) => tileAt(g, x + dx, y + dy));
  const fits = (t: Tile | null): t is Tile => !!t && types.includes(t.type);
  if (!fits(own)) return [];
  const out: Join[] = [];
  const px = x * T;
  const py = y * T;
  const half = T / 2;
  if (fits(left)) out.push({ x: px, y: py + half, dx: 0, dy: half, tiles: [left, own] });
  if (fits(above)) out.push({ x: px + half, y: py, dx: half, dy: 0, tiles: [above, own] });
  if (fits(left) && fits(above) && fits(corner))
    out.push({ x: px, y: py, dx: 0, dy: 0, tiles: [corner, above, left, own] });
  return out;
}

/** Everything in the garden that the picture of a tile depends on: the tile itself and those it can join. */
export function signature(g: Garden, x: number, y: number): string {
  return [[0, 0], ...EARLIER]
    .map(([dx, dy]) => {
      const t = tileAt(g, x + dx, y + dy);
      return t ? `${t.type}${t.seed}` : '';
    })
    .join();
}
