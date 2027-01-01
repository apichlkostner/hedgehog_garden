// How a male courts a female: the hedgehog carousel. He circles her and keeps changing direction, while she turns her nose to him and
// huffs. In the end she lets him, or she walks away. Here is also who courts whom. Night leads him to her and decides what follows.
import { health } from '../model/health';
import { VERY_HUNGRY, isYoung } from '../model/hedgehog';
import { areRelated } from '../model/kinship';
import { between, clamp } from '../model/numbers';
import { turnToward } from '../model/pathfinding';
import type { GameState, HedgehogRecord } from '../model/types';
import { type Actor, distance, isGrownOut, mayQuarrel } from './actor';
import { monthIndex } from './calendar';

/** May to August, as in nature. */
const COURTING_MONTHS = [1, 2, 3, 4];
/** Tiles at which a male smells a female. Tuned, so that most find each other: nobody has measured it. */
const SCENT = 24;
/** Tiles between them at which he begins to circle. */
const CLOSE = 1.6;
/** Chance that she lets him in the end. In nature it is only about 7 %, but here there are few nights, and every litter needs a father. */
const SUCCESS = 0.75;

const RADIUS = 1.05; // tiles from her to him while he circles
const CLOSE_TOGETHER = 0.75; // the same while they mate
const APPROACH_SPEED = 0.8; // tiles per second at which that distance changes
const CIRCLE_TIME = [12, 18]; // seconds, at least and at most: about an hour and a half of the night
const CIRCLE_SPEED = 1.3; // tiles per second
const TURN_AFTER = [2.5, 6]; // seconds until he goes round the other way
const MATING_TIME = 4; // seconds
const FACE_SPEED = 10; // how fast he looks where he goes, as the share of the way per second
const PIVOT_SPEED = 3; // the same for her, who turns after him a little too late
/** How far he turns his head to her while he circles, in radians. */
const GLANCE = 0.5;

/** Tells whether a hedgehog can be at a point. */
type IsFree = (x: number, y: number) => boolean;

export const isCourtingSeason = (game: GameState): boolean => COURTING_MONTHS.includes(monthIndex(game));

const isReadyToMate = (rec: HedgehogRecord): boolean => !rec.hoglet && !isYoung(rec) && health(rec) === 'fit';

/** Whether she can have a litter that this male is the father of. */
export const isPossiblePair = (male: HedgehogRecord, female: HedgehogRecord): boolean =>
  male.sex === 'm' &&
  female.sex === 'f' &&
  isReadyToMate(male) &&
  isReadyToMate(female) &&
  !female.mate &&
  !female.hadLitter &&
  !areRelated(male, female);

/** Whether he looks for females now. Only a great hunger is more important to him. */
export const isSuitor = ({ rec, hunger }: Actor): boolean =>
  rec.sex === 'm' && isReadyToMate(rec) && hunger < (1 + VERY_HUNGRY) / 2;

/** The female he follows: one that lives here rather than a visitor, because only she can have her litter here. Else the nearest. */
export function chooseFemale(male: Actor, actors: readonly Actor[], isTaken: (female: Actor) => boolean): Actor | null {
  const females = actors.filter(
    (other) =>
      isGrownOut(other) &&
      !other.goingHome &&
      distance(male, other) <= SCENT &&
      isPossiblePair(male.rec, other.rec) &&
      !isTaken(other),
  );
  const livesHere = ({ rec }: Actor): number => Number(rec.nest !== null);
  females.sort((one, other) => livesHere(other) - livesHere(one) || distance(male, one) - distance(male, other));
  return females[0] ?? null;
}

/** Whether he is close enough to begin, and she isn't busy with anything. */
export const canBegin = (male: Actor, female: Actor): boolean => distance(male, female) <= CLOSE && mayQuarrel(female);

export class Courtship {
  /** How it ended; null while he is still circling. */
  success: boolean | null = null;
  /** Everything is over; Night sends the two on their way. */
  done = false;

  /** Seconds left of the circling, then of the mating. */
  private left = between(CIRCLE_TIME);
  private untilTurn = between(TURN_AFTER);
  /** 1 or -1: which way round he goes. */
  private direction = Math.random() < 0.5 ? 1 : -1;
  /** From her to him. */
  private angle: number;
  private radius: number;

  constructor(
    readonly male: Actor,
    readonly female: Actor,
  ) {
    this.angle = Math.atan2(male.y - female.y, male.x - female.x);
    this.radius = distance(male, female);
    male.state = 'courting';
    female.state = 'courted';
    for (const hedgehog of [male, female]) {
      hedgehog.path = [];
      hedgehog.timer = Infinity; // until this is over, or something else happens to it
    }
  }

  /** Whether both are still at it: dawn or a mower may have interrupted one of them. */
  get alive(): boolean {
    if (this.success) return this.male.state === 'paired' && this.female.state === 'paired';
    return this.male.state === 'courting' && this.female.state === 'courted';
  }

  update(dt: number, isFree: IsFree): void {
    this.left -= dt;
    if (this.success) {
      this.stepTo(this.angle, CLOSE_TOGETHER, dt, isFree);
      this.face(this.angle + Math.PI, dt);
      this.done = this.left <= 0;
      return;
    }
    this.circle(dt, isFree);
    if (this.left <= 0) this.decide();
  }

  private circle(dt: number, isFree: IsFree): void {
    this.untilTurn -= dt;
    if (this.untilTurn <= 0) this.turnRound();
    const ahead = this.angle + ((this.direction * CIRCLE_SPEED) / RADIUS) * dt;
    // A wall or the like is in his way: then he goes round the other way at once.
    if (!this.stepTo(ahead, RADIUS, dt, isFree)) this.turnRound();
    this.face(this.angle + this.direction * (Math.PI / 2 + GLANCE), dt);
  }

  private turnRound(): void {
    this.direction = -this.direction;
    this.untilTurn = between(TURN_AFTER);
  }

  /** Moves him around her. False if he can't be there. */
  private stepTo(angle: number, radius: number, dt: number, isFree: IsFree): boolean {
    const { male, female } = this;
    const next = this.radius + clamp(radius - this.radius, -APPROACH_SPEED * dt, APPROACH_SPEED * dt);
    const x = female.x + Math.cos(angle) * next;
    const y = female.y + Math.sin(angle) * next;
    if (!isFree(x, y)) return false;
    this.angle = angle;
    this.radius = next;
    Object.assign(male, { x, y, moving: true });
    return true;
  }

  /** He looks in the given direction, and she at him. */
  private face(hisDirection: number, dt: number): void {
    this.male.facing = turnToward(this.male.facing, hisDirection, Math.min(1, dt * FACE_SPEED));
    this.female.facing = turnToward(this.female.facing, this.angle, Math.min(1, dt * PIVOT_SPEED));
  }

  private decide(): void {
    this.success = Math.random() < SUCCESS;
    if (!this.success) {
      this.done = true;
      return;
    }
    this.left = MATING_TIME;
    this.male.state = this.female.state = 'paired';
  }
}
