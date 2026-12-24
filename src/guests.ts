// Animals that pass through the garden by day and by night: they come over the fence, walk about,
// rest and leave again. They have no effect on hedgehogs, food or insects, and are never saved.
// Unlike in night.ts, the garden may change around them at any time, so nothing about it is kept.
import { isCorner, tileAt, walkCost, walkable } from './garden';
import { findPath, turnToward } from './pathfinding';
import type { Garden, TilePos, TileType } from './types';

export type GuestKind = 'cat';
export type GuestState = 'walk' | 'sit' | 'leave';

export interface Guest {
  kind: GuestKind;
  /** Which of its kind's coats it wears. */
  coat: number;
  /** In tiles, as for hedgehogs. Outside the garden while it comes and goes. */
  x: number;
  y: number;
  facing: number;
  /** Points still to walk to, in tiles. */
  path: [number, number][];
  state: GuestState;
  /** Seconds until it gets up again. */
  timer: number;
  /** Seconds until it wants to leave. */
  stay: number;
  moving: boolean;
  /** Found no way out, so it walks straight across everything. */
  direct: boolean;
}

type Range = [min: number, max: number];

interface GuestDef {
  coats: number;
  /** Tiles per second on the lawn. */
  speed: number;
  /** Seconds in the garden. */
  stay: Range;
  /** Seconds of one rest. */
  rest: Range;
  restsOn: TileType[];
}

export const GUESTS: Record<GuestKind, GuestDef> = {
  cat: { coats: 4, speed: 1.6, stay: [50, 75], rest: [4, 10], restsOn: ['grass', 'flowers'] },
};

/** Seconds without a guest: after opening the garden, and after the last one has left. */
const FIRST_WAIT: Range = [60, 300];
const NEXT_WAIT: Range = [180, 300];
const WALK: Range = [4, 12];  // how far away the next resting place is, in tiles
const TRIES = 6;              // resting places it looks at before it stays where it is
const RETRY = 10;             // seconds until the next attempt if there is no way in
const REACH = 1.1;            // how close to its centre one has to point, in tiles

const between = ([min, max]: Range): number => min + Math.random() * (max - min);
const pick = <T>(list: T[]): T => list[Math.floor(Math.random() * list.length)];
const centre = (x: number, y: number): [number, number] => [x + 0.5, y + 0.5];

export class Guests {
  list: Guest[] = [];
  private wait = between(FIRST_WAIT);

  /** Lets the next guest come at once. For debugging. */
  call(): void { this.wait = 0; }

  update(g: Garden, dt: number): void {
    if (!this.list.length) {
      this.wait -= dt;
      if (this.wait > 0) return;
      const guest = arrive(g);
      if (guest) this.list.push(guest);
      this.wait = guest ? between(NEXT_WAIT) : RETRY; // runs only while nobody is here
      return;
    }
    for (const a of this.list) updateGuest(g, a, dt);
    this.list = this.list.filter((a) => a.state !== 'leave' || a.path.length);
  }

  /** The guest at this spot, in tiles. */
  at(x: number, y: number): Guest | null {
    return this.list.find((a) => Math.hypot(a.x - x, a.y - y) < REACH) ?? null;
  }
}

/** How high it is on its way over the fence: 0 on the ground, 1 right above the fence. */
export function jumpHeight(g: Garden, { x, y }: Guest): number {
  const fromEdge = Math.min(x, y, g.w - x, g.h - y); // the middle of the fence is at 0.5
  return Math.max(0, 1 - (fromEdge - 0.5) ** 2);
}

/** A place to jump over the fence: the tile inside, and a tile outside, just out of sight. */
interface Gate { inside: TilePos; outside: TilePos }

function gates(g: Garden): Gate[] {
  const out: Gate[] = [];
  const add = (x: number, y: number, dx: number, dy: number): void => {
    if (isCorner(x, y) || !walkable(g, x + dx, y + dy)) return;
    out.push({ inside: { x: x + dx, y: y + dy }, outside: { x: x - 3 * dx, y: y - 3 * dy } });
  };
  for (let x = 0; x < g.w; x++) { add(x, 0, 0, 1); add(x, g.h - 1, 0, -1); }
  for (let y = 0; y < g.h; y++) { add(0, y, 1, 0); add(g.w - 1, y, -1, 0); }
  return out;
}

export function makeGuest(kind: GuestKind, over: Partial<Guest> = {}): Guest {
  return {
    kind, coat: Math.floor(Math.random() * GUESTS[kind].coats),
    x: 0, y: 0, facing: 0, path: [], state: 'walk', timer: 0, stay: between(GUESTS[kind].stay),
    moving: false, direct: false, ...over,
  };
}

/** Null if there is no place to come in. */
function arrive(g: Garden): Guest | null {
  const places = gates(g);
  if (!places.length) return null;
  const { inside, outside } = pick(places);
  const [x, y] = centre(outside.x, outside.y);
  return makeGuest(pick(Object.keys(GUESTS) as GuestKind[]), {
    x, y, facing: Math.atan2(inside.y - outside.y, inside.x - outside.x), path: [centre(inside.x, inside.y)],
  });
}

const tileOf = (a: Guest): TilePos => ({ x: Math.floor(a.x), y: Math.floor(a.y) });

function canRest(g: Garden, a: Guest, x: number, y: number): boolean {
  const t = tileAt(g, x, y);
  return !!t && GUESTS[a.kind].restsOn.includes(t.type);
}

function updateGuest(g: Garden, a: Guest, dt: number): void {
  a.stay -= dt;
  a.moving = false;
  if (a.state === 'sit') {
    a.timer -= dt;
    const { x, y } = tileOf(a);
    // It also gets up if something was built under it.
    if (a.timer <= 0 || !canRest(g, a, x, y)) moveOn(g, a);
    return;
  }
  if (a.path.length && !a.direct && blocked(g, a.path[0])) {
    if (a.state === 'leave') leave(g, a);
    else moveOn(g, a);
    return;
  }
  walk(g, a, dt);
  if (a.path.length || a.state === 'leave') return;
  const { x, y } = tileOf(a);
  if (canRest(g, a, x, y)) sit(a);
  else moveOn(g, a);
}

/** Something was built in its way. The fence doesn't count: it is only on the path to be jumped. */
function blocked(g: Garden, [px, py]: [number, number]): boolean {
  const x = Math.floor(px), y = Math.floor(py);
  const t = tileAt(g, x, y);
  return !!t && t.type !== 'fence' && !walkable(g, x, y);
}

function walk(g: Garden, a: Guest, dt: number): void {
  const [px, py] = a.path[0];
  const dx = px - a.x, dy = py - a.y;
  const d = Math.hypot(dx, dy);
  const { x, y } = tileOf(a);
  const step = (GUESTS[a.kind].speed / walkCost(g, x, y)) * dt;
  if (d <= step) { a.x = px; a.y = py; a.path.shift(); }
  else { a.x += (dx / d) * step; a.y += (dy / d) * step; }
  if (d > 0.001) a.facing = turnToward(a.facing, Math.atan2(dy, dx), Math.min(1, dt * 8));
  a.moving = true;
}

function sit(a: Guest): void {
  a.state = 'sit';
  a.path = [];
  a.timer = between(GUESTS[a.kind].rest);
}

/** Walk to the next resting place, or leave if it is time. */
function moveOn(g: Garden, a: Guest): void {
  const { x, y } = tileOf(a);
  const here = tileAt(g, x, y);
  // Its landing place was built over during the jump: it turns round.
  if (a.stay <= 0 || !here || here.type === 'fence') { leave(g, a); return; }
  const places: TilePos[] = [];
  for (let ty = 0; ty < g.h; ty++) for (let tx = 0; tx < g.w; tx++) {
    const d = Math.hypot(tx - x, ty - y);
    if (d >= WALK[0] && d <= WALK[1] && canRest(g, a, tx, ty)) places.push({ x: tx, y: ty });
  }
  for (let i = 0; i < TRIES && places.length; i++) {
    const to = pick(places);
    const path = findPath(g, x, y, to.x, to.y);
    if (!path) continue;
    a.state = 'walk';
    a.path = path.map(([px, py]) => centre(px, py));
    return;
  }
  // Nowhere to go, such as in a corner closed off by ponds.
  if (canRest(g, a, x, y)) sit(a);
  else leave(g, a);
}

/** Set off for the nearest place to jump over the fence. */
function leave(g: Garden, a: Guest): void {
  a.state = 'leave';
  const { x, y } = tileOf(a);
  const here = tileAt(g, x, y);
  if (here && here.type !== 'fence') {
    const away = ({ inside }: Gate): number => Math.hypot(inside.x - x, inside.y - y);
    for (const { inside, outside } of gates(g).sort((p, q) => away(p) - away(q))) {
      const path = findPath(g, x, y, inside.x, inside.y);
      if (!path) continue;
      a.path = [...path, [outside.x, outside.y]].map(([px, py]) => centre(px, py));
      return;
    }
  }
  a.direct = true;
  const sides: [number, [number, number]][] = [
    [a.x, [-2.5, a.y]], [a.y, [a.x, -2.5]], [g.w - a.x, [g.w + 2.5, a.y]], [g.h - a.y, [a.x, g.h + 2.5]],
  ];
  a.path = [sides.reduce((best, s) => (s[0] < best[0] ? s : best))[1]];
}
