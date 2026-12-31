import { describe, expect, it } from 'vitest';
import { createGarden, placeItem, walkable } from '../src/model/garden';
import { findPath } from '../src/model/pathfinding';
import type { Garden } from '../src/model/types';

/** Checks that every step goes to a walkable neighbour and never cuts a corner. */
function expectValidPath(g: Garden, sx: number, sy: number, path: [number, number][]): void {
  let [cx, cy] = [sx, sy];
  for (const [nx, ny] of path) {
    const dx = nx - cx;
    const dy = ny - cy;
    expect(Math.max(Math.abs(dx), Math.abs(dy))).toBe(1);
    expect(walkable(g, nx, ny)).toBe(true);
    if (dx && dy) {
      expect(walkable(g, cx + dx, cy)).toBe(true);
      expect(walkable(g, cx, cy + dy)).toBe(true);
    }
    [cx, cy] = [nx, ny];
  }
}

describe('findPath', () => {
  it('returns an empty path when start and target are the same', () => {
    expect(findPath(createGarden(), 5, 5, 5, 5)).toEqual([]);
  });

  it('goes straight across open grass, excluding the start', () => {
    const path = findPath(createGarden(), 5, 5, 9, 5);
    expect(path).toEqual([
      [6, 5],
      [7, 5],
      [8, 5],
      [9, 5],
    ]);
  });

  it('returns null when the target is not walkable', () => {
    const g = createGarden();
    placeItem(g, 9, 5, 'pond');
    expect(findPath(g, 5, 5, 9, 5)).toBeNull();
    expect(findPath(g, 5, 5, 5, 0)).toBeNull(); // fence
  });

  it('returns null when a wall of ponds cuts the garden in two', () => {
    const g = createGarden();
    for (let y = 1; y < g.h - 1; y++) placeItem(g, 10, y, 'pond');
    expect(findPath(g, 5, 5, 15, 5)).toBeNull();
  });

  it('walks around an obstacle', () => {
    const g = createGarden();
    for (let y = 3; y <= 7; y++) placeItem(g, 7, y, 'pond');
    const path = findPath(g, 5, 5, 9, 5)!;
    expect(path).not.toBeNull();
    expect(path.at(-1)).toEqual([9, 5]);
    expectValidPath(g, 5, 5, path);
  });

  it('does not squeeze diagonally between two ponds', () => {
    const g = createGarden();
    placeItem(g, 6, 5, 'pond');
    placeItem(g, 5, 6, 'pond');
    const path = findPath(g, 5, 5, 6, 6)!;
    expect(path.length).toBeGreaterThan(1);
    expectValidPath(g, 5, 5, path);
  });
});
