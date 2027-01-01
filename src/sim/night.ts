// One night of simulation: insects spawn from habitat, hedgehogs forage, drink,
// eat at feeders and move on to other gardens, or head home at dawn.
import {
  FOOD_PORTIONS,
  baitEdges,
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
import { NIGHT_LENGTH } from './calendar';
import { Courtship, canBegin, femalesFor, isCourtingSeason, isSuitor } from './courtship';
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

export const STEP = 1 / 20; // simulated seconds per update()
export const DAWN = 0.86; // fraction of the night when hedgehogs head home
const SNIFF = 5; // smell radius in tiles
const HUNGER_RATE = 0.0055; // how much hungrier hedgehogs get per second
/** How much thirstier hedgehogs get per second. Without water only a dry night makes them leave before dawn. */
const THIRST_RATE: Record<Weather, number> = { mild: 0.0045, rain: 0.003, dry: 0.022 };
// Per drink at a pond without a ramp. High on purpose for now, so that the danger is easy to see:
// about 9 falls per season in the stocked garden.
const FALL_CHANCE = 0.25;
/** Per step onto a tile beside an open light well or stairs. */
const PIT_CHANCE = 0.5;
/** Per meeting with a mower. Otherwise it turns away in time. */
const MOWER_CHANCE = 0.8;
/** Per step onto a tile beside a snap trap that hasn't snapped yet tonight. */
const TRAP_CHANCE = 0.5;
/** The same beside a bait box, for one that fits in. */
const BAIT_CHANCE = 0.5;
/** Grams below which a hedgehog fits through the hole of a bait box. Tuned: the hole measures about 4 cm, and nobody has weighed who fits. */
const FITS_IN_BOX = 600;
const BAIT_TIME = 3; // seconds it eats in there
const TO_THE_BOX = 0.45; // tiles from the middle of its tile towards the box: as close as it gets without leaving the tile
const MOWER_REACH = 0.65; // tiles at which it touches a hedgehog
const MOWER_CLEAR = 1.5; // tiles after which the next touch is a new meeting
const PAUSE_TIME = 1; // seconds of sniffing when there is nothing else to do
/** A visitor hungrier than this doesn't move in. */
const SETTLE_HUNGER = 0.6;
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
const SIGHT_STEPS = 12; // steps from one hedgehog to the other at which something may be in the way
// How the one goes another way: it sniffs, then walks roughly in the opposite direction
const AVOID_SNIFF = 0.8; // seconds
const AVOID_TRIES = 8;
const AVOID_ANGLE = 2; // radians, the width of the sector in which it looks for a way
const AVOID_DISTANCE = [3, 6]; // tiles, at least and at most
/** How strongly they shun spots near each other when they wander, per tile that a spot is closer than SHUN_REACH. */
const SHUN = 1;
const SHUN_REACH = 5;
const BESIDE_HER = 1; // tiles at which a male waits until she has time for him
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
const DRINK_TIME = 2; // seconds
const WANDER_REST = [0.4, 2]; // seconds of sniffing at the end of a walk, at least and at most
const MEAL_TIME = 9; // seconds per portion: long enough that others come along
const CURL_TIME = 0.55; // seconds to pull the spines over the face, and as long again to roll up. Slower than in nature, so that one can see it
const SEAT = 0.62; // tiles from the middle of the bowl to one who eats there: its nose is in the food
const CHOOSE_SEAT = 1.4; // tiles from the bowl at which it looks for a free place
const SEAT_CHOICES = 16; // places around the bowl
const SEAT_ROOM = 4; // tiles of a detour that one radian more to the next one at the bowl is worth
const SEAT_GAP = 1.9; // radians around the bowl at which two eat without touching
const SHUN_FEEDER = 30; // seconds for which the loser keeps away from that feeder

const USUAL_ACTIVITY: PreyActivity = { worm: 1, beetle: 1, caterpillar: 1, slug: 1, woodlouse: 1, earwig: 1 };

/** How far it is curled up, see Actor.curl. 0 in all other states. */
const CURLED: Partial<Record<ActorState, number>> = { quarrel: 1, rolledUp: 2, curledUp: 2, courted: 0.5 };

/** What a hedgehog does while it waits for the drone. */
const ACCIDENT_STATE: Record<DangerType, ActorState> = {
  pond: 'inPond',
  lightwell: 'trapped',
  stairs: 'trapped',
  mower: 'hurt',
  snaptrap: 'hurt',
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
  /** Those going on, also elsewhere. */
  private fights = new Set<Quarrel>();

  /** The pairs that mated tonight. */
  readonly matings: { mother: HedgehogRecord; father: HedgehogRecord }[] = [];
  private courtships = new Set<Courtship>();
  /** Pairs in which she has turned him down tonight, by their ids. */
  private rejected = new Set<string>();

  /** Keys of the free nests to which visitors are on their way. */
  private claimedNests = new Set<string>();
  private foodTiles: TileRef[];
  private water: WaterSpot[];
  /** Tiles beside an open pit, and the pit. */
  private pits: Map<string, TilePos>;
  /** The same beside those that are safe. Emptied after the first hedgehog that passes, since one message a night is enough. */
  private safePits: Map<string, TilePos>;
  /** Tiles beside a snap trap that is still set, and the trap. */
  private traps: Map<string, TilePos>;
  /** Tiles beside a bait box with rat poison, and the box. */
  private baitBoxes: Map<string, TilePos>;
  /** The hedgehogs a mower has just met, so that one meeting counts once. */
  private met = new Map<Mower, Set<Actor>>();
  /** Pairs of grown hedgehogs that have just noticed each other, by their ids. */
  private noticed = new Set<string>();
  private holes: TileRef[];
  private prey: NightInsects;

  constructor(
    private game: GameState,
    private onEvent: (event: Msg) => void = () => {},
    activity: PreyActivity = USUAL_ACTIVITY,
  ) {
    this.g = game.garden;
    // The garden does not change during the night, so cache lookups.
    this.foodTiles = findTiles(this.g, ({ type }) => type === 'food');
    for (const feeder of this.foodTiles) feeder.tile.portions = FOOD_PORTIONS;
    this.water = waterSpots(this.g);
    this.pits = pitEdges(this.g);
    this.safePits = pitEdges(this.g, true);
    this.traps = baitEdges(this.g, 'snaptrap');
    this.baitBoxes = baitEdges(this.g, 'ratpoison');
    this.mowers = findTiles(this.g, ({ type }) => type === 'mower')
      .filter(({ x, y }) => !isSafe(this.g, x, y))
      .map((station) => Mower.from(this.g, station))
      .filter((mower) => mower !== null);
    this.holes = holes(this.g);
    this.prey = new NightInsects(this.g, activity);
    this.actors = setupActors(game);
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
    if (!this.t) this.reportSick();
    this.t += dt;
    this.prey.spawn(dt);
    for (const hedgehog of this.actors) this.updateActor(hedgehog, dt);
    for (const quarrel of this.fights) this.updateQuarrel(quarrel, dt);
    this.updateCourtships(dt);
    for (const hedgehog of this.actors) this.updateCurl(hedgehog, dt);
    this.keepDistance();
    for (const hedgehog of this.actors) makeRoom(this.g, hedgehog, dt);
    for (const mower of this.mowers) this.updateMower(mower, dt);
    this.updateSearches(dt);
    this.prey.age(dt);
    if (this.t >= this.duration) this.finish();
  }

  /** At dusk: those that the player has overlooked by day. */
  private reportSick(): void {
    for (const { state, rec } of this.actors) {
      if (state === 'sick') this.onEvent(msg('sickFound', { name: rec.name }));
    }
  }

  private updateCurl(hedgehog: Actor, dt: number): void {
    const goal = CURLED[hedgehog.state] ?? 0;
    const step = dt / CURL_TIME;
    hedgehog.curl += clamp(goal - hedgehog.curl, -step, step);
  }

  private updateActor(hedgehog: Actor, dt: number): void {
    if (hedgehog.state === 'waiting') {
      if (this.t < hedgehog.spawnAt) return;
      this.appear(hedgehog);
    }
    if (hedgehog.state === 'gone' || hedgehog.state === 'sleeping' || hedgehog.state === 'curledUp') return;
    // Before the dawn check: a hedgehog waiting for the drone can't go home.
    if (hedgehog.rescued) {
      this.updateRescue(hedgehog, dt);
      return;
    }

    hedgehog.hunger = Math.min(1, hedgehog.hunger + dt * HUNGER_RATE);
    hedgehog.thirst = Math.min(1, hedgehog.thirst + dt * THIRST_RATE[this.game.weather]);
    hedgehog.moving = false;
    this.leaveInTime(hedgehog);

    if (hedgehog.timer > 0) this.stayBusy(hedgehog, dt);
    else if (hedgehog.path.length) this.travel(hedgehog, dt);
    else this.decide(hedgehog);
  }

  /** Home at dawn, whatever it is doing, or on to other gardens once it has finished that. */
  private leaveInTime(hedgehog: Actor): void {
    if (hedgehog.goingHome) return;
    if (this.phase >= DAWN) this.goHome(hedgehog);
    else if (this.t >= hedgehog.leaveAt && hedgehog.timer <= 0) this.moveOn(hedgehog);
  }

  /** It eats, drinks, sniffs or the like, until its timer runs out. */
  private stayBusy(hedgehog: Actor, dt: number): void {
    hedgehog.timer -= dt;
    if (hedgehog.state === 'feed' && hedgehog.seat !== null) turnTo(hedgehog, hedgehog.seat + Math.PI, dt); // towards the bowl
    if (hedgehog.timer > 0) return;
    const hasChosenWay = hedgehog.state === 'avoid' && hedgehog.path.length > 0;
    hedgehog.state = hasChosenWay ? 'wander' : 'idle';
  }

  private travel(hedgehog: Actor, dt: number): void {
    if (hedgehog.state === 'toFood' && hedgehog.seat === null) this.chooseSeat(hedgehog, hedgehog.feeder!); // set together with the state
    this.followPath(hedgehog, dt);
    if (!hedgehog.path.length) this.arrive(hedgehog);
  }

  /** Into a pond or a pit. The hedgehog can't get out by itself. */
  private fallIn(hedgehog: Actor, { x, y }: TilePos): void {
    const danger = tileAt(this.g, x, y)!.type as 'pond' | 'lightwell' | 'stairs';
    this.callDrone(hedgehog, danger, y);
    hedgehog.path = [[x + 0.5, y + 0.5]];
    this.onEvent(msg('fellIn', { name: hedgehog.rec.name, danger }));
  }

  /** After any accident, in row `y`: the hedgehog stops what it was doing, and the drone sets off. */
  private callDrone(hedgehog: Actor, danger: DangerType, y: number): void {
    this.interrupt(hedgehog);
    hedgehog.rescued = danger;
    hedgehog.state = ACCIDENT_STATE[danger];
    hedgehog.timer = DRONE_DELAY + flightTime(y);
  }

  /** Drop the current goal, also a nest it was about to move into. */
  private interrupt(hedgehog: Actor): void {
    this.release(hedgehog);
    hedgehog.path = [];
    if (hedgehog.claimNest) this.claimedNests.delete(hedgehog.claimNest);
    hedgehog.claimNest = null;
  }

  /** Mowers only notice a hedgehog when they touch it. Then it is hurt, or the mower turns away in time. */
  private updateMower(mower: Mower, dt: number): void {
    mower.update(dt);
    const met = this.met.get(mower) ?? new Set();
    this.met.set(mower, met);
    for (const hedgehog of this.actors) {
      const apart = Math.hypot(hedgehog.x - mower.x, hedgehog.y - mower.y);
      if (apart > MOWER_CLEAR) met.delete(hedgehog);
      if (apart > MOWER_REACH || met.has(hedgehog) || !isOut(hedgehog) || isSpared(hedgehog)) continue;
      met.add(hedgehog);
      if (Math.random() < MOWER_CHANCE) {
        this.callDrone(hedgehog, 'mower', Math.floor(hedgehog.y));
        this.onEvent(msg('mowerHurt', { name: hedgehog.rec.name }));
      } else {
        this.interrupt(hedgehog);
        this.pause(hedgehog);
      }
      mower.turnAway(hedgehog);
    }
  }

  /** Wait until the drone is there, then be carried out over the top edge. */
  private updateRescue(hedgehog: Actor, dt: number): void {
    if (hedgehog.rescued === 'nest') return; // in the basket: moved by SearchDrone
    if (hedgehog.state === 'airlift') {
      hedgehog.moving = false;
      hedgehog.y -= DRONE_SPEED * dt;
      if (hedgehog.y >= ABOVE_GARDEN) return;
      hedgehog.state = 'gone';
      this.searchYoung(hedgehog);
      return;
    }
    if (hedgehog.path.length) this.followPath(hedgehog, dt);
    hedgehog.moving = hedgehog.state !== 'hurt' && hedgehog.state !== 'sick'; // paddling, or running about in the pit
    hedgehog.timer -= dt;
    if (hedgehog.timer <= 0) hedgehog.state = 'airlift';
  }

  /**
   * This mother's hoglets in the garden, whatever their weight: the family stays together. Those
   * without a nest count too, if they are here tonight.
   */
  private youngOf(mother: Actor): Actor[] {
    return this.actors.filter(({ rec, rescued, appeared, state }) => {
      const isHers = rec.hoglet && rec.mother === mother.rec.id;
      const isHere = rec.nest !== null || (appeared && state !== 'gone');
      return isHers && isHere && !rescued;
    });
  }

  /** The drone comes back for the rescued mother's hoglets, which go home and wait there. */
  private searchYoung(mother: Actor): void {
    const young = this.youngOf(mother);
    if (!young.length) return;
    for (const hoglet of young) {
      hoglet.leavesGarden = false; // it comes back, or the drone would never find it
      if (!hoglet.rec.nest) this.curlUp(hoglet);
      else if (hoglet.state === 'waiting') hoglet.state = 'sleeping'; // not out yet
      else if (hoglet.state !== 'sleeping') this.goHome(hoglet);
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
  private curlUp(hedgehog: Actor): void {
    this.release(hedgehog);
    hedgehog.path = [];
    hedgehog.timer = 0;
    hedgehog.moving = false;
    hedgehog.state = 'curledUp';
  }

  private appear(hedgehog: Actor): void {
    hedgehog.state = 'idle';
    hedgehog.appeared = true;
    this.reportAppearance(hedgehog);
    // A hoglet without a nest may come in after its mother was carried off: the drone returns for it.
    const mother = hedgehog.rec.hoglet && this.actors.find(({ rec }) => rec.id === hedgehog.rec.mother);
    if (mother && mother.rescued && mother.state === 'gone') this.searchYoung(mother);
  }

  private reportAppearance(hedgehog: Actor): void {
    const { name, sex, hoglet, nest } = hedgehog.rec;
    if (hedgehog.kind === 'new') this.onEvent(msg('newHog', { name, sex }));
    else if (hedgehog.kind === 'visitor') this.onEvent(msg('visitor', { name }));
    else if (hoglet) {
      const comesWithMother = hedgehog.mother !== null && sameNest(hedgehog, hedgehog.mother); // then her message names it
      if (!comesWithMother) this.onEvent(msg('hogletOut', { name }));
    } else {
      const young = hedgehog.young.filter((one) => sameNest(one, hedgehog));
      const item = tileAt(this.g, ...parseKey(nest!))!.type; // a resident has a nest, and that is on a tile
      if (young.length) this.onEvent(msg('familyOut', { mother: name, names: young.map(({ rec }) => rec.name) }));
      else this.onEvent(msg('wakesUp', { name, item }));
    }
  }

  // ------------------------------------------------------------------ AI

  /** What to do next. The wishes come in the order of their importance: the first that finds something to do counts. */
  private decide(hedgehog: Actor): void {
    this.release(hedgehog);
    if (hedgehog.goingHome || this.phase >= DAWN) {
      this.goHome(hedgehog);
      return;
    }
    // Her young stay where they are while the drone fetches her; then searchYoung() sends them home.
    const motherIsFetched = hedgehog.mother?.rescued && hedgehog.mother.state !== 'gone';
    if (motherIsFetched || mustWait(hedgehog)) {
      this.pause(hedgehog);
      return;
    }
    const isUnderWay =
      this.catchUp(hedgehog) ||
      this.seekWater(hedgehog) ||
      this.seekMate(hedgehog) ||
      this.seekFood(hedgehog) ||
      this.wander(hedgehog);
    if (!isUnderWay) this.pause(hedgehog);
  }

  /** A hoglet too far from its mother walks to her. */
  private catchUp(hedgehog: Actor): boolean {
    const mother = leaderOf(hedgehog);
    return (
      mother !== null &&
      distance(hedgehog, mother) > followFrom(hedgehog, mother) &&
      this.followMother(hedgehog, mother)
    );
  }

  /** To the nearest water. If it finds none and can't bear the thirst any longer, it gives up on this garden. */
  private seekWater(hedgehog: Actor): boolean {
    if (hedgehog.thirst <= THIRSTY) return false;
    const inReach = reach(hedgehog);
    // Small hoglets only drink where they can't fall in, with their mother or alone.
    const spots = this.water.filter(({ x, y, pond }) => inReach(x + 0.5, y + 0.5) && !(pond && isSpared(hedgehog)));
    const spot = nearestOf(hedgehog, spots);
    if (spot && this.goTo(hedgehog, spot.x, spot.y)) {
      hedgehog.state = 'toWater';
      hedgehog.drinkAt = spot;
      return true;
    }
    if (hedgehog.thirst < PARCHED || isSpared(hedgehog)) return false;
    this.leaveThirsty(hedgehog);
    return true;
  }

  /** A male follows the scent of a female until he is close to her. updateCourtships() sees to the rest. */
  private seekMate(hedgehog: Actor): boolean {
    if (!isCourtingSeason(this.game) || !isSuitor(hedgehog)) return false;
    for (const female of femalesFor(hedgehog, this.actors, (one) => this.isTaken(hedgehog, one))) {
      const isThere = Math.hypot(hedgehog.x - female.x, hedgehog.y - female.y) < BESIDE_HER;
      if (isThere) return false; // he waits for her rather than going to another one
      if (!this.goTo(hedgehog, Math.floor(female.x), Math.floor(female.y))) continue;
      hedgehog.state = 'toMate';
      hedgehog.courts = female;
      return true;
    }
    return false;
  }

  /** Whether this female is out of the question for him tonight: another one was faster, or she doesn't want him. */
  private isTaken(male: Actor, female: Actor): boolean {
    const hasMated = this.matings.some(({ mother }) => mother === female.rec);
    const isCourted = this.actors.some((other) => other !== male && other.courts === female);
    return hasMated || isCourted || female.state === 'courted' || this.rejected.has(pairKey(male, female));
  }

  private updateCourtships(dt: number): void {
    for (const male of this.actors) {
      const { courts: female } = male;
      if (male.state !== 'toMate' || !female || !canBegin(male, female) || !this.isOpen(male, female)) continue;
      this.release(male);
      this.release(female);
      this.courtships.add(new Courtship(male, female));
      this.onEvent(msg('courting', { male: male.rec.name, female: female.rec.name }));
    }
    for (const courtship of this.courtships) this.updateCourtship(courtship, dt);
  }

  private updateCourtship(courtship: Courtship, dt: number): void {
    const { male, female } = courtship;
    const wasDecided = courtship.success !== null;
    if (courtship.alive) courtship.update(dt, (x, y) => walkable(this.g, Math.floor(x), Math.floor(y)));
    if (!wasDecided && courtship.success) {
      this.matings.push({ mother: female.rec, father: male.rec });
      this.onEvent(msg('mated', { male: male.rec.name, female: female.rec.name }));
    }
    if (courtship.alive && !courtship.done) return;
    this.courtships.delete(courtship);
    this.partAfterCourtship(courtship);
  }

  /** They go their own ways. If one of them is in another state, a mower or the dawn has interrupted it. */
  private partAfterCourtship({ male, female, success }: Courtship): void {
    this.noticed.add(pairKey(male, female)); // they don't start a quarrel at once
    for (const hedgehog of [male, female]) {
      if (!['courting', 'courted', 'paired'].includes(hedgehog.state)) continue;
      hedgehog.state = 'idle';
      hedgehog.timer = 0;
    }
    if (success !== false) return;
    this.rejected.add(pairKey(male, female));
    if (female.state === 'idle') this.turnAway(female, male);
  }

  /** Insects first. A feeder is only for one that is very hungry and smells none. */
  private seekFood(hedgehog: Actor): boolean {
    if (hedgehog.hunger <= HUNGRY) return false;
    return this.huntInsect(hedgehog) || (hedgehog.hunger > VERY_HUNGRY && this.seekFeeder(hedgehog));
  }

  /** To the nearest feeder with something in it. */
  private seekFeeder(hedgehog: Actor): boolean {
    const inReach = reach(hedgehog);
    const feeders = this.foodTiles.filter(
      (feeder) =>
        (feeder.tile.portions ?? 0) > 0 && inReach(feeder.x + 0.5, feeder.y + 0.5) && !this.shuns(hedgehog, feeder),
    );
    const feeder = nearestOf(hedgehog, feeders);
    if (!feeder || !this.goTo(hedgehog, feeder.x, feeder.y)) return false;
    hedgehog.state = 'toFood';
    hedgehog.feeder = feeder;
    hedgehog.seat = null;
    return true;
  }

  /** Whether it has lost a quarrel at this feeder a short while ago. */
  private shuns(hedgehog: Actor, feeder: TileRef): boolean {
    return hedgehog.shunned?.feeder === feeder && this.t < hedgehog.shunned.until;
  }

  private wander(hedgehog: Actor): boolean {
    const spot = this.pickWander(hedgehog);
    if (!spot || !this.goTo(hedgehog, spot.x, spot.y)) return false;
    hedgehog.state = 'wander';
    return true;
  }

  /** Without water in the garden it looks for some elsewhere, and is gone for tonight. A family goes home early instead. */
  private leaveThirsty(hedgehog: Actor): void {
    const young = hedgehog.young.filter(isOut);
    hedgehog.leavesGarden = !young.length;
    for (const one of [hedgehog, ...young]) one.leftThirsty = true;
    this.goHome(hedgehog);
    this.onEvent(msg(hedgehog.leavesGarden ? 'thirstyLeft' : 'thirstyHome', { name: hedgehog.rec.name }));
    for (const hoglet of young) this.goHome(hoglet);
  }

  /** Its time here is up: it forages elsewhere for the rest of the night. */
  private moveOn(hedgehog: Actor): void {
    hedgehog.leaveAt = Infinity;
    if (this.staysTonight(hedgehog) || !this.canLeave(hedgehog)) return;
    hedgehog.leavesGarden = true;
    this.goHome(hedgehog);
  }

  /** Hoglets, a mother with young in the garden, and a visitor that may find a nest here at dawn. */
  private staysTonight(hedgehog: Actor): boolean {
    const isMother = this.actors.some(
      ({ rec, state }) => rec.hoglet && rec.mother === hedgehog.rec.id && state !== 'gone',
    );
    if (hedgehog.rec.hoglet || isMother) return true;
    const othersWaiting = this.actors.filter((other) => other.settling && isOut(other)).length;
    hedgehog.settling = this.mayMoveIn(hedgehog) && this.freeNests().length > othersWaiting;
    return hedgehog.settling;
  }

  private canLeave(hedgehog: Actor): boolean {
    const hole = nearestOf(hedgehog, this.holes);
    return hole !== null && findPath(this.g, Math.floor(hedgehog.x), Math.floor(hedgehog.y), hole.x, hole.y) !== null;
  }

  /** A visitor that knows the garden and ate well, but not where it found no water. */
  private mayMoveIn({ rec, leftThirsty, hunger }: Actor): boolean {
    return !rec.nest && !rec.hoglet && !leftThirsty && rec.visits >= 1 && hunger < SETTLE_HUNGER;
  }

  /** Two grown hedgehogs that come close: one of them stops, sniffs and goes another way, or they quarrel. */
  private keepDistance(): void {
    const grown = this.actors.filter(isGrownOut);
    grown.forEach((a, i) => {
      for (const b of grown.slice(0, i)) {
        if (this.noticeEachOther(a, b)) this.meet(a, b);
      }
    });
  }

  /** Whether they have come close just now, and one of them can react to it. */
  private noticeEachOther(a: Actor, b: Actor): boolean {
    const pair = pairKey(a, b);
    const apart = distance(a, b);
    if (apart > NOTICE_AGAIN) this.noticed.delete(pair);
    if (apart > NOTICE || this.noticed.has(pair)) return false;
    if (a.courts === b || b.courts === a) return false;
    if (!canGiveWay(a) && !canGiveWay(b)) return false;
    this.noticed.add(pair);
    return true;
  }

  private meet(a: Actor, b: Actor): void {
    if (mayQuarrel(a) && mayQuarrel(b) && Math.random() < MEETING_QUARREL_CHANCE && this.isOpen(a, b)) {
      this.startQuarrel(a, b, null);
      return;
    }
    const giving = [a, b].filter(canGiveWay);
    const one = giving[Math.floor(Math.random() * giving.length)];
    this.turnAway(one, one === a ? b : a);
  }

  /** Whether nothing is in the way between two hedgehogs. */
  private isOpen(a: Actor, b: Actor): boolean {
    for (let i = 0; i <= SIGHT_STEPS; i++) {
      const share = i / SIGHT_STEPS;
      const x = a.x + (b.x - a.x) * share;
      const y = a.y + (b.y - a.y) * share;
      if (!walkable(this.g, Math.floor(x), Math.floor(y))) return false;
    }
    return true;
  }

  private startQuarrel(a: Actor, b: Actor, feeder: TileRef | null): void {
    for (const one of [a, b]) {
      this.release(one);
      one.mealLeft = one.state === 'feed' ? one.timer : 0;
    }
    this.noticed.add(pairKey(a, b)); // once it is over they don't start again at once
    this.fights.add(new Quarrel(a, b, feeder));
  }

  /** Go another way than towards `from`. The way is chosen now and walked after a moment of sniffing. */
  private turnAway(hedgehog: Actor, from: Actor): void {
    this.release(hedgehog);
    hedgehog.path = [];
    const away = Math.atan2(hedgehog.y - from.y, hedgehog.x - from.x);
    for (let i = 0; i < AVOID_TRIES; i++) {
      const angle = away + (Math.random() - 0.5) * AVOID_ANGLE;
      const far = between(AVOID_DISTANCE);
      const x = Math.floor(hedgehog.x + Math.cos(angle) * far);
      const y = Math.floor(hedgehog.y + Math.sin(angle) * far);
      if (walkable(this.g, x, y) && tileAt(this.g, x, y)!.type !== 'hole' && this.goTo(hedgehog, x, y)) break; // walkable: inside
    }
    hedgehog.state = 'avoid';
    hedgehog.timer = AVOID_SNIFF;
    hedgehog.facing = away + Math.PI;
  }

  private pause(hedgehog: Actor): void {
    hedgehog.state = 'sniff';
    hedgehog.timer = PAUSE_TIME;
  }

  /** Walk to a tile next to her, or to hers. False if there is no way: then it is on its own tonight. */
  private followMother(hedgehog: Actor, mother: Actor): boolean {
    const x = Math.floor(mother.x);
    const y = Math.floor(mother.y);
    const beside = (): number => Math.floor(Math.random() * 3) - 1;
    if (this.goTo(hedgehog, x + beside(), y + beside()) || this.goTo(hedgehog, x, y)) {
      hedgehog.state = 'follow';
      return true;
    }
    mother.young = mother.young.filter((hoglet) => hoglet !== hedgehog);
    hedgehog.mother = null;
    return false;
  }

  /** The hedgehogs a grown one keeps away from. Hoglets don't mind anyone. */
  private othersFor(hedgehog: Actor): Actor[] {
    return hedgehog.rec.hoglet ? [] : this.actors.filter((other) => other !== hedgehog && isGrownOut(other));
  }

  /** Claim the nearest insect that it smells, and walk there. */
  private huntInsect(hedgehog: Actor): boolean {
    const insect = this.smellInsect(hedgehog);
    if (!insect) return false;
    if (!this.goTo(hedgehog, Math.floor(insect.x), Math.floor(insect.y), [insect.x, insect.y])) return false;
    this.release(hedgehog);
    insect.claimed = hedgehog;
    hedgehog.insect = insect;
    hedgehog.state = 'toInsect';
    return true;
  }

  /** The nearest insect within its smell that is not somebody else's. */
  private smellInsect(hedgehog: Actor): Insect | null {
    const inReach = reach(hedgehog);
    const others = this.othersFor(hedgehog);
    const isFree = ({ x, y, dead, claimed }: Insect): boolean =>
      !dead && !claimed && inReach(x, y) && !others.some((other) => Math.hypot(other.x - x, other.y - y) < OWN_PREY);

    let nearest: Insect | null = null;
    let least = SNIFF ** 2;
    for (const insect of this.insects) {
      const squared = (insect.x - hedgehog.x) ** 2 + (insect.y - hedgehog.y) ** 2;
      if (squared >= least || !isFree(insect)) continue;
      least = squared;
      nearest = insect;
    }
    return nearest;
  }

  /** Pick a nearby spot, preferring insect-rich and sheltered tiles. Hoglets look around their mother. */
  private pickWander(hedgehog: Actor): TilePos | null {
    const mother = leaderOf(hedgehog);
    const middle = mother ?? hedgehog;
    const width = mother ? 2 * leash(hedgehog.rec.weight) : WANDER_WIDTH;
    const inReach = reach(hedgehog);
    const companions = companionsOf(hedgehog);
    const others = this.othersFor(hedgehog);
    let best: TilePos | null = null;
    let bestScore = -Infinity;
    for (let i = 0; i < WANDER_TRIES; i++) {
      const x = Math.floor(middle.x) + Math.round((Math.random() - 0.5) * width);
      const y = Math.floor(middle.y) + Math.round((Math.random() - 0.5) * width);
      const tile = tileAt(this.g, x, y);
      if (!tile || !walkable(this.g, x, y) || tile.type === 'hole' || !inReach(x + 0.5, y + 0.5)) continue;
      const score =
        appealOf(tile.type) -
        Math.hypot(x - Math.floor(hedgehog.x), y - Math.floor(hedgehog.y)) * DISTANCE_PENALTY -
        FAMILY_PULL * meanDistance(x + 0.5, y + 0.5, companions) -
        SHUN * crowding(x + 0.5, y + 0.5, others);
      if (score > bestScore) {
        bestScore = score;
        best = { x, y };
      }
    }
    return best;
  }

  /** To its nest, to a free one that it may take, or out through a hole. */
  private goHome(hedgehog: Actor): void {
    this.release(hedgehog);
    hedgehog.goingHome = true;
    hedgehog.path = [];
    hedgehog.timer = 0;
    const { nest } = hedgehog.rec;
    // Small hoglets trail behind their mother until she is in the house. Then they go in too.
    const mother = leaderOf(hedgehog);
    if (mother && sameNest(hedgehog, mother) && this.followMother(hedgehog, mother)) return;
    if (!hedgehog.leavesGarden) {
      if (nest) {
        this.goToBed(hedgehog, nest);
        return;
      }
      if (this.mayMoveIn(hedgehog) && this.claimNest(hedgehog)) return;
    }
    if (this.goToHole(hedgehog)) return;
    if (nest) {
      // no way out: to bed, thirsty
      hedgehog.leavesGarden = false;
      this.goHome(hedgehog);
      return;
    }
    hedgehog.state = 'gone';
  }

  /** If there is no way to its nest, it is in there all the same. */
  private goToBed(hedgehog: Actor, nest: string): void {
    const [x, y] = parseKey(nest);
    const middle: [number, number] = [x + 0.5, y + 0.5];
    if (this.goTo(hedgehog, x, y, middle)) {
      hedgehog.state = 'toNest';
      return;
    }
    [hedgehog.x, hedgehog.y] = middle;
    hedgehog.state = 'sleeping';
  }

  /** Set off for the best free nest that it can reach, among equal ones the nearest. */
  private claimNest(hedgehog: Actor): boolean {
    const wayTo = ({ x, y }: TilePos): number => Math.hypot(x - hedgehog.x, y - hedgehog.y);
    const nests = this.freeNests().sort((p, q) => q.quality - p.quality || wayTo(p) - wayTo(q));
    for (const { x, y } of nests) {
      if (!this.goTo(hedgehog, x, y)) continue;
      hedgehog.claimNest = key(x, y);
      this.claimedNests.add(hedgehog.claimNest);
      hedgehog.state = 'toNest';
      return true;
    }
    return false;
  }

  private goToHole(hedgehog: Actor): boolean {
    const hole = nearestOf(hedgehog, this.holes);
    if (!hole || !this.goTo(hedgehog, hole.x, hole.y)) return false;
    hedgehog.state = 'toHole';
    return true;
  }

  /** Those in which no grown hedgehog lives, and to which none is on its way. */
  private freeNests(): ReturnType<typeof nestSites> {
    const residents = this.game.hedgehogs.filter(({ hoglet }) => !hoglet);
    const taken = new Set(residents.map(({ nest }) => nest));
    return nestSites(this.g).filter(({ x, y }) => {
      const nest = key(x, y);
      return !taken.has(nest) && !this.claimedNests.has(nest);
    });
  }

  /** At the end of its path. */
  private arrive(hedgehog: Actor): void {
    switch (hedgehog.state) {
      case 'toInsect':
        this.catchInsect(hedgehog);
        break;
      case 'toFood':
        this.reachFeeder(hedgehog, hedgehog.feeder!); // set together with the state
        break;
      case 'toWater':
        this.reachWater(hedgehog);
        break;
      case 'wander':
        hedgehog.state = 'sniff';
        hedgehog.timer = between(WANDER_REST);
        break;
      case 'toNest':
        hedgehog.state = 'sleeping';
        this.moveIn(hedgehog);
        break;
      case 'toHole':
        hedgehog.state = 'gone';
        hedgehog.leftAt = this.t;
        break;
      case 'follow':
        hedgehog.state = 'idle';
        if (hedgehog.goingHome) this.goHome(hedgehog); // she has walked on
        break;
      case 'atBait':
        this.eatBait(hedgehog);
        break;
      default:
        hedgehog.state = 'idle';
    }
  }

  private catchInsect(hedgehog: Actor): void {
    const { insect } = hedgehog;
    hedgehog.insect = null;
    if (!insect || insect.dead) {
      hedgehog.state = 'idle';
      return;
    }
    this.prey.eat(insect);
    hedgehog.ate++;
    if (WORMY_PREY.includes(insect.kind)) hedgehog.wormy++;
    hedgehog.hunger = Math.max(0, hedgehog.hunger - INSECT_FILLS / hedgehog.rec.frame);
    hedgehog.state = 'eat';
    hedgehog.timer = EAT_TIME;
  }

  /** It eats, or quarrels with one that eats there already. Also over an empty bowl. */
  private reachFeeder(hedgehog: Actor, feeder: TileRef): void {
    const eating = this.actors.find((other) => other !== hedgehog && other.state === 'feed' && other.feeder === feeder);
    const areRivals = eating && !isFamily(hedgehog, eating) && !isSpared(hedgehog) && !isSpared(eating);
    if (areRivals && Math.random() < QUARREL_CHANCE) this.startQuarrel(hedgehog, eating, feeder);
    else this.eatAt(hedgehog, feeder);
  }

  /** It drinks, or falls into the pond. */
  private reachWater(hedgehog: Actor): void {
    const pond = hedgehog.drinkAt?.pond;
    hedgehog.drinkAt = null;
    if (pond && Math.random() < FALL_CHANCE) {
      this.fallIn(hedgehog, pond);
      return;
    }
    hedgehog.thirst = 0;
    hedgehog.drank = true;
    hedgehog.state = 'drink';
    hedgehog.timer = DRINK_TIME;
  }

  /** The nest that a visitor has claimed is its own now. Nothing changes for all others. */
  private moveIn(hedgehog: Actor): void {
    if (!hedgehog.claimNest) return;
    hedgehog.rec.nest = hedgehog.claimNest;
    hedgehog.newResident = true;
  }

  /** Close to the bowl: pick the side to eat from, away from the others there, else the nearest one. */
  private chooseSeat(hedgehog: Actor, feeder: TileRef): void {
    const middleX = feeder.x + 0.5;
    const middleY = feeder.y + 0.5;
    if (Math.hypot(hedgehog.x - middleX, hedgehog.y - middleY) > CHOOSE_SEAT) return;
    const taken = this.takenSeats(hedgehog, feeder);
    let bestScore = -Infinity;
    for (let i = 0; i < SEAT_CHOICES; i++) {
      const angle = (i / SEAT_CHOICES) * Math.PI * 2;
      const x = middleX + Math.cos(angle) * SEAT;
      const y = middleY + Math.sin(angle) * SEAT;
      if (!walkable(this.g, Math.floor(x), Math.floor(y))) continue;
      const room = Math.min(SEAT_GAP, ...taken.map((seat) => angleBetween(seat, angle)));
      const score = room * SEAT_ROOM - Math.hypot(x - hedgehog.x, y - hedgehog.y);
      if (score > bestScore) {
        bestScore = score;
        hedgehog.seat = angle;
        hedgehog.path = [[x, y]];
      }
    }
  }

  /** Where the others eat at this feeder, or are about to, as angles. */
  private takenSeats(hedgehog: Actor, feeder: TileRef): number[] {
    return this.actors
      .filter(
        (other) =>
          other !== hedgehog && other.feeder === feeder && (other.state === 'feed' || other.state === 'toFood'),
      )
      .map(({ seat }) => seat)
      .filter((seat) => seat !== null);
  }

  private eatAt(hedgehog: Actor, feeder: TileRef): void {
    if (hedgehog.mealLeft > 0) {
      // it defended its meal, and finishes it
      hedgehog.state = 'feed';
      hedgehog.timer = hedgehog.mealLeft;
      hedgehog.mealLeft = 0;
      return;
    }
    if (!feeder.tile.portions) {
      hedgehog.state = 'idle';
      return;
    }
    feeder.tile.portions--;
    hedgehog.bowls++;
    this.meals.push({ rec: hedgehog.rec, feeder: key(feeder.x, feeder.y) });
    hedgehog.hunger = Math.max(0, hedgehog.hunger - MEAL_FILLS / hedgehog.rec.frame);
    hedgehog.state = 'feed';
    hedgehog.timer = MEAL_TIME;
  }

  private updateQuarrel(quarrel: Quarrel, dt: number): void {
    const wasDecided = quarrel.winner !== null;
    if (quarrel.alive) quarrel.update(dt, (x, y) => walkable(this.g, Math.floor(x), Math.floor(y)));
    const { winner, loser, feeder } = quarrel;
    if (!wasDecided && winner && loser) this.reportWinner(winner, loser, feeder);
    if (quarrel.alive && !quarrel.done) return;
    this.fights.delete(quarrel);
    if (winner && loser) this.partAfterQuarrel(winner, loser, feeder);
    else this.breakOff(quarrel);
  }

  private reportWinner(winner: Actor, loser: Actor, feeder: TileRef | null): void {
    if (feeder) {
      this.quarrels++;
      loser.shunned = { feeder, until: this.t + SHUN_FEEDER };
    }
    loser.mealLeft = 0;
    this.onEvent(msg(feeder ? 'quarrel' : 'quarrelMet', { winner: winner.rec.name, loser: loser.rec.name }));
  }

  /** Nobody is hurt. The winner goes back to the food, if it was about that, and the loser, once it has uncurled, away from it. */
  private partAfterQuarrel(winner: Actor, loser: Actor, feeder: TileRef | null): void {
    // If it is in another state, a mower or the dawn has interrupted it.
    if (winner.state === 'quarrel') {
      winner.timer = 0;
      winner.seat = null;
      winner.state = feeder && this.goTo(winner, feeder.x, feeder.y) ? 'toFood' : 'idle';
    }
    if (loser.state === 'quarrel') this.turnAway(loser, winner);
    else if (loser.state === 'rolledUp') loser.timer = UNCURL_TIME;
  }

  /** One of the two was interrupted before it was decided. The other one is free again. */
  private breakOff({ one, other }: Quarrel): void {
    for (const hedgehog of [one, other]) {
      if (hedgehog.state !== 'quarrel') continue;
      hedgehog.state = 'idle';
      hedgehog.timer = 0;
      hedgehog.mealLeft = 0;
    }
  }

  /** Walk on along the path, and see what happens on the way. */
  private followPath(hedgehog: Actor, dt: number): void {
    const before = tileUnder(hedgehog);
    this.walk(hedgehog, dt);
    if (hedgehog.rescued) return; // sliding into the pond or pit
    const tile = tileUnder(hedgehog);
    if (tile !== before && (this.passPit(hedgehog, tile) || this.passBait(hedgehog, tile))) return;
    this.leaveDroppings(hedgehog, dt);

    hedgehog.untilRethink -= dt;
    if (hedgehog.untilRethink > 0) return;
    hedgehog.untilRethink = RETHINK_EVERY;
    this.rethink(hedgehog);
  }

  /** One step towards the next point of the path. */
  private walk(hedgehog: Actor, dt: number): void {
    const [x, y] = hedgehog.path[0];
    const dx = x - hedgehog.x;
    const dy = y - hedgehog.y;
    const left = Math.hypot(dx, dy);
    const step = this.speedOf(hedgehog) * dt;
    if (left <= step) {
      hedgehog.x = x;
      hedgehog.y = y;
      hedgehog.path.shift();
    } else {
      hedgehog.x += (dx / left) * step;
      hedgehog.y += (dy / left) * step;
    }
    if (left > 0.001) turnTo(hedgehog, Math.atan2(dy, dx), dt);
    hedgehog.moving = true;
  }

  /** Tiles per second, on the tile where it is now. */
  private speedOf(hedgehog: Actor): number {
    const isSlow = hedgehog.rec.hoglet || hedgehog.young.some(isOut); // a mother walks at her hoglets' pace
    const onThisTile =
      (isSlow ? HOGLET_SPEED : ADULT_SPEED) / walkCost(this.g, Math.floor(hedgehog.x), Math.floor(hedgehog.y));
    // Both on the way home behind the mother: she hurries too, so they must be faster to catch up.
    const hurry = (hedgehog.goingHome ? HURRY : 1) * (hedgehog.state === 'follow' ? HURRY : 1);
    return onThisTile * hurry * (health(hedgehog.rec) === 'fit' ? 1 : UNWELL_SPEED);
  }

  /** It has stepped onto a tile that may be beside a light well or stairs. True if it falls in. */
  private passPit(hedgehog: Actor, tile: string): boolean {
    if (isSpared(hedgehog)) return false;
    const pit = this.pits.get(tile);
    if (pit && Math.random() < PIT_CHANCE) {
      this.fallIn(hedgehog, pit);
      return true;
    }
    const safePit = this.safePits.get(tile);
    if (safePit) {
      this.safePits.clear();
      const danger = tileAt(this.g, safePit.x, safePit.y)!.type as 'lightwell' | 'stairs'; // the only pits
      this.onEvent(msg('passedSafely', { name: hedgehog.rec.name, danger }));
    }
    return false;
  }

  /** It has stepped onto a tile that may be beside bait for rats. True if that stops it. */
  private passBait(hedgehog: Actor, tile: string): boolean {
    if (isSpared(hedgehog)) return false;
    const trap = this.traps.get(tile);
    if (trap && Math.random() < TRAP_CHANCE) {
      this.snap(hedgehog, trap);
      return true;
    }
    const box = this.baitBoxes.get(tile);
    const mayEat = box && !hedgehog.ateBait && !hedgehog.goingHome && hedgehog.rec.weight < FITS_IN_BOX;
    if (!mayEat || Math.random() >= BAIT_CHANCE) return false;
    this.goToBait(hedgehog, box);
    return true;
  }

  /** The trap snaps shut on it. It stays so for the rest of the night. */
  private snap(hedgehog: Actor, trap: TilePos): void {
    for (const [tile, { x, y }] of this.traps) {
      if (x === trap.x && y === trap.y) this.traps.delete(tile);
    }
    this.callDrone(hedgehog, 'snaptrap', trap.y);
    hedgehog.path = [[trap.x + 0.5, trap.y + 0.5]];
    this.onEvent(msg('trapHurt', { name: hedgehog.rec.name }));
  }

  private goToBait(hedgehog: Actor, box: TilePos): void {
    this.interrupt(hedgehog);
    hedgehog.state = 'atBait';
    const x = Math.floor(hedgehog.x);
    const y = Math.floor(hedgehog.y);
    hedgehog.path = [[x + 0.5 + (box.x - x) * TO_THE_BOX, y + 0.5 + (box.y - y) * TO_THE_BOX]];
  }

  /** Nothing happens to it tonight: see spreadIllness(). */
  private eatBait(hedgehog: Actor): void {
    hedgehog.ateBait = true;
    hedgehog.timer = BAIT_TIME;
    this.onEvent(msg('ateBait', { name: hedgehog.rec.name }));
  }

  /** Those of one with an upset stomach. */
  private leaveDroppings(hedgehog: Actor, dt: number): void {
    if (health(hedgehog.rec) === 'fit' || illnessOf(hedgehog.rec) !== 'germs') return;
    hedgehog.gut -= dt;
    if (hedgehog.gut > 0) return;
    hedgehog.gut = DROPPINGS_EVERY;
    this.droppings.push({ x: hedgehog.x, y: hedgehog.y });
  }

  /** On the way: keep up with the mother, drop a target that has vanished, smell insects. */
  private rethink(hedgehog: Actor): void {
    if (this.keepUp(hedgehog)) return;
    const insectIsGone = hedgehog.state === 'toInsect' && (!hedgehog.insect || hedgehog.insect.dead);
    if (insectIsGone || hedgehog.state === 'toMate') this.stop(hedgehog); // he looks where she is now
    else if (hedgehog.state === 'wander' && hedgehog.hunger > HUNGRY) this.huntInsect(hedgehog);
  }

  private stop(hedgehog: Actor): void {
    hedgehog.path = [];
    hedgehog.state = 'idle';
  }

  /** A hoglet on its way somewhere: has its mother moved on, or has it caught up? True if that changed its plan. */
  private keepUp(hedgehog: Actor): boolean {
    if (hedgehog.mother && hedgehog.state === 'follow') {
      this.followOn(hedgehog);
      return true;
    }
    const mother = leaderOf(hedgehog);
    if (!mother || hedgehog.goingHome) return false;
    const limit =
      (hedgehog.state === 'wander' ? followFrom(hedgehog, mother) : leash(hedgehog.rec.weight)) + LEASH_SLACK;
    if (distance(hedgehog, mother) <= limit) return false;
    // It may have smelled an insect on its way to her: then it is far behind, but the insect is near her.
    if (hedgehog.insect && Math.hypot(hedgehog.insect.x - mother.x, hedgehog.insect.y - mother.y) <= limit)
      return false;
    this.release(hedgehog);
    return this.followMother(hedgehog, mother);
  }

  /** It is following its mother: on to where she is now, until it is close to her. */
  private followOn(hedgehog: Actor): void {
    if (hedgehog.goingHome) {
      this.goHome(hedgehog); // also into the house if she is in
      return;
    }
    const mother = leaderOf(hedgehog);
    if (mother && hedgehog.hunger > HUNGRY && this.huntInsect(hedgehog)) return; // it eats what it finds on the way
    const isClose = !mother || distance(hedgehog, mother) < leash(hedgehog.rec.weight) / 2;
    if (isClose || !this.followMother(hedgehog, mother)) this.stop(hedgehog);
  }

  /** Find a way to a tile and set off, to `lastPoint` at its end if given. False if there is none. The caller sets the state. */
  private goTo(hedgehog: Actor, x: number, y: number, lastPoint?: [number, number]): boolean {
    const tiles = findPath(this.g, Math.floor(hedgehog.x), Math.floor(hedgehog.y), x, y);
    if (!tiles) return false;
    if (!tiles.length) tiles.push([x, y]); // it is there already
    const [offsetX, offsetY] = placeInTile(hedgehog);
    hedgehog.path = tiles.map(([tileX, tileY]) => [tileX + 0.5 + offsetX, tileY + 0.5 + offsetY]);
    if (lastPoint) hedgehog.path[hedgehog.path.length - 1] = lastPoint;
    return true;
  }

  /** Leave the insect or the female it was after to others. */
  private release(hedgehog: Actor): void {
    if (hedgehog.insect?.claimed === hedgehog) hedgehog.insect.claimed = null;
    hedgehog.insect = null;
    hedgehog.courts = null;
  }

  /** Before a visitor came and after anyone left for elsewhere. Those that left thirsty found little, and hoglets need their mother. */
  private shareElsewhere(hedgehog: Actor): number {
    if (hedgehog.rec.hoglet || hedgehog.leftThirsty || hedgehog.rescued) return 0;
    const night = DAWN * this.duration; // after that they go to bed
    const before = hedgehog.kind === 'resident' ? 0 : hedgehog.spawnAt;
    return Math.min(1, (before + Math.max(0, night - hedgehog.leftAt)) / night);
  }

  /** The night is over. Everyone is where it belongs, also those that were still on their way. */
  private finish(): void {
    this.done = true;
    for (const hedgehog of this.actors) hedgehog.elsewhere = this.shareElsewhere(hedgehog);
    // A search that the morning interrupts still finds the young.
    for (const mother of this.actors.filter(hadAccident)) {
      for (const hoglet of this.youngOf(mother)) hoglet.rescued = 'nest';
    }
    for (const hedgehog of this.actors) {
      if (hedgehog.rescued) hedgehog.state = 'gone';
      else if (isOut(hedgehog) || hedgehog.state === 'curledUp') {
        this.moveIn(hedgehog);
        hedgehog.state = hedgehog.rec.nest ? 'sleeping' : 'gone';
      }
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
function tileUnder(hedgehog: Actor): string {
  return key(Math.floor(hedgehog.x), Math.floor(hedgehog.y));
}

function turnTo(hedgehog: Actor, angle: number, dt: number): void {
  hedgehog.facing = turnToward(hedgehog.facing, angle, Math.min(1, dt * TURN_SPEED));
}

/** The angle between two directions, from 0 to half a turn. */
function angleBetween(one: number, other: number): number {
  return Math.acos(Math.cos(one - other));
}
