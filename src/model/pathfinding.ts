// A* on the garden grid, 8-directional, no corner cutting; and turning on the way.
import { walkable, walkCost } from './garden';
import type { Garden } from './types';

/** Steps to the tiles around one, with their length. The order decides between paths of the same cost. */
const NEIGHBOURS = [-1, 0, 1].flatMap((dy) =>
  [-1, 0, 1].filter((dx) => dx || dy).map((dx) => ({ dx, dy, length: dx && dy ? Math.SQRT2 : 1 })),
);

/** Returns the tiles from (but excluding) the start to the target, or null if unreachable. */
export function findPath(
  garden: Garden,
  startX: number,
  startY: number,
  targetX: number,
  targetY: number,
): [number, number][] | null {
  if (!walkable(garden, targetX, targetY)) return null;
  if (startX === targetX && startY === targetY) return [];

  // Tiles are numbered row by row, as in Garden.tiles.
  const width = garden.w;
  const count = garden.w * garden.h;
  const start = startY * width + startX;
  const target = targetY * width + targetX;
  /** The least cost found so far from the start to each tile, and the tile from which one gets there. */
  const costs = new Float32Array(count).fill(Infinity);
  const cameFrom = new Int32Array(count).fill(-1);
  const isDone = new Uint8Array(count);
  /** Tiles to look at next, by the least cost that a path over them can have. */
  const open = new MinHeap();

  costs[start] = 0;
  open.push(leastCost(startX - targetX, startY - targetY), start);

  while (open.size) {
    const current = open.pop();
    if (isDone[current]) continue;
    isDone[current] = 1;
    if (current === target) break;
    const x = current % width;
    const y = Math.floor(current / width);
    for (const { dx, dy, length } of NEIGHBOURS) {
      if (!canStep(garden, x, y, dx, dy)) continue;
      const next = (y + dy) * width + x + dx;
      if (isDone[next]) continue;
      const cost = costs[current] + length * walkCost(garden, x + dx, y + dy);
      if (cost >= costs[next]) continue;
      costs[next] = cost;
      cameFrom[next] = current;
      open.push(cost + leastCost(x + dx - targetX, y + dy - targetY), next);
    }
  }
  return cameFrom[target] === -1 ? null : pathTo(target, start, cameFrom, width);
}

/** What a way over this distance costs at least: diagonally as far as possible, then straight, all on lawn. */
function leastCost(dx: number, dy: number): number {
  const across = Math.abs(dx);
  const down = Math.abs(dy);
  return Math.max(across, down) + (Math.SQRT2 - 1) * Math.min(across, down);
}

/** Whether one can go from a tile to its neighbour. Diagonally only if nothing stands at the corner. */
function canStep(garden: Garden, x: number, y: number, dx: number, dy: number): boolean {
  if (!walkable(garden, x + dx, y + dy)) return false;
  const isDiagonal = dx !== 0 && dy !== 0;
  return !isDiagonal || (walkable(garden, x + dx, y) && walkable(garden, x, y + dy));
}

/** Follows the way back from the target to the start. */
function pathTo(target: number, start: number, cameFrom: Int32Array, width: number): [number, number][] {
  const path: [number, number][] = [];
  for (let tile = target; tile !== start; tile = cameFrom[tile]) path.push([tile % width, Math.floor(tile / width)]);
  return path.reverse();
}

/** An angle moved towards another by a share of the way, the short way round. */
export function turnToward(current: number, target: number, share: number): number {
  let left = target - current;
  while (left > Math.PI) left -= Math.PI * 2;
  while (left < -Math.PI) left += Math.PI * 2;
  return current + left * share;
}

/** Gives back the value with the smallest key first. A binary heap: the children of entry i are at 2i + 1 and 2i + 2. */
class MinHeap {
  private keys: number[] = [];
  private values: number[] = [];

  get size(): number {
    return this.keys.length;
  }

  push(key: number, value: number): void {
    let i = this.keys.length;
    this.keys.push(key);
    this.values.push(value);
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (this.keys[parent] <= this.keys[i]) break;
      this.swap(parent, i);
      i = parent;
    }
  }

  /** Only if it isn't empty. */
  pop(): number {
    this.swap(0, this.keys.length - 1);
    const top = this.values[this.values.length - 1];
    this.keys.pop();
    this.values.pop();
    let i = 0;
    for (let least = this.leastOf(i); least !== i; least = this.leastOf(i)) {
      this.swap(least, i);
      i = least;
    }
    return top;
  }

  /** The entry with the smallest key among this one and its children. */
  private leastOf(i: number): number {
    const { keys } = this;
    const left = 2 * i + 1;
    const right = left + 1;
    let least = i;
    if (left < keys.length && keys[left] < keys[least]) least = left;
    if (right < keys.length && keys[right] < keys[least]) least = right;
    return least;
  }

  private swap(one: number, other: number): void {
    const { keys, values } = this;
    [keys[one], keys[other]] = [keys[other], keys[one]];
    [values[one], values[other]] = [values[other], values[one]];
  }
}
