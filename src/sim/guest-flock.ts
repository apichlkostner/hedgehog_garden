// Birds that come and go together: one leads, the others stay near it. The leader doesn't know that it has followers.
import type { TilePos } from '../model/types';
import type { Guest, Spot } from './guest';

/** How far from their leader the others look for a place, in tiles. */
const FLOCK_REACH = 2.5;
/** From this distance on they fly after it instead of hopping. */
const LEFT_BEHIND = 4;

/** Where it is going, or is if it stays. */
export function goalOf({ x, y, path }: Guest): Spot {
  const last = path.at(-1);
  return last ? { x: last[0], y: last[1] } : { x, y };
}

const distance = (one: Spot, other: Spot): number => Math.hypot(one.x - other.x, one.y - other.y);

/** All that belong together with it, itself included. */
export function flockOf(guest: Guest, guests: readonly Guest[]): Guest[] {
  const leader = guest.leader ?? guest;
  return guests.filter((other) => other === guest || other === leader || other.leader === leader);
}

/** Those of the tiles that are near the leader and not taken by another of the flock. All of them for a guest without a leader. */
export function placesInFlock(places: TilePos[], guest: Guest, guests: readonly Guest[]): TilePos[] {
  const { leader } = guest;
  if (!leader) return places;
  const middle = goalOf(leader);
  const taken = flockOf(guest, guests)
    .filter((other) => other !== guest)
    .map(goalOf);
  return places.filter(({ x, y }) => {
    const isTaken = taken.some((spot) => Math.floor(spot.x) === x && Math.floor(spot.y) === y);
    return !isTaken && distance({ x: x + 0.5, y: y + 0.5 }, middle) < FLOCK_REACH;
  });
}

export const isLeftBehind = (guest: Guest): boolean =>
  guest.leader !== null && distance(guest, goalOf(guest.leader)) > LEFT_BEHIND;
