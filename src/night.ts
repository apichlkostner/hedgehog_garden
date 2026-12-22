// One night of simulation: insects spawn from habitat, hedgehogs forage, drink,
// eat at feeders and head home (or out of the garden) at dawn.
import {
  FOOD_PORTIONS, attractiveness, def, findTiles, holes, insectCapacity, key, nestSites, parseKey,
  tileAt, walkCost, walkable, waterSpots,
} from './garden';
import { monthIndex } from './game';
import { newHedgehog } from './hedgehog';
import { findPath } from './pathfinding';
import { type Msg, msg } from './messages';
import type { GameState, Garden, HedgehogRecord, TilePos, TileRef, TileType, WaterSpot } from './types';

export const NIGHT_LENGTH = 120; // simulated seconds
export const STEP = 1 / 20;      // simulated seconds per update()
export const DAWN = 0.86;        // fraction of the night when hedgehogs head home
const SNIFF = 5;                 // smell radius in tiles
const INSECT_RATE = 0.032;       // insects per second per unit of habitat
const MAX_INSECTS = 70;
const INSECT_LIFE = 45;
const MAX_KNOWN = 16;
/** From September on, a light hedgehog nobody has seen before was born this year. */
const YOUNG_NEWCOMERS_FROM = 5;
// Per drink at a pond without a ramp. High on purpose for now, so that the danger is easy to see:
// about 30 falls per season in the stocked garden. 0.04 gives about 5.
const FALL_CHANCE = 0.25;
/** Tiles per second. At a pond the drone is only drawn: its flight time decides how long a rescue takes. */
export const DRONE_SPEED = 3;
const DRONE_DELAY = 2;           // seconds in the water before the drone reaches the garden
export const SEARCH_TIME = 2.5;  // seconds the drone hovers over each house

export type PreyKind = 'worm' | 'beetle' | 'caterpillar' | 'slug' | 'woodlouse' | 'earwig';

const PREY: Partial<Record<TileType, PreyKind[]>> = {
  grass: ['worm'],
  flowers: ['beetle', 'caterpillar'],
  shrub: ['caterpillar', 'slug'],
  logs: ['beetle', 'woodlouse'],
  leaves: ['earwig', 'beetle'],
  compost: ['worm', 'slug'],
};

export interface Insect {
  x: number;
  y: number;
  /** The tile it surfaced from. */
  home: HabitatTile;
  kind: PreyKind;
  age: number;
  life: number;
  dead: boolean;
  claimed: Actor | null;
  phase: number;
}

export type ActorState =
  | 'waiting' | 'idle' | 'wander' | 'sniff'
  | 'toInsect' | 'eat' | 'toFood' | 'feed' | 'toWater' | 'drink'
  | 'toNest' | 'toHole' | 'sleeping' | 'gone'
  | 'inPond' | 'airlift' | 'curledUp';

export interface Actor {
  rec: HedgehogRecord;
  kind: 'resident' | 'visitor' | 'new';
  spawnAt: number;
  x: number;
  y: number;
  path: [number, number][];
  state: ActorState;
  timer: number;
  thinkT: number;
  hunger: number;
  thirst: number;
  ate: number;
  bowls: number;
  drank: boolean;
  insect: Insect | null;
  feeder: TileRef | null;
  drinkAt: WaterSpot | null;
  facing: number;
  moving: boolean;
  appeared: boolean;
  goingHome: boolean;
  claimNest: string | null;
  newResident: boolean;
  /** Fell into a pond tonight, or was fetched from the nest because its mother did. */
  rescued: 'pond' | 'nest' | null;
}

/** A place the drone looks at: a house, or the spot where a hoglet without a nest has curled up. */
interface SearchStop extends TilePos { hoglet?: Actor }

/** The drone on its second flight: it looks for the hoglets of a mother it has rescued. */
export interface SearchDrone {
  /** Its spot above the ground, in tiles. */
  x: number;
  y: number;
  /** Houses it has not looked at yet, the current one included. */
  houses: TilePos[];
  target: SearchStop | null;
  hover: number;
  /** Hoglets still to be found. */
  young: Actor[];
  /** Hoglets on board. */
  basket: Actor[];
  /** On the way out, with everyone found. */
  leaving: boolean;
}

/** A tile that produces insects, with the night's own count of its population. */
interface HabitatTile extends TileRef {
  /** Insects it can hold; 0 for the lawn, which has no population. */
  capacity: number;
  /** Insects left. Starts at the tile's saved population, which the night never changes. */
  insects: number;
}

/** How strongly a tile produces insects now: its `insects` value, scaled by how full it is. */
const surfacing = (h: HabitatTile): number =>
  def(h.t.type).insects! * (h.capacity ? h.insects / h.capacity : 1);

export class Night {
  readonly g: Garden;
  readonly duration = NIGHT_LENGTH;
  t = 0;
  done = false;
  insects: Insect[] = [];
  actors: Actor[] = [];
  drones: SearchDrone[] = [];
  /** Insects eaten per habitat item, by tile key. Lawn worms are not counted. */
  readonly eaten = new Map<string, number>();

  private spawnAcc = 0;
  private claimedNests = new Set<string>();
  private foodTiles: TileRef[];
  private water: WaterSpot[];
  private holes: TileRef[];
  private habitat: HabitatTile[];
  /** Sum of surfacing() over the habitat; updated whenever an insect is eaten. */
  private habitatTotal: number;

  constructor(
    private game: GameState,
    private onEvent: (m: Msg) => void = () => {},
    private insectMult = 1,
  ) {
    this.g = game.garden;
    // The garden does not change during the night, so cache lookups.
    this.foodTiles = findTiles(this.g, (t) => t.type === 'food');
    for (const f of this.foodTiles) f.t.portions = FOOD_PORTIONS;
    this.water = waterSpots(this.g);
    this.holes = holes(this.g);
    this.habitat = findTiles(this.g, (t) => (def(t.type).insects || 0) > 0 && def(t.type).walkable !== false)
      .map((o) => ({ ...o, capacity: insectCapacity(o.t.type), insects: o.t.insects ?? 0 }));
    this.habitatTotal = this.sumSurfacing();
    this.setupActors();
  }

  get phase(): number { return Math.min(1, this.t / this.duration); }

  // ------------------------------------------------------------------ setup

  private setupActors(): void {
    const game = this.game;
    const nests = new Set(nestSites(this.g).map((n) => key(n.x, n.y)));
    for (const r of game.hedgehogs) if (r.nest && !nests.has(r.nest)) r.nest = null;

    for (const r of game.hedgehogs.filter((r) => r.nest && !r.awayNights)) {
      const [x, y] = parseKey(r.nest!);
      this.actors.push(this.makeActor(r, x, y, Math.random() * 0.12 * this.duration, 'resident'));
    }

    if (!this.holes.length) return;
    let n = Math.round((1 + attractiveness(this.g) / 12) * (0.7 + Math.random() * 0.6));
    n = Math.min(n, 2 + this.holes.length * 2, 7);

    for (const r of shuffle(game.hedgehogs.filter((r) => !r.nest && !r.awayNights))) {
      if (n <= 0) break;
      if (Math.random() < 0.75) { this.addVisitor(r, false); n--; }
    }
    while (n > 0 && game.hedgehogs.length < MAX_KNOWN) {
      const r = newHedgehog(game, { bornThisYear: monthIndex(game) >= YOUNG_NEWCOMERS_FROM });
      game.hedgehogs.push(r);
      this.addVisitor(r, true);
      n--;
    }
  }

  private addVisitor(rec: HedgehogRecord, isNew: boolean): void {
    const h = this.holes[Math.floor(Math.random() * this.holes.length)];
    const a = this.makeActor(rec, h.x, h.y, (0.03 + Math.random() * 0.4) * this.duration, isNew ? 'new' : 'visitor');
    a.facing = Math.atan2(this.g.h / 2 - h.y, this.g.w / 2 - h.x);
    this.actors.push(a);
  }

  private makeActor(rec: HedgehogRecord, x: number, y: number, spawnAt: number, kind: Actor['kind']): Actor {
    return {
      rec, kind, spawnAt,
      x: x + 0.5, y: y + 0.5,
      path: [], state: 'waiting', timer: 0, thinkT: 0,
      hunger: 0.45 + Math.random() * 0.25,
      thirst: 0.2 + Math.random() * 0.3,
      ate: 0, bowls: 0, drank: false,
      insect: null, feeder: null, drinkAt: null,
      facing: Math.random() * Math.PI * 2, moving: false,
      appeared: false, goingHome: false, claimNest: null, newResident: false,
      rescued: null,
    };
  }

  // ------------------------------------------------------------------ update

  update(dt: number): void {
    if (this.done) return;
    this.t += dt;
    this.spawnInsects(dt);
    for (const a of this.actors) this.updateActor(a, dt);
    for (const d of this.drones) this.updateSearch(d, dt);
    this.drones = this.drones.filter((d) => !d.leaving || d.y >= -1);
    this.insects = this.insects.filter((i) => {
      i.age += dt;
      return !i.dead && (i.claimed !== null || i.age < i.life);
    });
    if (this.t >= this.duration) this.finish();
  }

  private sumSurfacing(): number {
    return this.habitat.reduce((s, h) => s + surfacing(h), 0);
  }

  private spawnInsects(dt: number): void {
    if (!this.habitatTotal) return;
    this.spawnAcc += this.habitatTotal * INSECT_RATE * this.insectMult * dt;
    while (this.spawnAcc >= 1) {
      this.spawnAcc -= 1;
      if (this.insects.length >= MAX_INSECTS) continue;
      let r = Math.random() * this.habitatTotal;
      let tile = this.habitat[0];
      for (const h of this.habitat) { r -= surfacing(h); if (r <= 0) { tile = h; break; } }
      const kinds = PREY[tile.t.type] ?? ['beetle'];
      this.insects.push({
        x: tile.x + 0.15 + Math.random() * 0.7,
        y: tile.y + 0.15 + Math.random() * 0.7,
        home: tile,
        kind: kinds[Math.floor(Math.random() * kinds.length)],
        age: 0, life: INSECT_LIFE * (0.6 + Math.random() * 0.8),
        dead: false, claimed: null, phase: Math.random() * Math.PI * 2,
      });
    }
  }

  private updateActor(a: Actor, dt: number): void {
    if (a.state === 'waiting') {
      if (this.t < a.spawnAt) return;
      this.appear(a);
    }
    if (a.state === 'gone' || a.state === 'sleeping' || a.state === 'curledUp') return;
    // Before the dawn check: a hedgehog in the water can't go home.
    if (a.rescued) { this.updateRescue(a, dt); return; }

    a.hunger = Math.min(1, a.hunger + dt * 0.0055);
    a.thirst = Math.min(1, a.thirst + dt * 0.0045);
    a.moving = false;

    if (this.phase >= DAWN && !a.goingHome) this.goHome(a);

    if (a.timer > 0) {
      a.timer -= dt;
      if (a.timer <= 0) a.state = 'idle';
      return;
    }
    if (a.path.length) {
      this.follow(a, dt);
      if (!a.path.length) this.arrive(a);
      return;
    }
    this.decide(a);
  }

  /** The hedgehog can't get out by itself, so the drone sets off. */
  private fallIn(a: Actor, pond: TilePos): void {
    a.rescued = 'pond';
    a.state = 'inPond';
    a.path = [[pond.x + 0.5, pond.y + 0.5]];
    a.timer = DRONE_DELAY + (pond.y + 1) / DRONE_SPEED; // it comes from beyond the top edge
    this.onEvent(msg('fellIn', { name: a.rec.name }));
  }

  /** Swim until the drone is there, then be carried out over the top edge. */
  private updateRescue(a: Actor, dt: number): void {
    if (a.rescued === 'nest') return; // in the basket: moved by updateSearch()
    a.moving = false;
    if (a.state === 'inPond') {
      if (a.path.length) this.follow(a, dt);
      a.moving = true; // paddling
      a.timer -= dt;
      if (a.timer <= 0) a.state = 'airlift';
      return;
    }
    a.y -= DRONE_SPEED * dt;
    if (a.y >= -1) return;
    a.state = 'gone';
    this.searchYoung(a);
  }

  /**
   * This mother's hoglets in the garden, whatever their weight: the family stays together. Those
   * without a nest count too, if they are here tonight.
   */
  private youngOf(mother: Actor): Actor[] {
    return this.actors.filter(({ rec, rescued, appeared, state }) =>
      rec.hoglet && rec.mother === mother.rec.id && !rescued && (rec.nest || (appeared && state !== 'gone')));
  }

  /** The drone comes back for the rescued mother's hoglets, which go home and wait there. */
  private searchYoung(mother: Actor): void {
    const young = this.youngOf(mother);
    if (!young.length) return;
    for (const y of young) {
      if (!y.rec.nest) this.curlUp(y);
      else if (y.state === 'waiting') y.state = 'sleeping'; // not out yet
      else if (y.state !== 'sleeping') this.goHome(y);
    }
    // Litters are only born in houses, so it need not look into other nests.
    const houses = nestSites(this.g).filter((n) => n.quality >= 2).map(({ x, y }) => ({ x, y }));
    this.drones.push({ x: mother.x, y: -1, houses, target: null, hover: 0, young, basket: [], leaving: false });
    this.onEvent(msg('searchYoung', { mother: mother.rec.name }));
  }

  /** A hoglet without a nest to go to stays where it is until the drone finds it. */
  private curlUp(a: Actor): void {
    this.release(a);
    a.path = [];
    a.timer = 0;
    a.moving = false;
    a.state = 'curledUp';
  }

  /** Fly from stop to stop, the nearest first, and hover over each until everyone is on board. */
  private updateSearch(d: SearchDrone, dt: number): void {
    if (d.leaving) d.y -= DRONE_SPEED * dt;
    else this.search(d, dt);
    for (const y of d.basket) {
      y.x = d.x;
      y.y = d.y;
      if (d.y < -1) y.state = 'gone';
    }
  }

  private search(d: SearchDrone, dt: number): void {
    if (!d.target) {
      d.target = this.nextStop(d);
      d.hover = SEARCH_TIME;
      if (!d.target) { d.leaving = true; return; }
    }
    const { target } = d;
    const dx = target.x + 0.5 - d.x, dy = target.y + 0.5 - d.y;
    const dist = Math.hypot(dx, dy), step = DRONE_SPEED * dt;
    if (dist > step) { d.x += (dx / dist) * step; d.y += (dy / dist) * step; return; }
    d.x += dx; d.y += dy;
    d.hover -= dt;
    if (d.hover > 0) return;
    const here = target.hoglet ? [target.hoglet] : d.young.filter((y) => y.rec.nest === key(target.x, target.y));
    if (here.some((y) => y.state !== 'sleeping' && y.state !== 'curledUp')) return; // still on their way home
    d.houses = d.houses.filter((h) => h !== target);
    d.target = null;
    if (!here.length) return;
    for (const y of here) { y.rescued = 'nest'; y.state = 'airlift'; }
    d.young = d.young.filter((y) => !here.includes(y));
    d.basket.push(...here);
    this.onEvent(msg('foundYoung', { names: here.map((y) => y.rec.name) }));
  }

  /** The nearest unchecked house while hoglets are missing from a nest, then those out in the open. */
  private nextStop(d: SearchDrone): SearchStop | null {
    if (d.young.some((y) => y.rec.nest)) return nearestOf(d, d.houses);
    return nearestOf(d, d.young.map((hoglet) => ({ x: hoglet.x - 0.5, y: hoglet.y - 0.5, hoglet })));
  }

  private appear(a: Actor): void {
    a.state = 'idle';
    a.appeared = true;
    const r = a.rec;
    if (a.kind === 'new') this.onEvent(msg('newHog', { name: r.name, sex: r.sex }));
    else if (a.kind === 'visitor') this.onEvent(msg('visitor', { name: r.name }));
    else if (r.hoglet) this.onEvent(msg('hogletOut', { name: r.name }));
    else this.onEvent(msg('wakesUp', { name: r.name, item: tileAt(this.g, ...parseKey(r.nest!))!.type }));
    // A hoglet without a nest may come in after its mother was carried off: the drone returns for it.
    const mother = r.hoglet && this.actors.find((m) => m.rec.id === r.mother);
    if (mother && mother.rescued && mother.state === 'gone') this.searchYoung(mother);
  }

  // ------------------------------------------------------------------ AI

  private decide(a: Actor): void {
    this.release(a);
    if (this.phase >= DAWN) { this.goHome(a); return; }

    if (a.thirst > 0.6 && this.water.length) {
      const w = nearestOf(a, this.water);
      if (w && this.goTo(a, w.x, w.y)) { a.state = 'toWater'; a.drinkAt = w; return; }
    }
    if (a.hunger > 0.25) {
      if (this.huntInsect(a)) return;
      if (a.hunger > 0.5) {
        const f = nearestOf(a, this.foodTiles.filter((f) => (f.t.portions ?? 0) > 0));
        if (f && this.goTo(a, f.x, f.y)) { a.state = 'toFood'; a.feeder = f; return; }
      }
    }
    const dest = this.pickWander(a);
    if (dest && this.goTo(a, dest.x, dest.y)) { a.state = 'wander'; return; }
    a.state = 'sniff';
    a.timer = 1;
  }

  private huntInsect(a: Actor): boolean {
    let best: Insect | null = null;
    let bd = SNIFF * SNIFF;
    for (const ins of this.insects) {
      if (ins.dead || ins.claimed) continue;
      const d = (ins.x - a.x) ** 2 + (ins.y - a.y) ** 2;
      if (d < bd) { bd = d; best = ins; }
    }
    if (!best) return false;
    if (!this.goTo(a, Math.floor(best.x), Math.floor(best.y), [best.x, best.y])) return false;
    this.release(a);
    best.claimed = a;
    a.insect = best;
    a.state = 'toInsect';
    return true;
  }

  /** Pick a nearby spot, preferring insect-rich and sheltered tiles. */
  private pickWander(a: Actor): TilePos | null {
    let best: TilePos | null = null;
    let bestScore = -Infinity;
    const cx = Math.floor(a.x), cy = Math.floor(a.y);
    for (let i = 0; i < 10; i++) {
      const x = cx + Math.round((Math.random() - 0.5) * 14);
      const y = cy + Math.round((Math.random() - 0.5) * 14);
      const t = tileAt(this.g, x, y);
      if (!t || !walkable(this.g, x, y) || t.type === 'hole') continue;
      const d = def(t.type);
      const score = (d.insects || 0) * 3 + (d.cover || 0) + Math.random() * 1.5 - Math.hypot(x - cx, y - cy) * 0.05;
      if (score > bestScore) { bestScore = score; best = { x, y }; }
    }
    return best;
  }

  private goHome(a: Actor): void {
    this.release(a);
    a.goingHome = true;
    a.path = [];
    a.timer = 0;
    const r = a.rec;
    if (r.nest) {
      const [x, y] = parseKey(r.nest);
      if (this.goTo(a, x, y)) { a.state = 'toNest'; return; }
      a.x = x + 0.5; a.y = y + 0.5; a.state = 'sleeping';
      return;
    }
    // A visitor that knows the garden and ate well may move into a free nest.
    if (!r.hoglet && r.visits >= 1 && a.hunger < 0.6) {
      const free = this.freeNests().sort((p, q) =>
        q.quality - p.quality || Math.hypot(p.x - a.x, p.y - a.y) - Math.hypot(q.x - a.x, q.y - a.y));
      for (const n of free) {
        if (this.goTo(a, n.x, n.y)) {
          a.claimNest = key(n.x, n.y);
          this.claimedNests.add(a.claimNest);
          a.state = 'toNest';
          return;
        }
      }
    }
    const h = nearestOf(a, this.holes);
    if (h && this.goTo(a, h.x, h.y)) { a.state = 'toHole'; return; }
    a.state = 'gone';
  }

  private freeNests() {
    const taken = new Set(this.game.hedgehogs.filter((r) => r.nest && !r.hoglet).map((r) => r.nest));
    return nestSites(this.g).filter((n) => {
      const k = key(n.x, n.y);
      return !taken.has(k) && !this.claimedNests.has(k);
    });
  }

  private arrive(a: Actor): void {
    switch (a.state) {
      case 'toInsect': {
        const ins = a.insect;
        a.insect = null;
        if (ins && !ins.dead) {
          ins.dead = true;
          this.countEaten(ins.home);
          a.ate++;
          a.hunger = Math.max(0, a.hunger - 0.13);
          a.state = 'eat';
          a.timer = 1.2;
        } else a.state = 'idle';
        break;
      }
      case 'toFood': {
        const f = a.feeder;
        a.feeder = null;
        if (f && (f.t.portions ?? 0) > 0) {
          f.t.portions!--;
          a.bowls++;
          a.hunger = Math.max(0, a.hunger - 0.4);
          a.state = 'feed';
          a.timer = 3;
        } else a.state = 'idle';
        break;
      }
      case 'toWater': {
        const pond = a.drinkAt?.pond;
        a.drinkAt = null;
        if (pond && Math.random() < FALL_CHANCE) { this.fallIn(a, pond); break; }
        a.thirst = 0; a.drank = true; a.state = 'drink'; a.timer = 2;
        break;
      }
      case 'wander':
        a.state = 'sniff'; a.timer = 0.4 + Math.random() * 1.6;
        break;
      case 'toNest':
        a.state = 'sleeping';
        if (a.claimNest) { a.rec.nest = a.claimNest; a.newResident = true; }
        break;
      case 'toHole':
        a.state = 'gone';
        break;
      default:
        a.state = 'idle';
    }
  }

  /** One insect fewer on this tile, so fewer surface there for the rest of the night. */
  private countEaten(h: HabitatTile): void {
    if (!h.capacity) return;
    const k = key(h.x, h.y);
    this.eaten.set(k, (this.eaten.get(k) ?? 0) + 1);
    h.insects = Math.max(0, h.insects - 1);
    this.habitatTotal = this.sumSurfacing();
  }

  private follow(a: Actor, dt: number): void {
    const [px, py] = a.path[0];
    const dx = px - a.x, dy = py - a.y;
    const d = Math.hypot(dx, dy);
    const cost = walkCost(this.g, Math.floor(a.x), Math.floor(a.y));
    const speed = ((a.rec.hoglet ? 1.1 : 1.5) / cost) * (a.goingHome ? 1.3 : 1);
    const step = speed * dt;
    if (d <= step) { a.x = px; a.y = py; a.path.shift(); }
    else { a.x += (dx / d) * step; a.y += (dy / d) * step; }
    if (d > 0.001) a.facing = turnToward(a.facing, Math.atan2(dy, dx), Math.min(1, dt * 8));
    a.moving = true;

    // Re-think about once a second: smell insects on the way, drop vanished targets.
    a.thinkT -= dt;
    if (a.thinkT <= 0) {
      a.thinkT = 1;
      if (a.state === 'toInsect' && (!a.insect || a.insect.dead)) { a.path = []; a.state = 'idle'; }
      else if (a.state === 'wander' && a.hunger > 0.25) this.huntInsect(a);
    }
  }

  private goTo(a: Actor, tx: number, ty: number, finalPoint?: [number, number]): boolean {
    const p = findPath(this.g, Math.floor(a.x), Math.floor(a.y), tx, ty);
    if (!p) return false;
    const pts = p.map(([x, y]): [number, number] => [x + 0.5, y + 0.5]);
    if (!pts.length) pts.push([tx + 0.5, ty + 0.5]);
    if (finalPoint) pts[pts.length - 1] = finalPoint;
    a.path = pts;
    return true;
  }

  private release(a: Actor): void {
    if (a.insect && a.insect.claimed === a) a.insect.claimed = null;
    a.insect = null;
  }

  private finish(): void {
    this.done = true;
    // A search that the morning interrupts still finds the young.
    for (const a of this.actors) {
      if (a.rescued === 'pond') for (const y of this.youngOf(a)) y.rescued = 'nest';
    }
    for (const a of this.actors) {
      if (a.rescued) { a.state = 'gone'; continue; }
      if (a.state === 'gone' || a.state === 'sleeping' || a.state === 'waiting') continue;
      if (a.claimNest) { a.rec.nest = a.claimNest; a.newResident = true; }
      a.state = a.rec.nest ? 'sleeping' : 'gone';
    }
  }
}

function nearestOf<T extends TilePos>(a: { x: number; y: number }, list: T[]): T | null {
  let best: T | null = null;
  let bd = Infinity;
  for (const o of list) {
    const d = (o.x + 0.5 - a.x) ** 2 + (o.y + 0.5 - a.y) ** 2;
    if (d < bd) { bd = d; best = o; }
  }
  return best;
}

function turnToward(cur: number, target: number, f: number): number {
  let d = target - cur;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return cur + d * f;
}

function shuffle<T>(arr: T[]): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}
