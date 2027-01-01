// Everything in the garden that moves: hedgehogs, insects, butterflies, guests, mowers and drones. It only looks at the simulation.
import { hadAccident, isVisible } from '../sim/actor';
import type { Night } from '../sim/night';
import { DRONE_SPEED, SEARCH_TIME, type SearchDrone } from '../sim/search-drone';
import {
  type Flier,
  NOTES,
  NOTE_EVERY,
  NOTE_LIFE,
  SHAFT_OFFSET,
  type Walker,
  lyingIll,
  nestsByDay,
  portionsIn,
  sinking,
} from '../art/looks';
import type { Moment } from '../art/view';
import { type Guest, PHRASE_TIME, isResting } from '../sim/guest';
import { Batch, disposeBatch } from './batch';
import { Butterflies, Insects } from './insects3d';
import { Color, Group, type Mesh } from 'three';
import { Drones, MOWER_HEIGHT, hangingAt, mowerModel } from './machines3d';
import { TILE as T, findTiles, parseKey } from '../model/garden';
import { Figures, type Standing } from './figures3d';
import { type GuestModel, guestModel } from './guests3d';
import { GONE, floorAt, hoisted, presence, topOf } from './heights';
import { BALL } from './shapes';
import { Effects } from './effects3d';
import type { Garden } from '../model/types';
import { SPARKLE_TIME } from '../art/safe-art';
import { pitDepth } from './ground3d';
import { rng } from '../art/draw';

/** What one frame shows, without the pointer. */
interface LifeMoment extends Omit<Moment, 'hover'> {
  /** Butterflies by day. */
  flies: readonly Flier[];
}

/** How high each kind is at height 1 of the simulation, in tiles. A squirrel runs on top of the fence, a cat leaps over it. */
export const UP: Record<Guest['kind'], number> = { cat: 0.95, blackbird: 3, squirrel: 0.72, sparrow: 3 };
/** From where on, on its way into a pit, a hedgehog sinks: until then it is on the lawn. */
const EDGE = 0.6;
/** Where hoglets sit in the basket, in tiles from its middle. */
const SEATS = [
  [-0.22, -0.2],
  [0.22, -0.2],
  [-0.2, 0.18],
  [0.22, 0.2],
];
const ZZZ_ON_SNOW = new Color('#345484');
const ZZZ = new Color('#e6f0ff');
const NOBODY: ReadonlySet<number> = new Set();

/** Hoglets huddle in the basket: up to four must fit. */
const HOGLET_IN_BASKET = 0.85;
/** Rings around a hedgehog in the pond at the same time. */
const RIPPLES = 3;

/** Whether there is anything besides the hedgehogs that throws a moving shadow. */
const somethingMoves = ({ guests, mowers, night }: LifeMoment): boolean =>
  guests.length > 0 || mowers.length > 0 || !!night?.drones.length;

/** Where the drone with this hedgehog leaves the picture. */
const goneAt = ({ rescued }: Walker): number => (rescued === 'winter' ? GONE.winter : GONE.night);

/** How high a guest's feet are, in tiles. */
function heightOf(guest: Guest, garden: Garden): number {
  const { x, y, state } = guest;
  // A singer sits on whatever is there, and one that comes down lands on it.
  const ground = state === 'sing' ? topOf(garden, x, y) : floorAt(garden, x, y);
  return Math.max(onMower(guest) * MOWER_HEIGHT, guest.up * UP[guest.kind], ground);
}

/** How far a cat has climbed onto its mower, 0 to 1. */
function onMower(guest: Guest): number {
  const { state, mount, x, y } = guest;
  if (state !== 'ride' || !mount) return 0;
  return isResting(guest) ? 1 : Math.max(0, 1 - Math.hypot(mount.x - x, mount.y - y));
}

export class Life {
  readonly group = new Group();
  readonly effects = new Effects();
  private figures = new Figures();
  private insects = new Insects();
  private butterflies = new Butterflies();
  private drones = new Drones();
  private guests = new Map<Guest, GuestModel>();
  private mowers: Mesh[] = [];
  private pellets = new Leftovers();
  private droppings = new Leftovers();
  /** Where each hedgehog was last seen on the ground, and `y` of the simulation when it was lifted off it. */
  private lying = new Map<number, { y: number; z: number; height: number }>();
  private sparkles: { x: number; y: number; reach: number; since: number }[] = [];
  private movedBefore = false;

  constructor() {
    this.group.add(
      this.figures.group,
      this.insects.group,
      this.butterflies.group,
      this.drones.group,
      this.effects.group,
      this.pellets.group,
      this.droppings.group,
    );
  }

  sparkle(x: number, y: number, reach: number): void {
    this.sparkles.push({ x, y, reach, since: performance.now() });
  }
  clearSparkles(): void {
    this.sparkles = [];
  }

  /** Whether the shadows have changed. */
  update(moment: LifeMoment): boolean {
    const { game, night, winter, time, selected } = moment;
    const { garden } = game;
    const { effects } = this;
    effects.begin();
    this.drones.begin();
    const standing = this.hedgehogs(moment);
    if (!standing.length) this.lying.clear();
    this.figures.update(standing, time, winter ? NOBODY : selected, effects); // a winter's hedgehogs have numbers of their own
    this.drones.end();
    this.updateInsects(moment);
    this.updateMowers(moment);
    this.updateGuests(moment);
    this.updateSleepers(moment);
    this.updateSparkles();
    effects.end();
    const foodChanged = this.updateFood(moment);
    const droppingsChanged = this.updateDroppings(garden, night?.droppings ?? []);
    const moves = standing.length > 0 || somethingMoves(moment);
    const changed = moves || this.movedBefore || foodChanged || droppingsChanged;
    this.movedBefore = moves;
    return changed;
  }

  private updateInsects({ game: { garden }, night, winter, flies, time }: LifeMoment): void {
    this.insects.update(night?.insects ?? [], time, (x, y) => floorAt(garden, x, y));
    this.butterflies.update(night || winter ? [] : flies, time);
  }

  /** All hedgehogs to be seen, with the drones that carry some of them. */
  private hedgehogs({ game: { garden }, night, winter, sick, time }: LifeMoment): Standing[] {
    if (winter) return winter.hogs.map((hedgehog) => this.stand(garden, hedgehog, time));
    if (!night) return sick.map((hedgehog) => this.stand(garden, lyingIll(hedgehog), time));
    // Those that a drone only fetches sit in its basket.
    const inGarden = night.actors.filter((actor) => isVisible(actor) && (!actor.rescued || hadAccident(actor)));
    return [
      ...inGarden.map((actor) => this.stand(garden, actor, time)),
      ...night.drones.flatMap((drone) => this.flySearch(drone, time)),
    ];
  }

  /** The drone on its second flight. Returns the hoglets in its basket. */
  private flySearch(drone: SearchDrone, time: number): Standing[] {
    const { x, y: z, basket } = drone;
    const size = presence(z, GONE.night);
    // While it hovers over a house or a hoglet, the light circles over the spot.
    const looking = !drone.leaving && drone.target && drone.hover < SEARCH_TIME;
    const beam = looking ? { x: x + Math.cos(time * 3) * 0.3, z: z + Math.sin(time * 3) * 0.2 } : { x, z };
    this.drones.fly(x, z, time, 'basket', size, beam);
    return basket.map((hoglet, i) => {
      const [dx, dz] = SEATS[i % SEATS.length];
      return {
        walker: hoglet,
        x: x + dx * size,
        z: z + dz * size,
        height: hangingAt(z, time, size) + 0.02,
        scale: HOGLET_IN_BASKET * size,
      };
    });
  }

  /** Where a hedgehog is, with the drone that comes for it. */
  private stand(garden: Garden, hedgehog: Walker, time: number): Standing {
    const { x, y, rescued, state } = hedgehog;
    const sunk = Math.max(0, (sinking(hedgehog) - EDGE) / (1 - EDGE));
    if (state === 'inPond') this.addRipples(x, y, time, sunk);
    if (state === 'airlift') return this.carry(hedgehog, time);

    const [goalX, goalY] = hedgehog.path[0] ?? [x, y];
    const depth = sunk * pitDepth(garden, Math.floor(goalX), Math.floor(goalY));
    // A light well's shaft lies at the wall, not in the middle of its tile.
    const z = rescued === 'lightwell' ? y - (SHAFT_OFFSET / T) * sunk : y;
    const height = floorAt(garden, x, y) - depth;
    this.lying.set(hedgehog.rec.id, { y, z, height });
    if (rescued) this.flyRescue(hedgehog, z - hedgehog.timer * DRONE_SPEED, 'empty', time);
    return { walker: hedgehog, x, z, height, scale: 1 };
  }

  /** A hedgehog that hangs below its drone. */
  private carry(hedgehog: Walker, time: number): Standing {
    const { x, y, rec } = hedgehog;
    const from = this.lying.get(rec.id);
    const { z, up } = from ? hoisted(from.z, from.y, y, goneAt(hedgehog)) : { z: y, up: 1 };
    const scale = presence(z, goneAt(hedgehog));
    const height = (from?.height ?? 0) * (1 - up) + hangingAt(z, time, scale) * up;
    if (hedgehog.rescued) this.flyRescue(hedgehog, z, 'hedgehog', time);
    return { walker: hedgehog, x, z, height, scale };
  }

  /** The drone that comes for a hedgehog. In winter it comes by day, without light. */
  private flyRescue(hedgehog: Walker, z: number, load: 'empty' | 'hedgehog', time: number): void {
    const { x, rescued } = hedgehog;
    const beam = rescued === 'winter' ? null : { x, z };
    this.drones.fly(x, z, time, load, presence(z, goneAt(hedgehog)), beam);
  }

  /** Rings on the water around a hedgehog in the pond. */
  private addRipples(x: number, z: number, time: number, strength: number): void {
    for (let i = 0; i < RIPPLES; i++) {
      const spread = (time * 0.7 + i / RIPPLES) % 1;
      this.effects.ring(x, -0.055, z, 0.26 + spread * 0.2, '#c8e4f0', 0.6 * (1 - spread) * strength);
    }
  }

  /** Those on the lawn, and the others in their stations. */
  private updateMowers({ game: { garden: g }, night, winter, mowers }: LifeMoment): void {
    const parked = findTiles(g, (t) => t.type === 'mower').filter(
      ({ x, y }) => !mowers.some(({ station }) => station.x === x && station.y === y),
    );
    const all = [
      ...mowers.map((m) => ({ x: m.x, z: m.y, facing: m.facing, height: 0 })),
      ...parked.map(({ x, y }) => ({ x: x + 0.5, z: y + 0.56, facing: -Math.PI / 2, height: 0.05 })),
    ];
    while (this.mowers.length < all.length) {
      const mower = mowerModel();
      this.mowers.push(mower);
      this.group.add(mower);
    }
    this.mowers.forEach((mower, i) => {
      mower.visible = i < all.length;
      if (!mower.visible) return;
      mower.position.set(all[i].x, all[i].height, all[i].z);
      mower.rotation.y = -all[i].facing;
    });
    if (night && !winter)
      for (const m of mowers) {
        // a small lamp, which shows it in the dark
        const x = m.x + (Math.cos(m.facing) * 11.5) / T;
        const z = m.y + (Math.sin(m.facing) * 11.5) / T;
        this.effects.mark('glow', x, 0.18, z, 0.9, '#ff8c60', 0.9);
      }
  }

  private updateGuests({ game: { garden }, guests, winter, time }: LifeMoment): void {
    const here = new Set(winter ? [] : guests);
    for (const [guest, model] of this.guests) {
      if (here.has(guest)) continue;
      this.group.remove(model.group);
      this.guests.delete(guest);
    }
    for (const guest of here) {
      const height = heightOf(guest, garden);
      this.modelOf(guest).pose(guest, time, height);
      if (guest.phrase !== null) this.addNotes(guest, guest.phrase, height);
    }
  }

  private modelOf(guest: Guest): GuestModel {
    const known = this.guests.get(guest);
    if (known) return known;
    const model = guestModel(guest);
    this.guests.set(guest, model);
    this.group.add(model.group);
    return model;
  }

  /** Notes that rise from a singer. `phrase`: the number of the phrase it sings. */
  private addNotes({ x, y, timer }: Guest, phrase: number, height: number): void {
    const elapsed = PHRASE_TIME - timer;
    for (let i = 0; i < NOTES; i++) {
      const age = (elapsed - i * NOTE_EVERY) / NOTE_LIFE;
      if (age <= 0 || age >= 1) continue;
      const side = (i + phrase) % 2 ? 1 : -1;
      this.effects.mark(
        i % 2 ? 'flag' : 'note',
        x + side * (0.13 + age * 0.17) + Math.sin(age * 5 + i) * 0.05,
        height + 0.5 + age * 0.6,
        y,
        0.36,
        '#fff3c4',
        Math.min(1, age * 6, (1 - age) * 2.5),
      );
    }
  }

  /** Letters over the nests of those who sleep. */
  private updateSleepers(moment: LifeMoment): void {
    const { game, night, winter, time } = moment;
    const over = (x: number, y: number, phase: number, colour?: Color): void =>
      this.effects.sleep(x, topOf(game.garden, x, y) + 0.2, y, time + phase, colour);
    const overNest = (nest: string, colour?: Color): void => {
      const [x, y] = parseKey(nest);
      over(x + 0.5, y + 0.5, x, colour);
    };
    if (winter) {
      const colour = ZZZ_ON_SNOW.clone().lerp(ZZZ, winter.dark);
      const nests = new Set(winter.sleepers.map(({ nest }) => nest));
      for (const nest of nests) if (winter.asleepIn(nest).length) overNest(nest, colour);
    } else if (night) {
      for (const { state, x, y, rec } of night.actors) if (state === 'sleeping') over(x, y, rec.id);
    } else {
      for (const nest of nestsByDay(moment)) overNest(nest);
    }
  }

  /** Dangers that were dealt with a moment ago: a ring that spreads, and a few sparks. */
  private updateSparkles(): void {
    const now = performance.now();
    this.sparkles = this.sparkles.filter((s) => now - s.since < SPARKLE_TIME * 1000);
    for (const { x, y, reach, since } of this.sparkles) {
      const f = (now - since) / 1000 / SPARKLE_TIME;
      const out = 1 - (1 - f) ** 3;
      this.effects.ring(x + 0.5, 0.06, y + 0.5, 0.4 + (reach - 0.4) * out, '#e2ffbe', 0.85 * (1 - f));
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2 + 0.3;
        const d = 0.4 + (0.6 + (i % 3) * 0.2) * out;
        this.effects.mark(
          'glow',
          x + 0.5 + Math.cos(a) * d,
          0.2 + out * 0.6,
          y + 0.5 + Math.sin(a) * d,
          0.35,
          '#fff0aa',
          1 - f,
        );
      }
    }
  }

  /** The food in the bowls: it gets less in the course of the night. */
  private updateFood(moment: LifeMoment): boolean {
    const bowls = findTiles(moment.game.garden, ({ type }) => type === 'food').map(({ x, y, tile }) => ({
      x,
      y,
      seed: tile.seed,
      n: portionsIn(tile, moment),
    }));
    return this.pellets.show(JSON.stringify(bowls), (batch) => {
      for (const { x, y, seed, n } of bowls) {
        const r = rng(seed * 0.77);
        for (let i = 0; i < n * 7; i++) {
          const a = r() * Math.PI * 2;
          const d = Math.sqrt(r()) * 0.2;
          batch.add(
            BALL,
            {
              at: [
                x + 0.5 + Math.cos(a) * d,
                0.09 + (0.03 + n * 0.012) * (1 - d * 4) + r() * 0.02,
                y + 0.5 + Math.sin(a) * d,
              ],
              size: [0.036, 0.024, 0.026],
              turn: [0, r() * 3, 0],
            },
            [178, 128, 80],
            0.85 + r() * 0.35,
          );
        }
      }
    });
  }

  /** What those with an upset stomach leave behind. */
  private updateDroppings(g: Garden, droppings: Night['droppings']): boolean {
    return this.droppings.show(`${droppings.length} ${droppings[0]?.x}`, (batch) => {
      for (const { x, y } of droppings) {
        const r = rng((x * 0.37 + y * 0.73) % 1);
        const turn = r() * 6.3;
        const h = floorAt(g, x, y);
        for (let i = 0; i < 9; i++) {
          const f = i / 8 - 0.5;
          const u = f * 0.28;
          const v = (f * f - 0.1) * 0.35;
          batch.add(
            BALL,
            {
              at: [x + u * Math.cos(turn) - v * Math.sin(turn), h + 0.03, y + u * Math.sin(turn) + v * Math.cos(turn)],
              size: 0.05 + r() * 0.02,
            },
            [48, 70, 42],
            0.8 + r() * 0.5,
          );
        }
      }
    });
  }
}

/** Small things that lie still, but change now and then. */
class Leftovers {
  readonly group = new Group();
  private shows = '';

  /** Builds them anew if `what` differs from what is shown, and says whether it did. */
  show(what: string, build: (batch: Batch) => void): boolean {
    if (what === this.shows) return false;
    this.shows = what;
    const batch = new Batch();
    build(batch);
    for (const old of this.group.children.slice() as Group[]) {
      this.group.remove(old);
      disposeBatch(old);
    }
    this.group.add(batch.build(false)); // they consist of small matt balls only
    return true;
  }
}
