// How two hedgehogs shove each other around, at a feeder or elsewhere. They go for each other and push back and forth, head to head. Then
// the loser gives way or rolls up into a ball, which the winner pushes a bit further. Night decides what follows.
import { between, clamp } from '../model/numbers';
import { turnToward } from '../model/pathfinding';
import type { TileRef } from '../model/types';
import type { Actor } from './actor';

/** Distance between the two, in tiles: nose to nose, and nose to ball. */
const GAP = 0.8;
const GAP_SLACK = 0.1; // tiles more at which the shoving already begins
const APPROACH_SPEED = 1; // tiles per second at which they close the gap
const WRESTLE_TIME = [2.5, 4.5]; // seconds, at least and at most
const BOUT_TIME = [0.4, 0.9]; // seconds in which the same one pushes forward
const WRESTLE_SPEED = 0.9; // tiles per second, at most, if both weigh the same
const TURN_SPEED = 1.3; // how fast they circle each other at most, radians per second
/** Chance that the loser rolls up. */
const ROLL_UP_CHANCE = 0.65;
const PUSH_TIME = 2.8; // seconds
const PUSH_SPEED = 1.1; // tiles per second, at most
const PUSHES = 1.4; // per second
const STEP_BACK = 0.12; // tiles the winner steps back between two shoves
const BALL_SPIN = 2; // radians the ball turns per tile

/** How fast they turn to each other, as the share of the way per second. */
const FACE_SPEED = 10;

/** Tells whether a hedgehog can be at a point. */
type IsFree = (x: number, y: number) => boolean;

export class Quarrel {
  winner: Actor | null = null;
  loser: Actor | null = null;
  /** Everything is over; Night sends the two on their way. */
  done = false;

  /** Seconds since the shoving began, or since the loser rolled up. */
  private time = 0;
  private wrestling = between(WRESTLE_TIME);
  /** Seconds until the other one pushes forward. */
  private bout = 0;
  /** Who pushes forward: 1 is `one`, -1 is `other`. */
  private side = Math.random() < 0.5 ? 1 : -1;
  private speed = 0;
  private spin = 0;
  /** From `one` to `other`. */
  private angle: number;
  private gap: number;

  /** `feeder` is the one they quarrel over, or null if they just met. */
  constructor(
    readonly one: Actor,
    readonly other: Actor,
    readonly feeder: TileRef | null,
  ) {
    this.angle = Math.atan2(other.y - one.y, other.x - one.x);
    this.gap = Math.hypot(other.x - one.x, other.y - one.y);
    for (const hedgehog of [one, other]) {
      hedgehog.state = 'quarrel';
      hedgehog.path = [];
      hedgehog.timer = Infinity; // until this quarrel ends, or something else happens to it
    }
  }

  /** Whether both are still at it: dawn or a mower may have interrupted one of them. */
  get alive(): boolean {
    return [this.one, this.other].every(
      (hedgehog) => hedgehog.state === (hedgehog === this.loser ? 'rolledUp' : 'quarrel'),
    );
  }

  update(dt: number, isFree: IsFree): void {
    // At first they may still be some way apart: only then does the shoving begin.
    if (this.gap < GAP + GAP_SLACK) this.time += dt;
    this.gap += clamp(GAP - this.gap, -APPROACH_SPEED * dt, APPROACH_SPEED * dt);
    if (this.winner && this.loser) this.push(this.winner, this.loser, dt, isFree);
    else this.wrestle(dt, isFree);
  }

  private wrestle(dt: number, isFree: IsFree): void {
    if (this.time >= this.wrestling) {
      this.decide();
      return;
    }
    if (this.time) {
      this.bout -= dt;
      if (this.bout <= 0) this.changeSides();
    }
    this.shove(dt, isFree);
  }

  /** Now the other one pushes forward. The heavier one gains more ground. */
  private changeSides(): void {
    const mine = this.one.rec.weight;
    const theirs = this.other.rec.weight;
    const heavier = (mine - theirs) / (mine + theirs);
    this.bout = between(BOUT_TIME);
    this.side = -this.side;
    this.speed = WRESTLE_SPEED * (0.5 + Math.random() * 0.5 + this.side * heavier);
    this.spin = TURN_SPEED * (Math.random() * 2 - 1);
  }

  /** Both move, head to head. If one is against something, the other one pushes back. */
  private shove(dt: number, isFree: IsFree): void {
    const { one, other } = this;
    const step = this.side * this.speed * dt;
    const angle = this.angle + this.spin * dt;
    const middleX = (one.x + other.x) / 2 + Math.cos(angle) * step;
    const middleY = (one.y + other.y) / 2 + Math.sin(angle) * step;
    const dx = (Math.cos(angle) * this.gap) / 2;
    const dy = (Math.sin(angle) * this.gap) / 2;
    if (!isFree(middleX - dx, middleY - dy) || !isFree(middleX + dx, middleY + dy)) {
      this.bout = 0;
      return;
    }
    this.angle = angle;
    Object.assign(one, { x: middleX - dx, y: middleY - dy, moving: true });
    Object.assign(other, { x: middleX + dx, y: middleY + dy, moving: true });
    this.face(dt);
  }

  /** The heavier one wins more often, but not always. */
  private decide(): void {
    const { one, other } = this;
    const share = one.rec.weight ** 2 / (one.rec.weight ** 2 + other.rec.weight ** 2);
    const [winner, loser] = Math.random() < share ? [one, other] : [other, one];
    this.winner = winner;
    this.loser = loser;
    this.time = 0;
    if (Math.random() < ROLL_UP_CHANCE) loser.state = 'rolledUp';
    else this.done = true;
  }

  /** Shove by shove, the ball rolls away from the winner. */
  private push(winner: Actor, ball: Actor, dt: number, isFree: IsFree): void {
    if (this.time >= PUSH_TIME) {
      this.done = true;
      return;
    }
    const angle = Math.atan2(ball.y - winner.y, ball.x - winner.x);
    const strength = Math.max(0, Math.sin(this.time * PUSHES * Math.PI * 2));
    const step = PUSH_SPEED * strength * dt;
    const ballX = ball.x + Math.cos(angle) * step;
    const ballY = ball.y + Math.sin(angle) * step;
    if (!isFree(ballX, ballY)) return; // it lies against something, and the winner keeps trying
    ball.facing += step * BALL_SPIN;
    Object.assign(ball, { x: ballX, y: ballY });
    const gap = this.gap + STEP_BACK * (1 - strength);
    const x = ballX - Math.cos(angle) * gap;
    const y = ballY - Math.sin(angle) * gap;
    if (isFree(x, y)) Object.assign(winner, { x, y });
    winner.facing = angle;
    winner.moving = strength > 0;
  }

  private face(dt: number): void {
    const turn = Math.min(1, dt * FACE_SPEED);
    this.one.facing = turnToward(this.one.facing, this.angle, turn);
    this.other.facing = turnToward(this.other.facing, this.angle + Math.PI, turn);
  }
}
