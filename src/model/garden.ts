// Garden grid, item definitions and spatial queries.
import type { DangerType, Garden, ItemType, Tile, TileDef, TilePos, TileRef, TileType, WaterSpot } from './types';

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
};

export const isItem = (type: TileType): type is ItemType => Object.hasOwn(ITEMS, type);

/** Whether a text from a file names a tile. */
export const isTileType = (type: string): type is TileType => Object.hasOwn(ITEMS, type) || Object.hasOwn(BASE, type);

export const def = (type: TileType): TileDef => (isItem(type) ? ITEMS[type] : BASE[type]);

/** Once safe, a danger must not draw random numbers: such a garden plays exactly as if it had none. */
export const DANGERS: DangerType[] = ['pond', 'lightwell', 'stairs', 'mower'];
export const isDanger = (type: TileType): type is DangerType => (DANGERS as TileType[]).includes(type);

/** Dangers beside which a hedgehog may fall in just by walking past. At a pond that happens when it drinks. */
const PITS: TileType[] = ['lightwell', 'stairs'];

/** The most insects a tile can hold. 0 for tiles without a population (the lawn has none). */
export const insectCapacity = (type: TileType): number =>
  isItem(type) ? (ITEMS[type].insects ?? 0) * INSECTS_PER_UNIT : 0;

/** A tile's insects after `eaten` of them were eaten; the saved value changes only in the morning. */
export const insectsLeft = (t: Tile, eaten = 0): number => Math.max(0, (t.insects ?? 0) - eaten);

export const key = (x: number, y: number): string => `${x},${y}`;
export function parseKey(k: string): [number, number] {
  const [x, y] = k.split(',').map(Number);
  return [x, y];
}

export const isCorner = (x: number, y: number): boolean => (x === 0 || x === W - 1) && (y === 0 || y === H - 1);

export function createGarden(): Garden {
  const tiles: Tile[] = [];
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const edge = x === 0 || y === 0 || x === W - 1 || y === H - 1;
      tiles.push({ type: edge ? 'fence' : 'grass', seed: Math.random() });
    }
  }
  const g: Garden = { w: W, h: H, tiles };
  tileAt(g, 0, 10)!.type = 'hole';
  const shrubs = [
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
  for (const [x, y] of shrubs) {
    const t = tileAt(g, x, y)!;
    t.type = 'shrub';
    t.insects = insectCapacity('shrub'); // long established, so full
  }
  return g;
}

/** What an ordinary garden comes with: a house wall in place of some fence, and the dangers around it. */
export function addDangers(g: Garden): void {
  const put = (x: number, y: number, type: TileType): void => {
    const t = tileAt(g, x, y)!;
    t.type = type;
    if (isDanger(type)) t.fixed = false;
  };
  for (let x = 11; x <= 20; x++) put(x, 0, 'wall');
  put(13, 1, 'lightwell');
  put(17, 1, 'stairs');
  put(18, 1, 'stairs');
  put(20, 1, 'mower');
  put(9, 6, 'pellets');
  put(28, 17, 'pellets'); // next to the shrubs in the corner
}

export function tileAt(g: Garden, x: number, y: number): Tile | null {
  if (x < 0 || y < 0 || x >= g.w || y >= g.h) return null;
  return g.tiles[y * g.w + x];
}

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

export function walkable(g: Garden, x: number, y: number): boolean {
  const t = tileAt(g, x, y);
  return !!t && def(t.type).walkable !== false;
}

export function walkCost(g: Garden, x: number, y: number): number {
  const t = tileAt(g, x, y);
  return (t && def(t.type).walkCost) || 1;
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

export function canPlace(g: Garden, x: number, y: number, type: ItemType): PlaceCheck {
  const t = tileAt(g, x, y);
  if (!t) return { ok: false };
  if (ITEMS[type].onFence) {
    if (t.type !== 'fence') return { ok: false, reason: 'notOnFence' };
    if (isCorner(x, y)) return { ok: false, reason: 'cornerPost' };
    return { ok: true };
  }
  if (t.type === 'fence' || t.type === 'hole') return { ok: false, reason: 'isFence' };
  if (t.type === 'wall' || t.type === 'lightwell' || t.type === 'stairs' || t.type === 'mower') {
    return { ok: false, reason: 'isHouse' };
  }
  if (t.type !== 'grass') return { ok: false, reason: 'occupied' };
  return { ok: true };
}

export function placeItem(g: Garden, x: number, y: number, type: ItemType): void {
  const t = tileAt(g, x, y)!;
  t.type = type;
  if (type === 'food') t.portions = FOOD_PORTIONS;
  const capacity = insectCapacity(type);
  if (capacity) t.insects = capacity * NEW_HABITAT_FILL;
  if (isDanger(type)) t.fixed = false;
}

export function removeItem(g: Garden, x: number, y: number): { old: ItemType; refund: number } | null {
  const t = tileAt(g, x, y);
  if (!t || !isItem(t.type)) return null;
  const old = t.type;
  t.type = old === 'hole' ? 'fence' : 'grass';
  delete t.portions;
  delete t.insects;
  delete t.fixed;
  return { old, refund: Math.floor(ITEMS[old].cost / 2) };
}

/** Slug pellets are swept up, for free and without a refund. False if there are none here. */
export function clearPellets(g: Garden, x: number, y: number): boolean {
  const t = tileAt(g, x, y);
  if (t?.type !== 'pellets') return false;
  t.type = 'grass';
  return true;
}

/** How far slug pellets kill the prey around them, in tiles. */
export const PELLET_REACH = 3;

/** The tiles where slug pellets kill the insects, by key. */
export function poisonedTiles(g: Garden): Set<string> {
  const out = new Set<string>();
  for (const p of findTiles(g, (t) => t.type === 'pellets')) {
    for (let y = p.y - PELLET_REACH; y <= p.y + PELLET_REACH; y++) {
      for (let x = p.x - PELLET_REACH; x <= p.x + PELLET_REACH; x++) {
        if (tileAt(g, x, y) && Math.hypot(x - p.x, y - p.y) <= PELLET_REACH) out.add(key(x, y));
      }
    }
  }
  return out;
}

const SIDES = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

/** The tiles beside a pond or pit where a hedgehog can stand, and where a ramp can lead. */
export function banks(g: Garden, x: number, y: number): TilePos[] {
  return SIDES.map(([dx, dy]) => ({ x: x + dx, y: y + dy })).filter(
    (p) => walkable(g, p.x, p.y) && tileAt(g, p.x, p.y)!.type !== 'hole',
  );
}

/**
 * Whether the danger on this tile is dealt with: one fix is enough for all connected tiles of its type.
 * A pond's ramp must also reach a bank. Computed on demand, so that joining and splitting ponds needs no
 * bookkeeping. Tiles that are no danger count as safe.
 */
export function isSafe(g: Garden, x: number, y: number): boolean {
  const type = tileAt(g, x, y)?.type;
  if (!type || !isDanger(type)) return true;
  const seen = new Set([key(x, y)]);
  const open: TilePos[] = [{ x, y }];
  for (let p = open.pop(); p; p = open.pop()) {
    if (tileAt(g, p.x, p.y)!.fixed && (type !== 'pond' || banks(g, p.x, p.y).length)) return true;
    for (const [dx, dy] of SIDES) {
      const nx = p.x + dx;
      const ny = p.y + dy;
      if (seen.has(key(nx, ny)) || tileAt(g, nx, ny)?.type !== type) continue;
      seen.add(key(nx, ny));
      open.push({ x: nx, y: ny });
    }
  }
  return false;
}

/** The dangers that an ordinary house comes with. The player can't buy them, so what is dealt with never comes back. */
const HOUSE_DANGERS: TileType[] = ['lightwell', 'stairs', 'mower', 'pellets'];

/** How many of the house's dangers are dealt with. Null in a garden without a house, from before there were any. */
export function houseDangers(g: Garden): { done: number; total: number } | null {
  if (!g.tiles.some((t) => t.type === 'wall')) return null;
  const open = new Set(
    findTiles(g, (t) => HOUSE_DANGERS.includes(t.type))
      .filter(({ x, y, tile }) => tile.type === 'pellets' || !isSafe(g, x, y))
      .map(({ tile }) => tile.type),
  );
  return { done: HOUSE_DANGERS.length - open.size, total: HOUSE_DANGERS.length };
}

/** The same for the whole garden: once there is a pond, ponds are one more danger, dealt with when each has its ramp. */
export function allDangers(g: Garden): { done: number; total: number } {
  const { done, total } = houseDangers(g) ?? { done: 0, total: 0 };
  const ponds = findTiles(g, (t) => t.type === 'pond');
  if (!ponds.length) return { done, total };
  return { done: done + (ponds.every(({ x, y }) => isSafe(g, x, y)) ? 1 : 0), total: total + 1 };
}

/** Whether the plaque hangs on the house: no danger is left in the garden. */
export function isHedgehogFriendly(g: Garden): boolean {
  const { done, total } = allDangers(g);
  return houseDangers(g) !== null && done === total;
}

/** The wall tile where the plaque hangs: in the middle of the house. */
export function plaquePlace(g: Garden): TilePos | null {
  const walls = findTiles(g, (t) => t.type === 'wall');
  return walls.length ? walls[Math.floor(walls.length / 2)] : null;
}

export function canFix(g: Garden, x: number, y: number): PlaceCheck {
  const t = tileAt(g, x, y);
  if (t?.type === 'pellets') return { ok: false, reason: 'justRemove' };
  if (!t || !isDanger(t.type)) return { ok: false, reason: 'nothingToFix' };
  if (isSafe(g, x, y)) return { ok: false, reason: 'alreadySafe' };
  if (t.type === 'pond' && !banks(g, x, y).length) return { ok: false, reason: 'needsBank' };
  return { ok: true };
}

export function fix(g: Garden, x: number, y: number): void {
  tileAt(g, x, y)!.fixed = true;
}

/** Takes the ramp off a pond tile and returns the refund, or null if there is none. Other fixes stay for good. */
export function removeRamp(g: Garden, x: number, y: number): number | null {
  const t = tileAt(g, x, y);
  if (t?.type !== 'pond' || !t.fixed) return null;
  t.fixed = false;
  return Math.floor(FIX.cost / 2);
}

export function findTiles(g: Garden, pred: (t: Tile) => boolean): TileRef[] {
  const out: TileRef[] = [];
  for (let y = 0; y < g.h; y++) {
    for (let x = 0; x < g.w; x++) {
      const t = g.tiles[y * g.w + x];
      if (pred(t)) out.push({ x, y, tile: t });
    }
  }
  return out;
}

export const holes = (g: Garden): TileRef[] => findTiles(g, (t) => t.type === 'hole');

export function nestSites(g: Garden): (TileRef & { quality: number })[] {
  return findTiles(g, (t) => !!def(t.type).nest).map((o) => ({ ...o, quality: def(o.tile.type).nest! }));
}

/**
 * Walkable tiles where a hedgehog can drink: water dishes, and tiles next to a pond. A spot that
 * also touches safe water counts as safe.
 */
export function waterSpots(g: Garden): WaterSpot[] {
  const spots = new Map<string, WaterSpot>();
  for (const { x, y } of findTiles(g, (t) => !!def(t.type).water)) {
    if (walkable(g, x, y)) {
      spots.set(key(x, y), { x, y });
      continue;
    }
    const safe = isSafe(g, x, y);
    for (const b of banks(g, x, y)) {
      const k = key(b.x, b.y);
      if (safe) spots.set(k, b);
      else if (!spots.has(k)) spots.set(k, { ...b, pond: { x, y } });
    }
  }
  return [...spots.values()];
}

/** The tiles beside a light well or stairs, by key, each with the tile a hedgehog can fall into from there, or could if it weren't `safe`. */
export function pitEdges(g: Garden, safe = false): Map<string, TilePos> {
  const edges = new Map<string, TilePos>();
  for (const { x, y } of findTiles(g, (t) => PITS.includes(t.type))) {
    if (isSafe(g, x, y) === safe) for (const b of banks(g, x, y)) edges.set(key(b.x, b.y), { x, y });
  }
  return edges;
}

/** How appealing the garden looks to passing hedgehogs: drives visitor numbers. */
export function attractiveness(g: Garden): number {
  let s = 0;
  let water = 0;
  let food = 0;
  for (const t of g.tiles) {
    if (!isItem(t.type)) continue;
    const d = def(t.type);
    s += (d.insects || 0) * 2 + (d.cover || 0) + (d.nest ? 2 : 0);
    if (d.water) water++;
    if (d.food) food++;
  }
  return s + Math.min(4, water * 1.5) + Math.min(9, food * 3);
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
