// Garden grid, item definitions and spatial queries.
import type {
  ClearableType,
  DangerType,
  FixableType,
  Garden,
  ItemType,
  Tile,
  TileDef,
  TilePos,
  TileRef,
  TileType,
  WaterSpot,
} from './types';

export const W = 32;
export const H = 20;
export const TILE = 24;

/**
 * The mechanics of what can be bought. Two gaps in a new item fail silently: one that stands on the ground is only
 * drawn with an entry in SHADOWS (render.ts), and one with `insects` brings only beetles without one in PREY (night-insects.ts).
 */
export const ITEMS: Record<ItemType, TileDef & { cost: number }> = {
  flowers: { cost: 5, insects: 0.5, cover: 0.2, walkCost: 1.1 },
  shrub: { cost: 8, insects: 0.3, cover: 1, walkCost: 1.6 },
  logs: { cost: 6, insects: 1.0, cover: 0.6, walkCost: 1.5 },
  leaves: { cost: 4, insects: 0.5, cover: 0.7, nest: 1, walkCost: 1.2 },
  compost: { cost: 10, insects: 1.4, cover: 0.3, walkCost: 1.3 },
  pond: { cost: 12, water: true, walkable: false },
  water: { cost: 3, water: true, walkCost: 1 },
  food: { cost: 7, food: 4, walkCost: 1 },
  house: { cost: 20, nest: 2, cover: 1, walkCost: 1 },
  birdfeeder: { cost: 6, walkCost: 1 }, // only for passing animals, see guest-feeding.ts
  hole: { cost: 5, walkCost: 1, onFence: true },
};

/** Makes a danger safe: a pond's ramp, a grille, bricks on the stairs, a mower's timer. Not an item: see Tile.fixed. */
export const FIX = { cost: 4 };

export const FOOD_PORTIONS = ITEMS.food.food!;

/** Insects a habitat item can hold, per unit of its `insects` value. */
const INSECTS_PER_UNIT = 12;
/** How full a newly placed habitat item is: insects need time to settle. */
const NEW_HABITAT_FILL = 1 / 3;

/** Tiles that can't be bought. */
const BASE: Record<Exclude<TileType, ItemType>, TileDef> = {
  grass: { insects: 0.012, walkCost: 1 },
  fence: { walkable: false },
  wall: { walkable: false },
  lightwell: { walkable: false },
  stairs: { walkable: false },
  mower: { walkable: false },
  pellets: { walkCost: 1 },
  snaptrap: { walkable: false },
  ratpoison: { walkable: false },
};

export const isItem = (type: TileType): type is ItemType => Object.hasOwn(ITEMS, type);

/** Whether a text from a file names a tile. */
export const isTileType = (type: string): type is TileType => Object.hasOwn(ITEMS, type) || Object.hasOwn(BASE, type);

export const def = (type: TileType): TileDef => (isItem(type) ? ITEMS[type] : BASE[type]);

/** Once safe, a danger must not draw random numbers: such a garden plays exactly as if it had none. */
const FIXABLE: FixableType[] = ['pond', 'lightwell', 'stairs', 'mower'];
export const isFixable = (type: TileType): type is FixableType => (FIXABLE as TileType[]).includes(type);

const CLEARABLE: ClearableType[] = ['pellets', 'snaptrap', 'ratpoison'];
export const isClearable = (type: TileType): type is ClearableType => (CLEARABLE as TileType[]).includes(type);

export const DANGERS: DangerType[] = [...FIXABLE, 'snaptrap'];

/** Dangers beside which a hedgehog may fall in just by walking past. At a pond that happens when it drinks. */
const PITS: TileType[] = ['lightwell', 'stairs'];

/** The most insects a tile can hold. 0 for tiles without a population (the lawn has none). */
export const insectCapacity = (type: TileType): number =>
  isItem(type) ? (ITEMS[type].insects ?? 0) * INSECTS_PER_UNIT : 0;

/** A tile's insects after `eaten` of them were eaten; the saved value changes only in the morning. */
export const insectsLeft = (tile: Tile, eaten = 0): number => Math.max(0, (tile.insects ?? 0) - eaten);

export const key = (x: number, y: number): string => `${x},${y}`;
export function parseKey(text: string): [number, number] {
  const [x, y] = text.split(',').map(Number);
  return [x, y];
}

export const isCorner = (x: number, y: number): boolean => (x === 0 || x === W - 1) && (y === 0 || y === H - 1);

/** The shrubs a new garden has in its corners. */
const FIRST_SHRUBS = [
  [1, 1],
  [2, 1],
  [1, 2],
  [29, 1],
  [30, 1],
  [30, 2],
  [29, 18],
  [30, 18],
  [30, 17],
];

export function createGarden(): Garden {
  const tiles: Tile[] = [];
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const isEdge = x === 0 || y === 0 || x === W - 1 || y === H - 1;
      tiles.push({ type: isEdge ? 'fence' : 'grass', seed: Math.random() });
    }
  }
  const garden: Garden = { w: W, h: H, tiles };
  tileInside(garden, 0, 10).type = 'hole';
  for (const [x, y] of FIRST_SHRUBS) {
    const tile = tileInside(garden, x, y);
    tile.type = 'shrub';
    tile.insects = insectCapacity('shrub'); // long established, so full
  }
  return garden;
}

/** The dangers of a new garden that can only be cleared away, and where they lie. */
const FIRST_CLEARABLES: readonly (TilePos & { type: ClearableType })[] = [
  { x: 9, y: 6, type: 'pellets' },
  { x: 28, y: 17, type: 'pellets' }, // next to the shrubs in the corner
  { x: 10, y: 1, type: 'snaptrap' }, // rats run along walls
  { x: 1, y: 14, type: 'ratpoison' }, // young hedgehogs walk along the fence
];

/** What an ordinary garden comes with: a house wall in place of some fence, and the dangers around it. */
export function addDangers(garden: Garden): void {
  const put = (x: number, y: number, type: TileType): void => {
    const tile = tileInside(garden, x, y);
    tile.type = type;
    if (isFixable(type)) tile.fixed = false;
  };
  for (let x = 11; x <= 20; x++) put(x, 0, 'wall');
  put(13, 1, 'lightwell');
  put(17, 1, 'stairs');
  put(18, 1, 'stairs');
  put(20, 1, 'mower');
  for (const { x, y, type } of FIRST_CLEARABLES) put(x, y, type);
}

/**
 * Whether the player has dealt with any danger, be it one of several heaps of pellets or a pond. True in an old garden that never had those
 * of a new one.
 */
export const hasDealtWithDanger = (garden: Garden): boolean =>
  garden.tiles.some(({ fixed }) => fixed) ||
  FIRST_CLEARABLES.some(({ x, y, type }) => tileAt(garden, x, y)?.type !== type);

export function tileAt(garden: Garden, x: number, y: number): Tile | null {
  if (x < 0 || y < 0 || x >= garden.w || y >= garden.h) return null;
  return garden.tiles[y * garden.w + x];
}

/** The same where the caller knows that the tile lies inside the garden. */
const tileInside = (garden: Garden, x: number, y: number): Tile => garden.tiles[y * garden.w + x];

/**
 * The tiles on a straight line, without the first and with the last one. A fast drag reports only
 * some of the tiles it crosses; this fills the gaps. The ends may lie outside the garden.
 */
export function tilesBetween(from: TilePos, to: TilePos): TilePos[] {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const steps = Math.max(Math.abs(dx), Math.abs(dy));
  return Array.from({ length: steps }, (_, i) => ({
    x: from.x + Math.round((dx * (i + 1)) / steps),
    y: from.y + Math.round((dy * (i + 1)) / steps),
  }));
}

export function walkable(garden: Garden, x: number, y: number): boolean {
  const tile = tileAt(garden, x, y);
  return !!tile && def(tile.type).walkable !== false;
}

export function walkCost(garden: Garden, x: number, y: number): number {
  const tile = tileAt(garden, x, y);
  return (tile && def(tile.type).walkCost) || 1;
}

/** Why an item cannot be placed. The UI turns the code into text. */
export type PlaceReason =
  | 'notOnFence'
  | 'cornerPost'
  | 'isFence'
  | 'occupied'
  | 'isHouse'
  | 'nothingToFix'
  | 'needsBank'
  | 'alreadySafe'
  | 'justRemove';

export interface PlaceCheck {
  ok: boolean;
  reason?: PlaceReason;
}

/** Parts of the house, on which nothing can be built. */
const HOUSE_PARTS: TileType[] = ['wall', 'lightwell', 'stairs', 'mower'];

export function canPlace(garden: Garden, x: number, y: number, item: ItemType): PlaceCheck {
  const type = tileAt(garden, x, y)?.type;
  if (!type) return { ok: false };
  if (ITEMS[item].onFence) {
    if (type !== 'fence') return { ok: false, reason: 'notOnFence' };
    if (isCorner(x, y)) return { ok: false, reason: 'cornerPost' };
    return { ok: true };
  }
  if (type === 'fence' || type === 'hole') return { ok: false, reason: 'isFence' };
  if (HOUSE_PARTS.includes(type)) return { ok: false, reason: 'isHouse' };
  if (type !== 'grass') return { ok: false, reason: 'occupied' };
  return { ok: true };
}

/** Only where canPlace() allows it. */
export function placeItem(garden: Garden, x: number, y: number, item: ItemType): void {
  const tile = tileInside(garden, x, y);
  tile.type = item;
  if (item === 'food') tile.portions = FOOD_PORTIONS;
  const capacity = insectCapacity(item);
  if (capacity) tile.insects = capacity * NEW_HABITAT_FILL;
  if (isFixable(item)) tile.fixed = false;
}

/** The coins one gets back for something that is taken away: half of what it cost. */
const refundFor = (cost: number): number => Math.floor(cost / 2);

export function removeItem(garden: Garden, x: number, y: number): { old: ItemType; refund: number } | null {
  const tile = tileAt(garden, x, y);
  if (!tile || !isItem(tile.type)) return null;
  const old = tile.type;
  tile.type = old === 'hole' ? 'fence' : 'grass';
  delete tile.portions;
  delete tile.insects;
  delete tile.fixed;
  return { old, refund: refundFor(ITEMS[old].cost) };
}

/** Takes away a danger that can't be made safe, for free and without a refund. Returns what it was, or null if there is none here. */
export function clearAway(garden: Garden, x: number, y: number): ClearableType | null {
  const tile = tileAt(garden, x, y);
  if (!tile || !isClearable(tile.type)) return null;
  const old = tile.type;
  tile.type = 'grass';
  return old;
}

/** How far slug pellets kill the prey around them, in tiles. */
export const PELLET_REACH = 3;

/** The tiles where slug pellets kill the insects, by key. */
export function poisonedTiles(garden: Garden): Set<string> {
  const poisoned = new Set<string>();
  for (const pellets of findTiles(garden, ({ type }) => type === 'pellets')) {
    for (let y = pellets.y - PELLET_REACH; y <= pellets.y + PELLET_REACH; y++) {
      for (let x = pellets.x - PELLET_REACH; x <= pellets.x + PELLET_REACH; x++) {
        const isNear = Math.hypot(x - pellets.x, y - pellets.y) <= PELLET_REACH;
        if (isNear && tileAt(garden, x, y)) poisoned.add(key(x, y));
      }
    }
  }
  return poisoned;
}

const SIDES = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

/** The tiles beside a pond or pit where a hedgehog can stand, and where a ramp can lead. */
export function banks(garden: Garden, x: number, y: number): TilePos[] {
  return SIDES.map(([dx, dy]) => ({ x: x + dx, y: y + dy })).filter(
    (side) => walkable(garden, side.x, side.y) && tileAt(garden, side.x, side.y)?.type !== 'hole',
  );
}

/**
 * Whether the danger on this tile is dealt with: one fix is enough for all connected tiles of its type.
 * A pond's ramp must also reach a bank. Computed on demand, so that joining and splitting ponds needs no
 * bookkeeping. Tiles without anything to fix count as safe, also a ClearableType.
 */
export function isSafe(garden: Garden, x: number, y: number): boolean {
  const type = tileAt(garden, x, y)?.type;
  if (!type || !isFixable(type)) return true;
  for (const part of connectedTiles(garden, { x, y })) {
    if (part.tile.fixed && (type !== 'pond' || banks(garden, part.x, part.y).length)) return true;
  }
  return false;
}

/** This tile and all of the same type that are joined to it, side by side. One by one, so that the caller can stop early. */
function* connectedTiles(garden: Garden, start: TilePos): Generator<TileRef> {
  const { type } = tileInside(garden, start.x, start.y);
  const seen = new Set([key(start.x, start.y)]);
  const open: TilePos[] = [start];
  for (let next = open.pop(); next; next = open.pop()) {
    const { x, y } = next;
    yield { x, y, tile: tileInside(garden, x, y) };
    for (const [dx, dy] of SIDES) {
      const side = { x: x + dx, y: y + dy };
      if (seen.has(key(side.x, side.y)) || tileAt(garden, side.x, side.y)?.type !== type) continue;
      seen.add(key(side.x, side.y));
      open.push(side);
    }
  }
}

/** The dangers that an ordinary house comes with. The player can't buy them, so what is dealt with never comes back. */
const HOUSE_DANGERS: TileType[] = ['lightwell', 'stairs', 'mower', ...CLEARABLE];

/** How many of the house's dangers are dealt with. Null in a garden without a house, from before there were any. */
export function houseDangers(garden: Garden): { done: number; total: number } | null {
  if (!garden.tiles.some((tile) => tile.type === 'wall')) return null;
  const open = new Set(
    findTiles(garden, (tile) => HOUSE_DANGERS.includes(tile.type))
      .filter(({ x, y, tile }) => isClearable(tile.type) || !isSafe(garden, x, y))
      .map(({ tile }) => tile.type),
  );
  return { done: HOUSE_DANGERS.length - open.size, total: HOUSE_DANGERS.length };
}

/** The same for the whole garden: once there is a pond, ponds are one more danger, dealt with when each has its ramp. */
export function allDangers(garden: Garden): { done: number; total: number } {
  const { done, total } = houseDangers(garden) ?? { done: 0, total: 0 };
  const ponds = findTiles(garden, (tile) => tile.type === 'pond');
  if (!ponds.length) return { done, total };
  return { done: done + (ponds.every(({ x, y }) => isSafe(garden, x, y)) ? 1 : 0), total: total + 1 };
}

/** Whether the plaque hangs on the house: no danger is left in the garden. */
export function isHedgehogFriendly(garden: Garden): boolean {
  const { done, total } = allDangers(garden);
  return houseDangers(garden) !== null && done === total;
}

/** The wall tile where the plaque hangs: in the middle of the house. */
export function plaquePlace(garden: Garden): TilePos | null {
  const walls = findTiles(garden, (tile) => tile.type === 'wall');
  return walls.length ? walls[Math.floor(walls.length / 2)] : null;
}

export function canFix(garden: Garden, x: number, y: number): PlaceCheck {
  const tile = tileAt(garden, x, y);
  if (tile && isClearable(tile.type)) return { ok: false, reason: 'justRemove' };
  if (!tile || !isFixable(tile.type)) return { ok: false, reason: 'nothingToFix' };
  if (isSafe(garden, x, y)) return { ok: false, reason: 'alreadySafe' };
  if (tile.type === 'pond' && !banks(garden, x, y).length) return { ok: false, reason: 'needsBank' };
  return { ok: true };
}

/** Only where canFix() allows it. */
export function fix(garden: Garden, x: number, y: number): void {
  tileInside(garden, x, y).fixed = true;
}

/** Takes the ramp off a pond tile and returns the refund, or null if there is none. Other fixes stay for good. */
export function removeRamp(garden: Garden, x: number, y: number): number | null {
  const tile = tileAt(garden, x, y);
  if (tile?.type !== 'pond' || !tile.fixed) return null;
  tile.fixed = false;
  return refundFor(FIX.cost);
}

/** All tiles that fit, row by row. */
export function findTiles(garden: Garden, fits: (tile: Tile) => boolean): TileRef[] {
  const found: TileRef[] = [];
  for (let y = 0; y < garden.h; y++) {
    for (let x = 0; x < garden.w; x++) {
      const tile = tileInside(garden, x, y);
      if (fits(tile)) found.push({ x, y, tile });
    }
  }
  return found;
}

export const holes = (garden: Garden): TileRef[] => findTiles(garden, ({ type }) => type === 'hole');

/** Where a hedgehog can have its nest, and how good it is there, see TileDef.nest. */
export function nestSites(garden: Garden): (TileRef & { quality: number })[] {
  const quality = ({ type }: Tile): number => def(type).nest ?? 0;
  return findTiles(garden, (tile) => quality(tile) > 0).map((site) => ({ ...site, quality: quality(site.tile) }));
}

/**
 * Walkable tiles where a hedgehog can drink: water dishes, and tiles next to a pond. A spot that
 * also touches safe water counts as safe.
 */
export function waterSpots(garden: Garden): WaterSpot[] {
  const spots = new Map<string, WaterSpot>();
  for (const { x, y } of findTiles(garden, ({ type }) => !!def(type).water)) {
    if (walkable(garden, x, y)) {
      spots.set(key(x, y), { x, y });
      continue;
    }
    const safe = isSafe(garden, x, y);
    for (const bank of banks(garden, x, y)) {
      const spot = key(bank.x, bank.y);
      if (safe) spots.set(spot, bank);
      else if (!spots.has(spot)) spots.set(spot, { ...bank, pond: { x, y } });
    }
  }
  return [...spots.values()];
}

/** The tiles beside a light well or stairs, by key, each with the tile a hedgehog can fall into from there, or could if it weren't `safe`. */
export function pitEdges(garden: Garden, safe = false): Map<string, TilePos> {
  return tilesBeside(garden, ({ x, y, tile }) => PITS.includes(tile.type) && isSafe(garden, x, y) === safe);
}

/** The tiles beside the bait against rats, by key, each with the snap trap or bait box that a hedgehog smells there. */
export const baitEdges = (garden: Garden, type: 'snaptrap' | 'ratpoison'): Map<string, TilePos> =>
  tilesBeside(garden, ({ tile }) => tile.type === type);

/** Where a hedgehog can stand beside the tiles that fit, by key, each with the tile it is beside. */
function tilesBeside(garden: Garden, fits: (place: TileRef) => boolean): Map<string, TilePos> {
  const edges = new Map<string, TilePos>();
  for (const place of findTiles(garden, () => true).filter(fits)) {
    for (const bank of banks(garden, place.x, place.y)) edges.set(key(bank.x, bank.y), { x: place.x, y: place.y });
  }
  return edges;
}

// What each item adds to the attractiveness, next to its cover
const INSECTS_ATTRACT = 2; // per unit of its `insects`
const NEST_ATTRACTS = 2;
const WATER_ATTRACTS = 1.5;
const FOOD_ATTRACTS = 3;
/** The most that all water together adds, and all feeders. */
const MOST_FROM_WATER = 4;
const MOST_FROM_FOOD = 9;

/** How appealing the garden looks to passing hedgehogs: drives visitor numbers. */
export function attractiveness(garden: Garden): number {
  let habitat = 0;
  let water = 0;
  let food = 0;
  for (const { type } of garden.tiles) {
    if (!isItem(type)) continue;
    const item = def(type);
    habitat += (item.insects ?? 0) * INSECTS_ATTRACT + (item.cover ?? 0) + (item.nest ? NEST_ATTRACTS : 0);
    if (item.water) water++;
    if (item.food) food++;
  }
  return habitat + Math.min(MOST_FROM_WATER, water * WATER_ATTRACTS) + Math.min(MOST_FROM_FOOD, food * FOOD_ATTRACTS);
}

/** The tile whose middle is closest to a point. Null if there are none. */
export function nearestOf<T extends TilePos>(from: { x: number; y: number }, tiles: T[]): T | null {
  let nearest: T | null = null;
  let least = Infinity;
  for (const tile of tiles) {
    const squared = (tile.x + 0.5 - from.x) ** 2 + (tile.y + 0.5 - from.y) ** 2;
    if (squared < least) {
      least = squared;
      nearest = tile;
    }
  }
  return nearest;
}
