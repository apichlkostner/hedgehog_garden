// One night of simulation: insects spawn from habitat, hedgehogs forage, drink,
// eat at feeders and move on to other gardens, or head home at dawn.
import {
  FOOD_PORTIONS,
  attractiveness,
  def,
  findTiles,
  holes,
  insectCapacity,
  key,
  nestSites,
  parseKey,
  isSafe,
  pitEdges,
  tileAt,
  walkCost,
  walkable,
  waterSpots,
} from '../model/garden';
import { newcomersAreYoung } from './game';
import { type SickHog, WORMY_PREY, sickByDay } from './illness';
import { health, illnessOf } from '../model/health';
import {
  HOGLET_WEIGHT,
  HUNGRY,
  INDEPENDENT_WEIGHT,
  PARCHED,
  THIRSTY,
  VERY_HUNGRY,
  hungerFromWeight,
  newHedgehog,
} from '../model/hedgehog';
import { Mower } from './mower';
import { Quarrel } from './quarrel';
import { findPath, turnToward } from '../model/pathfinding';
import { type Msg, msg } from '../model/messages';
import type {
  DangerType,
  GameState,
  Garden,
  HedgehogRecord,
  TilePos,
  TileRef,
  TileType,
  WaterSpot,
  Weather,
} from '../model/types';

export const NIGHT_LENGTH = 120; // simulated seconds
export const STEP = 1 / 20; // simulated seconds per update()
export const DAWN = 0.86; // fraction of the night when hedgehogs head home
const SNIFF = 5; // smell radius in tiles
const INSECT_RATE = 0.032; // insects per second per unit of habitat
const MAX_INSECTS = 70;
const INSECT_LIFE = 45;
const MAX_KNOWN = 16;
/** How much thirstier hedgehogs get per second. Without water only a dry night makes them leave before dawn. */
const THIRST_RATE: Record<Weather, number> = { mild: 0.0045, rain: 0.003, dry: 0.022 };
// Per drink at a pond without a ramp. High on purpose for now, so that the danger is easy to see:
// about 9 falls per season in the stocked garden.
const FALL_CHANCE = 0.25;
/** Per step onto a tile beside an open light well or stairs. */
const PIT_CHANCE = 0.5;
/** Per meeting with a mower. Otherwise it turns away in time. */
const MOWER_CHANCE = 0.8;
const MOWER_REACH = 0.65; // tiles at which it touches a hedgehog
const MOWER_CLEAR = 1.5; // tiles after which the next touch is a new meeting
/** Tiles per second. At an accident the drone is only drawn: its flight time decides how long a rescue takes. */
export const DRONE_SPEED = 3;
const DRONE_DELAY = 2; // seconds after the accident before the drone reaches the garden
const SICK_WAITS = 5; // seconds after dusk before the drone comes for one that was overlooked by day
export const SEARCH_TIME = 2.5; // seconds the drone hovers over each house
const ADULT_SPEED = 1.5; // tiles per second on the lawn
const HOGLET_SPEED = 1.1;
const DROPPINGS_EVERY = 5; // seconds of walking between two droppings of one with an upset stomach
const UNWELL_SPEED = 0.75; // how fast one with signs of an illness is, compared with the others
const HURRY = 1.3; // how much faster they are on the way home, or behind their mother
/** How far from its mother a hoglet strays, in tiles: on its first night out, and one that will soon go alone. */
const LEASH_NEWBORN = 3;
const LEASH_GROWN = 5.5;
const SET_OFF = 0.6; // share of the leash at which hoglets set off while their mother walks
/** How strongly wandering hoglets prefer spots near their mother and siblings, per tile of distance. */
const FAMILY_PULL = 1.5;
/** Where in a tile each hoglet of a family walks, from its centre, so that they don't end up on one spot. */
const PLACES = [
  [-0.27, -0.27],
  [0.27, 0.27],
  [0.27, -0.27],
  [-0.27, 0.27],
];
/** How far apart, in tiles, hoglets keep from each other and from their mother, and how fast they make room. */
const HOGLET_GAP = 0.6;
const MOTHER_GAP = 0.9;
const NUDGE_SPEED = 0.5;
const LEASH_SLACK = 1; // tiles beyond the leash before it gives up what it is doing
const WAIT_SLACK = 2; // tiles beyond the leash before the mother waits
const FAMILY_DELAY = 3; // seconds until the last hoglet has followed her out of the nest

// One garden is only a part of a hedgehog's home range. Times are fractions of the night, as [least, most].
const VISITOR_ARRIVES = [0.03, 0.68];
const RESIDENT_WAKES = [0, 0.5];
const MOTHER_WAKES = [0, 0.12]; // her hoglets need the time
/** How long they stay before they move on to other gardens. */
const VISITOR_STAY = [0.18, 0.3];
const RESIDENT_STAY = [0.2, 0.35];

/** Grown hedgehogs notice each other at this distance, in tiles, and one goes another way. */
const NOTICE = 2.5;
const NOTICE_AGAIN = 4; // tiles after which the next time counts as a new meeting
/** How strongly they shun spots near each other when they wander, per tile that a spot is closer than SHUN_REACH. */
const SHUN = 1;
const SHUN_REACH = 5;
const OWN_PREY = 1.5; // tiles around a hedgehog in which others leave the insects to it
/** Chance that one who comes to a feeder where another is eating starts a quarrel, from a study of garden videos. */
const QUARREL_CHANCE = 0.55;
/** Chance that two who meet anywhere else quarrel instead of going different ways. Tuned. */
const MEETING_QUARREL_CHANCE = 0.4;
const UNCURL_TIME = 2.5; // seconds until the loser dares to uncurl
/** How much less hungry an insect and a portion make a hedgehog of average build. Large ones need more to be full. */
const INSECT_FILLS = 0.13;
const MEAL_FILLS = 0.4;
const MEAL_TIME = 9; // seconds per portion: long enough that others come along
const CURL_TIME = 0.55; // seconds to pull the spines over the face, and as long again to roll up. Slower than in nature, so that one can see it
const SEAT = 0.62; // tiles from the middle of the bowl to one who eats there: its nose is in the food
const CHOOSE_SEAT = 1.4; // tiles from the bowl at which it looks for a free place
const SEAT_GAP = 1.9; // radians around the bowl at which two eat without touching
const SHUN_FEEDER = 30; // seconds for which the loser keeps away from that feeder

/** How far a hoglet of this weight strays from its mother, in tiles. */
export function leash(weight: number): number {
  const grown = Math.max(0, Math.min(1, (weight - HOGLET_WEIGHT) / (INDEPENDENT_WEIGHT - HOGLET_WEIGHT)));
  return LEASH_NEWBORN + (LEASH_GROWN - LEASH_NEWBORN) * grown;
}

export type PreyKind = 'worm' | 'beetle' | 'caterpillar' | 'slug' | 'woodlouse' | 'earwig';

/** How active each kind of prey is tonight; 1 is usual. See preyActivity() in game.ts. */
export type PreyActivity = Record<PreyKind, number>;

const USUAL_ACTIVITY: PreyActivity = { worm: 1, beetle: 1, caterpillar: 1, slug: 1, woodlouse: 1, earwig: 1 };

/** What lives where. An item with `insects` needs an entry here. */
const PREY: Partial<Record<TileType, PreyKind[]>> = {
  grass: ['worm'],
  flowers: ['beetle', 'caterpillar'],
  shrub: ['caterpillar', 'slug'],
  logs: ['beetle', 'woodlouse'],
  leaves: ['earwig', 'beetle'],
  compost: ['worm', 'slug', 'beetle', 'woodlouse'],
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
  | 'waiting'
  | 'idle'
  | 'wander'
  | 'sniff'
  | 'toInsect'
  | 'eat'
  | 'toFood'
  | 'feed'
  | 'toWater'
  | 'drink'
  | 'avoid'
  | 'quarrel'
  | 'rolledUp'
  | 'follow'
  | 'toNest'
  | 'toHole'
  | 'sleeping'
  | 'gone'
  | 'inPond'
  | 'trapped'
  | 'hurt'
  | 'sick'
  | 'airlift'
  | 'curledUp';

/** What a hedgehog does while it waits for the drone. */
const ACCIDENT_STATE: Record<DangerType, ActorState> = {
  pond: 'inPond',
  lightwell: 'trapped',
  stairs: 'trapped',
  mower: 'hurt',
};

export interface Actor {
  rec: HedgehogRecord;
  kind: 'resident' | 'visitor' | 'new';
  spawnAt: number;
  /** When it moves on to other gardens, in seconds. Not everyone does: see staysTonight(). */
  leaveAt: number;
  x: number;
  y: number;
  path: [number, number][];
  state: ActorState;
  timer: number;
  thinkT: number;
  hunger: number;
  thirst: number;
  ate: number;
  /** How many of those were worms and slugs, which carry parasites. */
  wormy: number;
  bowls: number;
  drank: boolean;
  insect: Insect | null;
  feeder: TileRef | null;
  drinkAt: WaterSpot | null;
  facing: number;
  moving: boolean;
  /** From 0 (as usual) over 1 (spines pulled over the face) to 2 (a ball). Only for the picture. */
  curl: number;
  appeared: boolean;
  goingHome: boolean;
  /** It leaves through a hole before dawn, also if it has a nest here: to forage elsewhere, or to look for water. */
  leavesGarden: boolean;
  /** Went away or home early because there was no water, or is the young of a mother who did. */
  leftThirsty: boolean;
  /** The share of the night that it foraged outside the garden, 0 to 1. Set at the end. */
  elsewhere: number;
  /** When it left through a hole. Infinity while it hasn't. */
  leftAt: number;
  /** A visitor that stays until dawn, because it may move into a free nest. */
  settling: boolean;
  /** The feeder that the loser of a quarrel avoids until a certain time. */
  /** On which side of the bowl it eats, as an angle. Null until it is close. */
  seat: number | null;
  /** Seconds of walking until an upset stomach shows again. */
  gut: number;
  /** Seconds left of a meal that a quarrel interrupted. */
  mealLeft: number;
  shunned: { feeder: TileRef; until: number } | null;
  claimNest: string | null;
  newResident: boolean;
  /** The danger that got it tonight, 'sick' if it was lying ill in the garden, or 'nest' if it was fetched because of its mother. */
  rescued: DangerType | 'sick' | 'nest' | null;
  /** The mother a hoglet follows while she is out. Null if she isn't here tonight, or if it is old enough. */
  mother: Actor | null;
  /** The hoglets whose `mother` this is. */
  young: Actor[];
}

/** A place the drone looks at: a house, or the spot where a hoglet without a nest has curled up. */
interface SearchStop extends TilePos {
  hoglet?: Actor;
}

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
  /** The kinds that live here, and how strongly the tile sends them up tonight when it is full. */
  kinds: PreyKind[];
  strength: number;
}

/** Walking about in the garden: not still to come, asleep, gone or with the drone. */
export const isOut = (a: Actor): boolean =>
  !a.rescued && a.state !== 'waiting' && a.state !== 'sleeping' && a.state !== 'gone' && a.state !== 'curledUp';

/** To be seen in the garden: out, or waiting for the drone and carried off by it. */
export const isVisible = (a: Actor): boolean => a.state !== 'waiting' && a.state !== 'sleeping' && a.state !== 'gone';

/** The drone comes for it: it had an accident tonight, or lies ill in the garden. False for hoglets that were only fetched. */
export const hadAccident = (a: Actor): boolean => a.rescued !== null && a.rescued !== 'nest';

/** Small hoglets never have an accident. A game rule: in nature they are the most at risk. */
const isSpared = (a: Actor): boolean => a.rec.hoglet && a.rec.weight < INDEPENDENT_WEIGHT;

/** Grown and out in the garden: these avoid each other. Families are a matter of their own. */
const isGrownOut = (a: Actor): boolean => !a.rec.hoglet && isOut(a);

/** On its way without a pressing goal, so that it can go another way when it meets someone. */
const canGiveWay = (a: Actor): boolean =>
  (a.state === 'wander' || a.state === 'toInsect') && !a.goingHome && !a.young.some(isOut);

const between = ([least, most]: number[]): number => least + Math.random() * (most - least);

/** Mother and child, or siblings, as long as one of them still lives in the nest. */
const isFamily = ({ rec: a }: Actor, { rec: b }: Actor): boolean =>
  (a.hoglet || b.hoglet) && (a.mother === b.id || b.mother === a.id || (a.mother !== null && a.mother === b.mother));

/** Not busy with anything that matters more than a quarrel. */
const mayQuarrel = (a: Actor): boolean =>
  ['wander', 'toInsect', 'sniff', 'idle', 'eat'].includes(a.state) && !a.goingHome && !a.young.some(isOut);

/** The same for both orders. */
const pairKey = (a: Actor, b: Actor): string => [a.rec.id, b.rec.id].sort((p, q) => p - q).join(' ');

/** Whether they share a nest. Not if the player removed it: then they come and go one by one. */
const sameNest = (a: Actor, b: Actor): boolean => a.rec.nest !== null && a.rec.nest === b.rec.nest;

export const distance = (a: Actor, b: Actor): number => Math.hypot(a.x - b.x, a.y - b.y);

/** The distance at which a hoglet starts to follow. It is shorter while its mother walks, so the young set off with her. */
export const followFrom = (a: Actor, mother: Actor): number => leash(a.rec.weight) * (mother.path.length ? SET_OFF : 1);

/** How strongly a tile produces insects now: its strength tonight, scaled by how full it is. */
const surfacing = (h: HabitatTile): number => h.strength * (h.capacity ? h.insects / h.capacity : 1);

export class Night {
  readonly g: Garden;
  readonly duration = NIGHT_LENGTH;
  t = 0;
  done = false;
  insects: Insect[] = [];
  actors: Actor[] = [];
  drones: SearchDrone[] = [];
  /** Mowers without a timer, driving all night. */
  readonly mowers: Mower[];
  /** Insects eaten per habitat item, by tile key. Lawn worms are not counted. */
  readonly eaten = new Map<string, number>();
  /** Who took a portion at which feeder (tile key), in order. */
  readonly meals: { rec: HedgehogRecord; feeder: string }[] = [];
  /** What hedgehogs with an upset stomach leave behind. Only a sign for the player. */
  readonly droppings: { x: number; y: number }[] = [];
  /** Quarrels at the feeders so far. Those elsewhere don't count: the player can't do much about them. */
  quarrels = 0;
  /** Those going on. */
  private fights = new Set<Quarrel>();

  private spawnAcc = 0;
  private claimedNests = new Set<string>();
  private foodTiles: TileRef[];
  private water: WaterSpot[];
  /** Tiles beside an open pit, and the pit. */
  private pits: Map<string, TilePos>;
  /** The same beside those that are safe. Emptied after the first hedgehog that passes, since one message a night is enough. */
  private safePits: Map<string, TilePos>;
  /** The hedgehogs a mower has just met, so that one meeting counts once. */
  private met = new Map<Mower, Set<Actor>>();
  /** Pairs of grown hedgehogs that have just noticed each other, by their ids. */
  private noticed = new Set<string>();
  private holes: TileRef[];
  private habitat: HabitatTile[];
  /** Sum of surfacing() over the habitat; updated whenever an insect is eaten. */
  private habitatTotal: number;

  constructor(
    private game: GameState,
    private onEvent: (m: Msg) => void = () => {},
    private activity: PreyActivity = USUAL_ACTIVITY,
  ) {
    this.g = game.garden;
    // The garden does not change during the night, so cache lookups.
    this.foodTiles = findTiles(this.g, (t) => t.type === 'food');
    for (const f of this.foodTiles) f.t.portions = FOOD_PORTIONS;
    this.water = waterSpots(this.g);
    this.pits = pitEdges(this.g);
    this.safePits = pitEdges(this.g, true);
    this.mowers = findTiles(this.g, (t) => t.type === 'mower')
      .filter(({ x, y }) => !isSafe(this.g, x, y))
      .map((station) => Mower.from(this.g, station))
      .filter((m) => m !== null);
    this.holes = holes(this.g);
    this.habitat = findTiles(this.g, (t) => (def(t.type).insects || 0) > 0 && def(t.type).walkable !== false).map(
      (o) => {
        const kinds = PREY[o.t.type] ?? ['beetle'];
        const active = kinds.reduce((sum, k) => sum + activity[k], 0) / kinds.length;
        return {
          ...o,
          capacity: insectCapacity(o.t.type),
          insects: o.t.insects ?? 0,
          kinds,
          strength: def(o.t.type).insects! * active,
        };
      },
    );
    this.habitatTotal = this.sumSurfacing();
    this.setupActors();
    this.takeTurns('visitor', VISITOR_ARRIVES);
    this.takeTurns('resident', RESIDENT_WAKES);
    this.linkFamilies();
  }

  get phase(): number {
    return Math.min(1, this.t / this.duration);
  }

  // ------------------------------------------------------------------ setup

  private setupActors(): void {
    const game = this.game;
    const nests = new Set(nestSites(this.g).map((n) => key(n.x, n.y)));
    for (const r of game.hedgehogs) if (r.nest && !nests.has(r.nest)) r.nest = null;

    // Overlooked by day: they still lie there, and the drone comes for them.
    const sick = sickByDay(game);
    for (const s of sick) this.actors.push(this.makeSick(s));
    const lying = new Set(sick.map((s) => s.rec));

    for (const r of game.hedgehogs.filter((r) => r.nest && !r.awayNights && !lying.has(r))) {
      const [x, y] = parseKey(r.nest!);
      this.actors.push(this.makeActor(r, x, y, between(MOTHER_WAKES) * this.duration, 'resident'));
    }

    if (!this.holes.length) return;
    let n = Math.round((1 + attractiveness(this.g) / 12) * (0.7 + Math.random() * 0.6));
    n = Math.min(n, 2 + this.holes.length * 2, 7);

    for (const r of shuffle(game.hedgehogs.filter((r) => !r.nest && !r.awayNights && !lying.has(r)))) {
      if (n <= 0) break;
      if (Math.random() < 0.75) {
        this.addVisitor(r, false);
        n--;
      }
    }
    while (n > 0 && game.hedgehogs.length < MAX_KNOWN) {
      const r = newHedgehog(game, newcomersAreYoung(game.night) ? { winters: 0 } : {});
      game.hedgehogs.push(r);
      this.addVisitor(r, true);
      n--;
    }
  }

  /** Spread them evenly over their part of the night, in random order, so that few are out at once. Families keep their time. */
  private takeTurns(who: 'visitor' | 'resident', [from, to]: number[]): void {
    const group = shuffle(
      this.actors.filter(
        (a) => !a.rescued && (a.kind === 'resident') === (who === 'resident') && !this.hasFamily(a.rec),
      ),
    );
    group.forEach((a, i) => {
      const at = (from + ((i + Math.random()) / group.length) * (to - from)) * this.duration;
      a.leaveAt += at - a.spawnAt;
      a.spawnAt = at;
    });
  }

  private hasFamily(r: HedgehogRecord): boolean {
    return r.hoglet || this.game.hedgehogs.some((y) => y.hoglet && y.mother === r.id);
  }

  /** Small hoglets follow their mother, and leave the nest right after her. If she lies ill outside, they wait for the drone there. */
  private linkFamilies(): void {
    for (const a of this.actors) {
      if (a.rescued) continue; // lies ill outside
      const follows = a.rec.hoglet && a.rec.weight < INDEPENDENT_WEIGHT;
      const mother = follows && this.actors.find((m) => m.rec.id === a.rec.mother);
      if (!mother) continue;
      a.mother = mother;
      mother.young.push(a);
      if (sameNest(a, mother)) a.spawnAt = mother.rescued ? Infinity : mother.spawnAt + Math.random() * FAMILY_DELAY;
    }
  }

  private addVisitor(rec: HedgehogRecord, isNew: boolean): void {
    const h = this.holes[Math.floor(Math.random() * this.holes.length)];
    const a = this.makeActor(rec, h.x, h.y, between(VISITOR_ARRIVES) * this.duration, isNew ? 'new' : 'visitor');
    a.facing = Math.atan2(this.g.h / 2 - h.y, this.g.w / 2 - h.x);
    this.actors.push(a);
  }

  private makeActor(rec: HedgehogRecord, x: number, y: number, spawnAt: number, kind: Actor['kind']): Actor {
    return {
      rec,
      kind,
      spawnAt,
      leaveAt: spawnAt + between(kind === 'resident' ? RESIDENT_STAY : VISITOR_STAY) * this.duration,
      x: x + 0.5,
      y: y + 0.5,
      path: [],
      state: 'waiting',
      timer: 0,
      thinkT: 0,
      hunger: Math.min(1, 0.45 + Math.random() * 0.25 + hungerFromWeight(rec)),
      thirst: Math.min(1, rec.thirst + 0.2 + Math.random() * 0.3),
      ate: 0,
      wormy: 0,
      bowls: 0,
      drank: false,
      insect: null,
      feeder: null,
      drinkAt: null,
      facing: Math.random() * Math.PI * 2,
      moving: false,
      curl: 0,
      appeared: false,
      goingHome: false,
      leavesGarden: false,
      leftThirsty: false,
      elsewhere: 0,
      leftAt: Infinity,
      settling: false,
      seat: null,
      gut: 0,
      mealLeft: 0,
      shunned: null,
      claimNest: null,
      newResident: false,
      rescued: null,
      mother: null,
      young: [],
    };
  }

  private makeSick({ rec, x, y, facing }: SickHog): Actor {
    const a = this.makeActor(rec, x, y, 0, rec.nest ? 'resident' : 'visitor');
    return Object.assign(a, { facing, state: 'sick', rescued: 'sick', timer: SICK_WAITS + (y + 1) / DRONE_SPEED });
  }

  // ------------------------------------------------------------------ update

  update(dt: number): void {
    if (this.done) return;
    if (!this.t)
      for (const a of this.actors) if (a.state === 'sick') this.onEvent(msg('sickFound', { name: a.rec.name }));
    this.t += dt;
    this.spawnInsects(dt);
    for (const a of this.actors) this.updateActor(a, dt);
    for (const q of this.fights) this.updateQuarrel(q, dt);
    for (const a of this.actors) this.updateCurl(a, dt);
    this.keepDistance();
    for (const a of this.actors) this.makeRoom(a, dt);
    for (const m of this.mowers) this.updateMower(m, dt);
    for (const d of this.drones) this.updateSearch(d, dt);
    this.drones = this.drones.filter((d) => !d.leaving || d.y >= -1);
    this.insects = this.insects.filter((i) => {
      i.age += dt;
      return !i.dead && (i.claimed !== null || i.age < i.life);
    });
    if (this.t >= this.duration) this.finish();
  }

  private updateCurl(a: Actor, dt: number): void {
    const goal = a.state === 'rolledUp' || a.state === 'curledUp' ? 2 : a.state === 'quarrel' ? 1 : 0;
    const step = dt / CURL_TIME;
    a.curl += Math.max(-step, Math.min(step, goal - a.curl));
  }

  private sumSurfacing(): number {
    return this.habitat.reduce((s, h) => s + surfacing(h), 0);
  }

  private spawnInsects(dt: number): void {
    if (!this.habitatTotal) return;
    this.spawnAcc += this.habitatTotal * INSECT_RATE * dt;
    while (this.spawnAcc >= 1) {
      this.spawnAcc -= 1;
      if (this.insects.length >= MAX_INSECTS) continue;
      let r = Math.random() * this.habitatTotal;
      let tile = this.habitat[0];
      for (const h of this.habitat) {
        r -= surfacing(h);
        if (r <= 0) {
          tile = h;
          break;
        }
      }
      this.insects.push({
        x: tile.x + 0.15 + Math.random() * 0.7,
        y: tile.y + 0.15 + Math.random() * 0.7,
        home: tile,
        kind: this.pickKind(tile.kinds),
        age: 0,
        life: INSECT_LIFE * (0.6 + Math.random() * 0.8),
        dead: false,
        claimed: null,
        phase: Math.random() * Math.PI * 2,
      });
    }
  }

  /** One of a tile's kinds of prey, the more active ones more often. */
  private pickKind(kinds: PreyKind[]): PreyKind {
    let r = Math.random() * kinds.reduce((sum, k) => sum + this.activity[k], 0);
    return kinds.find((k) => (r -= this.activity[k]) < 0) ?? kinds[kinds.length - 1];
  }

  private updateActor(a: Actor, dt: number): void {
    if (a.state === 'waiting') {
      if (this.t < a.spawnAt) return;
      this.appear(a);
    }
    if (a.state === 'gone' || a.state === 'sleeping' || a.state === 'curledUp') return;
    // Before the dawn check: a hedgehog waiting for the drone can't go home.
    if (a.rescued) {
      this.updateRescue(a, dt);
      return;
    }

    a.hunger = Math.min(1, a.hunger + dt * 0.0055);
    a.thirst = Math.min(1, a.thirst + dt * THIRST_RATE[this.game.weather]);
    a.moving = false;

    if (this.phase >= DAWN && !a.goingHome) this.goHome(a);
    else if (this.t >= a.leaveAt && a.timer <= 0 && !a.goingHome) this.moveOn(a);

    if (a.timer > 0) {
      a.timer -= dt;
      if (a.state === 'feed' && a.seat !== null) a.facing = turnToward(a.facing, a.seat + Math.PI, Math.min(1, dt * 8));
      if (a.timer > 0) return;
      a.state = a.state === 'avoid' && a.path.length ? 'wander' : 'idle';
      return;
    }
    if (a.path.length) {
      if (a.state === 'toFood' && a.seat === null) this.chooseSeat(a);
      this.follow(a, dt);
      if (!a.path.length) this.arrive(a);
      return;
    }
    this.decide(a);
  }

  /** Into a pond or a pit. The hedgehog can't get out by itself. */
  private fallIn(a: Actor, { x, y }: TilePos): void {
    const danger = tileAt(this.g, x, y)!.type as 'pond' | 'lightwell' | 'stairs';
    this.callDrone(a, danger, y);
    a.path = [[x + 0.5, y + 0.5]];
    this.onEvent(msg('fellIn', { name: a.rec.name, danger }));
  }

  /** After any accident, in row `y`: the hedgehog stops what it was doing, and the drone sets off. */
  private callDrone(a: Actor, danger: DangerType, y: number): void {
    this.interrupt(a);
    a.rescued = danger;
    a.state = ACCIDENT_STATE[danger];
    a.timer = DRONE_DELAY + (y + 1) / DRONE_SPEED; // it comes from beyond the top edge
  }

  /** Drop the current goal, also a nest it was about to move into. */
  private interrupt(a: Actor): void {
    this.release(a);
    a.path = [];
    if (a.claimNest) this.claimedNests.delete(a.claimNest);
    a.claimNest = null;
  }

  /** Mowers only notice a hedgehog when they touch it. Then it is hurt, or the mower turns away in time. */
  private updateMower(m: Mower, dt: number): void {
    m.update(dt);
    const met = this.met.get(m) ?? new Set();
    this.met.set(m, met);
    for (const a of this.actors) {
      const d = Math.hypot(a.x - m.x, a.y - m.y);
      if (d > MOWER_CLEAR) met.delete(a);
      if (d > MOWER_REACH || met.has(a) || !isOut(a) || isSpared(a)) continue;
      met.add(a);
      if (Math.random() < MOWER_CHANCE) {
        this.callDrone(a, 'mower', Math.floor(a.y));
        this.onEvent(msg('mowerHurt', { name: a.rec.name }));
      } else {
        this.interrupt(a);
        this.pause(a);
      }
      m.turnAway(a);
    }
  }

  /** Wait until the drone is there, then be carried out over the top edge. */
  private updateRescue(a: Actor, dt: number): void {
    if (a.rescued === 'nest') return; // in the basket: moved by updateSearch()
    a.moving = false;
    if (a.state !== 'airlift') {
      if (a.path.length) this.follow(a, dt);
      a.moving = a.state !== 'hurt' && a.state !== 'sick'; // paddling, or running about in the pit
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
    return this.actors.filter(
      ({ rec, rescued, appeared, state }) =>
        rec.hoglet && rec.mother === mother.rec.id && !rescued && (rec.nest || (appeared && state !== 'gone')),
    );
  }

  /** The drone comes back for the rescued mother's hoglets, which go home and wait there. */
  private searchYoung(mother: Actor): void {
    const young = this.youngOf(mother);
    if (!young.length) return;
    for (const y of young) {
      y.leavesGarden = false; // it comes back, or the drone would never find it
      if (!y.rec.nest) this.curlUp(y);
      else if (y.state === 'waiting') y.state = 'sleeping'; // not out yet
      else if (y.state !== 'sleeping') this.goHome(y);
    }
    // Litters are only born in houses, so it need not look into other nests.
    const houses = nestSites(this.g)
      .filter((n) => n.quality >= 2)
      .map(({ x, y }) => ({ x, y }));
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
    d.young = d.young.filter((y) => !hadAccident(y)); // on the way home: another drone fetches it
    if (!d.target) {
      d.target = this.nextStop(d);
      d.hover = SEARCH_TIME;
      if (!d.target) {
        d.leaving = true;
        return;
      }
    }
    const { target } = d;
    const dx = target.x + 0.5 - d.x;
    const dy = target.y + 0.5 - d.y;
    const dist = Math.hypot(dx, dy);
    const step = DRONE_SPEED * dt;
    if (dist > step) {
      d.x += (dx / dist) * step;
      d.y += (dy / dist) * step;
      return;
    }
    d.x += dx;
    d.y += dy;
    d.hover -= dt;
    if (d.hover > 0) return;
    const here = target.hoglet ? [target.hoglet] : d.young.filter((y) => y.rec.nest === key(target.x, target.y));
    if (here.some((y) => y.state !== 'sleeping' && y.state !== 'curledUp')) return; // still on their way home
    d.houses = d.houses.filter((h) => h !== target);
    d.target = null;
    if (!here.length) return;
    for (const y of here) {
      y.rescued = 'nest';
      y.state = 'airlift';
    }
    d.young = d.young.filter((y) => !here.includes(y));
    d.basket.push(...here);
    this.onEvent(msg('foundYoung', { names: here.map((y) => y.rec.name) }));
  }

  /** The nearest unchecked house while hoglets are missing from a nest, then those out in the open. */
  private nextStop(d: SearchDrone): SearchStop | null {
    if (d.young.some((y) => y.rec.nest)) return nearestOf(d, d.houses);
    return nearestOf(
      d,
      d.young.map((hoglet) => ({ x: hoglet.x - 0.5, y: hoglet.y - 0.5, hoglet })),
    );
  }

  private appear(a: Actor): void {
    a.state = 'idle';
    a.appeared = true;
    const r = a.rec;
    if (a.kind === 'new') this.onEvent(msg('newHog', { name: r.name, sex: r.sex }));
    else if (a.kind === 'visitor') this.onEvent(msg('visitor', { name: r.name }));
    else if (r.hoglet) {
      if (!a.mother || !sameNest(a, a.mother)) this.onEvent(msg('hogletOut', { name: r.name }));
    } else if (a.young.some((y) => sameNest(y, a))) {
      this.onEvent(
        msg('familyOut', { mother: r.name, names: a.young.filter((y) => sameNest(y, a)).map((y) => y.rec.name) }),
      );
    } else this.onEvent(msg('wakesUp', { name: r.name, item: tileAt(this.g, ...parseKey(r.nest!))!.type }));
    // A hoglet without a nest may come in after its mother was carried off: the drone returns for it.
    const mother = r.hoglet && this.actors.find((m) => m.rec.id === r.mother);
    if (mother && mother.rescued && mother.state === 'gone') this.searchYoung(mother);
  }

  // ------------------------------------------------------------------ AI

  private decide(a: Actor): void {
    this.release(a);
    if (a.goingHome || this.phase >= DAWN) {
      this.goHome(a);
      return;
    }

    // Her young stay where they are while the drone fetches her; then searchYoung() sends them home.
    if (this.mustWait(a) || (a.mother?.rescued && a.mother.state !== 'gone')) {
      this.pause(a);
      return;
    }
    const mother = this.leaderOf(a);
    if (mother && distance(a, mother) > followFrom(a, mother) && this.followMother(a, mother)) return;

    const inReach = this.reach(a);
    if (a.thirst > THIRSTY) {
      // Small hoglets only drink where they can't fall in, with their mother or alone.
      const w = nearestOf(
        a,
        this.water.filter((w) => inReach(w.x + 0.5, w.y + 0.5) && !(isSpared(a) && w.pond)),
      );
      if (w && this.goTo(a, w.x, w.y)) {
        a.state = 'toWater';
        a.drinkAt = w;
        return;
      }
      if (a.thirst >= PARCHED && !isSpared(a)) {
        this.leaveThirsty(a);
        return;
      }
    }
    if (a.hunger > HUNGRY) {
      if (this.huntInsect(a)) return;
      if (a.hunger > VERY_HUNGRY) {
        const f = nearestOf(
          a,
          this.foodTiles.filter(
            (f) =>
              (f.t.portions ?? 0) > 0 &&
              inReach(f.x + 0.5, f.y + 0.5) &&
              !(a.shunned?.feeder === f && this.t < a.shunned.until),
          ),
        );
        if (f && this.goTo(a, f.x, f.y)) {
          a.state = 'toFood';
          a.feeder = f;
          a.seat = null;
          return;
        }
      }
    }
    const dest = this.pickWander(a);
    if (dest && this.goTo(a, dest.x, dest.y)) {
      a.state = 'wander';
      return;
    }
    this.pause(a);
  }

  /** Without water in the garden it looks for some elsewhere, and is gone for tonight. A family goes home early instead. */
  private leaveThirsty(a: Actor): void {
    const young = a.young.filter(isOut);
    a.leavesGarden = !young.length;
    for (const o of [a, ...young]) o.leftThirsty = true;
    this.goHome(a);
    this.onEvent(msg(a.leavesGarden ? 'thirstyLeft' : 'thirstyHome', { name: a.rec.name }));
    for (const y of young) this.goHome(y);
  }

  /** Its time here is up: it forages elsewhere for the rest of the night. */
  private moveOn(a: Actor): void {
    a.leaveAt = Infinity;
    if (this.staysTonight(a) || !this.canLeave(a)) return;
    a.leavesGarden = true;
    this.goHome(a);
  }

  /** Hoglets, a mother with young in the garden, and a visitor that may find a nest here at dawn. */
  private staysTonight(a: Actor): boolean {
    if (a.rec.hoglet || this.actors.some((y) => y.rec.hoglet && y.rec.mother === a.rec.id && y.state !== 'gone'))
      return true;
    const others = this.actors.filter((o) => o.settling && isOut(o)).length;
    a.settling = this.mayMoveIn(a) && this.freeNests().length > others;
    return a.settling;
  }

  private canLeave(a: Actor): boolean {
    const h = nearestOf(a, this.holes);
    return h !== null && findPath(this.g, Math.floor(a.x), Math.floor(a.y), h.x, h.y) !== null;
  }

  /** A visitor that knows the garden and ate well, but not where it found no water. */
  private mayMoveIn({ rec, leftThirsty, hunger }: Actor): boolean {
    return !rec.nest && !rec.hoglet && !leftThirsty && rec.visits >= 1 && hunger < 0.6;
  }

  /** Two grown hedgehogs that come close: one of them stops, sniffs and goes another way. */
  private keepDistance(): void {
    const grown = this.actors.filter(isGrownOut);
    grown.forEach((a, i) => {
      for (const b of grown.slice(0, i)) {
        const pair = pairKey(a, b);
        const d = distance(a, b);
        if (d > NOTICE_AGAIN) this.noticed.delete(pair);
        if (d > NOTICE || this.noticed.has(pair)) continue;
        const giving = [a, b].filter(canGiveWay);
        if (!giving.length) continue;
        this.noticed.add(pair);
        if (mayQuarrel(a) && mayQuarrel(b) && Math.random() < MEETING_QUARREL_CHANCE && this.isOpen(a, b)) {
          this.startQuarrel(a, b, null);
          continue;
        }
        const one = giving[Math.floor(Math.random() * giving.length)];
        this.turnAway(one, one === a ? b : a);
      }
    });
  }

  /** Whether nothing is in the way between two hedgehogs. */
  private isOpen(a: Actor, b: Actor): boolean {
    const steps = 12;
    return Array.from({ length: steps + 1 }, (_, i) => i / steps).every((f) =>
      walkable(this.g, Math.floor(a.x + (b.x - a.x) * f), Math.floor(a.y + (b.y - a.y) * f)),
    );
  }

  private startQuarrel(a: Actor, b: Actor, feeder: TileRef | null): void {
    for (const one of [a, b]) {
      this.release(one);
      one.mealLeft = one.state === 'feed' ? one.timer : 0;
    }
    this.noticed.add(pairKey(a, b)); // once it is over they don't start again at once
    this.fights.add(new Quarrel(a, b, feeder));
  }

  private turnAway(a: Actor, from: Actor): void {
    this.release(a);
    a.path = [];
    // The way is chosen now and walked after a moment of sniffing.
    const away = Math.atan2(a.y - from.y, a.x - from.x);
    for (let i = 0; i < 8; i++) {
      const angle = away + (Math.random() - 0.5) * 2;
      const far = 3 + Math.random() * 3;
      const x = Math.floor(a.x + Math.cos(angle) * far);
      const y = Math.floor(a.y + Math.sin(angle) * far);
      if (walkable(this.g, x, y) && tileAt(this.g, x, y)!.type !== 'hole' && this.goTo(a, x, y)) break;
    }
    a.state = 'avoid';
    a.timer = 0.8;
    a.facing = away + Math.PI;
  }

  private pause(a: Actor): void {
    a.state = 'sniff';
    a.timer = 1;
  }

  /** The mother this hoglet follows now; null for everyone else, and if she isn't about. */
  private leaderOf(a: Actor): Actor | null {
    return a.mother && isOut(a.mother) ? a.mother : null;
  }

  /** A mother waits for hoglets still in the nest or far behind. Those from her nest can always reach her. */
  private mustWait(a: Actor): boolean {
    return a.young.some(
      (y) =>
        sameNest(y, a) && (y.state === 'waiting' || (isOut(y) && distance(y, a) > leash(y.rec.weight) + WAIT_SLACK)),
    );
  }

  /** Which points a hedgehog may head for: a hoglet only those near its mother. Every goal it chooses must pass this. */
  private reach(a: Actor): (x: number, y: number) => boolean {
    const mother = this.leaderOf(a);
    if (!mother) return () => true;
    const max = leash(a.rec.weight);
    return (x, y) => Math.hypot(x - mother.x, y - mother.y) <= max;
  }

  /** Walk to a tile next to her, or to hers. False if there is no way: then it is on its own tonight. */
  private followMother(a: Actor, mother: Actor): boolean {
    const x = Math.floor(mother.x);
    const y = Math.floor(mother.y);
    const beside = () => Math.floor(Math.random() * 3) - 1;
    if (this.goTo(a, x + beside(), y + beside()) || this.goTo(a, x, y)) {
      a.state = 'follow';
      return true;
    }
    mother.young = mother.young.filter((o) => o !== a);
    a.mother = null;
    return false;
  }

  /** The hedgehogs a grown one keeps away from. Hoglets don't mind anyone. */
  private othersFor(a: Actor): Actor[] {
    return a.rec.hoglet ? [] : this.actors.filter((o) => o !== a && isGrownOut(o));
  }

  private huntInsect(a: Actor): boolean {
    let best: Insect | null = null;
    let bd = SNIFF * SNIFF;
    const inReach = this.reach(a);
    const others = this.othersFor(a);
    for (const ins of this.insects) {
      if (
        ins.dead ||
        ins.claimed ||
        !inReach(ins.x, ins.y) ||
        others.some((o) => Math.hypot(o.x - ins.x, o.y - ins.y) < OWN_PREY)
      )
        continue;
      const d = (ins.x - a.x) ** 2 + (ins.y - a.y) ** 2;
      if (d < bd) {
        bd = d;
        best = ins;
      }
    }
    if (!best) return false;
    if (!this.goTo(a, Math.floor(best.x), Math.floor(best.y), [best.x, best.y])) return false;
    this.release(a);
    best.claimed = a;
    a.insect = best;
    a.state = 'toInsect';
    return true;
  }

  /** Pick a nearby spot, preferring insect-rich and sheltered tiles. Hoglets look around their mother. */
  private pickWander(a: Actor): TilePos | null {
    let best: TilePos | null = null;
    let bestScore = -Infinity;
    const cx = Math.floor(a.x);
    const cy = Math.floor(a.y);
    const mother = this.leaderOf(a);
    const { x: mx, y: my } = mother ?? a;
    const width = mother ? 2 * leash(a.rec.weight) : 14;
    const inReach = this.reach(a);
    const family = mother ? [mother, ...mother.young.filter((y) => y !== a && isOut(y))] : [];
    const others = this.othersFor(a);
    for (let i = 0; i < 10; i++) {
      const x = Math.floor(mx) + Math.round((Math.random() - 0.5) * width);
      const y = Math.floor(my) + Math.round((Math.random() - 0.5) * width);
      const t = tileAt(this.g, x, y);
      if (!t || !walkable(this.g, x, y) || t.type === 'hole' || !inReach(x + 0.5, y + 0.5)) continue;
      const d = def(t.type);
      const score =
        (d.insects || 0) * 3 +
        (d.cover || 0) +
        Math.random() * 1.5 -
        Math.hypot(x - cx, y - cy) * 0.05 -
        FAMILY_PULL * meanDistance(x + 0.5, y + 0.5, family) -
        SHUN * others.reduce((sum, o) => sum + Math.max(0, SHUN_REACH - Math.hypot(o.x - x - 0.5, o.y - y - 0.5)), 0);
      if (score > bestScore) {
        bestScore = score;
        best = { x, y };
      }
    }
    return best;
  }

  private goHome(a: Actor): void {
    this.release(a);
    a.goingHome = true;
    a.path = [];
    a.timer = 0;
    const r = a.rec;
    // Small hoglets trail behind their mother until she is in the house. Then they go in too.
    const mother = this.leaderOf(a);
    if (mother && sameNest(a, mother) && this.followMother(a, mother)) return;
    if (r.nest && !a.leavesGarden) {
      const [x, y] = parseKey(r.nest);
      if (this.goTo(a, x, y, [x + 0.5, y + 0.5])) {
        a.state = 'toNest';
        return;
      }
      a.x = x + 0.5;
      a.y = y + 0.5;
      a.state = 'sleeping';
      return;
    }
    if (!a.leavesGarden && this.mayMoveIn(a)) {
      const free = this.freeNests().sort(
        (p, q) => q.quality - p.quality || Math.hypot(p.x - a.x, p.y - a.y) - Math.hypot(q.x - a.x, q.y - a.y),
      );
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
    if (h && this.goTo(a, h.x, h.y)) {
      a.state = 'toHole';
      return;
    }
    if (r.nest) {
      a.leavesGarden = false;
      this.goHome(a);
      return;
    } // no way out: to bed, thirsty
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
          if (WORMY_PREY.includes(ins.kind)) a.wormy++;
          a.hunger = Math.max(0, a.hunger - INSECT_FILLS / a.rec.frame);
          a.state = 'eat';
          a.timer = 1.2;
        } else a.state = 'idle';
        break;
      }
      case 'toFood': {
        const f = a.feeder!;
        const eating = this.actors.find((o) => o !== a && o.state === 'feed' && o.feeder === f);
        // Also over an empty bowl.
        if (eating && !isFamily(a, eating) && !isSpared(a) && !isSpared(eating) && Math.random() < QUARREL_CHANCE) {
          this.startQuarrel(a, eating, f);
        } else this.eatAt(a, f);
        break;
      }
      case 'toWater': {
        const pond = a.drinkAt?.pond;
        a.drinkAt = null;
        if (pond && Math.random() < FALL_CHANCE) {
          this.fallIn(a, pond);
          break;
        }
        a.thirst = 0;
        a.drank = true;
        a.state = 'drink';
        a.timer = 2;
        break;
      }
      case 'wander':
        a.state = 'sniff';
        a.timer = 0.4 + Math.random() * 1.6;
        break;
      case 'toNest':
        a.state = 'sleeping';
        if (a.claimNest) {
          a.rec.nest = a.claimNest;
          a.newResident = true;
        }
        break;
      case 'toHole':
        a.state = 'gone';
        a.leftAt = this.t;
        break;
      case 'follow':
        a.state = 'idle';
        if (a.goingHome) this.goHome(a); // she has walked on
        break;
      default:
        a.state = 'idle';
    }
  }

  /** Close to the bowl: pick the side to eat from, away from the others there, else the nearest one. */
  private chooseSeat(a: Actor): void {
    const f = a.feeder!;
    const cx = f.x + 0.5;
    const cy = f.y + 0.5;
    if (Math.hypot(a.x - cx, a.y - cy) > CHOOSE_SEAT) return;
    const taken = this.actors
      .filter((o) => o !== a && o.feeder === f && (o.state === 'feed' || o.state === 'toFood'))
      .flatMap((o) => (o.seat === null ? [] : [o.seat]));
    let best = -Infinity;
    for (let i = 0; i < 16; i++) {
      const angle = (i / 16) * Math.PI * 2;
      const x = cx + Math.cos(angle) * SEAT;
      const y = cy + Math.sin(angle) * SEAT;
      if (!walkable(this.g, Math.floor(x), Math.floor(y))) continue;
      const room = Math.min(SEAT_GAP, ...taken.map((t) => Math.acos(Math.cos(t - angle))));
      const score = room * 4 - Math.hypot(x - a.x, y - a.y);
      if (score > best) {
        best = score;
        a.seat = angle;
        a.path = [[x, y]];
      }
    }
  }

  private eatAt(a: Actor, f: TileRef): void {
    if (a.mealLeft > 0) {
      // it defended its meal, and finishes it
      a.state = 'feed';
      a.timer = a.mealLeft;
      a.mealLeft = 0;
      return;
    }
    if (!f.t.portions) {
      a.state = 'idle';
      return;
    }
    f.t.portions--;
    a.bowls++;
    this.meals.push({ rec: a.rec, feeder: key(f.x, f.y) });
    a.hunger = Math.max(0, a.hunger - MEAL_FILLS / a.rec.frame);
    a.state = 'feed';
    a.timer = MEAL_TIME;
  }

  /** Nobody is hurt. The winner goes back to the food, if it was about that, and the loser, once it has uncurled, away from it. */
  private updateQuarrel(q: Quarrel, dt: number): void {
    const undecided = !q.winner;
    if (q.alive) q.update(dt, (x, y) => walkable(this.g, Math.floor(x), Math.floor(y)));
    const { winner, loser } = q;
    if (undecided && winner && loser) {
      if (q.feeder) {
        this.quarrels++;
        loser.shunned = { feeder: q.feeder, until: this.t + SHUN_FEEDER };
      }
      loser.mealLeft = 0;
      this.onEvent(msg(q.feeder ? 'quarrel' : 'quarrelMet', { winner: winner.rec.name, loser: loser.rec.name }));
    }
    if (q.alive && !q.done) return;
    this.fights.delete(q);
    if (winner?.state === 'quarrel') {
      winner.timer = 0;
      winner.seat = null;
      winner.state = q.feeder && this.goTo(winner, q.feeder.x, q.feeder.y) ? 'toFood' : 'idle';
    }
    if (winner && loser?.state === 'quarrel') this.turnAway(loser, winner);
    if (loser?.state === 'rolledUp') loser.timer = UNCURL_TIME;
    // Interrupted before it was decided.
    for (const one of [q.a, q.b])
      if (!winner && one.state === 'quarrel') {
        one.state = 'idle';
        one.timer = 0;
        one.mealLeft = 0;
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

  // oxlint-disable-next-line complexity
  private follow(a: Actor, dt: number): void {
    const tile = key(Math.floor(a.x), Math.floor(a.y));
    const [px, py] = a.path[0];
    const dx = px - a.x;
    const dy = py - a.y;
    const d = Math.hypot(dx, dy);
    const cost = walkCost(this.g, Math.floor(a.x), Math.floor(a.y));
    const slow = a.rec.hoglet || a.young.some(isOut); // a mother walks at her hoglets' pace
    // Both on the way home behind the mother: she hurries too, so they must be faster to catch up.
    const hurry = (a.goingHome ? HURRY : 1) * (a.state === 'follow' ? HURRY : 1);
    const speed = ((slow ? HOGLET_SPEED : ADULT_SPEED) / cost) * hurry * (health(a.rec) === 'fit' ? 1 : UNWELL_SPEED);
    const step = speed * dt;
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
    if (a.rescued) return; // sliding into the pond or pit

    const next = key(Math.floor(a.x), Math.floor(a.y));
    const pit = next !== tile && this.pits.get(next);
    if (pit && !isSpared(a) && Math.random() < PIT_CHANCE) {
      this.fallIn(a, pit);
      return;
    }
    const safe = next !== tile && this.safePits.get(next);
    if (safe && !isSpared(a)) {
      this.safePits.clear();
      this.onEvent(
        msg('passedSafely', {
          name: a.rec.name,
          danger: tileAt(this.g, safe.x, safe.y)!.type as 'lightwell' | 'stairs',
        }),
      );
    }

    if (health(a.rec) !== 'fit' && illnessOf(a.rec) === 'germs' && (a.gut -= dt) <= 0) {
      a.gut = DROPPINGS_EVERY;
      this.droppings.push({ x: a.x, y: a.y });
    }

    // Re-think about once a second: keep up with the mother, smell insects on the way, drop vanished targets.
    a.thinkT -= dt;
    if (a.thinkT <= 0) {
      a.thinkT = 1;
      if (this.keepUp(a)) return;
      if (a.state === 'toInsect' && (!a.insect || a.insect.dead)) {
        a.path = [];
        a.state = 'idle';
      } else if (a.state === 'wander' && a.hunger > HUNGRY) this.huntInsect(a);
    }
  }

  /** A hoglet on its way somewhere: has its mother moved on, or has it caught up? True if that changed its plan. */
  private keepUp(a: Actor): boolean {
    if (!a.mother) return false;
    if (a.goingHome) {
      if (a.state !== 'follow') return false;
      this.goHome(a); // to where she is now, or into the house if she is in
      return true;
    }
    const mother = this.leaderOf(a);
    const max = leash(a.rec.weight);
    if (a.state === 'follow') {
      if (mother && a.hunger > HUNGRY && this.huntInsect(a)) return true; // it eats what it finds on the way
      if (!mother || distance(a, mother) < max / 2 || !this.followMother(a, mother)) {
        a.path = [];
        a.state = 'idle';
      }
      return true;
    }
    if (!mother) return false;
    const limit = (a.state === 'wander' ? followFrom(a, mother) : max) + LEASH_SLACK;
    if (distance(a, mother) <= limit) return false;
    // It may have smelled an insect on its way to her: then it is far behind, but the insect is near her.
    if (a.insect && Math.hypot(a.insect.x - mother.x, a.insect.y - mother.y) <= limit) return false;
    this.release(a);
    return this.followMother(a, mother);
  }

  /** Members of a family that stand too close step apart. Slower than they walk, so it never stops anyone. */
  private makeRoom(mother: Actor, dt: number): void {
    const young = mother.young.filter(isOut);
    young.forEach((a, i) => {
      if (isOut(mother)) this.nudge(a, mother, MOTHER_GAP, dt);
      for (const b of young.slice(0, i)) this.nudge(a, b, HOGLET_GAP, dt);
    });
  }

  /** Move a hoglet away from another hedgehog, unless it is far enough or something is in the way. */
  private nudge(a: Actor, from: Actor, gap: number, dt: number): void {
    const d = distance(a, from);
    if (d >= gap) return;
    // On the very same spot there is no direction between them: step to the side.
    const angle = d > 0.001 ? Math.atan2(a.y - from.y, a.x - from.x) : a.facing + Math.PI / 2;
    const step = Math.min(gap - d, NUDGE_SPEED * dt);
    const x = a.x + Math.cos(angle) * step;
    const y = a.y + Math.sin(angle) * step;
    if (!walkable(this.g, Math.floor(x), Math.floor(y))) return;
    a.x = x;
    a.y = y;
    a.moving = true;
  }

  private goTo(a: Actor, tx: number, ty: number, finalPoint?: [number, number]): boolean {
    const p = findPath(this.g, Math.floor(a.x), Math.floor(a.y), tx, ty);
    if (!p) return false;
    const [ox, oy] = a.mother ? PLACES[a.mother.young.indexOf(a) % PLACES.length] : [0, 0];
    const pts = p.map(([x, y]): [number, number] => [x + 0.5 + ox, y + 0.5 + oy]);
    if (!pts.length) pts.push([tx + 0.5 + ox, ty + 0.5 + oy]);
    if (finalPoint) pts[pts.length - 1] = finalPoint;
    a.path = pts;
    return true;
  }

  private release(a: Actor): void {
    if (a.insect?.claimed === a) a.insect.claimed = null;
    a.insect = null;
  }

  /** Before a visitor came and after anyone left for elsewhere. Those that left thirsty found little, and hoglets need their mother. */
  private shareElsewhere(a: Actor): number {
    if (a.rec.hoglet || a.leftThirsty || a.rescued) return 0;
    const night = DAWN * this.duration; // after that they go to bed
    const before = a.kind === 'resident' ? 0 : a.spawnAt;
    return Math.min(1, (before + Math.max(0, night - a.leftAt)) / night);
  }

  private finish(): void {
    this.done = true;
    for (const a of this.actors) a.elsewhere = this.shareElsewhere(a);
    // A search that the morning interrupts still finds the young.
    for (const a of this.actors) {
      if (hadAccident(a)) for (const y of this.youngOf(a)) y.rescued = 'nest';
    }
    for (const a of this.actors) {
      if (a.rescued) {
        a.state = 'gone';
        continue;
      }
      if (a.state === 'gone' || a.state === 'sleeping' || a.state === 'waiting') continue;
      if (a.claimNest) {
        a.rec.nest = a.claimNest;
        a.newResident = true;
      }
      a.state = a.rec.nest ? 'sleeping' : 'gone';
    }
  }
}

function nearestOf<T extends TilePos>(a: { x: number; y: number }, list: T[]): T | null {
  let best: T | null = null;
  let bd = Infinity;
  for (const o of list) {
    const d = (o.x + 0.5 - a.x) ** 2 + (o.y + 0.5 - a.y) ** 2;
    if (d < bd) {
      bd = d;
      best = o;
    }
  }
  return best;
}

/** The average distance from a point to the others; 0 if there are none. */
function meanDistance(x: number, y: number, others: Actor[]): number {
  return others.reduce((sum, o) => sum + Math.hypot(o.x - x, o.y - y), 0) / Math.max(1, others.length);
}

function shuffle<T>(arr: T[]): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}
