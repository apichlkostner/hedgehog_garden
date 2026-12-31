// A mother and her hoglets on their walk: how far the young stray, who waits for whom, and how they make room for each other.
// The walking itself, such as followMother(), is in night.ts.
import { walkable } from '../model/garden';
import { HOGLET_WEIGHT, INDEPENDENT_WEIGHT } from '../model/hedgehog';
import { clamp } from '../model/numbers';
import type { Garden } from '../model/types';
import { type Actor, distance, isOut, sameNest } from './actor';

/** How far from its mother a hoglet strays, in tiles: on its first night out, and one that will soon go alone. */
const LEASH_NEWBORN = 3;
const LEASH_GROWN = 5.5;
const SET_OFF = 0.6; // share of the leash at which hoglets set off while their mother walks
const WAIT_SLACK = 2; // tiles beyond the leash before the mother waits
/** Where in a tile each hoglet of a family walks, from its centre, so that they don't end up on one spot. */
const PLACES = [
  [-0.27, -0.27],
  [0.27, 0.27],
  [0.27, -0.27],
  [-0.27, 0.27],
];
/** How far apart, in tiles, hoglets keep from each other and from their mother. */
const HOGLET_GAP = 0.6;
const MOTHER_GAP = 0.9;
const NUDGE_SPEED = 0.5; // tiles per second at which they make room, slower than they walk

/** How far a hoglet of this weight strays from its mother, in tiles. */
export function leash(weight: number): number {
  const grown = clamp((weight - HOGLET_WEIGHT) / (INDEPENDENT_WEIGHT - HOGLET_WEIGHT), 0, 1);
  return LEASH_NEWBORN + (LEASH_GROWN - LEASH_NEWBORN) * grown;
}

/** The distance at which a hoglet starts to follow. It is shorter while its mother walks, so the young set off with her. */
export function followFrom(hoglet: Actor, mother: Actor): number {
  return leash(hoglet.rec.weight) * (mother.path.length ? SET_OFF : 1);
}

/** The mother this hoglet follows now; null for everyone else, and if she isn't about. */
export function leaderOf(hedgehog: Actor): Actor | null {
  return hedgehog.mother && isOut(hedgehog.mother) ? hedgehog.mother : null;
}

/** The mother this hoglet follows now, and its siblings that are out with her. Empty for everyone else. */
export function companionsOf(hedgehog: Actor): Actor[] {
  const mother = leaderOf(hedgehog);
  if (!mother) return [];
  return [mother, ...mother.young.filter((sibling) => sibling !== hedgehog && isOut(sibling))];
}

/** A mother waits for hoglets still in the nest or far behind. Those from her nest can always reach her. */
export function mustWait(mother: Actor): boolean {
  return mother.young.some((hoglet) => {
    if (!sameNest(hoglet, mother)) return false;
    if (hoglet.state === 'waiting') return true;
    return isOut(hoglet) && distance(hoglet, mother) > leash(hoglet.rec.weight) + WAIT_SLACK;
  });
}

/** Which points a hedgehog may head for: a hoglet only those near its mother. Every goal it chooses must pass this. */
export function reach(hedgehog: Actor): (x: number, y: number) => boolean {
  const mother = leaderOf(hedgehog);
  if (!mother) return () => true;
  const farthest = leash(hedgehog.rec.weight);
  return (x, y) => Math.hypot(x - mother.x, y - mother.y) <= farthest;
}

/** Where in a tile it walks, from the centre: hoglets that follow their mother each in a place of their own. */
export function placeInTile(hedgehog: Actor): number[] {
  return hedgehog.mother ? PLACES[hedgehog.mother.young.indexOf(hedgehog) % PLACES.length] : [0, 0];
}

/** Members of a family that stand too close step apart. Slower than they walk, so it never stops anyone. */
export function makeRoom(garden: Garden, mother: Actor, dt: number): void {
  const young = mother.young.filter(isOut);
  young.forEach((hoglet, i) => {
    if (isOut(mother)) nudge(garden, hoglet, mother, MOTHER_GAP, dt);
    for (const sibling of young.slice(0, i)) nudge(garden, hoglet, sibling, HOGLET_GAP, dt);
  });
}

/** Move a hoglet away from another hedgehog, unless it is far enough or something is in the way. */
function nudge(garden: Garden, hoglet: Actor, from: Actor, gap: number, dt: number): void {
  const apart = distance(hoglet, from);
  if (apart >= gap) return;
  // On the very same spot there is no direction between them: step to the side.
  const angle = apart > 0.001 ? Math.atan2(hoglet.y - from.y, hoglet.x - from.x) : hoglet.facing + Math.PI / 2;
  const step = Math.min(gap - apart, NUDGE_SPEED * dt);
  const x = hoglet.x + Math.cos(angle) * step;
  const y = hoglet.y + Math.sin(angle) * step;
  if (!walkable(garden, Math.floor(x), Math.floor(y))) return;
  hoglet.x = x;
  hoglet.y = y;
  hoglet.moving = true;
}
