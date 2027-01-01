// Everything in the garden that stands still, as models. Each type of tile has its Builder in plants3d.ts or house3d.ts.
import { type Builder, compost, dirt, flowers, grass, leaves, logs, shrub } from './plants3d';
import type { Garden, TileType } from '../model/types';
import { Group, type Material } from 'three';
import { buildGround, disposeGround, flight } from './ground3d';
import { birdfeeder, fence, food, house, lightwell, pellets, plaque, stairs, station, wall, water } from './house3d';
import { Batch, disposeBatch } from './batch';
import type { SeasonLook } from '../art/season-art';
import { findTiles, isSafe, key, tileAt } from '../model/garden';
import { rng } from '../art/draw';
import { ratpoison, snaptrap } from './bait3d';
import { signature } from '../art/joins';

/** Null: it has no model beyond what ground3d.ts makes of it. */
const BUILDERS: Record<TileType, Builder | null> = {
  grass,
  fence,
  hole: fence,
  shrub,
  flowers,
  logs,
  leaves,
  compost,
  pond: null,
  water,
  food,
  house,
  birdfeeder,
  pellets,
  snaptrap,
  ratpoison,
  wall,
  lightwell,
  stairs,
  mower: station,
};

/** Everything that the model of a tile depends on, besides the look. */
function dependsOn(g: Garden, x: number, y: number): string {
  const { before, tiles } = flight(g, x, y);
  return JSON.stringify([
    tileAt(g, x, y),
    signature(g, x, y),
    [
      [-1, 0],
      [1, 0],
      [0, -1],
      [0, 1],
    ].map(([dx, dy]) => tileAt(g, x + dx, y + dy)?.type),
    isSafe(g, x, y),
    before,
    tiles,
  ]);
}

/** Keeps the model of each tile until something changes that it depends on. So building one thing doesn't make the whole garden anew. */
export class TileModels {
  private kept = new Map<string, { shows: string; batch: Batch }>();
  private look: SeasonLook | null = null;

  addAll(to: Batch, g: Garden, look: SeasonLook): void {
    if (look !== this.look) this.kept.clear();
    this.look = look;
    for (const { x, y, tile: t } of findTiles(g, () => true)) {
      const k = key(x, y);
      const shows = dependsOn(g, x, y);
      let model = this.kept.get(k);
      if (model?.shows !== shows) {
        this.kept.set(k, (model = { shows, batch: new Batch() }));
        BUILDERS[t.type]?.(model.batch, g, x, y, rng(t.seed), look);
        if (t.dirt && (t.type === 'food' || t.type === 'grass')) dirt(model.batch, x, y, t.dirt, t.seed);
      }
      to.append(model.batch);
    }
  }
}

export class GardenModel {
  readonly group = new Group();
  private ground: Group;
  private things: Group;

  /** Like the drawings, the models depend only on the look and on the tiles with their seeds. `fine`: see Batch.build(). */
  constructor(g: Garden, look: SeasonLook, lawn: Material, fine: boolean, tiles = new TileModels()) {
    const batch = new Batch();
    this.ground = buildGround(batch, g, look, lawn);
    tiles.addAll(batch, g, look);
    this.things = batch.build(fine);
    this.group.add(this.ground, this.things);
    const sign = plaque(g);
    if (sign) this.group.add(sign);
  }

  dispose(): void {
    disposeGround(this.ground);
    disposeBatch(this.things);
  }
}
