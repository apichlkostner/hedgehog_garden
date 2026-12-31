// A robotic mower on its way over the lawn. Only the driving: what happens when it meets a hedgehog
// is decided in night.ts, and mower-art.ts paints it. Never saved.
import { findTiles, key, tileAt } from '../model/garden';
import { turnToward } from '../model/pathfinding';
import type { Garden, TilePos } from '../model/types';

const SPEED = 1; // tiles per second, a little slower than a hedgehog
const TURN_SPEED = 3; // radians per second
const RADIUS = 0.42; // half its size, in tiles
const TRIES = 12;
const KEEP_OFF = 1.1; // tiles between it and what it avoids

const SIDES = [
  [0, 1],
  [1, 0],
  [-1, 0],
  [0, -1],
];
const FULL_TURN = Math.PI * 2;

/** What it drives on. Everything else stops it, so wild corners are safe from it. */
const isLawn = (g: Garden, x: number, y: number): boolean => {
  const type = tileAt(g, Math.floor(x), Math.floor(y))?.type;
  return type === 'grass' || type === 'pellets';
};

export class Mower {
  facing: number;
  x: number;
  y: number;
  /** Spots it keeps away from: by day, where a sick hedgehog lies. */
  avoid: readonly { x: number; y: number }[] = [];
  /** How far it still has to go to leave its station, in tiles. */
  private leaving = 1;

  /** `heading` is where it wants to go. It turns on the spot until it faces that way. */
  private constructor(
    private g: Garden,
    readonly station: TilePos,
    private heading: number,
  ) {
    this.x = station.x + 0.5;
    this.y = station.y + 0.5;
    this.facing = heading + Math.PI;
  }

  /** Sets out from its station, where it stands with its back to the lawn. Null if there is no lawn next to it. */
  static from(g: Garden, station: TilePos): Mower | null {
    const side = SIDES.find(([dx, dy]) => isLawn(g, station.x + dx, station.y + dy));
    if (!side) return null;
    return new Mower(g, station, Math.atan2(side[1], side[0]));
  }

  /** Straight on until something is in the way, then in a random direction. */
  update(dt: number): void {
    const off = Math.abs(Math.atan2(Math.sin(this.heading - this.facing), Math.cos(this.heading - this.facing)));
    if (off > 0.001) {
      this.facing = turnToward(this.facing, this.heading, Math.min(1, (TURN_SPEED * dt) / off));
      return;
    }
    if (this.leaving > 0) this.leaving -= SPEED * dt;
    else if (!this.isFree(this.heading)) {
      this.heading = this.pickHeading(() => Math.random() * FULL_TURN);
      return;
    }
    this.x += Math.cos(this.heading) * SPEED * dt;
    this.y += Math.sin(this.heading) * SPEED * dt;
  }

  /** It bumped into something at this spot and drives off, roughly in the opposite direction. */
  turnAway(from: { x: number; y: number }): void {
    if (this.leaving > 0) return; // there is only one way out of the station
    const away = Math.atan2(this.y - from.y, this.x - from.x);
    this.heading = this.pickHeading(() => away + (Math.random() - 0.5) * Math.PI);
  }

  /** Something was built where it is. This can only happen by day. */
  get isBuiltOver(): boolean {
    return this.leaving <= 0 && !isLawn(this.g, this.x, this.y);
  }

  private pickHeading(draw: () => number): number {
    for (let i = 0; i < TRIES; i++) {
      const heading = draw();
      if (this.isFree(heading)) return heading;
    }
    return this.heading + Math.PI; // hemmed in: back the way it came
  }

  /** Whether there is lawn in front of it, across its whole width. */
  private isFree(heading: number): boolean {
    const nx = this.x + Math.cos(heading) * 0.1;
    const ny = this.y + Math.sin(heading) * 0.1;
    if (
      this.avoid.some(
        (p) => Math.hypot(p.x - nx, p.y - ny) < Math.min(KEEP_OFF, Math.hypot(p.x - this.x, p.y - this.y)),
      )
    )
      return false;
    return [-0.7, 0, 0.7].every((a) =>
      isLawn(this.g, this.x + Math.cos(heading + a) * RADIUS, this.y + Math.sin(heading + a) * RADIUS),
    );
  }
}

/** The mowers by day, when all of them run, with a timer or without. Nothing but a sight, and birds avoid them. */
export class DayMowers {
  private byStation = new Map<string, Mower>();

  get list(): Mower[] {
    return [...this.byStation.values()];
  }

  /** The garden may change around them: one that was built over starts again from its station. `avoid` as in Mower. */
  update(g: Garden, dt: number, avoid: Mower['avoid'] = []): void {
    for (const { x, y } of findTiles(g, (t) => t.type === 'mower')) {
      const k = key(x, y);
      let mower = this.byStation.get(k) ?? null;
      if (!mower || mower.isBuiltOver) mower = Mower.from(g, { x, y });
      if (!mower) {
        this.byStation.delete(k);
        continue;
      }
      mower.avoid = avoid;
      mower.update(dt);
      this.byStation.set(k, mower);
    }
  }
}
