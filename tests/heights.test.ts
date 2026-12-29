// How high things in the 3D view are.
import { describe, expect, it } from 'vitest';
import { floorAt, topOf } from '../src/art3d/heights';
import { demoGame } from '../src/dev/demo';
import { findTiles } from '../src/model/garden';

const { garden } = demoGame({ seed: 1, steep: false, dangers: false, family: false });

describe('the height of the ground', () => {
  it('is flat on the lawn and outside the garden', () => {
    const { x, y } = findTiles(garden, (t) => t.type === 'grass')[0];
    expect(floorAt(garden, x + 0.5, y + 0.5)).toBe(0);
    expect(floorAt(garden, -1, -1)).toBe(0);
    expect(topOf(garden, -1, -1)).toBe(0);
  });

  it('rises on a pile without a jump, up to its top', () => {
    const { x, y } = findTiles(garden, (t) => t.type === 'compost')[0];
    expect(floorAt(garden, x + 0.5, y + 0.5)).toBeGreaterThan(0.4);
    expect(floorAt(garden, x + 0.5, y + 0.5)).toBeLessThanOrEqual(topOf(garden, x + 0.5, y + 0.5));
    let last = 0;
    for (let d = 0; d <= 0.5; d += 0.01) { // from the front edge to the middle
      const h = floorAt(garden, x + 0.5, y + 0.9999 - d);
      expect(Math.abs(h - last)).toBeLessThan(0.05);
      last = h;
    }
  });
});
