// Where in the garden an animal can come in, rest, sing and leave again.
import { findTiles, isCorner, tileAt, walkable } from '../model/garden';
import type { Garden, TilePos } from '../model/types';
import { GUESTS, type Guest, type GuestKind } from './guest';

const OUTSIDE = 3; // tiles beyond the edge at which a flying animal is out of sight

export const centre = (x: number, y: number): [number, number] => [x + 0.5, y + 0.5];

/** A place to jump over the fence: the tile inside, and a tile outside, just out of sight. */
export interface Gate {
  inside: TilePos;
  outside: TilePos;
}

export function gates(g: Garden): Gate[] {
  const out: Gate[] = [];
  const add = (x: number, y: number, dx: number, dy: number): void => {
    // Not over the house.
    if (isCorner(x, y) || tileAt(g, x, y)!.type === 'wall' || !walkable(g, x + dx, y + dy)) return;
    out.push({ inside: { x: x + dx, y: y + dy }, outside: { x: x - 3 * dx, y: y - 3 * dy } });
  };
  for (let x = 0; x < g.w; x++) {
    add(x, 0, 0, 1);
    add(x, g.h - 1, 0, -1);
  }
  for (let y = 0; y < g.h; y++) {
    add(0, y, 1, 0);
    add(g.w - 1, y, -1, 0);
  }
  return out;
}

/** The point just out of sight in this direction. */
export function wayOut(g: Garden, x: number, y: number, angle: number): [number, number] {
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  const toEdge = (from: number, d: number, size: number): number =>
    d > 0 ? (size + OUTSIDE - from) / d : d < 0 ? (-OUTSIDE - from) / d : Infinity;
  const far = Math.min(toEdge(x, dx, g.w), toEdge(y, dy, g.h));
  return [x + dx * far, y + dy * far];
}

/** All tiles where this kind rests. */
export function restingPlaces(g: Garden, kind: GuestKind): TilePos[] {
  const places: TilePos[] = [];
  for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) if (canRest(g, kind, x, y)) places.push({ x, y });
  return places;
}

/** Where a singer sits: on a house if there is one, half of the time, or anywhere on the fence. */
export function perches(g: Garden): TilePos[] {
  const houses = findTiles(g, (t) => t.type === 'house');
  return houses.length && Math.random() < 0.5
    ? houses
    : findTiles(g, (t) => t.type === 'fence').filter(({ x, y }) => !isCorner(x, y));
}

export const outOfSight = (g: Garden, { x, y }: Guest): boolean => Math.min(x, y, g.w - x, g.h - y) <= -OUTSIDE;

export const tileOf = (a: Guest): TilePos => ({ x: Math.floor(a.x), y: Math.floor(a.y) });

export function canRest(g: Garden, kind: GuestKind, x: number, y: number): boolean {
  const t = tileAt(g, x, y);
  return !!t && GUESTS[kind].restsOn.includes(t.type);
}

/** Whether this guest can come down here: on its perch, or where its kind rests. */
export function canLand(g: Garden, a: Guest, x: number, y: number): boolean {
  const type = tileAt(g, x, y)?.type;
  return a.sings ? type === 'house' || type === 'fence' : canRest(g, a.kind, x, y);
}

/** Something was built in its way. The fence doesn't count: it is only on the path to be jumped. */
export function blocked(g: Garden, [px, py]: [number, number]): boolean {
  const x = Math.floor(px);
  const y = Math.floor(py);
  const t = tileAt(g, x, y);
  return !!t && t.type !== 'fence' && !walkable(g, x, y);
}
