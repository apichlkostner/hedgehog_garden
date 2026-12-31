// Animals that pass through the garden: they come over the fence or fly in, walk about, rest and leave
// again, each at its own times of the day. They have no effect on hedgehogs, food or insects, and are never saved.
// An animal that hedgehogs react to, or that eats their food, belongs in night.ts.
// Unlike in night.ts, the garden may change around them at any time, so nothing about it is kept.
import { tileAt, walkCost } from '../model/garden';
import { between, clamp } from '../model/numbers';
import { findPath, turnToward } from '../model/pathfinding';
import type { Garden, TilePos } from '../model/types';
import {
  GUESTS,
  type Guest,
  type GuestKind,
  PERCH,
  PHRASE_TIME,
  type Range,
  type Spot,
  type TimeOfDay,
  type Vehicle,
  makeGuest,
  timeOfDay,
} from './guest';
import {
  type Gate,
  canLand,
  canRest,
  centre,
  gates,
  isBlocked,
  landingPlaces,
  outOfSight,
  restingPlaces,
  tileOf,
  wayOut,
} from './guest-places';

const KINDS = Object.keys(GUESTS) as GuestKind[];
const TRIES = 6; // resting places it looks at before it stays where it is
const RETRY = 10; // seconds until the next attempt if there is no way in
const REACH = 1.1; // how close to its centre one has to point, in tiles
const BEDTIME = 2; // seconds, on average, until an animal leaves that stays away at night: not all at once

const WATCH: Range = [1.5, 3]; // seconds a shy animal watches a hedgehog before it goes elsewhere
const HURRY = 3; // seconds it then keeps going
const TOO_CLOSE = 1.4; // tiles at which it doesn't stop to watch any longer
const SHY_MARGIN = 1; // tiles further away than it is shy, at which a hedgehog no longer matters
const FEAR = 4; // tiles at which an animal flees from another, or from a mower

const MEETING = 1.3; // tiles at which a cat reacts to a mower
const RIDE: Range = [10, 25]; // seconds it stays on it
const LEAP = 4; // tiles per second
const LEAP_HEIGHT = 0.4; // as Guest.up

const GLIDE = 4; // tiles over which a bird comes down or climbs
const LOOKS_AROUND = 0.5; // seconds between landing on its perch and the first phrase
const PHRASE_PAUSE: Range = [1, 2.5]; // seconds
const PHRASES = 16; // to choose from

/** How far outside the fence it goes if it found no way and walks straight across everything, in tiles. */
const STRAIGHT_OUT = 2.5;

// How fast it turns, as the share of the way per second
const TURN_WATCHING = 5;
const TURN_RIDING = 6;
const TURN_WALKING = 8;
const TURN_LEAPING = 12;

/** What guests get to know about the night: how far it is, the month (April is 0), and the hedgehogs that are out. */
export interface NightView {
  phase: number;
  month: number;
  hedgehogs: readonly Spot[];
}

/** What is around the guests just now. */
interface Surroundings {
  garden: Garden;
  time: TimeOfDay;
  hedgehogs: readonly Spot[];
  /** Those that drive about. */
  mowers: readonly Vehicle[];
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
  update(garden: Garden, dt: number, night: NightView | null, mowers: readonly Vehicle[] = []): void {
    const time = timeOfDay(night?.phase ?? null);
    const around: Surroundings = { garden, time, hedgehogs: night?.hedgehogs ?? [], mowers };
    for (const guest of this.list) {
      if (guest.state === 'ride') ride(guest, around, dt);
      else if (!this.meetsMower(guest, around)) updateGuest(guest, around, dt, this.drivenAway(guest, around, dt));
    }
    this.list = this.list.filter((guest) => !hasLeft(garden, guest));
    for (const kind of this.kinds) this.invite(garden, kind, dt, time, night?.month ?? null);
  }

  /** An animal that isn't afraid of mowers jumps onto one that comes close, or steps aside. False if there is none. */
  private meetsMower(guest: Guest, around: Surroundings): boolean {
    const { rides } = GUESTS[guest.kind];
    if (rides === null || guest.hurry > 0 || !isAtLeisure(guest)) return false;
    const mower = around.mowers.find((other) => distance(other, guest) < MEETING);
    if (!mower) return false;
    const isTaken = this.list.some(({ mount }) => mount === mower);
    // Not at night, when the mower hurts hedgehogs: that would be no joke.
    if (around.time === 'day' && !isTaken && Math.random() < rides) {
      guest.state = 'ride';
      guest.mount = mower;
      guest.path = [];
      guest.timer = between(RIDE);
    } else getAway(guest, around);
    return true;
  }

  /** The direction in which something drives it away: an animal or a mower it fears, or the night. Null if it may stay. */
  private drivenAway(guest: Guest, { time, mowers }: Surroundings, dt: number): number | null {
    const { most, fears } = GUESTS[guest.kind];
    const enemies: Spot[] = this.list.filter(({ kind }) => fears.includes(kind));
    if (fears.includes('mower')) enemies.push(...mowers);
    const enemy = enemies.find((other) => distance(other, guest) < FEAR);
    if (enemy) return directionTo(enemy, guest);
    const mayStay = most[time] > 0 && (!guest.sings || time === 'twilight');
    return !mayStay && Math.random() < dt / BEDTIME ? anyDirection() : null;
  }

  /** Lets the next one of this kind come when its time has come and there is room. */
  private invite(garden: Garden, kind: GuestKind, dt: number, time: TimeOfDay, month: number | null): void {
    const { most, twilightRush, flies, wait } = GUESTS[kind];
    const present = this.list.filter((guest) => guest.kind === kind);
    if (present.length >= most[time]) return;
    const left = this.wait.get(kind)! - dt * (time === 'twilight' ? twilightRush : 1); // set in the constructor
    this.wait.set(kind, left);
    if (left > 0) return;
    // One singer at a time: this is its territory.
    const sings = time === 'twilight' && isSongSeason(kind, month) && !present.some((guest) => guest.sings);
    const guest = flies ? flyIn(garden, kind, sings) : jumpIn(garden, kind);
    if (guest) this.list.push(guest);
    this.wait.set(kind, guest ? between(wait) : RETRY);
  }

  /** The guest at this spot, in tiles. */
  at(x: number, y: number): Guest | null {
    return this.list.find((guest) => distance(guest, { x, y }) < REACH) ?? null;
  }
}

// ---------------------------------------------------------------- small questions

const pick = <T>(list: readonly T[]): T | undefined => list[Math.floor(Math.random() * list.length)];
const anyDirection = (): number => Math.random() * Math.PI * 2;
const distance = (one: Spot, other: Spot): number => Math.hypot(one.x - other.x, one.y - other.y);
const directionTo = (from: Spot, to: Spot): number => Math.atan2(to.y - from.y, to.x - from.x);

/** The distance to the nearest hedgehog. Infinity if none is out. */
const clearance = (from: Spot, hedgehogs: readonly Spot[]): number =>
  Math.min(...hedgehogs.map((hedgehog) => distance(hedgehog, from)));

/** It walks about or rests, so it has time for what is going on around it. */
const isAtLeisure = ({ state }: Guest): boolean => state === 'walk' || state === 'sit';

const isFlying = ({ kind, direct }: Guest): boolean => GUESTS[kind].flies !== null && direct;

const hasLeft = (garden: Garden, guest: Guest): boolean =>
  guest.state === 'leave' && (!guest.path.length || outOfSight(garden, guest));

/** `month` is null by day, when nobody sings. */
function isSongSeason(kind: GuestKind, month: number | null): boolean {
  const { singsIn } = GUESTS[kind];
  return singsIn !== null && month !== null && month >= singsIn[0] && month <= singsIn[1];
}

/** How high it is on its way over the fence: 0 on the ground, 1 right above the fence. */
function jumpHeight(garden: Garden, { x, y }: Guest): number {
  const fromEdge = Math.min(x, y, garden.w - x, garden.h - y); // the middle of the fence is at 0.5
  return Math.max(0, 1 - (fromEdge - 0.5) ** 2);
}

function turn(guest: Guest, direction: number, speed: number, dt: number): void {
  guest.facing = turnToward(guest.facing, direction, Math.min(1, dt * speed));
}

// ---------------------------------------------------------------- coming

/** Null if there is no place to come in. */
function jumpIn(garden: Garden, kind: GuestKind): Guest | null {
  const places = gates(garden);
  const gate = places.length ? pick(places) : undefined;
  if (!gate) return null;
  const [x, y] = centre(gate.outside);
  return makeGuest(kind, { x, y, facing: directionTo(gate.outside, gate.inside), path: [centre(gate.inside)] });
}

/** From any side, straight to a landing place. Null if there is none. */
function flyIn(garden: Garden, kind: GuestKind, sings: boolean): Guest | null {
  const place = pick(landingPlaces(garden, { kind, sings }));
  if (!place) return null;
  const landing = centre(place);
  const facing = anyDirection();
  const [x, y] = wayOut(garden, { x: landing[0], y: landing[1] }, facing + Math.PI);
  const guest = makeGuest(kind, { x, y, up: 1, facing, path: [landing], direct: true, sings });
  if (sings) guest.coat = 0; // only males sing
  return guest;
}

// ---------------------------------------------------------------- in the garden

/** `away` is the direction in which something drives it away, or null. */
function updateGuest(guest: Guest, around: Surroundings, dt: number, away: number | null): void {
  const { garden, hedgehogs } = around;
  guest.stay -= dt;
  guest.hurry -= dt;
  guest.moving = false;
  if (away !== null && guest.state !== 'leave') leave(garden, guest, away);
  if (isFlying(guest)) fly(garden, guest, dt);
  else if (guest.state === 'sing') sing(garden, guest, dt);
  else if (guest.state === 'watch') watch(guest, around, dt);
  else if (isStartled(guest, hedgehogs)) startWatching(guest);
  else if (guest.state === 'sit') rest(guest, around, dt);
  else stroll(guest, around, dt);
}

/** A hedgehog has come closer than a shy animal likes. */
const isStartled = (guest: Guest, hedgehogs: readonly Spot[]): boolean =>
  guest.shy > 0 && guest.hurry <= 0 && isAtLeisure(guest) && clearance(guest, hedgehogs) < guest.shy;

function startWatching(guest: Guest): void {
  guest.state = 'watch';
  guest.path = [];
  guest.timer = between(WATCH);
}

/** Keep an eye on the nearest hedgehog, then go elsewhere: at once if it comes too close or has walked off. */
function watch(guest: Guest, around: Surroundings, dt: number): void {
  guest.timer -= dt;
  const nearest = clearance(guest, around.hedgehogs);
  const hedgehog = around.hedgehogs.find((other) => distance(other, guest) === nearest);
  if (!hedgehog || guest.timer <= 0 || nearest < TOO_CLOSE || nearest > guest.shy + SHY_MARGIN) {
    getAway(guest, around);
    return;
  }
  turn(guest, directionTo(guest, hedgehog), TURN_WATCHING, dt);
}

function sit(guest: Guest): void {
  guest.state = 'sit';
  guest.path = [];
  guest.timer = between(GUESTS[guest.kind].rest);
}

/** Sit until the time is up, or something was built under it. */
function rest(guest: Guest, around: Surroundings, dt: number): void {
  guest.timer -= dt;
  if (guest.timer <= 0 || !canRest(around.garden, guest.kind, tileOf(guest))) moveOn(guest, around);
}

/** Follow the path, over the fence or on the ground, and rest at its end. */
function stroll(guest: Guest, around: Surroundings, dt: number): void {
  const { garden } = around;
  if (isWayBlocked(garden, guest)) {
    if (guest.state === 'leave') leave(garden, guest);
    else moveOn(guest, around);
    return;
  }
  walk(garden, guest, dt);
  if (guest.path.length || guest.state === 'leave') return;
  if (canRest(garden, guest.kind, tileOf(guest))) sit(guest);
  else moveOn(guest, around);
}

function isWayBlocked(garden: Garden, { path, direct }: Guest): boolean {
  if (direct || !path.length) return false;
  const [x, y] = path[0];
  return isBlocked(garden, tileOf({ x, y }));
}

/** One step along the path, on the ground or in the air. */
function walk(garden: Garden, guest: Guest, dt: number): void {
  const [x, y] = guest.path[0];
  const next = { x, y };
  const left = distance(next, guest);
  const direction = directionTo(guest, next);
  const step = speedOf(garden, guest) * dt;
  if (left <= step) {
    guest.x = x;
    guest.y = y;
    guest.path.shift();
  } else {
    guest.x += ((x - guest.x) / left) * step;
    guest.y += ((y - guest.y) / left) * step;
  }
  if (left > 0.001) turn(guest, direction, TURN_WALKING, dt);
  guest.moving = true;
  if (GUESTS[guest.kind].flies === null) guest.up = jumpHeight(garden, guest);
}

/** In tiles per second, where it is now. */
function speedOf(garden: Garden, guest: Guest): number {
  const { speed, flies } = GUESTS[guest.kind];
  if (flies !== null && guest.direct) return flies;
  const { x, y } = tileOf(guest);
  return speed / walkCost(garden, x, y);
}

/** Go to the next resting place, or leave if it is time. */
function moveOn(guest: Guest, around: Surroundings): void {
  const { garden } = around;
  const from = tileOf(guest);
  const here = tileAt(garden, from.x, from.y);
  // Not in the garden, if its landing place was built over during the jump: it turns round.
  const isStillOutside = !here || here.type === 'fence';
  if (guest.stay <= 0 || isStillOutside) {
    leave(garden, guest);
    return;
  }
  const path = wayToRest(guest, from, around);
  if (path) {
    guest.state = 'walk';
    guest.path = path;
    return;
  }
  // Nowhere to go, such as in a corner closed off by ponds, or with hedgehogs everywhere.
  if (canRest(garden, guest.kind, from)) sit(guest);
  else leave(garden, guest);
}

/** The same, but for a while it looks at nothing around it, so that it gets away from here. */
function getAway(guest: Guest, around: Surroundings): void {
  guest.hurry = HURRY;
  moveOn(guest, around);
}

/** A path to a random resting place. A shy one compares several and takes the one that keeps furthest away from hedgehogs. */
function wayToRest(guest: Guest, from: TilePos, { garden, hedgehogs }: Surroundings): [number, number][] | null {
  const places = nextPlaces(guest, from, garden, hedgehogs);
  if (!places.length) return null;
  let best: [number, number][] | null = null;
  let bestClearance = -Infinity;
  for (let i = 0; i < TRIES; i++) {
    const to = pick(places);
    const tiles = to && findPath(garden, from.x, from.y, to.x, to.y);
    if (!tiles) continue;
    const path = tiles.map(([x, y]) => centre({ x, y }));
    if (!guest.shy) return path;
    const closest = Math.min(...path.map(([x, y]) => clearance({ x, y }, hedgehogs)));
    if (closest > bestClearance) {
      best = path;
      bestClearance = closest;
    }
  }
  return best;
}

/** Resting places at the distance its kind likes to walk, and for a shy one away from the hedgehogs. */
function nextPlaces(guest: Guest, from: TilePos, garden: Garden, hedgehogs: readonly Spot[]): TilePos[] {
  const [nearest, farthest] = GUESTS[guest.kind].walk;
  return restingPlaces(garden, guest.kind).filter((place) => {
    const far = distance(place, from);
    if (far < nearest || far > farthest) return false;
    const [x, y] = centre(place);
    return !guest.shy || clearance({ x, y }, hedgehogs) > guest.shy + SHY_MARGIN;
  });
}

// ---------------------------------------------------------------- on a mower

/** Jump onto the mower, then sit on it and go where it goes, until the ride is over. */
function ride(guest: Guest, around: Surroundings, dt: number): void {
  const { mount } = guest;
  guest.stay -= dt;
  guest.timer -= dt;
  if (mount) follow(guest, mount, dt);
  // Also when the mower is gone, because the night begins or something was built in its place.
  if (guest.timer <= 0 || !mount || !around.mowers.includes(mount)) {
    guest.mount = null;
    guest.up = 0;
    getAway(guest, around);
  }
}

function follow(guest: Guest, mower: Vehicle, dt: number): void {
  const left = distance(mower, guest);
  const step = LEAP * dt;
  guest.moving = left > step;
  if (!guest.moving) {
    guest.x = mower.x;
    guest.y = mower.y;
    guest.up = 0;
    turn(guest, mower.facing, TURN_RIDING, dt);
    return;
  }
  const direction = directionTo(guest, mower);
  guest.x += ((mower.x - guest.x) / left) * step;
  guest.y += ((mower.y - guest.y) / left) * step;
  guest.up = LEAP_HEIGHT * Math.sin(Math.min(1, left / MEETING) * Math.PI);
  turn(guest, direction, TURN_LEAPING, dt);
}

// ---------------------------------------------------------------- in the air

/** Flying in, down to the landing place, or away and up. */
function fly(garden: Garden, guest: Guest, dt: number): void {
  if (guest.state === 'arrive' && !hasLandingPlace(garden, guest)) {
    leave(garden, guest);
    return;
  }
  const before = { x: guest.x, y: guest.y };
  walk(garden, guest, dt);
  if (guest.state === 'leave') {
    guest.up = Math.min(1, guest.up + distance(guest, before) / GLIDE);
    return;
  }
  const ground = guest.sings ? PERCH : 0;
  if (guest.path.length) {
    const [x, y] = guest.path[0];
    guest.up = clamp(distance({ x, y }, guest) / GLIDE, ground, 1);
    return;
  }
  guest.up = ground;
  land(guest);
}

/** Looks for another landing place if something was built on its own. False if there is none. */
function hasLandingPlace(garden: Garden, guest: Guest): boolean {
  const [x, y] = guest.path[0];
  if (canLand(garden, guest, tileOf({ x, y }))) return true;
  const place = pick(landingPlaces(garden, guest));
  if (!place) return false;
  guest.path = [centre(place)];
  return true;
}

function land(guest: Guest): void {
  guest.direct = false;
  if (!guest.sings) {
    sit(guest);
    return;
  }
  guest.state = 'sing';
  guest.timer = LOOKS_AROUND;
}

/** Phrases and pauses in turn, until its time is up or its perch is gone. */
function sing(garden: Garden, guest: Guest, dt: number): void {
  const isPause = guest.phrase === null;
  guest.timer -= dt;
  if (!canLand(garden, guest, tileOf(guest)) || (guest.stay <= 0 && isPause)) {
    leave(garden, guest);
    return;
  }
  if (guest.timer > 0) return;
  guest.phrase = isPause ? Math.floor(Math.random() * PHRASES) : null;
  guest.timer = isPause ? PHRASE_TIME : between(PHRASE_PAUSE);
}

// ---------------------------------------------------------------- leaving

/** Set off for the nearest place to jump over the fence, or fly off in the direction `away`. */
function leave(garden: Garden, guest: Guest, away = anyDirection()): void {
  guest.state = 'leave';
  guest.phrase = null;
  if (GUESTS[guest.kind].flies !== null) {
    guest.direct = true;
    guest.path = [wayOut(garden, guest, away)];
    return;
  }
  const path = wayOverFence(garden, tileOf(guest));
  guest.direct = !path;
  guest.path = path ?? [straightOut(garden, guest)];
}

/** Null if it can't reach any part of the fence, or is on it already. */
function wayOverFence(garden: Garden, from: TilePos): [number, number][] | null {
  const here = tileAt(garden, from.x, from.y);
  if (!here || here.type === 'fence') return null;
  const byDistance = (one: Gate, other: Gate): number => distance(one.inside, from) - distance(other.inside, from);
  for (const { inside, outside } of gates(garden).sort(byDistance)) {
    const path = findPath(garden, from.x, from.y, inside.x, inside.y);
    if (path) return [...path.map(([x, y]) => centre({ x, y })), centre(outside)];
  }
  return null;
}

/** The point outside the nearest side of the garden. */
function straightOut(garden: Garden, { x, y }: Spot): [number, number] {
  const sides: { distance: number; to: [number, number] }[] = [
    { distance: x, to: [-STRAIGHT_OUT, y] },
    { distance: y, to: [x, -STRAIGHT_OUT] },
    { distance: garden.w - x, to: [garden.w + STRAIGHT_OUT, y] },
    { distance: garden.h - y, to: [x, garden.h + STRAIGHT_OUT] },
  ];
  return sides.reduce((nearest, side) => (side.distance < nearest.distance ? side : nearest)).to;
}
