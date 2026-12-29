// Everything in the garden that stands still, as models. Each type of tile has its Builder in plants3d.ts or house3d.ts.
import { type Builder, compost, dirt, flowers, grass, leaves, logs, shrub } from './plants3d';
import type { Garden, TileType } from '../model/types';
import { Group, type Texture } from 'three';
import { buildGround, disposeGround } from './ground3d';
import { fence, food, house, lightwell, pellets, plaque, stairs, station, wall, water } from './house3d';
import { Batch, disposeBatch } from './batch';
import type { SeasonLook } from '../art/season-art';
import { findTiles } from '../model/garden';
import { rng } from '../art/draw';

/** Null: it has no model beyond what ground3d.ts makes of it. */
const BUILDERS: Record<TileType, Builder | null> = {
  grass, fence, hole: fence, shrub, flowers, logs, leaves, compost, pond: null, water, food, house, pellets, wall, lightwell, stairs, mower: station,
};

export class GardenModel {
  readonly group = new Group();
  private ground: Group;
  private things: Group;

  /** Like the drawings, the models depend only on the look and on the tiles with their seeds. */
  constructor(g: Garden, look: SeasonLook, lawnTexture: Texture) {
    const batch = new Batch();
    this.ground = buildGround(batch, g, look, lawnTexture);
    for (const { x, y, t } of findTiles(g, () => true)) {
      BUILDERS[t.type]?.(batch, g, x, y, rng(t.seed), look);
      if (t.dirt && (t.type === 'food' || t.type === 'grass')) dirt(batch, x, y, t.dirt, t.seed);
    }
    this.things = batch.build();
    this.group.add(this.ground, this.things);
    const sign = plaque(g);
    if (sign) this.group.add(sign);
  }

  dispose(): void {
    disposeGround(this.ground);
    disposeBatch(this.things);
  }
}
