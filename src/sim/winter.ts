// The winter in about a minute: a few days and nights between November and April, played by themselves. A mere
// sight, like the guests: it runs outside Night, is never saved, and changes neither the garden nor a hedgehog.
// When it begins, endSeason() has long set the game to April. No texts here: `note` is a code.
import { findTiles, holes, key, parseKey } from '../model/garden';
import { DRONE_SPEED } from './search-drone';
import { findPath, turnToward } from '../model/pathfinding';
import type { Garden, TilePos, TileType } from '../model/types';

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
export const WINTER_LENGTH = DAYS.reduce((sum, d) => sum + d.day + d.night, 0);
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

/** A weak hedgehog by day: when it comes, and when it can't go on and the drone sets off. */
const FIRST_RESCUE = { comes: 7.5, stops: 11.5 };
const SECOND_RESCUE = { comes: 42.3, stops: 45 };
const STIRS = 20.5;
const STIR_TIME = 1.5; // seconds until it turns round
const FIREWORKS = [28, 35.5]; // the first and the last rocket
const FRIGHT = 28.9; // the first one wakes up; the others follow
const CALM = 36.5;
const HOME_TIME = 4.5; // by then everyone is back, well before the night ends
const THAW = 51;

const WALK = 1.5; // tiles per second
const STAGGER = 1.1;
const PANIC = 3;
/** How far from its nest a hedgehog runs, in tiles. */
const RANGE = 6;
/** How many the fireworks wake up. */
const FRIGHTENED = 3;
const FLIGHT = 2.3; // seconds the drone needs, whatever the distance
const ABOVE = 3; // tiles above the garden at which it is out of sight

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
}

/** Shaped like an Actor where it is drawn, but its record is made up: newHedgehog() would change GameState. */
export interface WinterHog {
  /** `name` is empty for a stranger. */
  rec: { id: number; name: string; weight: number; hoglet: boolean };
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

export class Winter {
  hogs: WinterHog[] = [];
  note: WinterNote = 'sleep';
  private t = 0;
  private nextId = 1;
  private allRockets: Rocket[];
  private events: { at: number; run: () => void }[];

  /** `calm` leaves out most of the rockets, for players who asked their system for less motion. */
  constructor(
    private g: Garden,
    readonly sleepers: readonly Sleeper[],
    calm = false,
  ) {
    this.allRockets = makeRockets(g, calm ? FEW_ROCKETS : ROCKETS);
    this.events = [
      ...this.rescue(FIRST_RESCUE, 'weak'),
      { at: STIRS, run: () => this.stir() },
      {
        at: FIREWORKS[0],
        run: () => {
          this.note = 'fireworks';
        },
      },
      ...this.homesForFright().map((pick, i) => ({ at: FRIGHT + i * 0.7, run: () => this.frighten(pick) })),
      { at: CALM, run: () => this.calmDown() },
      ...this.rescue(SECOND_RESCUE, 'newYear'),
      {
        at: THAW,
        run: () => {
          this.note = 'thaw';
        },
      },
    ].sort((a, b) => a.at - b.at);
  }

  get done(): boolean {
    return this.t >= WINTER_LENGTH;
  }
  get progress(): number {
    return Math.min(1, this.t / WINTER_LENGTH);
  }

  get month(): WinterMonth {
    let end = 0;
    return (DAYS.find((d) => this.t < (end += d.day + d.night)) ?? DAYS[DAYS.length - 1]).month;
  }

  /** 0 by day, 1 in the middle of a night. */
  get dark(): number {
    let start = 0;
    for (const { day, night } of DAYS) {
      const dusk = start + day;
      const dawn = dusk + night;
      if (this.t >= dusk && this.t < dawn) return Math.min(1, (this.t - dusk) / TWILIGHT, (dawn - this.t) / TWILIGHT);
      start = dawn;
    }
    return 0;
  }

  get stage(): WinterStage {
    return this.currentStage().stage;
  }
  /** Seconds since the look last changed. */
  get stageAge(): number {
    return this.t - this.currentStage().from;
  }

  /** 0 = no snow falls, 1 = a lot. */
  get snowing(): number {
    return Math.max(0, ...SNOWFALLS.map(([from, to]) => Math.min(1, (this.t - from) / 1.5, (to - this.t) / 2)));
  }

  /** Those in the air now. */
  get rockets(): Rocket[] {
    return this.allRockets
      .map((r) => ({ ...r, age: this.t - r.at }))
      .filter((r) => r.age >= 0 && r.age < ROCKET_RISE + ROCKET_GLOW);
  }

  /** Those who sleep in a nest just now. */
  asleepIn(nest: string): Sleeper[] {
    const up = new Set(this.hogs.map((h) => h.rec.name));
    return this.sleepers.filter((s) => s.nest === nest && !up.has(s.name));
  }

  update(dt: number): void {
    this.t += dt;
    while (this.events.length && this.events[0].at <= this.t) this.events.shift()!.run();
    for (const h of this.hogs) this.updateHog(h, dt);
    this.hogs = this.hogs.filter(
      (h) => !(h.state === 'home' && !h.path.length) && !(h.state === 'airlift' && h.y <= -ABOVE),
    );
  }

  private currentStage() {
    return STAGES.filter((s) => s.from <= this.t).pop()!;
  }

  // ---------------------------------------------------------------- events

  private rescue({ comes, stops }: { comes: number; stops: number }, note: WinterNote) {
    let hog: WinterHog | null = null;
    return [
      {
        at: comes,
        run: () => {
          const from = this.strangersHome([]);
          if (!from) return;
          hog = this.wake(from, '', 'stagger', STAGGER);
          hog.rec.weight = 320;
          this.note = note;
        },
      },
      {
        at: stops,
        run: () => {
          if (!hog) return;
          Object.assign(hog, { state: 'weak', path: [], rescued: 'winter', timer: (hog.y + ABOVE) / DRONE_SPEED });
          hog.speed = (hog.y + ABOVE) / FLIGHT; // of the drone, on its way here and back
        },
      },
    ];
  }

  /** One wakes up, takes a short walk and lies down again. */
  private stir(): void {
    const [sleeper] = shuffle(this.sleepers);
    const home = sleeper ? toPos(sleeper.nest) : this.strangersHome([]);
    if (!home) return;
    this.wake(home, sleeper?.name ?? '', 'stir', WALK).timer = STIR_TIME;
    this.note = 'stirs';
  }

  /** The nests from which hedgehogs will run: the player's own first, one per nest, then strangers. */
  private homesForFright(): { home: TilePos; name: string }[] {
    const picks = new Map<string, { home: TilePos; name: string }>();
    for (const { name, nest } of shuffle(this.sleepers))
      if (picks.size < FRIGHTENED) picks.set(nest, { home: toPos(nest), name });
    while (picks.size < 2) {
      const home = this.strangersHome([...picks.keys()]);
      if (!home) break;
      picks.set(key(home.x, home.y), { home, name: '' });
    }
    return [...picks.values()];
  }

  /** Awake at once: like everything in this winter, waking up is shortened. */
  private frighten({ home, name }: { home: TilePos; name: string }): void {
    this.wake(home, name, 'scared', PANIC);
  }

  private calmDown(): void {
    this.note = 'calm';
    for (const h of this.hogs) if (h.state === 'scared') this.sendHome(h, HOME_TIME);
  }

  // ---------------------------------------------------------------- hedgehogs

  /** A place where a stranger may have slept, or a hole through which it comes in. Null if there is neither. */
  private strangersHome(taken: string[]): TilePos | null {
    const used = new Set([...taken, ...this.sleepers.map((s) => s.nest)]);
    const free = (list: TilePos[]) => list.filter(({ x, y }) => !used.has(key(x, y)));
    const cover = free(findTiles(this.g, (t) => COVER.includes(t.type)));
    const [place] = shuffle(cover.length ? cover : free(holes(this.g)));
    return place ? { x: place.x, y: place.y } : null;
  }

  private wake(home: TilePos, name: string, state: WinterHog['state'], speed: number): WinterHog {
    const hog: WinterHog = {
      rec: { id: this.nextId++, name, weight: 750, hoglet: false },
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
    this.hogs.push(hog);
    return hog;
  }

  private updateHog(h: WinterHog, dt: number): void {
    h.moving = false;
    if (h.state === 'weak') {
      h.timer -= (h.speed * dt) / DRONE_SPEED;
      if (h.timer <= 0) {
        h.timer = 0;
        h.state = 'airlift';
      }
    } else if (h.state === 'airlift') h.y -= h.speed * dt;
    else {
      if (h.state === 'stir' && (h.timer -= dt) <= 0) this.sendHome(h, STIR_TIME);
      else if (!h.path.length && h.state !== 'home') this.wander(h);
      this.follow(h, dt);
    }
  }

  private wander(h: WinterHog): void {
    for (let tries = 0; tries < 8; tries++) {
      const x = h.home.x + Math.round((Math.random() * 2 - 1) * RANGE);
      const y = h.home.y + Math.round((Math.random() * 2 - 1) * RANGE);
      if (this.g.tiles[y * this.g.w + x]?.type === 'hole') continue; // it would seem to leave
      if (this.goTo(h, x, y) && h.path.length) return;
    }
  }

  /** Home in at most `seconds`. */
  private sendHome(h: WinterHog, seconds: number): void {
    h.state = 'home';
    this.goTo(h, h.home.x, h.home.y);
    let length = 0;
    let [x, y] = [h.x, h.y];
    for (const [px, py] of h.path) {
      length += Math.hypot(px - x, py - y);
      [x, y] = [px, py];
    }
    h.speed = Math.max(WALK, (length / seconds) * 1.05);
  }

  private goTo(h: WinterHog, x: number, y: number): boolean {
    const path = findPath(this.g, Math.floor(h.x), Math.floor(h.y), x, y);
    if (!path) return false;
    h.path = path.map(([px, py]) => [px + 0.5, py + 0.5]);
    if (!h.path.length && h.state === 'home') h.path = [[x + 0.5, y + 0.5]];
    return true;
  }

  private follow(h: WinterHog, dt: number): void {
    let left = h.speed * dt;
    while (h.path.length && left > 0) {
      const [px, py] = h.path[0];
      const dx = px - h.x;
      const dy = py - h.y;
      const d = Math.hypot(dx, dy);
      if (d > 0.001) h.facing = turnToward(h.facing, Math.atan2(dy, dx), Math.min(1, dt * 10));
      const step = Math.min(left, d);
      if (step === d) {
        h.x = px;
        h.y = py;
        h.path.shift();
      } else {
        h.x += (dx / d) * step;
        h.y += (dy / d) * step;
      }
      left -= Math.max(step, 1e-6);
      h.moving = true;
    }
  }
}

/** They come from the neighbours above and beside the garden, and burst over its upper half. */
function makeRockets(g: Garden, count: number): Rocket[] {
  const [first, last] = FIREWORKS;
  return Array.from({ length: count }, (_, id) => {
    const late = id ? Math.random() * 0.5 : 0; // the first is on time: it must burst before FRIGHT
    const x = 2 + Math.random() * (g.w - 4);
    const y = 2.5 + Math.random() * g.h * 0.45;
    const from =
      x < g.w * 0.25
        ? { x: -1, y: y + 4 }
        : x > g.w * 0.75
          ? { x: g.w + 1, y: y + 4 }
          : { x: x + Math.random() * 4 - 2, y: -1 };
    return { id, at: first + ((last - first) * (id + late)) / count, age: 0, from, x, y, seed: Math.random() };
  });
}

function toPos(nest: string): TilePos {
  const [x, y] = parseKey(nest);
  return { x, y };
}

function shuffle<T>(list: readonly T[]): T[] {
  return list
    .map((v) => ({ v, r: Math.random() }))
    .sort((a, b) => a.r - b.r)
    .map(({ v }) => v);
}
