// Passing animals at a bird feeder: where they sit, and who makes room for whom. The feeder is for them only: hedgehogs walk under it.
import { findTiles, tileAt } from '../model/garden';
import type { Garden, TilePos } from '../model/types';
import { GUESTS, type Guest, type GuestKind, type Seat, type Spot } from './guest';

/** Where they sit on the board, in tiles from the corner of the feeder's tile: side by side at its front edge, where the roof doesn't hide them. */
export const FEEDER_SEATS: readonly Spot[] = [
  { x: 0.2, y: 0.7 },
  { x: 0.5, y: 0.7 },
  { x: 0.8, y: 0.7 },
];
/** In the middle, for one that has the feeder for itself. */
const MIDDLE = 1;
/** They look at the grains, away from the viewer. */
const FACING_BOARD = -Math.PI / 2;
/** One that has the board for itself sits along it: its tail would hide it from the viewer. */
const ALONG_BOARD = 0;

/** Tiles from the feeder at which the others make room for one that wants it for itself. */
const MAKE_ROOM = 2.5;

export const feedersIn = (garden: Garden): TilePos[] => findTiles(garden, ({ type }) => type === 'birdfeeder');

export const seatSpot = ({ x, y, n }: Seat): [number, number] => [x + FEEDER_SEATS[n].x, y + FEEDER_SEATS[n].y];

const wantsItAlone = ({ kind }: { kind: GuestKind }): boolean => GUESTS[kind].feeds?.alone === true;

export const facingAtFeeder = (kind: GuestKind): number => (GUESTS[kind].feeds?.alone ? ALONG_BOARD : FACING_BOARD);

/** Another guest that has the feeder on this tile for itself, or is on its way there. */
const ownerOf = (feeder: TilePos, guest: Guest, guests: readonly Guest[]): Guest | undefined =>
  guests.find((other) => other !== guest && wantsItAlone(other) && isAt(feeder, other));

const isAt = ({ x, y }: TilePos, { seat }: Guest): boolean => seat?.x === x && seat.y === y;

/** A seat that it can take at this feeder. Null if there is none. */
export function freeSeat(feeder: TilePos, guest: Guest, guests: readonly Guest[]): Seat | null {
  if (ownerOf(feeder, guest, guests)) return null;
  const { x, y } = feeder;
  if (wantsItAlone(guest)) return { x, y, n: MIDDLE }; // whoever sits there flies up before it arrives
  const isTaken = (n: number): boolean => guests.some((other) => isAt(feeder, other) && other.seat?.n === n);
  const free = FEEDER_SEATS.map((_, n) => n).filter((n) => !isTaken(n));
  return free.length ? { x, y, n: free[Math.floor(Math.random() * free.length)] } : null;
}

/** The feeder has been taken away, or one is coming that wants it for itself. */
export function isSeatLost(garden: Garden, guest: Guest, guests: readonly Guest[]): boolean {
  const { seat } = guest;
  if (!seat) return false;
  if (tileAt(garden, seat.x, seat.y)?.type !== 'birdfeeder') return true;
  const owner = ownerOf(seat, guest, guests);
  if (!owner) return false;
  const [x, y] = seatSpot(seat);
  return Math.hypot(owner.x - x, owner.y - y) < MAKE_ROOM;
}
