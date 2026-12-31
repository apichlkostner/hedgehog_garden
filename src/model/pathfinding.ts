// A* on the garden grid, 8-directional, no corner cutting; and turning on the way.
import { walkable, walkCost } from './garden';
import type { Garden } from './types';

const SQRT2 = Math.SQRT2;

/** Returns the tiles from (but excluding) the start to the target, or null if unreachable. */
export function findPath(g: Garden, sx: number, sy: number, tx: number, ty: number): [number, number][] | null {
  if (!walkable(g, tx, ty)) return null;
  if (sx === tx && sy === ty) return [];

  const W = g.w;
  const N = g.w * g.h;
  const gScore = new Float32Array(N).fill(Infinity);
  const came = new Int32Array(N).fill(-1);
  const closed = new Uint8Array(N);
  const heap = new MinHeap();

  const h = (x: number, y: number) => {
    const dx = Math.abs(x - tx);
    const dy = Math.abs(y - ty);
    return Math.max(dx, dy) + (SQRT2 - 1) * Math.min(dx, dy);
  };

  const start = sy * W + sx;
  const goal = ty * W + tx;
  gScore[start] = 0;
  heap.push(h(sx, sy), start);

  while (heap.size) {
    const cur = heap.pop();
    if (closed[cur]) continue;
    closed[cur] = 1;
    if (cur === goal) break;
    const cx = cur % W;
    const cy = (cur / W) | 0;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const nx = cx + dx;
        const ny = cy + dy;
        if (!walkable(g, nx, ny)) continue;
        if (dx && dy && (!walkable(g, cx + dx, cy) || !walkable(g, cx, cy + dy))) continue;
        const ni = ny * W + nx;
        if (closed[ni]) continue;
        const ng = gScore[cur] + (dx && dy ? SQRT2 : 1) * walkCost(g, nx, ny);
        if (ng < gScore[ni]) {
          gScore[ni] = ng;
          came[ni] = cur;
          heap.push(ng + h(nx, ny), ni);
        }
      }
    }
  }

  if (came[goal] === -1) return null;
  const path: [number, number][] = [];
  for (let c = goal; c !== start; c = came[c]) path.push([c % W, (c / W) | 0]);
  return path.reverse();
}

/** An angle moved towards another by the fraction `f`, the short way round. */
export function turnToward(cur: number, target: number, f: number): number {
  let d = target - cur;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return cur + d * f;
}

class MinHeap {
  private k: number[] = [];
  private v: number[] = [];
  get size(): number {
    return this.k.length;
  }

  push(key: number, val: number): void {
    const { k, v } = this;
    let i = k.length;
    k.push(key);
    v.push(val);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (k[p] <= k[i]) break;
      [k[p], k[i]] = [k[i], k[p]];
      [v[p], v[i]] = [v[i], v[p]];
      i = p;
    }
  }

  pop(): number {
    const { k, v } = this;
    const top = v[0];
    const lk = k.pop()!;
    const lv = v.pop()!;
    if (k.length) {
      k[0] = lk;
      v[0] = lv;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < k.length && k[l] < k[m]) m = l;
        if (r < k.length && k[r] < k[m]) m = r;
        if (m === i) break;
        [k[m], k[i]] = [k[i], k[m]];
        [v[m], v[i]] = [v[i], v[m]];
        i = m;
      }
    }
    return top;
  }
}
