// A robotic mower on its way over the lawn. Only the driving: what happens when it meets a hedgehog
// is decided in night.ts, and mower-art.ts paints it. Never saved.
import { findTiles, key, tileAt } from '../model/garden';
import { turnToward } from '../model/pathfinding';
import type { Garden, TilePos } from '../model/types';

const SPEED = 1; // tiles per second, a little slower than a hedgehog
const TURN_SPEED = 3; // radians per second
const RADIUS = 0.42; // half its size, in tiles
const LOOK_AHEAD = 0.1; // tiles
const CORNERS = [-0.7, 0, 0.7]; // radians: the points of its front that must stay on the lawn
const TRIES = 12; // directions it looks at before it goes back the way it came
const KEEP_OFF = 1.1; // tiles between it and what it avoids

/** The sides of its station on which it may leave, the first with lawn wins. */
const EXITS = [
  [0, 1],
  [1, 0],
  [-1, 0],
  [0, -1],
];
const FULL_TURN = Math.PI * 2;

/** What it drives on. Everything else stops it, so wild corners are safe from it. */
function isLawn(garden: Garden, x: number, y: number): boolean {
  const type = tileAt(garden, Math.floor(x), Math.floor(y))?.type;
  return type === 'grass' || type === 'pellets';
}

/** How far one has to turn from a direction to another, 0 to π. */
const angleBetween = (from: number, to: number): number =>
  Math.abs(Math.atan2(Math.sin(to - from), Math.cos(to - from)));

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
    private garden: Garden,
    readonly station: TilePos,
    private heading: number,
  ) {
    this.x = station.x + 0.5;
    this.y = station.y + 0.5;
    this.facing = heading + Math.PI;
  }

  /** Sets out from its station, where it stands with its back to the lawn. Null if there is no lawn next to it. */
  static from(garden: Garden, station: TilePos): Mower | null {
    const exit = EXITS.find(([dx, dy]) => isLawn(garden, station.x + dx, station.y + dy));
    if (!exit) return null;
    const [dx, dy] = exit;
    return new Mower(garden, station, Math.atan2(dy, dx));
  }

  /** Straight on until something is in the way, then in a random direction. */
  update(dt: number): void {
    const left = angleBetween(this.facing, this.heading);
    if (left > 0.001) {
      this.facing = turnToward(this.facing, this.heading, Math.min(1, (TURN_SPEED * dt) / left));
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
    return this.leaving <= 0 && !isLawn(this.garden, this.x, this.y);
  }

  private pickHeading(draw: () => number): number {
    for (let i = 0; i < TRIES; i++) {
      const heading = draw();
      if (this.isFree(heading)) return heading;
    }
    return this.heading + Math.PI; // hemmed in: back the way it came
  }

  /** Whether there is lawn in front of it, across its whole width, and nothing it avoids. */
  private isFree(heading: number): boolean {
    if (this.isAvoided(heading)) return false;
    return CORNERS.every((angle) => {
      const x = this.x + Math.cos(heading + angle) * RADIUS;
      const y = this.y + Math.sin(heading + angle) * RADIUS;
      return isLawn(this.garden, x, y);
    });
  }

  /** Whether it would get too close to a spot it avoids. If it is too close already, it may only move away. */
  private isAvoided(heading: number): boolean {
    const x = this.x + Math.cos(heading) * LOOK_AHEAD;
    const y = this.y + Math.sin(heading) * LOOK_AHEAD;
    return this.avoid.some((spot) => {
      const now = Math.hypot(spot.x - this.x, spot.y - this.y);
      return Math.hypot(spot.x - x, spot.y - y) < Math.min(KEEP_OFF, now);
    });
  }
}

/** The mowers by day, when all of them run, with a timer or without. Nothing but a sight, and birds avoid them. */
export class DayMowers {
  private byStation = new Map<string, Mower>();

  get list(): Mower[] {
    return [...this.byStation.values()];
  }

  /** The garden may change around them: one that was built over starts again from its station. `avoid` as in Mower. */
  update(garden: Garden, dt: number, avoid: Mower['avoid'] = []): void {
    for (const { x, y } of findTiles(garden, ({ type }) => type === 'mower')) {
      const station = key(x, y);
      const running = this.byStation.get(station);
      const mower = running && !running.isBuiltOver ? running : Mower.from(garden, { x, y });
      if (!mower) {
        this.byStation.delete(station);
        continue;
      }
      mower.avoid = avoid;
      mower.update(dt);
      this.byStation.set(station, mower);
    }
  }
}
