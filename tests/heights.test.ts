// How high things in the 3D view are.
import { describe, expect, it } from 'vitest';
import { GONE, SEARCH_GONE, floorAt, hoisted, presence, topOf } from '../src/art3d/heights';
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

describe('a hedgehog that is lifted', () => {
  it('starts where it lay, is up before it moves away, and ends where the simulation takes it', () => {
    for (const startY of [1.5, 9.5, 18.5]) {
      const from = startY - 0.2;
      expect(hoisted(from, startY, startY)).toEqual({ z: from, up: 0 });
      let last = from;
      for (let y = startY; y >= -3; y -= 0.05) {
        const { z, up } = hoisted(from, startY, y);
        if (z < from) expect(up).toBe(1);
        expect(z).toBeLessThanOrEqual(last);
        last = z;
      }
      expect(hoisted(from, startY, -3).z).toBeCloseTo(-3);
    }
  });
});

describe('a drone that flies away', () => {
  it('has its full size over the garden, and none when the simulation takes it out', () => {
    for (const gone of [GONE, SEARCH_GONE]) {
      expect(presence(1.5, gone)).toBe(1);
      expect(presence(gone, gone)).toBe(0);
      expect(presence(-20, gone)).toBe(0);
      expect(presence(gone + 1, gone)).toBeLessThan(presence(gone + 2, gone));
    }
  });
});
