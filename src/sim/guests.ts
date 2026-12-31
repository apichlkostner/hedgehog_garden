// Animals that pass through the garden: they come over the fence or fly in, walk about, rest and leave
// again, each at its own times of the day. They have no effect on hedgehogs, food or insects, and are never saved.
// An animal that hedgehogs react to, or that eats their food, belongs in night.ts.
// Unlike in night.ts, the garden may change around them at any time, so nothing about it is kept.
import { findTiles, isCorner, tileAt, walkCost, walkable } from '../model/garden';
import { findPath, turnToward } from '../model/pathfinding';
import type { Garden, TilePos, TileType } from '../model/types';

export type TimeOfDay = 'day' | 'twilight' | 'night';
export type GuestKind = 'cat' | 'blackbird';
export type GuestState = 'arrive' | 'walk' | 'sit' | 'watch' | 'ride' | 'sing' | 'leave';

/** A spot in the garden, in tiles, as a float. */
export interface Spot {
  x: number;
  y: number;
}

/** What an animal can ride on. */
export interface Vehicle extends Spot {
  facing: number;
}

export interface Guest {
  kind: GuestKind;
  /** Which of its kind's coats it wears. */
  coat: number;
  /** In tiles, as for hedgehogs. Outside the garden while it comes and goes. */
  x: number;
  y: number;
  /** Height above the ground: 0 on it, 1 right above the fence, or as high as it flies. */
  up: number;
  facing: number;
  /** Points still to walk to, in tiles. */
  path: [number, number][];
  state: GuestState;
  /** How close a hedgehog may come, in tiles, before it stops and then goes elsewhere. 0 if it doesn't care. */
  shy: number;
  /** The mower it rides on, or is jumping onto. */
  mount: Vehicle | null;
  /** Seconds in which it doesn't stop for hedgehogs, so that it gets away from the last one. */
  hurry: number;
  /** Seconds until it gets up again, or has watched long enough. */
  timer: number;
  /** Seconds until it wants to leave. */
  stay: number;
  moving: boolean;
  /** Came to sing: it flies to a perch, sings there and leaves again, without walking about. */
  sings: boolean;
  /** Which phrase of its song it is singing, or null in between. `timer` runs until the phrase or the pause ends. */
  phrase: number | null;
  /** Goes straight across everything: it flies, or found no other way out. */
  direct: boolean;
}

type Range = [min: number, max: number];

interface GuestDef {
  coats: number;
  /** Seconds until the first one comes, after opening the garden, and until the next, after one has left. */
  firstWait: Range;
  wait: Range;
  /** How many are here at most. Where it is 0, they stay away, and those still here leave. */
  most: Record<TimeOfDay, number>;
  /** How much faster the wait passes in the twilight. */
  twilightRush: number;
  /** How fast it flies, in tiles per second. Null if it jumps over the fence instead. */
  flies: number | null;
  /** It flees from these. */
  fears: (GuestKind | 'mower')[];
  /** How likely it jumps onto a mower that comes close by day (0 to 1). Otherwise it gets out of its way. Null if it ignores mowers. */
  rides: number | null;
  /** How many of them are shy of hedgehogs (0 to 1), and from which distance. */
  shy: { share: number; from: Range };
  /** Tiles per second on the lawn. */
  speed: number;
  /** Seconds in the garden. */
  stay: Range;
  /** Seconds of one rest. */
  rest: Range;
  /** How far away its next resting place is, in tiles. */
  walk: Range;
  restsOn: TileType[];
  /** Its males (coat 0) sing in the twilight of these months, counted from April as 0. Null if it doesn't sing. */
  singsIn: Range | null;
}

export const GUESTS: Record<GuestKind, GuestDef> = {
  cat: {
    coats: 4,
    firstWait: [60, 300],
    wait: [180, 300],
    most: { day: 1, twilight: 1, night: 1 },
    twilightRush: 1,
    flies: null,
    fears: [],
    rides: 0.7, // a joke, as on robot vacuums
    shy: { share: 0.6, from: [2.5, 4.5] },
    speed: 1.6,
    stay: [50, 75],
    rest: [4, 10],
    walk: [4, 12],
    restsOn: ['grass', 'flowers'],
    singsIn: null,
  },
  blackbird: {
    coats: 2,
    firstWait: [20, 90],
    wait: [60, 150],
    most: { day: 1, twilight: 3, night: 0 },
    twilightRush: 15, // busiest after sunset and before sunrise
    flies: 7,
    fears: ['cat', 'mower'],
    rides: null,
    shy: { share: 1, from: [1.5, 2] },
    speed: 2.6,
    stay: [30, 60],
    rest: [1.5, 5],
    walk: [1, 3],
    restsOn: ['grass', 'leaves'], // it turns leaves over
    singsIn: [0, 3], // until July, as in nature
  },
};

const KINDS = Object.keys(GUESTS) as GuestKind[];
const TRIES = 6; // resting places it looks at before it stays where it is
const RETRY = 10; // seconds until the next attempt if there is no way in
const REACH = 1.1; // how close to its centre one has to point, in tiles
const WATCH: Range = [1.5, 3]; // seconds a shy animal watches a hedgehog before it goes elsewhere
const HURRY = 3; // seconds it then keeps going
const TOO_CLOSE = 1.4; // tiles at which it doesn't stop to watch any longer
const FEAR = 4; // tiles at which an animal flees from another, or from a mower
const MEETING = 1.3; // tiles at which a cat reacts to a mower
const RIDE: Range = [10, 25]; // seconds it stays on it
const LEAP = 4; // tiles per second
const GLIDE = 4; // tiles over which a bird comes down or climbs
/** How high a singer sits, on a house or the fence, as part of the height at which it flies. */
export const PERCH = 0.25;
/** Seconds of a phrase and of the pause after it, and how many phrases there are to choose from. */
export const PHRASE_TIME = 2.4;
const PHRASE_PAUSE: Range = [1, 2.5];
export const PHRASES = 16;
const OUTSIDE = 3; // tiles beyond the edge at which a flying animal is out of sight

const between = ([min, max]: Range): number => min + Math.random() * (max - min);
const pick = <T>(list: T[]): T => list[Math.floor(Math.random() * list.length)];
const anyDirection = (): number => Math.random() * Math.PI * 2;
const centre = (x: number, y: number): [number, number] => [x + 0.5, y + 0.5];

/** The part of the night that is still twilight in the evening, and where it begins again, as fractions of the night. */
const EVENING_ENDS = 0.16;
const MORNING_BEGINS = 0.8;
const BEDTIME = 2; // seconds, on average, until an animal leaves that stays away at night: not all at once

/** `phase` is the fraction of the night that has passed, or null by day. */
export const timeOfDay = (phase: number | null): TimeOfDay =>
  phase === null ? 'day' : phase < EVENING_ENDS || phase >= MORNING_BEGINS ? 'twilight' : 'night';

/** What guests get to know about the night: how far it is, the month (April is 0), and the hedgehogs that are out. */
export interface NightView {
  phase: number;
  month: number;
  hedgehogs: readonly Spot[];
}

export class Guests {
  list: Guest[] = [];
  /** Seconds until the next one of each kind; runs only while another one may come. */
  private wait = new Map<GuestKind, number>();

  constructor(private kinds: GuestKind[] = KINDS) {
    for (const kind of kinds) this.wait.set(kind, between(GUESTS[kind].firstWait));
  }

  /** Lets the next guest of this kind come at once. For debugging. */
  call(kind: GuestKind): void {
    this.wait.set(kind, 0);
  }

  /** Lets a cat jump onto this mower at once. For debugging. */
  callRider(mount: Vehicle): void {
    this.list.push(makeGuest('cat', { x: mount.x + 1, y: mount.y, state: 'ride', mount, timer: between(RIDE) }));
  }

  /** `night` is null by day. `mowers` are those that drive about. */
  update(g: Garden, dt: number, night: NightView | null, mowers: readonly Vehicle[] = []): void {
    const time = timeOfDay(night?.phase ?? null);
    for (const a of this.list) {
      const hedgehogs = night?.hedgehogs ?? [];
      if (this.meetsMower(g, a, dt, mowers, time, hedgehogs)) continue;
      updateGuest(g, a, dt, this.drivenAway(a, dt, time, mowers), hedgehogs);
    }
    this.list = this.list.filter((a) => a.state !== 'leave' || (a.path.length && !outOfSight(g, a)));
    for (const kind of this.kinds) this.invite(g, kind, dt, time, night?.month ?? null);
  }

  /** An animal that isn't afraid of mowers rides on one or steps aside. True if that is all it does now. */
  private meetsMower(
    g: Garden,
    a: Guest,
    dt: number,
    mowers: readonly Vehicle[],
    time: TimeOfDay,
    hedgehogs: readonly Spot[],
  ): boolean {
    const { rides } = GUESTS[a.kind];
    if (a.state === 'ride') {
      ride(a, dt);
      // Also when the mower is gone, because the night begins or something was built in its place.
      if (a.timer <= 0 || !a.mount || !mowers.includes(a.mount)) getOff(g, a, hedgehogs);
      return true;
    }
    if (rides === null || a.hurry > 0 || (a.state !== 'walk' && a.state !== 'sit')) return false;
    const mower = mowers.find((m) => Math.hypot(m.x - a.x, m.y - a.y) < MEETING);
    if (!mower) return false;
    const taken = this.list.some((o) => o.mount === mower);
    // Not at night, when the mower hurts hedgehogs: that would be no joke.
    if (time === 'day' && !taken && Math.random() < rides) {
      a.state = 'ride';
      a.mount = mower;
      a.path = [];
      a.timer = between(RIDE);
    } else getOff(g, a, hedgehogs);
    return true;
  }

  private invite(g: Garden, kind: GuestKind, dt: number, time: TimeOfDay, month: number | null): void {
    const def = GUESTS[kind];
    if (this.list.filter((a) => a.kind === kind).length >= def.most[time]) return;
    const wait = this.wait.get(kind)! - dt * (time === 'twilight' ? def.twilightRush : 1);
    this.wait.set(kind, wait);
    if (wait > 0) return;
    const song = def.singsIn && month !== null && month >= def.singsIn[0] && month <= def.singsIn[1];
    // One singer at a time: this is its territory.
    const sings = !!song && time === 'twilight' && !this.list.some((a) => a.kind === kind && a.sings);
    const guest = def.flies ? flyIn(g, kind, sings) : jumpIn(g, kind);
    if (guest) this.list.push(guest);
    this.wait.set(kind, guest ? between(def.wait) : RETRY);
  }

  /** The direction in which something drives it away: an animal or a mower it fears, or the night. Null if it may stay. */
  private drivenAway(a: Guest, dt: number, time: TimeOfDay, mowers: readonly Spot[]): number | null {
    const { most, fears } = GUESTS[a.kind];
    const enemies = [...this.list.filter((o) => fears.includes(o.kind)), ...(fears.includes('mower') ? mowers : [])];
    const enemy = enemies.find((o) => Math.hypot(o.x - a.x, o.y - a.y) < FEAR);
    if (enemy) return Math.atan2(a.y - enemy.y, a.x - enemy.x);
    const stays = most[time] && (!a.sings || time === 'twilight');
    return !stays && Math.random() < dt / BEDTIME ? anyDirection() : null;
  }

  /** The guest at this spot, in tiles. */
  at(x: number, y: number): Guest | null {
    return this.list.find((a) => Math.hypot(a.x - x, a.y - y) < REACH) ?? null;
  }
}

/** How high it is on its way over the fence: 0 on the ground, 1 right above the fence. */
function jumpHeight(g: Garden, { x, y }: Guest): number {
  const fromEdge = Math.min(x, y, g.w - x, g.h - y); // the middle of the fence is at 0.5
  return Math.max(0, 1 - (fromEdge - 0.5) ** 2);
}

/** A place to jump over the fence: the tile inside, and a tile outside, just out of sight. */
interface Gate {
  inside: TilePos;
  outside: TilePos;
}

function gates(g: Garden): Gate[] {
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

export function makeGuest(kind: GuestKind, over: Partial<Guest> = {}): Guest {
  const { share, from } = GUESTS[kind].shy;
  return {
    kind,
    coat: Math.floor(Math.random() * GUESTS[kind].coats),
    x: 0,
    y: 0,
    up: 0,
    facing: 0,
    path: [],
    state: 'arrive',
    shy: Math.random() < share ? between(from) : 0,
    mount: null,
    hurry: 0,
    timer: 0,
    stay: between(GUESTS[kind].stay),
    moving: false,
    sings: false,
    phrase: null,
    direct: false,
    ...over,
  };
}

/** Null if there is no place to come in. */
function jumpIn(g: Garden, kind: GuestKind): Guest | null {
  const places = gates(g);
  if (!places.length) return null;
  const { inside, outside } = pick(places);
  const [x, y] = centre(outside.x, outside.y);
  return makeGuest(kind, {
    x,
    y,
    facing: Math.atan2(inside.y - outside.y, inside.x - outside.x),
    path: [centre(inside.x, inside.y)],
  });
}

/** From any side, straight to a landing place. Null if there is none. */
function flyIn(g: Garden, kind: GuestKind, sings: boolean): Guest | null {
  const to = pick(sings ? perches(g) : restingPlaces(g, kind));
  if (!to) return null;
  const [x, y] = centre(to.x, to.y);
  const facing = anyDirection();
  const from = wayOut(g, x, y, facing + Math.PI);
  return makeGuest(kind, {
    x: from[0],
    y: from[1],
    up: 1,
    facing,
    path: [[x, y]],
    direct: true,
    ...(sings && { sings, coat: 0 }),
  });
}

/** The point just out of sight in this direction. */
function wayOut(g: Garden, x: number, y: number, angle: number): [number, number] {
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  const toEdge = (from: number, d: number, size: number): number =>
    d > 0 ? (size + OUTSIDE - from) / d : d < 0 ? (-OUTSIDE - from) / d : Infinity;
  const far = Math.min(toEdge(x, dx, g.w), toEdge(y, dy, g.h));
  return [x + dx * far, y + dy * far];
}

/** All tiles where this kind rests. */
function restingPlaces(g: Garden, kind: GuestKind): TilePos[] {
  const places: TilePos[] = [];
  for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) if (canRest(g, kind, x, y)) places.push({ x, y });
  return places;
}

/** Where a singer sits: on a house if there is one, half of the time, or anywhere on the fence. */
function perches(g: Garden): TilePos[] {
  const houses = findTiles(g, (t) => t.type === 'house');
  return houses.length && Math.random() < 0.5
    ? houses
    : findTiles(g, (t) => t.type === 'fence').filter(({ x, y }) => !isCorner(x, y));
}

const outOfSight = (g: Garden, { x, y }: Guest): boolean => Math.min(x, y, g.w - x, g.h - y) <= -OUTSIDE;

const tileOf = (a: Guest): TilePos => ({ x: Math.floor(a.x), y: Math.floor(a.y) });

function canRest(g: Garden, kind: GuestKind, x: number, y: number): boolean {
  const t = tileAt(g, x, y);
  return !!t && GUESTS[kind].restsOn.includes(t.type);
}

/** Whether this guest can come down here: on its perch, or where its kind rests. */
function canLand(g: Garden, a: Guest, x: number, y: number): boolean {
  const type = tileAt(g, x, y)?.type;
  return a.sings ? type === 'house' || type === 'fence' : canRest(g, a.kind, x, y);
}

function updateGuest(g: Garden, a: Guest, dt: number, away: number | null, hedgehogs: readonly Spot[]): void {
  a.stay -= dt;
  a.hurry -= dt;
  a.moving = false;
  if (away !== null && a.state !== 'leave') leave(g, a, away);
  if (GUESTS[a.kind].flies && a.direct) {
    fly(g, a, dt);
    return;
  }
  if (a.state === 'sing') {
    sing(g, a, dt);
    return;
  }
  if (a.state === 'watch') {
    watch(g, a, dt, hedgehogs);
    return;
  }
  if (a.shy && a.hurry <= 0 && (a.state === 'walk' || a.state === 'sit') && clearance(a, hedgehogs) < a.shy) {
    a.state = 'watch';
    a.path = [];
    a.timer = between(WATCH);
    return;
  }
  if (a.state === 'sit') {
    a.timer -= dt;
    const { x, y } = tileOf(a);
    // It also gets up if something was built under it.
    if (a.timer <= 0 || !canRest(g, a.kind, x, y)) moveOn(g, a, hedgehogs);
    return;
  }
  if (a.path.length && !a.direct && blocked(g, a.path[0])) {
    if (a.state === 'leave') leave(g, a);
    else moveOn(g, a, hedgehogs);
    return;
  }
  walk(g, a, dt);
  if (a.path.length || a.state === 'leave') return;
  const { x, y } = tileOf(a);
  if (canRest(g, a.kind, x, y)) sit(a);
  else moveOn(g, a, hedgehogs);
}

/** Jump onto the mower, then sit on it and go where it goes. */
function ride(a: Guest, dt: number): void {
  const m = a.mount!;
  a.stay -= dt;
  a.timer -= dt;
  const dx = m.x - a.x;
  const dy = m.y - a.y;
  const d = Math.hypot(dx, dy);
  const step = LEAP * dt;
  a.moving = d > step;
  if (!a.moving) {
    a.x = m.x;
    a.y = m.y;
    a.up = 0;
    a.facing = turnToward(a.facing, m.facing, Math.min(1, dt * 6));
    return;
  }
  a.x += (dx / d) * step;
  a.y += (dy / d) * step;
  a.up = 0.4 * Math.sin(Math.min(1, d / MEETING) * Math.PI);
  a.facing = turnToward(a.facing, Math.atan2(dy, dx), Math.min(1, dt * 12));
}

/** Walk away from a mower, for a while without looking back at it. */
function getOff(g: Garden, a: Guest, hedgehogs: readonly Spot[]): void {
  a.mount = null;
  a.up = 0;
  a.hurry = HURRY;
  moveOn(g, a, hedgehogs);
}

/** Whether it sits: on the ground, on its perch, or on a mower once it has landed there. */
export const isResting = (a: Guest): boolean =>
  a.state === 'sit' || a.state === 'watch' || a.state === 'sing' || (a.state === 'ride' && !a.moving);

/** Its distance to the nearest hedgehog. */
const clearance = (from: Spot, hedgehogs: readonly Spot[]): number =>
  Math.min(...hedgehogs.map((h) => Math.hypot(h.x - from.x, h.y - from.y)));

/** Keep an eye on the nearest hedgehog, then go elsewhere: at once if it comes too close or has walked off. */
function watch(g: Garden, a: Guest, dt: number, hedgehogs: readonly Spot[]): void {
  a.timer -= dt;
  const distance = clearance(a, hedgehogs);
  if (a.timer <= 0 || distance < TOO_CLOSE || distance > a.shy + 1) {
    a.hurry = HURRY;
    moveOn(g, a, hedgehogs);
    return;
  }
  const h = hedgehogs.find((o) => clearance(a, [o]) === distance)!;
  a.facing = turnToward(a.facing, Math.atan2(h.y - a.y, h.x - a.x), Math.min(1, dt * 5));
}

/** Something was built in its way. The fence doesn't count: it is only on the path to be jumped. */
function blocked(g: Garden, [px, py]: [number, number]): boolean {
  const x = Math.floor(px);
  const y = Math.floor(py);
  const t = tileAt(g, x, y);
  return !!t && t.type !== 'fence' && !walkable(g, x, y);
}

function walk(g: Garden, a: Guest, dt: number): void {
  const [px, py] = a.path[0];
  const dx = px - a.x;
  const dy = py - a.y;
  const d = Math.hypot(dx, dy);
  const { x, y } = tileOf(a);
  const { speed, flies } = GUESTS[a.kind];
  const flying = flies !== null && a.direct;
  const step = (flying ? flies : speed / walkCost(g, x, y)) * dt;
  if (d <= step) {
    a.x = px;
    a.y = py;
    a.path.shift();
  } else {
    a.x += (dx / d) * step;
    a.y += (dy / d) * step;
  }
  if (d > 0.001) a.facing = turnToward(a.facing, Math.atan2(dy, dx), Math.min(1, dt * 8));
  a.moving = true;
  if (flies === null) a.up = jumpHeight(g, a);
}

/** Flying in, down to the landing place, or away and up. */
function fly(g: Garden, a: Guest, dt: number): void {
  if (a.state === 'arrive') {
    const [x, y] = a.path[0];
    // Something was built where it wants to land.
    if (!canLand(g, a, Math.floor(x), Math.floor(y))) {
      const to = pick(a.sings ? perches(g) : restingPlaces(g, a.kind));
      if (!to) {
        leave(g, a);
        return;
      }
      a.path = [centre(to.x, to.y)];
    }
  }
  const before = { x: a.x, y: a.y };
  walk(g, a, dt);
  if (a.state === 'leave') {
    a.up = Math.min(1, a.up + Math.hypot(a.x - before.x, a.y - before.y) / GLIDE);
    return;
  }
  const ground = a.sings ? PERCH : 0;
  a.up = a.path.length
    ? Math.max(ground, Math.min(1, Math.hypot(a.path[0][0] - a.x, a.path[0][1] - a.y) / GLIDE))
    : ground;
  if (a.path.length) return;
  a.direct = false;
  if (!a.sings) {
    sit(a);
    return;
  }
  a.state = 'sing';
  a.timer = 0.5; // it looks around first
}

/** Phrases and pauses in turn, until its time is up or its perch is gone. */
function sing(g: Garden, a: Guest, dt: number): void {
  const { x, y } = tileOf(a);
  a.timer -= dt;
  if (!canLand(g, a, x, y) || (a.stay <= 0 && a.phrase === null)) {
    leave(g, a);
    return;
  }
  if (a.timer > 0) return;
  const pause = a.phrase !== null;
  a.phrase = pause ? null : Math.floor(Math.random() * PHRASES);
  a.timer = pause ? between(PHRASE_PAUSE) : PHRASE_TIME;
}

function sit(a: Guest): void {
  a.state = 'sit';
  a.path = [];
  a.timer = between(GUESTS[a.kind].rest);
}

/** Walk to the next resting place, or leave if it is time. */
function moveOn(g: Garden, a: Guest, hedgehogs: readonly Spot[]): void {
  const { x, y } = tileOf(a);
  const here = tileAt(g, x, y);
  // Its landing place was built over during the jump: it turns round.
  if (a.stay <= 0 || !here || here.type === 'fence') {
    leave(g, a);
    return;
  }
  const [near, far] = GUESTS[a.kind].walk;
  const places = restingPlaces(g, a.kind).filter((p) => {
    const d = Math.hypot(p.x - x, p.y - y);
    return d >= near && d <= far && (!a.shy || clearance({ x: p.x + 0.5, y: p.y + 0.5 }, hedgehogs) > a.shy + 1);
  });
  let best: [number, number][] | null = null;
  let bestClearance = -Infinity;
  for (let i = 0; i < TRIES && places.length; i++) {
    const to = pick(places);
    const path = findPath(g, x, y, to.x, to.y);
    if (!path) continue;
    const points = path.map(([px, py]) => centre(px, py));
    // A shy one compares several ways and takes the one that keeps furthest away from hedgehogs.
    const room = a.shy ? Math.min(...points.map(([px, py]) => clearance({ x: px, y: py }, hedgehogs))) : 0;
    if (room > bestClearance) {
      best = points;
      bestClearance = room;
    }
    if (!a.shy) break;
  }
  if (best) {
    a.state = 'walk';
    a.path = best;
    return;
  }
  // Nowhere to go, such as in a corner closed off by ponds, or with hedgehogs everywhere.
  if (canRest(g, a.kind, x, y)) sit(a);
  else leave(g, a);
}

/** Set off for the nearest place to jump over the fence, or fly off in the direction `away`. */
function leave(g: Garden, a: Guest, away = anyDirection()): void {
  a.state = 'leave';
  a.phrase = null;
  if (GUESTS[a.kind].flies) {
    a.direct = true;
    a.path = [wayOut(g, a.x, a.y, away)];
    return;
  }
  const { x, y } = tileOf(a);
  const here = tileAt(g, x, y);
  if (here && here.type !== 'fence') {
    const distance = ({ inside }: Gate): number => Math.hypot(inside.x - x, inside.y - y);
    for (const { inside, outside } of gates(g).sort((p, q) => distance(p) - distance(q))) {
      const path = findPath(g, x, y, inside.x, inside.y);
      if (!path) continue;
      a.path = [...path, [outside.x, outside.y]].map(([px, py]) => centre(px, py));
      return;
    }
  }
  a.direct = true;
  const sides: [number, [number, number]][] = [
    [a.x, [-2.5, a.y]],
    [a.y, [a.x, -2.5]],
    [g.w - a.x, [g.w + 2.5, a.y]],
    [g.h - a.y, [a.x, g.h + 2.5]],
  ];
  a.path = [sides.reduce((best, s) => (s[0] < best[0] ? s : best))[1]];
}
