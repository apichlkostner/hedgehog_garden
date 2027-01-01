// The winter in about a minute: a few days and nights between November and April, played by themselves. A mere
// sight, like the guests: it runs outside Night, is never saved, and changes neither the garden nor a hedgehog.
// When it begins, endSeason() has long set the game to April. No texts here: `note` is a code.
import { findTiles, holes, key, parseKey, tileAt } from '../model/garden';
import { shuffle } from '../model/numbers';
import { findPath, turnToward } from '../model/pathfinding';
import type { Garden, TilePos, TileType } from '../model/types';
import { DRONE_SPEED } from './search-drone';

export type WinterMonth = 'december' | 'newYearsEve' | 'january' | 'march';
/** How the garden looks: as in November, in the snow, or while the snow melts. */
export type WinterStage = 'frost' | 'snow' | 'thaw';
/** The sentence beside the garden. */
export type WinterNote = 'sleep' | 'weak' | 'stirs' | 'fireworks' | 'calm' | 'newYear' | 'thaw';

/** Days, each followed by its night, in seconds. The times below refer to these. */
const DAYS: { month: WinterMonth; day: number; night: number }[] = [
  { month: 'december', day: 2, night: 6 },
  { month: 'december', day: 8, night: 2 },
  { month: 'december', day: 2, night: 4 },
  { month: 'newYearsEve', day: 2, night: 16 },
  { month: 'january', day: 7, night: 2 },
  { month: 'march', day: 9, night: 0 },
];
export const WINTER_LENGTH = DAYS.reduce((sum, { day, night }) => sum + day + night, 0);
/** How long it takes to get dark and light again. */
const TWILIGHT = 0.9;

/** When the look changes. Always at night: every picture of the garden is painted anew. */
const STAGES: { from: number; stage: WinterStage }[] = [
  { from: 0, stage: 'frost' },
  { from: 5, stage: 'snow' },
  { from: 50, stage: 'thaw' },
];
/** From when to when it snows. */
const SNOWFALLS = [
  [2.5, 13],
  [35, 45],
];
/** Seconds until it snows as much as it will, and in which the snowfall ends. */
const SNOW_BEGINS = 1.5;
const SNOW_ENDS = 2;

/** A weak hedgehog by day: when it comes, and when it can't go on and the drone sets off. */
const FIRST_RESCUE = { comes: 7.5, stops: 11.5 };
const SECOND_RESCUE = { comes: 42.3, stops: 45 };
const STIRS = 20.5;
const STIR_TIME = 1.5; // seconds until it turns round
const FIREWORKS = [28, 35.5]; // the first and the last rocket
const FRIGHT = 28.9; // the first one wakes up; the others follow
const FRIGHT_GAP = 0.7; // seconds between two that wake up
const CALM = 36.5;
const HOME_TIME = 4.5; // by then everyone is back, well before the night ends
const HOME_SPARE = 1.05; // how much faster they walk than they must, to be there in time
const THAW = 51;

const WALK = 1.5; // tiles per second
const STAGGER = 1.1;
const PANIC = 3;
const TURN_SPEED = 10; // share of the way per second
/** How far from its nest a hedgehog runs, in tiles. */
const RANGE = 6;
/** How many the fireworks wake up. */
const FRIGHTENED = 3;
/** At least so many, strangers included, if there is a place where they can come from. */
const LEAST_FRIGHTENED = 2;
const WANDER_TRIES = 8; // places it looks at before it stays where it is
const FLIGHT = 2.3; // seconds the drone needs, whatever the distance
const ABOVE = 3; // tiles above the garden at which it is out of sight
/** Grams, only for the size in the picture. */
const USUAL_WEIGHT = 750;
const WEAK_WEIGHT = 320;

const ROCKETS = 11;
const FEW_ROCKETS = 4;
/** Seconds a rocket flies before it bursts, and how long its sparks glow. */
export const ROCKET_RISE = 0.8;
export const ROCKET_GLOW = 1.7;

/** Where a hedgehog that belongs to nobody may have its nest. */
const COVER: TileType[] = ['shrub', 'leaves'];

export interface Sleeper {
  name: string;
  nest: string;
  /** For its looks, see HedgehogRecord. */
  seed: number;
}

/** Shaped like an Actor where it is drawn, but its record is made up: newHedgehog() would change GameState. */
export interface WinterHog {
  /** `name` is empty for a stranger. */
  rec: { id: number; name: string; weight: number; hoglet: boolean; seed?: number };
  home: TilePos;
  x: number;
  y: number;
  path: [number, number][];
  speed: number;
  facing: number;
  moving: boolean;
  state: 'stagger' | 'stir' | 'scared' | 'home' | 'weak' | 'airlift';
  /** While it waits: the flight time left to the drone, at DRONE_SPEED. */
  timer: number;
  rescued: 'winter' | null;
}

/** A rocket from a neighbour's garden. */
export interface Rocket {
  id: number;
  /** When it is fired. */
  at: number;
  /** Seconds since then. */
  age: number;
  from: { x: number; y: number };
  /** Where it bursts. */
  x: number;
  y: number;
  seed: number;
}

/** Something that happens at a certain time. */
interface WinterEvent {
  at: number;
  run: () => void;
}

/** Where a hedgehog sleeps. `name` is empty for a stranger. */
interface Bed {
  home: TilePos;
  name: string;
  /** Missing for a stranger. */
  seed?: number;
}

export class Winter {
  hogs: WinterHog[] = [];
  note: WinterNote = 'sleep';
  /** Seconds since the winter began. */
  private time = 0;
  private nextId = 1;
  private allRockets: Rocket[];
  /** Those still to come, in order. */
  private events: WinterEvent[];

  /** `calm` leaves out most of the rockets, for players who asked their system for less motion. */
  constructor(
    private garden: Garden,
    readonly sleepers: readonly Sleeper[],
    calm = false,
  ) {
    this.allRockets = makeRockets(garden, calm ? FEW_ROCKETS : ROCKETS);
    this.events = [
      ...this.rescue(FIRST_RESCUE, 'weak'),
      { at: STIRS, run: () => this.stir() },
      this.say(FIREWORKS[0], 'fireworks'),
      ...this.bedsForFright().map((bed, i) => ({ at: FRIGHT + i * FRIGHT_GAP, run: () => this.frighten(bed) })),
      { at: CALM, run: () => this.calmDown() },
      ...this.rescue(SECOND_RESCUE, 'newYear'),
      this.say(THAW, 'thaw'),
    ].sort((one, other) => one.at - other.at);
  }

  get done(): boolean {
    return this.time >= WINTER_LENGTH;
  }
  get progress(): number {
    return Math.min(1, this.time / WINTER_LENGTH);
  }

  get month(): WinterMonth {
    let end = 0;
    for (const { month, day, night } of DAYS) {
      end += day + night;
      if (this.time < end) return month;
    }
    return DAYS[DAYS.length - 1].month;
  }

  /** 0 by day, 1 in the middle of a night. */
  get dark(): number {
    let start = 0;
    for (const { day, night } of DAYS) {
      const dusk = start + day;
      const dawn = dusk + night;
      if (this.time >= dusk && this.time < dawn) {
        return Math.min(1, (this.time - dusk) / TWILIGHT, (dawn - this.time) / TWILIGHT);
      }
      start = dawn;
    }
    return 0;
  }

  get stage(): WinterStage {
    return this.currentStage().stage;
  }
  /** Seconds since the look last changed. */
  get stageAge(): number {
    return this.time - this.currentStage().from;
  }

  /** 0 = no snow falls, 1 = a lot. */
  get snowing(): number {
    const strengths = SNOWFALLS.map(([from, to]) =>
      Math.min(1, (this.time - from) / SNOW_BEGINS, (to - this.time) / SNOW_ENDS),
    );
    return Math.max(0, ...strengths);
  }

  /** Those in the air now. */
  get rockets(): Rocket[] {
    return this.allRockets
      .map((rocket) => ({ ...rocket, age: this.time - rocket.at }))
      .filter(({ age }) => age >= 0 && age < ROCKET_RISE + ROCKET_GLOW);
  }

  /** Those who sleep in a nest just now. */
  asleepIn(nest: string): Sleeper[] {
    const awake = new Set(this.hogs.map(({ rec }) => rec.name));
    return this.sleepers.filter((sleeper) => sleeper.nest === nest && !awake.has(sleeper.name));
  }

  update(dt: number): void {
    this.time += dt;
    while (this.events.length && this.events[0].at <= this.time) this.events.shift()?.run();
    for (const hedgehog of this.hogs) this.updateHedgehog(hedgehog, dt);
    this.hogs = this.hogs.filter((hedgehog) => !isBackHome(hedgehog) && !isFlownAway(hedgehog));
  }

  private currentStage() {
    return STAGES.filter(({ from }) => from <= this.time).pop() ?? STAGES[0];
  }

  // ---------------------------------------------------------------- events

  private say(at: number, note: WinterNote): WinterEvent {
    const run = (): void => {
      this.note = note;
    };
    return { at, run };
  }

  /** A weak stranger comes, and later the drone sets off for it. */
  private rescue({ comes, stops }: { comes: number; stops: number }, note: WinterNote): WinterEvent[] {
    let weak: WinterHog | null = null;
    const come = (): void => {
      const home = this.strangersHome([]);
      if (!home) return;
      weak = this.wake({ home, name: '' }, 'stagger', STAGGER);
      weak.rec.weight = WEAK_WEIGHT;
      this.note = note;
    };
    const stop = (): void => {
      if (weak) callDrone(weak);
    };
    return [
      { at: comes, run: come },
      { at: stops, run: stop },
    ];
  }

  /** One wakes up, takes a short walk and lies down again. */
  private stir(): void {
    const sleeper = shuffle(this.sleepers).at(0);
    const home = sleeper ? toPos(sleeper.nest) : this.strangersHome([]);
    if (!home) return;
    this.wake({ home, name: sleeper?.name ?? '', seed: sleeper?.seed }, 'stir', WALK).timer = STIR_TIME;
    this.note = 'stirs';
  }

  /** From where hedgehogs will run: the player's own first, one per nest, then strangers. */
  private bedsForFright(): Bed[] {
    const beds = new Map<string, Bed>();
    for (const { name, nest, seed } of shuffle(this.sleepers)) {
      if (beds.size < FRIGHTENED) beds.set(nest, { home: toPos(nest), name, seed });
    }
    while (beds.size < LEAST_FRIGHTENED) {
      const home = this.strangersHome([...beds.keys()]);
      if (!home) break;
      beds.set(key(home.x, home.y), { home, name: '' });
    }
    return [...beds.values()];
  }

  /** Awake at once: like everything in this winter, waking up is shortened. */
  private frighten(bed: Bed): void {
    this.wake(bed, 'scared', PANIC);
  }

  private calmDown(): void {
    this.note = 'calm';
    for (const hedgehog of this.hogs) if (hedgehog.state === 'scared') this.sendHome(hedgehog, HOME_TIME);
  }

  // ---------------------------------------------------------------- hedgehogs

  /** A place where a stranger may have slept, or a hole through which it comes in. Null if there is neither. */
  private strangersHome(taken: string[]): TilePos | null {
    const used = new Set([...taken, ...this.sleepers.map(({ nest }) => nest)]);
    const free = (places: TilePos[]): TilePos[] => places.filter(({ x, y }) => !used.has(key(x, y)));
    const cover = free(findTiles(this.garden, ({ type }) => COVER.includes(type)));
    const place = shuffle(cover.length ? cover : free(holes(this.garden))).at(0);
    return place ? { x: place.x, y: place.y } : null;
  }

  private wake({ home, name, seed }: Bed, state: WinterHog['state'], speed: number): WinterHog {
    const hedgehog: WinterHog = {
      rec: { id: this.nextId++, name, weight: USUAL_WEIGHT, hoglet: false, seed },
      home,
      x: home.x + 0.5,
      y: home.y + 0.5,
      path: [],
      speed,
      facing: Math.random() * Math.PI * 2,
      moving: false,
      state,
      timer: 0,
      rescued: null,
    };
    this.hogs.push(hedgehog);
    return hedgehog;
  }

  private updateHedgehog(hedgehog: WinterHog, dt: number): void {
    hedgehog.moving = false;
    if (hedgehog.state === 'weak') waitForDrone(hedgehog, dt);
    else if (hedgehog.state === 'airlift') hedgehog.y -= hedgehog.speed * dt;
    else {
      this.chooseWay(hedgehog, dt);
      follow(hedgehog, dt);
    }
  }

  /** Someone on foot goes home when its short walk is over, and otherwise on to another place. */
  private chooseWay(hedgehog: WinterHog, dt: number): void {
    if (hedgehog.state === 'stir') {
      hedgehog.timer -= dt;
      if (hedgehog.timer <= 0) {
        this.sendHome(hedgehog, STIR_TIME);
        return;
      }
    }
    if (!hedgehog.path.length && hedgehog.state !== 'home') this.wander(hedgehog);
  }

  private wander(hedgehog: WinterHog): void {
    const { home } = hedgehog;
    for (let i = 0; i < WANDER_TRIES; i++) {
      const x = home.x + Math.round((Math.random() * 2 - 1) * RANGE);
      const y = home.y + Math.round((Math.random() * 2 - 1) * RANGE);
      if (tileAt(this.garden, x, y)?.type === 'hole') continue; // it would seem to leave
      hedgehog.path = this.pathTo(hedgehog, { x, y }) ?? hedgehog.path;
      if (hedgehog.path.length) return;
    }
  }

  /** Home in at most `seconds`. */
  private sendHome(hedgehog: WinterHog, seconds: number): void {
    const { home } = hedgehog;
    hedgehog.state = 'home';
    const path = this.pathTo(hedgehog, home);
    // On the tile of its nest already: only to the middle.
    if (path) hedgehog.path = path.length ? path : [[home.x + 0.5, home.y + 0.5]];
    hedgehog.speed = Math.max(WALK, (pathLength(hedgehog) / seconds) * HOME_SPARE);
  }

  /** The middles of the tiles on the way. Null if there is none, and empty if it is there. */
  private pathTo({ x, y }: WinterHog, to: TilePos): [number, number][] | null {
    const tiles = findPath(this.garden, Math.floor(x), Math.floor(y), to.x, to.y);
    return tiles?.map(([tileX, tileY]) => [tileX + 0.5, tileY + 0.5]) ?? null;
  }
}

const isBackHome = ({ state, path }: WinterHog): boolean => state === 'home' && !path.length;
const isFlownAway = ({ state, y }: WinterHog): boolean => state === 'airlift' && y <= -ABOVE;

/** It can't go on, and the drone sets off for it. */
function callDrone(weak: WinterHog): void {
  weak.state = 'weak';
  weak.path = [];
  weak.rescued = 'winter';
  weak.timer = (weak.y + ABOVE) / DRONE_SPEED;
  weak.speed = (weak.y + ABOVE) / FLIGHT; // of the drone, on its way here and back
}

function waitForDrone(weak: WinterHog, dt: number): void {
  weak.timer -= (weak.speed * dt) / DRONE_SPEED;
  if (weak.timer > 0) return;
  weak.timer = 0;
  weak.state = 'airlift';
}

/** How far it still has to walk, in tiles. */
function pathLength({ x, y, path }: WinterHog): number {
  let length = 0;
  let from = [x, y];
  for (const to of path) {
    length += Math.hypot(to[0] - from[0], to[1] - from[1]);
    from = to;
  }
  return length;
}

/** Walk along the path. At a high speed one step may lead over several of its points. */
function follow(hedgehog: WinterHog, dt: number): void {
  let left = hedgehog.speed * dt;
  while (hedgehog.path.length && left > 0) {
    const [x, y] = hedgehog.path[0];
    const dx = x - hedgehog.x;
    const dy = y - hedgehog.y;
    const distance = Math.hypot(dx, dy);
    if (distance > 0.001) {
      hedgehog.facing = turnToward(hedgehog.facing, Math.atan2(dy, dx), Math.min(1, dt * TURN_SPEED));
    }
    const step = Math.min(left, distance);
    if (step === distance) {
      hedgehog.x = x;
      hedgehog.y = y;
      hedgehog.path.shift();
    } else {
      hedgehog.x += (dx / distance) * step;
      hedgehog.y += (dy / distance) * step;
    }
    left -= Math.max(step, 1e-6); // so that the loop always ends
    hedgehog.moving = true;
  }
}

/** They come from the neighbours above and beside the garden, and burst over its upper half. */
function makeRockets(garden: Garden, count: number): Rocket[] {
  const [first, last] = FIREWORKS;
  return Array.from({ length: count }, (_, id) => {
    const late = id ? Math.random() * 0.5 : 0; // the first is on time: it must burst before FRIGHT
    const x = 2 + Math.random() * (garden.w - 4);
    const y = 2.5 + Math.random() * garden.h * 0.45;
    const from = firedFrom(garden, x, y);
    return { id, at: first + ((last - first) * (id + late)) / count, age: 0, from, x, y, seed: Math.random() };
  });
}

/** The neighbour's garden from which a rocket gets to this point: beside the garden near its sides, or else above it. */
function firedFrom(garden: Garden, x: number, y: number): Rocket['from'] {
  if (x < garden.w * 0.25) return { x: -1, y: y + 4 };
  if (x > garden.w * 0.75) return { x: garden.w + 1, y: y + 4 };
  return { x: x + Math.random() * 4 - 2, y: -1 };
}

function toPos(nest: string): TilePos {
  const [x, y] = parseKey(nest);
  return { x, y };
}
