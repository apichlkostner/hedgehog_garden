// The rescue drone. Night flies the first flight, which fetches a hedgehog after an accident, since it only counts the time.
// This class is the second one, which looks for the hoglets of a rescued mother.
import { key, nearestOf, nestSites } from '../model/garden';
import type { Garden, TilePos } from '../model/types';
import { type Actor, hadAccident } from './actor';

/** Tiles per second. At an accident the drone is only drawn: its flight time decides how long a rescue takes. */
export const DRONE_SPEED = 3;
export const SEARCH_TIME = 2.5; // seconds the drone hovers over each house
/** The row beyond the top edge of the garden from which it comes and to which it leaves. */
export const ABOVE_GARDEN = -1;
const HOUSE_QUALITY = 2; // of a nest site; litters are only born there

/** Seconds from beyond the top edge to this row. */
export const flightTime = (y: number): number => (y - ABOVE_GARDEN) / DRONE_SPEED;

/** A place the drone looks at: a house, or the spot where a hoglet without a nest has curled up. */
interface SearchStop extends TilePos {
  hoglet?: Actor;
}

export class SearchDrone {
  y = ABOVE_GARDEN;
  /** Houses it has not looked at yet, the current one included. */
  houses: TilePos[];
  target: SearchStop | null = null;
  /** Seconds it still hovers over the target. */
  hover = 0;
  /** Hoglets on board. */
  readonly basket: Actor[] = [];
  /** On the way out, with everyone found. */
  leaving = false;

  /** `x` is where it comes in, and `young` are the hoglets still to be found. */
  constructor(
    garden: Garden,
    public x: number,
    public young: Actor[],
  ) {
    this.houses = nestSites(garden)
      .filter(({ quality }) => quality >= HOUSE_QUALITY)
      .map(({ x, y }) => ({ x, y }));
  }

  get isGone(): boolean {
    return this.leaving && this.y < ABOVE_GARDEN;
  }

  /** Fly from stop to stop, the nearest first, and hover over each until everyone is on board. Returns whom it has found just now. */
  update(dt: number): Actor[] {
    let found: Actor[] = [];
    if (this.leaving) this.y -= DRONE_SPEED * dt;
    else found = this.search(dt);
    for (const hoglet of this.basket) {
      hoglet.x = this.x;
      hoglet.y = this.y;
      if (this.y < ABOVE_GARDEN) hoglet.state = 'gone';
    }
    return found;
  }

  private search(dt: number): Actor[] {
    this.young = this.young.filter((hoglet) => !hadAccident(hoglet)); // on the way home: another drone fetches it
    if (!this.target) {
      this.target = this.nextStop();
      this.hover = SEARCH_TIME;
    }
    if (!this.target) {
      this.leaving = true;
      return [];
    }
    if (!this.flyTo(this.target, dt)) return [];
    this.hover -= dt;
    if (this.hover > 0) return [];
    return this.lookAt(this.target);
  }

  /** The nearest unchecked house while hoglets are missing from a nest, then those out in the open. */
  private nextStop(): SearchStop | null {
    if (this.young.some(({ rec }) => rec.nest)) return nearestOf(this, this.houses);
    return nearestOf(
      this,
      this.young.map((hoglet) => ({ x: hoglet.x - 0.5, y: hoglet.y - 0.5, hoglet })),
    );
  }

  /** One step towards the middle of the stop. True once it is there. */
  private flyTo(stop: SearchStop, dt: number): boolean {
    const dx = stop.x + 0.5 - this.x;
    const dy = stop.y + 0.5 - this.y;
    const distance = Math.hypot(dx, dy);
    const step = DRONE_SPEED * dt;
    if (distance > step) {
      this.x += (dx / distance) * step;
      this.y += (dy / distance) * step;
      return false;
    }
    this.x += dx;
    this.y += dy;
    return true;
  }

  /** Take the hoglets here on board, once all of them are asleep or curled up. Then the search can go on. */
  private lookAt(stop: SearchStop): Actor[] {
    const nest = key(stop.x, stop.y);
    const here = stop.hoglet ? [stop.hoglet] : this.young.filter(({ rec }) => rec.nest === nest);
    const allSettled = here.every(({ state }) => state === 'sleeping' || state === 'curledUp');
    if (!allSettled) return []; // still on their way home
    this.houses = this.houses.filter((house) => house !== stop);
    this.target = null;
    for (const hoglet of here) {
      hoglet.rescued = 'nest';
      hoglet.state = 'airlift';
    }
    this.young = this.young.filter((hoglet) => !here.includes(hoglet));
    this.basket.push(...here);
    return here;
  }
}
