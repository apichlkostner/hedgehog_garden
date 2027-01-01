// Where in the garden an animal can come in, rest, sing and leave again.
import { findTiles, isCorner, tileAt, walkable } from '../model/garden';
import type { Garden, TilePos } from '../model/types';
import { GUESTS, type Guest, type GuestKind, type Spot } from './guest';

const OUTSIDE = 3; // tiles beyond the edge at which a flying animal is out of sight
const RUN_UP = 3; // tiles from the fence at which one that jumps over it is out of sight

/** The middle of a tile, as a point of a path. */
export const centre = ({ x, y }: TilePos): [number, number] => [x + 0.5, y + 0.5];

export const tileOf = ({ x, y }: Spot): TilePos => ({ x: Math.floor(x), y: Math.floor(y) });

/** A place to jump over the fence: its tile, the one inside, and a tile outside, just out of sight. */
export interface Gate {
  fence: TilePos;
  inside: TilePos;
  outside: TilePos;
}

export function gates(garden: Garden): Gate[] {
  const found: Gate[] = [];
  /** (dx, dy) leads from the fence into the garden. */
  const add = (x: number, y: number, dx: number, dy: number): void => {
    const isHouse = tileAt(garden, x, y)?.type === 'wall';
    if (isHouse || isCorner(x, y) || !walkable(garden, x + dx, y + dy)) return;
    found.push({
      fence: { x, y },
      inside: { x: x + dx, y: y + dy },
      outside: { x: x - RUN_UP * dx, y: y - RUN_UP * dy },
    });
  };
  for (let x = 0; x < garden.w; x++) {
    add(x, 0, 0, 1);
    add(x, garden.h - 1, 0, -1);
  }
  for (let y = 0; y < garden.h; y++) {
    add(0, y, 1, 0);
    add(garden.w - 1, y, -1, 0);
  }
  return found;
}

/**
 * Where one comes down that gets onto the fence at `from` and runs along it for up to `length` tiles. The house and the corner posts
 * end the run, and where something stands in the way inside, it comes down before.
 */
export function endOfFenceRun(garden: Garden, from: Gate, length: number, direction: 1 | -1): Gate {
  const all = gates(garden);
  const isUpright = from.inside.y === from.fence.y;
  let end = from;
  for (let i = 1; i <= length; i++) {
    const { x, y } = from.fence;
    const next = isUpright ? { x, y: y + i * direction } : { x: x + i * direction, y };
    const type = tileAt(garden, next.x, next.y)?.type;
    if (isCorner(next.x, next.y) || (type !== 'fence' && type !== 'hole')) break;
    end = all.find(({ fence }) => fence.x === next.x && fence.y === next.y) ?? end;
  }
  return end;
}

/** The point just out of sight in this direction. */
export function wayOut(garden: Garden, from: Spot, angle: number): [number, number] {
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  const far = Math.min(toEdge(from.x, dx, garden.w), toEdge(from.y, dy, garden.h));
  return [from.x + dx * far, from.y + dy * far];
}

/** How far it is along one axis until out of sight, for a garden of this size. `direction` is the axis' part of the way. */
function toEdge(from: number, direction: number, size: number): number {
  if (direction > 0) return (size + OUTSIDE - from) / direction;
  if (direction < 0) return (-OUTSIDE - from) / direction;
  return Infinity;
}

export const outOfSight = (garden: Garden, { x, y }: Spot): boolean =>
  Math.min(x, y, garden.w - x, garden.h - y) <= -OUTSIDE;

/** All tiles where this kind rests. */
export const restingPlaces = (garden: Garden, kind: GuestKind): TilePos[] =>
  findTiles(garden, ({ type }) => GUESTS[kind].restsOn.includes(type));

/** Where a singer sits: on a house if there is one, half of the time, or anywhere on the fence. */
function perches(garden: Garden): TilePos[] {
  const houses = findTiles(garden, ({ type }) => type === 'house');
  if (houses.length && Math.random() < 0.5) return houses;
  return findTiles(garden, ({ type }) => type === 'fence').filter(({ x, y }) => !isCorner(x, y));
}

export function canRest(garden: Garden, kind: GuestKind, { x, y }: TilePos): boolean {
  const type = tileAt(garden, x, y)?.type;
  return !!type && GUESTS[kind].restsOn.includes(type);
}

/** All tiles where this guest can come down: perches for a singer, or where its kind rests. */
export const landingPlaces = (garden: Garden, { kind, sings }: Pick<Guest, 'kind' | 'sings'>): TilePos[] =>
  sings ? perches(garden) : restingPlaces(garden, kind);

/** Whether this tile is one of them. */
export function canLand(garden: Garden, { kind, sings }: Guest, tile: TilePos): boolean {
  if (!sings) return canRest(garden, kind, tile);
  const type = tileAt(garden, tile.x, tile.y)?.type;
  return type === 'house' || type === 'fence';
}

/** Something was built there. The fence doesn't count: it is only on a path to be jumped. */
export function isBlocked(garden: Garden, { x, y }: TilePos): boolean {
  const type = tileAt(garden, x, y)?.type;
  return !!type && type !== 'fence' && !walkable(garden, x, y);
}
