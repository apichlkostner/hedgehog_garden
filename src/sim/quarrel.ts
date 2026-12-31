// How two hedgehogs shove each other around, at a feeder or elsewhere. They go for each other and push back and forth, head to head. Then
// the loser gives way or rolls up into a ball, which the winner pushes a bit further. Night decides what follows.
import type { TileRef } from '../model/types';
import type { Actor } from './night';
import { turnToward } from '../model/pathfinding';

/** Distance between the two, in tiles: nose to nose, and nose to ball. */
const GAP = 0.8;
const WRESTLE_TIME = [2.5, 4.5]; // seconds, at least and at most
const BOUT_TIME = [0.4, 0.9]; // seconds in which the same one pushes forward
const WRESTLE_SPEED = 0.9; // tiles per second
const TURN_SPEED = 1.3; // how fast they circle each other at most, radians per second
/** Chance that the loser rolls up. */
const ROLL_UP_CHANCE = 0.65;
const PUSH_TIME = 2.8;
const PUSH_SPEED = 1.1;
const PUSHES = 1.4; // per second

/** How fast they turn to each other, as the share of the way per second. */
const FACE_SPEED = 10;

const between = ([least, most]: number[]): number => least + Math.random() * (most - least);

export class Quarrel {
  winner: Actor | null = null;
  loser: Actor | null = null;
  /** Everything is over; Night sends the two on their way. */
  done = false;

  private time = 0;
  private wrestling = between(WRESTLE_TIME);
  private bout = 0;
  /** Who pushes forward: 1 is `a`, -1 is `b`. */
  private side = Math.random() < 0.5 ? 1 : -1;
  private speed = 0;
  private spin = 0;
  /** From `a` to `b`. */
  private angle: number;
  private gap: number;

  /** `feeder` is the one they quarrel over, or null if they just met. */
  constructor(
    readonly a: Actor,
    readonly b: Actor,
    readonly feeder: TileRef | null,
  ) {
    this.angle = Math.atan2(b.y - a.y, b.x - a.x);
    this.gap = Math.hypot(b.x - a.x, b.y - a.y);
    for (const one of [a, b]) {
      one.state = 'quarrel';
      one.path = [];
      one.timer = Infinity; // until this quarrel ends, or something else happens to it
    }
  }

  /** Whether both are still at it: dawn or a mower may have interrupted one of them. */
  get alive(): boolean {
    return (
      this.a.state === (this.loser === this.a ? 'rolledUp' : 'quarrel') &&
      this.b.state === (this.loser === this.b ? 'rolledUp' : 'quarrel')
    );
  }

  /** `free` tells whether a hedgehog can be at a point. */
  update(dt: number, free: (x: number, y: number) => boolean): void {
    // At first they may still be some way apart: only then does the shoving begin.
    if (this.gap < GAP + 0.1) this.time += dt;
    this.gap += Math.max(-dt, Math.min(dt, GAP - this.gap));
    if (this.loser) this.push(dt, free);
    else this.wrestle(dt, free);
  }

  private wrestle(dt: number, free: (x: number, y: number) => boolean): void {
    if (this.time >= this.wrestling) {
      this.decide();
      return;
    }
    if (!this.time) this.speed = this.spin = 0;
    else if ((this.bout -= dt) <= 0) {
      this.bout = between(BOUT_TIME);
      this.side = -this.side;
      // The heavier one gains more ground.
      const { a, b } = this;
      const heavier = (a.rec.weight - b.rec.weight) / (a.rec.weight + b.rec.weight);
      this.speed = WRESTLE_SPEED * (0.5 + Math.random() * 0.5 + this.side * heavier);
      this.spin = TURN_SPEED * (Math.random() * 2 - 1);
    }
    const step = this.side * this.speed * dt;
    const angle = this.angle + this.spin * dt;
    const x = (this.a.x + this.b.x) / 2 + Math.cos(angle) * step;
    const y = (this.a.y + this.b.y) / 2 + Math.sin(angle) * step;
    const dx = (Math.cos(angle) * this.gap) / 2;
    const dy = (Math.sin(angle) * this.gap) / 2;
    if (!free(x - dx, y - dy) || !free(x + dx, y + dy)) {
      this.bout = 0;
      return;
    } // against something: the other one pushes back
    this.angle = angle;
    Object.assign(this.a, { x: x - dx, y: y - dy, moving: true });
    Object.assign(this.b, { x: x + dx, y: y + dy, moving: true });
    this.face(dt);
  }

  /** The heavier one wins more often, but not always. */
  private decide(): void {
    const { a, b } = this;
    const share = a.rec.weight ** 2 / (a.rec.weight ** 2 + b.rec.weight ** 2);
    const [winner, loser] = Math.random() < share ? [a, b] : [b, a];
    this.winner = winner;
    this.loser = loser;
    this.time = 0;
    if (Math.random() < ROLL_UP_CHANCE) loser.state = 'rolledUp';
    else this.done = true;
  }

  /** Shove by shove, the ball rolls away from the winner. */
  private push(dt: number, free: (x: number, y: number) => boolean): void {
    const winner = this.winner!;
    const ball = this.loser!;
    if (this.time >= PUSH_TIME) {
      this.done = true;
      return;
    }
    const angle = Math.atan2(ball.y - winner.y, ball.x - winner.x);
    const shove = Math.max(0, Math.sin(this.time * PUSHES * Math.PI * 2));
    const step = PUSH_SPEED * shove * dt;
    const x = ball.x + Math.cos(angle) * step;
    const y = ball.y + Math.sin(angle) * step;
    if (!free(x, y)) return; // it lies against something, and the winner keeps trying
    ball.facing += step * 2;
    Object.assign(ball, { x, y });
    // Between two shoves the winner steps back a little.
    const gap = this.gap + 0.12 * (1 - shove);
    const wx = x - Math.cos(angle) * gap;
    const wy = y - Math.sin(angle) * gap;
    if (free(wx, wy)) Object.assign(winner, { x: wx, y: wy });
    winner.facing = angle;
    winner.moving = shove > 0;
  }

  private face(dt: number): void {
    const turn = Math.min(1, dt * FACE_SPEED);
    this.a.facing = turnToward(this.a.facing, this.angle, turn);
    this.b.facing = turnToward(this.b.facing, this.angle + Math.PI, turn);
  }
}
