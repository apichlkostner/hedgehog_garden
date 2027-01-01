// How high things in the 3D view are.
import { describe, expect, it } from 'vitest';
import { GONE, floorAt, hoisted, presence, standingAt, topOf } from '../src/art3d/heights';
import { FEEDER_BOARD } from '../src/art3d/house3d';
import { UP } from '../src/art3d/life3d';
import { demoGame } from '../src/dev/demo';
import { GUESTS, type GuestKind } from '../src/sim/guest';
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
    for (let d = 0; d <= 0.5; d += 0.01) {
      // from the front edge to the middle
      const h = floorAt(garden, x + 0.5, y + 0.9999 - d);
      expect(Math.abs(h - last)).toBeLessThan(0.05);
      last = h;
    }
  });
});

it.each(['sparrow', 'squirrel'] as GuestKind[])('a %s at the feeder stands on its board', (kind) => {
  const height = GUESTS[kind].feeds!.up * UP[kind];
  expect(Math.abs(height - FEEDER_BOARD)).toBeLessThan(0.015);
});

describe('a hedgehog that is lifted', () => {
  it('starts where it lay, is up before it moves away, and ends where the simulation takes it', () => {
    for (const gone of Object.values(GONE))
      for (const startY of [1.5, 9.5, 18.5]) {
        const from = startY - 0.2;
        expect(hoisted(from, startY, startY, gone)).toEqual({ z: from, up: 0 });
        let last = from;
        for (let y = startY; y >= gone; y -= 0.05) {
          const { z, up } = hoisted(from, startY, y, gone);
          if (z < from) expect(up).toBe(1);
          expect(z).toBeLessThanOrEqual(last);
          last = z;
        }
        expect(hoisted(from, startY, gone, gone).z).toBeCloseTo(gone);
      }
  });
});

describe('a drone that flies away', () => {
  it('has its full size over the garden, and none when the simulation takes it out', () => {
    for (const gone of Object.values(GONE)) {
      expect(presence(1.5, gone)).toBe(1);
      expect(presence(gone, gone)).toBe(0);
      expect(presence(-20, gone)).toBe(0);
      expect(presence(gone + 1, gone)).toBeLessThan(presence(gone + 2, gone));
    }
  });
});

describe('the roof of the house', () => {
  it('can be pointed at up to its ridge and down to its back, but only where the house stands', () => {
    const [{ x }] = findTiles(garden, (t) => t.type === 'wall');
    expect(standingAt(garden, x + 0.5, -1.5)).toBeGreaterThan(3);
    expect(standingAt(garden, x + 0.5, -0.001)).toBeCloseTo(standingAt(garden, x + 0.5, 0), 2);
    expect(standingAt(garden, x + 0.5, -4.1)).toBe(0);
    expect(standingAt(garden, 2.5, -1.5)).toBe(0);
  });
});
