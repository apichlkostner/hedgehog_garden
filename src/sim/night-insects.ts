// The insects of one night: they surface from their habitat, and leave again if no hedgehog eats them.
// How the populations grow back after the night is in insect-population.ts.
import { def, findTiles, insectCapacity, key } from '../model/garden';
import type { Garden, PreyActivity, PreyKind, TileRef, TileType } from '../model/types';
import type { HabitatTile, Insect } from './actor';

const INSECT_RATE = 0.032; // insects per second per unit of habitat
const MAX_INSECTS = 70;
const INSECT_LIFE = 45; // seconds, on average
const SHORTEST_LIFE = 0.6; // share of INSECT_LIFE
const LIFE_SPREAD = 0.8; // how much longer the longest one is, in the same unit
/** How far from the edges of its tile an insect surfaces, in tiles. */
const TILE_MARGIN = 0.15;

/** What lives where. An item with `insects` needs an entry here. */
const PREY: Partial<Record<TileType, PreyKind[]>> = {
  grass: ['worm'],
  flowers: ['beetle', 'caterpillar'],
  shrub: ['caterpillar', 'slug'],
  logs: ['beetle', 'woodlouse'],
  leaves: ['earwig', 'beetle'],
  compost: ['worm', 'slug', 'beetle', 'woodlouse'],
};

/** How strongly a tile produces insects now: its strength tonight, scaled by how full it is. */
function surfacing({ strength, capacity, insects }: HabitatTile): number {
  return strength * (capacity ? insects / capacity : 1);
}

export class NightInsects {
  /** Those to be seen now. */
  insects: Insect[] = [];
  /** Insects eaten per habitat item, by tile key. Lawn worms are not counted. */
  readonly eaten = new Map<string, number>();

  private habitat: HabitatTile[];
  /** Sum of surfacing() over the habitat; updated whenever an insect is eaten. */
  private habitatTotal: number;
  /** Insects that should have surfaced by now, as a float. A whole one comes out. */
  private due = 0;

  constructor(
    garden: Garden,
    private activity: PreyActivity,
  ) {
    this.habitat = findTiles(garden, ({ type }) => def(type).walkable !== false && (def(type).insects ?? 0) > 0).map(
      (tile) => this.habitatOf(tile),
    );
    this.habitatTotal = this.sumSurfacing();
  }

  spawn(dt: number): void {
    if (!this.habitatTotal) return;
    this.due += this.habitatTotal * INSECT_RATE * dt;
    while (this.due >= 1) {
      this.due -= 1;
      if (this.insects.length < MAX_INSECTS) this.insects.push(this.newInsect());
    }
  }

  /** Remove those that were eaten, and the old ones unless a hedgehog is on its way to them. */
  age(dt: number): void {
    this.insects = this.insects.filter((insect) => {
      insect.age += dt;
      return !insect.dead && (insect.claimed !== null || insect.age < insect.life);
    });
  }

  /** One insect fewer on its tile, so fewer surface there for the rest of the night. */
  eat(insect: Insect): void {
    insect.dead = true;
    const { home } = insect;
    if (!home.capacity) return;
    const tileKey = key(home.x, home.y);
    this.eaten.set(tileKey, (this.eaten.get(tileKey) ?? 0) + 1);
    home.insects = Math.max(0, home.insects - 1);
    this.habitatTotal = this.sumSurfacing();
  }

  private habitatOf(place: TileRef): HabitatTile {
    const { type, insects = 0 } = place.tile;
    const kinds = PREY[type] ?? ['beetle'];
    const meanActivity = this.sumActivity(kinds) / kinds.length;
    return {
      ...place,
      capacity: insectCapacity(type),
      insects,
      kinds,
      strength: (def(type).insects ?? 0) * meanActivity,
    };
  }

  private newInsect(): Insect {
    const home = this.pickTile();
    const spread = 1 - 2 * TILE_MARGIN;
    return {
      x: home.x + TILE_MARGIN + Math.random() * spread,
      y: home.y + TILE_MARGIN + Math.random() * spread,
      home,
      kind: this.pickKind(home.kinds),
      age: 0,
      life: INSECT_LIFE * (SHORTEST_LIFE + Math.random() * LIFE_SPREAD),
      dead: false,
      claimed: null,
      phase: Math.random() * Math.PI * 2,
    };
  }

  /** A random tile of the habitat, one that produces more insects more often. */
  private pickTile(): HabitatTile {
    let left = Math.random() * this.habitatTotal;
    for (const tile of this.habitat) {
      left -= surfacing(tile);
      if (left <= 0) return tile;
    }
    return this.habitat[0];
  }

  /** One of a tile's kinds of prey, the more active ones more often. */
  private pickKind(kinds: PreyKind[]): PreyKind {
    let left = Math.random() * this.sumActivity(kinds);
    for (const kind of kinds) {
      left -= this.activity[kind];
      if (left < 0) return kind;
    }
    return kinds[kinds.length - 1];
  }

  private sumActivity(kinds: PreyKind[]): number {
    return kinds.reduce((sum, kind) => sum + this.activity[kind], 0);
  }

  private sumSurfacing(): number {
    return this.habitat.reduce((sum, tile) => sum + surfacing(tile), 0);
  }
}
