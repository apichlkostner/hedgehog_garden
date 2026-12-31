// The insects that live in the garden from night to night: how they grow back, and what slug pellets do to them.
import { findTiles, insectCapacity, insectsLeft, key, poisonedTiles } from '../model/garden';
import type { Garden, Tile, TileType } from '../model/types';
import type { Night } from './night';

/** Insects breeding: growth per night of a small population. It slows as the tile fills up. */
const INSECT_GROWTH = 0.3;
/** Insects moving in from next door: the share of the free space filled per night. */
const INSECT_SETTLING = 0.03;
/** The share of the insects that slug pellets nearby kill per night. */
const PELLET_LOSS = 0.3;

/** The part of its capacity below which a population near slug pellets makes the morning report hint at them. */
const FEW_INSECTS = 1 / 2;

const isHabitat = (tile: Tile): boolean => insectCapacity(tile.type) > 0;

/**
 * Take the eaten insects from their tiles, then let every population grow for a day, or shrink near slug pellets.
 * Returns the items where slug pellets have just brought it below FEW_INSECTS: once each, as it only shrinks there.
 */
export function regrowInsects(garden: Garden, eaten: Night['eaten']): TileType[] {
  const poisoned = poisonedTiles(garden);
  const dying: TileType[] = [];
  for (const { x, y, t: tile } of findTiles(garden, isHabitat)) {
    const capacity = insectCapacity(tile.type);
    const left = insectsLeft(tile, eaten.get(key(x, y)));
    if (poisoned.has(key(x, y))) {
      const few = capacity * FEW_INSECTS;
      const before = tile.insects ?? 0;
      tile.insects = left * (1 - PELLET_LOSS);
      if (before >= few && tile.insects < few) dying.push(tile.type);
      continue;
    }
    const born = INSECT_GROWTH * left * (1 - left / capacity);
    const settled = INSECT_SETTLING * (capacity - left);
    tile.insects = Math.min(capacity, left + born + settled);
  }
  return dying;
}

/** Fill every habitat item: nothing hunts the insects over the winter. Near slug pellets they stay as they are. */
export function refillInsects(garden: Garden): void {
  const poisoned = poisonedTiles(garden);
  for (const { x, y, t: tile } of findTiles(garden, isHabitat)) {
    if (!poisoned.has(key(x, y))) tile.insects = insectCapacity(tile.type);
  }
}
