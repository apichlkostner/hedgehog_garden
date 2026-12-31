// Everything in the garden that moves: hedgehogs, insects, butterflies, guests, mowers and drones. It only looks at the simulation.
import { hadAccident, isVisible } from '../sim/actor';
import type { Night } from '../sim/night';
import { DRONE_SPEED, SEARCH_TIME } from '../sim/search-drone';
import { type Flier, NOTES, NOTE_EVERY, NOTE_LIFE, SHAFT_OFFSET, type Walker, sinking } from '../art/looks';
import { type Guest, PHRASE_TIME, isResting } from '../sim/guest';
import { Batch, disposeBatch } from './batch';
import { Butterflies, Insects } from './insects3d';
import { Color, Group, type Mesh } from 'three';
import { Drones, MOWER_HEIGHT, hangingAt, mowerModel } from './machines3d';
import { FOOD_PORTIONS, TILE as T, findTiles, parseKey } from '../model/garden';
import { Figures, type Standing } from './figures3d';
import { type GuestModel, guestModel } from './guests3d';
import { GONE, floorAt, hoisted, presence, topOf } from './heights';
import { BALL } from './shapes';
import { Effects } from './effects3d';
import type { GameState, Garden } from '../model/types';
import type { Mower } from '../sim/mower';
import { SPARKLE_TIME } from '../art/safe-art';
import type { SickHog } from '../sim/illness';
import type { Winter } from '../sim/winter';
import { pitDepth } from './ground3d';
import { rng } from '../art/draw';

/** What one frame shows. */
interface Moment {
  game: GameState;
  night: Night | null;
  winter: Winter | null;
  guests: readonly Guest[];
  mowers: readonly Mower[];
  sick: readonly SickHog[];
  selected: ReadonlySet<number>;
  time: number;
  /** Butterflies by day. */
  flies: readonly Flier[];
}

/** How high cat and blackbird are at height 1 of the simulation, in tiles. */
const UP: Record<Guest['kind'], number> = { cat: 0.95, blackbird: 3 };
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
  // oxlint-disable-next-line complexity
  update(m: Moment): boolean {
    const {
      game: { garden: g },
      night,
      winter,
      time,
    } = m;
    const { effects } = this;
    effects.begin();
    this.drones.begin();
    const standing: Standing[] = [];
    if (winter) {
      for (const h of winter.hogs) standing.push(this.stand(g, h, time));
    } else if (night) {
      for (const a of night.actors)
        if (isVisible(a) && (!a.rescued || hadAccident(a))) standing.push(this.stand(g, a, time));
      for (const d of night.drones) {
        // While it hovers over a house or a hoglet, the light circles over the spot.
        const looking = !d.leaving && d.target && d.hover < SEARCH_TIME;
        const size = presence(d.y, GONE.night);
        this.drones.fly(d.x, d.y, time, 'basket', size, {
          x: d.x + (looking ? Math.cos(time * 3) * 0.3 : 0),
          z: d.y + (looking ? Math.sin(time * 3) * 0.2 : 0),
        });
        d.basket.forEach((a, i) => {
          const [dx, dz] = SEATS[i % SEATS.length];
          standing.push({
            walker: a,
            x: d.x + dx * size,
            z: d.y + dz * size,
            height: hangingAt(d.y, time, size) + 0.02,
            scale: 0.85 * size,
          });
        });
      }
    } else {
      for (const { rec, x, y, facing } of m.sick) {
        standing.push({
          walker: { rec, x, y, facing, moving: false, path: [], timer: 0, state: 'sick', rescued: null },
          x: x + 0.5,
          z: y + 0.5,
          height: floorAt(g, x + 0.5, y + 0.5),
        });
      }
    }
    if (!standing.length) this.lying.clear();
    this.figures.update(standing, time, winter ? NOBODY : m.selected, effects); // a winter's hedgehogs have numbers of their own
    this.drones.end();
    this.insects.update(night?.insects ?? [], time, (x, y) => floorAt(g, x, y));
    this.butterflies.update(night || winter ? [] : m.flies, time);
    this.updateMowers(m);
    this.updateGuests(m);
    this.updateSleepers(m);
    this.updateSparkles();
    effects.end();
    const left = this.updateFood(m);
    const dropped = this.updateDroppings(g, night?.droppings ?? []);
    const moves = standing.length + m.guests.length + m.mowers.length + (night?.drones.length ?? 0) > 0;
    const changed = moves || this.movedBefore || left || dropped;
    this.movedBefore = moves;
    return changed;
  }

  /** Where a hedgehog is, with the drone that comes for it. */
  private stand(g: Garden, a: Walker, time: number): Standing {
    const { id } = a.rec;
    const carried = a.state === 'airlift';
    const [tx, ty] = a.path[0] ?? [a.x, a.y];
    const gone = a.rescued === 'winter' ? GONE.winter : GONE.night;
    const sunk = Math.max(0, (sinking(a) - EDGE) / (1 - EDGE));
    const depth = sunk * pitDepth(g, Math.floor(tx), Math.floor(ty));
    // A light well's shaft lies at the wall, not in the middle of its tile.
    let z = a.y - (a.rescued === 'lightwell' ? (SHAFT_OFFSET / T) * sunk : 0);
    let height = floorAt(g, a.x, a.y) - depth;
    let scale = 1;
    if (!carried) this.lying.set(id, { y: a.y, z, height });
    else {
      const from = this.lying.get(id);
      const { z: at, up } = from ? hoisted(from.z, from.y, a.y, gone) : { z: a.y, up: 1 };
      z = at;
      scale = presence(z, gone);
      height = (from?.height ?? 0) * (1 - up) + hangingAt(z, time, scale) * up;
    }
    if (a.rescued) {
      const droneZ = z - (carried ? 0 : a.timer * DRONE_SPEED);
      this.drones.fly(
        a.x,
        droneZ,
        time,
        carried ? 'hedgehog' : 'empty',
        presence(droneZ, gone),
        a.rescued === 'winter' ? null : { x: a.x, z: droneZ },
      ); // in winter it comes by day
    }
    if (a.state === 'inPond')
      for (let i = 0; i < 3; i++) {
        // rings on the water
        const f = (time * 0.7 + i / 3) % 1;
        this.effects.ring(a.x, -0.055, a.y, 0.26 + f * 0.2, '#c8e4f0', 0.6 * (1 - f) * sunk);
      }
    return { walker: a, x: a.x, z, height, scale };
  }

  /** Those on the lawn, and the others in their stations. */
  private updateMowers({ game: { garden: g }, night, winter, mowers }: Moment): void {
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

  private updateGuests({ game: { garden: g }, guests, winter, time }: Moment): void {
    const here = new Set(winter ? [] : guests);
    for (const [a, model] of this.guests)
      if (!here.has(a)) {
        this.group.remove(model.group);
        this.guests.delete(a);
      }
    for (const a of here) {
      let model = this.guests.get(a);
      if (!model) {
        this.guests.set(a, (model = guestModel(a)));
        this.group.add(model.group);
      }
      const onMower =
        a.state === 'ride' && a.mount
          ? isResting(a)
            ? 1
            : Math.max(0, 1 - Math.hypot(a.mount.x - a.x, a.mount.y - a.y))
          : 0;
      // A singer sits on whatever is there, and one that comes down lands on it.
      const height = Math.max(
        onMower * MOWER_HEIGHT,
        a.up * UP[a.kind],
        a.state === 'sing' ? topOf(g, a.x, a.y) : floorAt(g, a.x, a.y),
      );
      model.pose(a, time, height);
      if (a.phrase === null) continue;
      const elapsed = PHRASE_TIME - a.timer;
      for (let i = 0; i < NOTES; i++) {
        const f = (elapsed - i * NOTE_EVERY) / NOTE_LIFE;
        const side = (i + a.phrase) % 2 ? 1 : -1;
        if (f <= 0 || f >= 1) continue;
        this.effects.mark(
          i % 2 ? 'flag' : 'note',
          a.x + side * (0.13 + f * 0.17) + Math.sin(f * 5 + i) * 0.05,
          height + 0.5 + f * 0.6,
          a.y,
          0.36,
          '#fff3c4',
          Math.min(1, f * 6, (1 - f) * 2.5),
        );
      }
    }
  }

  /** Letters over the nests of those who sleep. */
  private updateSleepers({ game, night, winter, sick, time }: Moment): void {
    const over = (x: number, y: number, phase: number, colour?: Color): void =>
      this.effects.sleep(x, topOf(game.garden, x, y) + 0.2, y, time + phase, colour);
    if (winter) {
      const colour = ZZZ_ON_SNOW.clone().lerp(ZZZ, winter.dark);
      for (const nest of new Set(winter.sleepers.map((s) => s.nest))) {
        const [x, y] = parseKey(nest);
        if (winter.asleepIn(nest).length) over(x + 0.5, y + 0.5, x, colour);
      }
    } else if (night) {
      for (const a of night.actors) if (a.state === 'sleeping') over(a.x, a.y, a.rec.id);
    } else {
      const lyingOut = new Set(sick.map((s) => s.rec));
      for (const k of new Set(
        game.hedgehogs.filter((r) => r.nest && !r.awayNights && !lyingOut.has(r)).map((r) => r.nest!),
      )) {
        const [x, y] = parseKey(k);
        over(x + 0.5, y + 0.5, x);
      }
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
  private updateFood({ game: { garden: g }, night, winter }: Moment): boolean {
    const bowls = findTiles(g, (t) => t.type === 'food').map(({ x, y, tile }) => ({
      x,
      y,
      seed: tile.seed,
      n: winter ? 0 : night ? (tile.portions ?? 0) : FOOD_PORTIONS,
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
