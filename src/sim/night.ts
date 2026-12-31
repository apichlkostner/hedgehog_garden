// One night of simulation: insects spawn from habitat, hedgehogs forage, drink,
// eat at feeders and move on to other gardens, or head home at dawn.
import {
  FOOD_PORTIONS,
  def,
  findTiles,
  holes,
  key,
  nearestOf,
  nestSites,
  parseKey,
  isSafe,
  pitEdges,
  tileAt,
  walkCost,
  walkable,
  waterSpots,
} from '../model/garden';
import { WORMY_PREY } from './illness';
import { health, illnessOf } from '../model/health';
import { HUNGRY, PARCHED, THIRSTY, VERY_HUNGRY } from '../model/hedgehog';
import {
  type Actor,
  type ActorState,
  type Insect,
  canGiveWay,
  distance,
  hadAccident,
  isFamily,
  isGrownOut,
  isOut,
  isSpared,
  mayQuarrel,
  pairKey,
  sameNest,
} from './actor';
import { companionsOf, followFrom, leaderOf, leash, makeRoom, mustWait, placeInTile, reach } from './family';
import { Mower } from './mower';
import { NightInsects } from './night-insects';
import { setupActors } from './night-setup';
import { Quarrel } from './quarrel';
import { ABOVE_GARDEN, DRONE_SPEED, SearchDrone, flightTime } from './search-drone';
import { findPath, turnToward } from '../model/pathfinding';
import { between, clamp } from '../model/numbers';
import { type Msg, msg } from '../model/messages';
import type {
  DangerType,
  GameState,
  Garden,
  HedgehogRecord,
  PreyActivity,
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
const DRONE_DELAY = 2; // seconds after the accident before the drone reaches the garden
const ADULT_SPEED = 1.5; // tiles per second on the lawn
const HOGLET_SPEED = 1.1;
const DROPPINGS_EVERY = 5; // seconds of walking between two droppings of one with an upset stomach
const UNWELL_SPEED = 0.75; // how fast one with signs of an illness is, compared with the others
const TURN_SPEED = 8; // how fast they turn, as the share of the way per second
const RETHINK_EVERY = 1; // seconds of walking after which one looks whether its goal is still a good one
const HURRY = 1.3; // how much faster they are on the way home, or behind their mother
const WANDER_TRIES = 10; // random spots of which the best is chosen
const WANDER_WIDTH = 14; // tiles, of the square in which they lie. Smaller for a hoglet with its mother
/** What makes a spot appealing, compared with one unit of its cover. */
const INSECT_APPEAL = 3; // per unit of habitat
const WHIM = 1.5; // at most, by chance
const DISTANCE_PENALTY = 0.05; // per tile on the way there
/** How strongly wandering hoglets prefer spots near their mother and siblings, per tile of distance. */
const FAMILY_PULL = 1.5;
const LEASH_SLACK = 1; // tiles beyond the leash before it gives up what it is doing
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
const EAT_TIME = 1.2; // seconds per insect
const DRINK_TIME = 2;
const WANDER_REST = [0.4, 2]; // seconds of sniffing at the end of a walk, at least and at most
const MEAL_TIME = 9; // seconds per portion: long enough that others come along
const CURL_TIME = 0.55; // seconds to pull the spines over the face, and as long again to roll up. Slower than in nature, so that one can see it
const SEAT = 0.62; // tiles from the middle of the bowl to one who eats there: its nose is in the food
const CHOOSE_SEAT = 1.4; // tiles from the bowl at which it looks for a free place
const SEAT_GAP = 1.9; // radians around the bowl at which two eat without touching
const SHUN_FEEDER = 30; // seconds for which the loser keeps away from that feeder

const USUAL_ACTIVITY: PreyActivity = { worm: 1, beetle: 1, caterpillar: 1, slug: 1, woodlouse: 1, earwig: 1 };

/** What a hedgehog does while it waits for the drone. */
const ACCIDENT_STATE: Record<DangerType, ActorState> = {
  pond: 'inPond',
  lightwell: 'trapped',
  stairs: 'trapped',
  mower: 'hurt',
};

export class Night {
  readonly g: Garden;
  readonly duration = NIGHT_LENGTH;
  t = 0;
  done = false;
  readonly actors: Actor[];
  drones: SearchDrone[] = [];
  /** Mowers without a timer, driving all night. */
  readonly mowers: Mower[];
  /** Who took a portion at which feeder (tile key), in order. */
  readonly meals: { rec: HedgehogRecord; feeder: string }[] = [];
  /** What hedgehogs with an upset stomach leave behind. Only a sign for the player. */
  readonly droppings: { x: number; y: number }[] = [];
  /** Quarrels at the feeders so far. Those elsewhere don't count: the player can't do much about them. */
  quarrels = 0;
  /** Those going on. */
  private fights = new Set<Quarrel>();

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
  private prey: NightInsects;

  constructor(
    private game: GameState,
    private onEvent: (m: Msg) => void = () => {},
    activity: PreyActivity = USUAL_ACTIVITY,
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
    this.prey = new NightInsects(this.g, activity);
    this.actors = setupActors(game, this.duration);
  }

  get phase(): number {
    return Math.min(1, this.t / this.duration);
  }

  /** Those to be seen now. */
  get insects(): Insect[] {
    return this.prey.insects;
  }

  /** Insects eaten per habitat item, by tile key. */
  get eaten(): ReadonlyMap<string, number> {
    return this.prey.eaten;
  }

  // ------------------------------------------------------------------ update

  update(dt: number): void {
    if (this.done) return;
    if (!this.t)
      for (const a of this.actors) if (a.state === 'sick') this.onEvent(msg('sickFound', { name: a.rec.name }));
    this.t += dt;
    this.prey.spawn(dt);
    for (const a of this.actors) this.updateActor(a, dt);
    for (const q of this.fights) this.updateQuarrel(q, dt);
    for (const a of this.actors) this.updateCurl(a, dt);
    this.keepDistance();
    for (const a of this.actors) makeRoom(this.g, a, dt);
    for (const m of this.mowers) this.updateMower(m, dt);
    this.updateSearches(dt);
    this.prey.age(dt);
    if (this.t >= this.duration) this.finish();
  }

  private updateCurl(a: Actor, dt: number): void {
    const goal = a.state === 'rolledUp' || a.state === 'curledUp' ? 2 : a.state === 'quarrel' ? 1 : 0;
    const step = dt / CURL_TIME;
    a.curl += clamp(goal - a.curl, -step, step);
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
      if (a.state === 'feed' && a.seat !== null) turnTo(a, a.seat + Math.PI, dt);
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
    a.timer = DRONE_DELAY + flightTime(y);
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
    if (a.rescued === 'nest') return; // in the basket: moved by SearchDrone
    a.moving = false;
    if (a.state !== 'airlift') {
      if (a.path.length) this.follow(a, dt);
      a.moving = a.state !== 'hurt' && a.state !== 'sick'; // paddling, or running about in the pit
      a.timer -= dt;
      if (a.timer <= 0) a.state = 'airlift';
      return;
    }
    a.y -= DRONE_SPEED * dt;
    if (a.y >= ABOVE_GARDEN) return;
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
    this.drones.push(new SearchDrone(this.g, mother.x, young));
    this.onEvent(msg('searchYoung', { mother: mother.rec.name }));
  }

  private updateSearches(dt: number): void {
    for (const drone of this.drones) {
      const found = drone.update(dt);
      if (found.length) this.onEvent(msg('foundYoung', { names: found.map(({ rec }) => rec.name) }));
    }
    this.drones = this.drones.filter((drone) => !drone.isGone);
  }

  /** A hoglet without a nest to go to stays where it is until the drone finds it. */
  private curlUp(a: Actor): void {
    this.release(a);
    a.path = [];
    a.timer = 0;
    a.moving = false;
    a.state = 'curledUp';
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

  /** What to do next. The wishes come in the order of their importance: the first that finds something to do counts. */
  private decide(a: Actor): void {
    this.release(a);
    if (a.goingHome || this.phase >= DAWN) {
      this.goHome(a);
      return;
    }
    // Her young stay where they are while the drone fetches her; then searchYoung() sends them home.
    const motherIsFetched = a.mother?.rescued && a.mother.state !== 'gone';
    if (motherIsFetched || mustWait(a)) {
      this.pause(a);
      return;
    }
    const isUnderWay = this.catchUp(a) || this.seekWater(a) || this.seekFood(a) || this.wander(a);
    if (!isUnderWay) this.pause(a);
  }

  /** A hoglet too far from its mother walks to her. */
  private catchUp(a: Actor): boolean {
    const mother = leaderOf(a);
    return mother !== null && distance(a, mother) > followFrom(a, mother) && this.followMother(a, mother);
  }

  /** To the nearest water. If it finds none and can't bear the thirst any longer, it gives up on this garden. */
  private seekWater(a: Actor): boolean {
    if (a.thirst <= THIRSTY) return false;
    const inReach = reach(a);
    // Small hoglets only drink where they can't fall in, with their mother or alone.
    const spots = this.water.filter(({ x, y, pond }) => inReach(x + 0.5, y + 0.5) && !(pond && isSpared(a)));
    const spot = nearestOf(a, spots);
    if (spot && this.goTo(a, spot.x, spot.y)) {
      a.state = 'toWater';
      a.drinkAt = spot;
      return true;
    }
    if (a.thirst < PARCHED || isSpared(a)) return false;
    this.leaveThirsty(a);
    return true;
  }

  /** Insects first. A feeder is only for one that is very hungry and smells none. */
  private seekFood(a: Actor): boolean {
    if (a.hunger <= HUNGRY) return false;
    return this.huntInsect(a) || (a.hunger > VERY_HUNGRY && this.seekFeeder(a));
  }

  /** To the nearest feeder with something in it. */
  private seekFeeder(a: Actor): boolean {
    const inReach = reach(a);
    const feeders = this.foodTiles.filter(
      (tile) => (tile.t.portions ?? 0) > 0 && inReach(tile.x + 0.5, tile.y + 0.5) && !this.shuns(a, tile),
    );
    const feeder = nearestOf(a, feeders);
    if (!feeder || !this.goTo(a, feeder.x, feeder.y)) return false;
    a.state = 'toFood';
    a.feeder = feeder;
    a.seat = null;
    return true;
  }

  /** Whether it has lost a quarrel at this feeder a short while ago. */
  private shuns(a: Actor, feeder: TileRef): boolean {
    return a.shunned?.feeder === feeder && this.t < a.shunned.until;
  }

  private wander(a: Actor): boolean {
    const spot = this.pickWander(a);
    if (!spot || !this.goTo(a, spot.x, spot.y)) return false;
    a.state = 'wander';
    return true;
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

  /** Claim the nearest insect that it smells, and walk there. */
  private huntInsect(a: Actor): boolean {
    const insect = this.smellInsect(a);
    if (!insect) return false;
    if (!this.goTo(a, Math.floor(insect.x), Math.floor(insect.y), [insect.x, insect.y])) return false;
    this.release(a);
    insect.claimed = a;
    a.insect = insect;
    a.state = 'toInsect';
    return true;
  }

  /** The nearest insect within its smell that is not somebody else's. */
  private smellInsect(a: Actor): Insect | null {
    const inReach = reach(a);
    const others = this.othersFor(a);
    const isFree = ({ x, y, dead, claimed }: Insect): boolean =>
      !dead && !claimed && inReach(x, y) && !others.some((other) => Math.hypot(other.x - x, other.y - y) < OWN_PREY);

    let nearest: Insect | null = null;
    let least = SNIFF ** 2;
    for (const insect of this.insects) {
      const squared = (insect.x - a.x) ** 2 + (insect.y - a.y) ** 2;
      if (squared >= least || !isFree(insect)) continue;
      least = squared;
      nearest = insect;
    }
    return nearest;
  }

  /** Pick a nearby spot, preferring insect-rich and sheltered tiles. Hoglets look around their mother. */
  private pickWander(a: Actor): TilePos | null {
    const mother = leaderOf(a);
    const middle = mother ?? a;
    const width = mother ? 2 * leash(a.rec.weight) : WANDER_WIDTH;
    const inReach = reach(a);
    const companions = companionsOf(a);
    const others = this.othersFor(a);
    let best: TilePos | null = null;
    let bestScore = -Infinity;
    for (let i = 0; i < WANDER_TRIES; i++) {
      const x = Math.floor(middle.x) + Math.round((Math.random() - 0.5) * width);
      const y = Math.floor(middle.y) + Math.round((Math.random() - 0.5) * width);
      const tile = tileAt(this.g, x, y);
      if (!tile || !walkable(this.g, x, y) || tile.type === 'hole' || !inReach(x + 0.5, y + 0.5)) continue;
      const score =
        appealOf(tile.type) -
        Math.hypot(x - Math.floor(a.x), y - Math.floor(a.y)) * DISTANCE_PENALTY -
        FAMILY_PULL * meanDistance(x + 0.5, y + 0.5, companions) -
        SHUN * crowding(x + 0.5, y + 0.5, others);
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
    const mother = leaderOf(a);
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

  /** At the end of its path. */
  private arrive(a: Actor): void {
    switch (a.state) {
      case 'toInsect':
        this.catchInsect(a);
        break;
      case 'toFood':
        this.reachFeeder(a, a.feeder!); // set together with the state
        break;
      case 'toWater':
        this.reachWater(a);
        break;
      case 'wander':
        a.state = 'sniff';
        a.timer = between(WANDER_REST);
        break;
      case 'toNest':
        a.state = 'sleeping';
        this.moveIn(a);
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

  private catchInsect(a: Actor): void {
    const { insect } = a;
    a.insect = null;
    if (!insect || insect.dead) {
      a.state = 'idle';
      return;
    }
    this.prey.eat(insect);
    a.ate++;
    if (WORMY_PREY.includes(insect.kind)) a.wormy++;
    a.hunger = Math.max(0, a.hunger - INSECT_FILLS / a.rec.frame);
    a.state = 'eat';
    a.timer = EAT_TIME;
  }

  /** It eats, or quarrels with one that eats there already. Also over an empty bowl. */
  private reachFeeder(a: Actor, feeder: TileRef): void {
    const eating = this.actors.find((other) => other !== a && other.state === 'feed' && other.feeder === feeder);
    const areRivals = eating && !isFamily(a, eating) && !isSpared(a) && !isSpared(eating);
    if (areRivals && Math.random() < QUARREL_CHANCE) this.startQuarrel(a, eating, feeder);
    else this.eatAt(a, feeder);
  }

  /** It drinks, or falls into the pond. */
  private reachWater(a: Actor): void {
    const pond = a.drinkAt?.pond;
    a.drinkAt = null;
    if (pond && Math.random() < FALL_CHANCE) {
      this.fallIn(a, pond);
      return;
    }
    a.thirst = 0;
    a.drank = true;
    a.state = 'drink';
    a.timer = DRINK_TIME;
  }

  /** The nest that a visitor has claimed is its own now. Nothing changes for all others. */
  private moveIn(a: Actor): void {
    if (!a.claimNest) return;
    a.rec.nest = a.claimNest;
    a.newResident = true;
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

  /** Walk on along the path, and see what happens on the way. */
  private follow(a: Actor, dt: number): void {
    const before = tileUnder(a);
    this.walk(a, dt);
    if (a.rescued) return; // sliding into the pond or pit
    const tile = tileUnder(a);
    if (tile !== before && this.passPit(a, tile)) return;
    this.leaveDroppings(a, dt);

    a.untilRethink -= dt;
    if (a.untilRethink > 0) return;
    a.untilRethink = RETHINK_EVERY;
    this.rethink(a);
  }

  /** One step towards the next point of the path. */
  private walk(a: Actor, dt: number): void {
    const [x, y] = a.path[0];
    const dx = x - a.x;
    const dy = y - a.y;
    const left = Math.hypot(dx, dy);
    const step = this.speedOf(a) * dt;
    if (left <= step) {
      a.x = x;
      a.y = y;
      a.path.shift();
    } else {
      a.x += (dx / left) * step;
      a.y += (dy / left) * step;
    }
    if (left > 0.001) turnTo(a, Math.atan2(dy, dx), dt);
    a.moving = true;
  }

  /** Tiles per second, on the tile where it is now. */
  private speedOf(a: Actor): number {
    const isSlow = a.rec.hoglet || a.young.some(isOut); // a mother walks at her hoglets' pace
    const onThisTile = (isSlow ? HOGLET_SPEED : ADULT_SPEED) / walkCost(this.g, Math.floor(a.x), Math.floor(a.y));
    // Both on the way home behind the mother: she hurries too, so they must be faster to catch up.
    const hurry = (a.goingHome ? HURRY : 1) * (a.state === 'follow' ? HURRY : 1);
    return onThisTile * hurry * (health(a.rec) === 'fit' ? 1 : UNWELL_SPEED);
  }

  /** It has stepped onto a tile that may be beside a light well or stairs. True if it falls in. */
  private passPit(a: Actor, tile: string): boolean {
    if (isSpared(a)) return false;
    const pit = this.pits.get(tile);
    if (pit && Math.random() < PIT_CHANCE) {
      this.fallIn(a, pit);
      return true;
    }
    const safePit = this.safePits.get(tile);
    if (safePit) {
      this.safePits.clear();
      const danger = tileAt(this.g, safePit.x, safePit.y)!.type as 'lightwell' | 'stairs'; // the only pits
      this.onEvent(msg('passedSafely', { name: a.rec.name, danger }));
    }
    return false;
  }

  /** Those of one with an upset stomach. */
  private leaveDroppings(a: Actor, dt: number): void {
    if (health(a.rec) === 'fit' || illnessOf(a.rec) !== 'germs') return;
    a.gut -= dt;
    if (a.gut > 0) return;
    a.gut = DROPPINGS_EVERY;
    this.droppings.push({ x: a.x, y: a.y });
  }

  /** On the way: keep up with the mother, drop a target that has vanished, smell insects. */
  private rethink(a: Actor): void {
    if (this.keepUp(a)) return;
    const insectIsGone = a.state === 'toInsect' && (!a.insect || a.insect.dead);
    if (insectIsGone) this.stop(a);
    else if (a.state === 'wander' && a.hunger > HUNGRY) this.huntInsect(a);
  }

  private stop(a: Actor): void {
    a.path = [];
    a.state = 'idle';
  }

  /** A hoglet on its way somewhere: has its mother moved on, or has it caught up? True if that changed its plan. */
  private keepUp(a: Actor): boolean {
    if (a.mother && a.state === 'follow') {
      this.followOn(a);
      return true;
    }
    const mother = leaderOf(a);
    if (!mother || a.goingHome) return false;
    const limit = (a.state === 'wander' ? followFrom(a, mother) : leash(a.rec.weight)) + LEASH_SLACK;
    if (distance(a, mother) <= limit) return false;
    // It may have smelled an insect on its way to her: then it is far behind, but the insect is near her.
    if (a.insect && Math.hypot(a.insect.x - mother.x, a.insect.y - mother.y) <= limit) return false;
    this.release(a);
    return this.followMother(a, mother);
  }

  /** It is following its mother: on to where she is now, until it is close to her. */
  private followOn(a: Actor): void {
    if (a.goingHome) {
      this.goHome(a); // also into the house if she is in
      return;
    }
    const mother = leaderOf(a);
    if (mother && a.hunger > HUNGRY && this.huntInsect(a)) return; // it eats what it finds on the way
    const isClose = !mother || distance(a, mother) < leash(a.rec.weight) / 2;
    if (isClose || !this.followMother(a, mother)) this.stop(a);
  }

  private goTo(a: Actor, tx: number, ty: number, finalPoint?: [number, number]): boolean {
    const p = findPath(this.g, Math.floor(a.x), Math.floor(a.y), tx, ty);
    if (!p) return false;
    const [ox, oy] = placeInTile(a);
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
      this.moveIn(a);
      a.state = a.rec.nest ? 'sleeping' : 'gone';
    }
  }
}

/** The average distance from a point to the others; 0 if there are none. */
function meanDistance(x: number, y: number, others: Actor[]): number {
  return others.reduce((sum, other) => sum + Math.hypot(other.x - x, other.y - y), 0) / Math.max(1, others.length);
}

/** How much a hedgehog likes to look around on such a tile, with a whim of the moment. */
function appealOf(type: TileType): number {
  const { insects = 0, cover = 0 } = def(type);
  return insects * INSECT_APPEAL + cover + Math.random() * WHIM;
}

/** How close the others are to a point: the tiles by which each is closer than SHUN_REACH, added up. */
function crowding(x: number, y: number, others: Actor[]): number {
  return others.reduce((sum, other) => sum + Math.max(0, SHUN_REACH - Math.hypot(other.x - x, other.y - y)), 0);
}

/** The key of the tile on which it is. */
function tileUnder(a: Actor): string {
  return key(Math.floor(a.x), Math.floor(a.y));
}

function turnTo(a: Actor, angle: number, dt: number): void {
  a.facing = turnToward(a.facing, angle, Math.min(1, dt * TURN_SPEED));
}
