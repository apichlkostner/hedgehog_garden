// Lamps, water and quality of the 3D view, as far as they can be checked without a picture.
import { describe, expect, it, vi } from 'vitest';
import { findTiles, tileAt } from '../src/model/garden';
import { lampPlace, litLamps } from '../src/art3d/lamps3d';
import { Pace } from '../src/art3d/picture3d';
import { demoGame } from '../src/dev/demo';
import { DISH_WATER, dishSurface, waterSurface } from '../src/art3d/water3d';

vi.stubGlobal('document', { createElement: () => ({ getContext: () => null }) });

const garden = () => demoGame({ seed: 1, steep: false, dangers: true, family: false }).garden;

describe('the lamps', () => {
  const at = (phase: number | null) => litLamps({ phase, dark: null });

  it('are out by day and at both ends of the night', () => {
    for (const phase of [null, 0, 1]) expect(Object.values(at(phase)).every((v) => v === 0)).toBe(true);
  });

  it('go out one after the other: ours first, those of the street last', () => {
    expect(at(0.15)).toEqual({ park: 1, wall: 1, early: 1, late: 1 });
    expect(at(0.3)).toEqual({ park: 1, wall: 0, early: 1, late: 1 });
    expect(at(0.5)).toEqual({ park: 1, wall: 0, early: 0, late: 1 });
    expect(at(0.7)).toEqual({ park: 1, wall: 0, early: 0, late: 0 });
  });

  it("are all lit on New Year's Eve", () => {
    expect(litLamps({ phase: null, dark: 1 })).toEqual({ park: 1, wall: 1, early: 1, late: 1 });
    expect(litLamps({ phase: null, dark: 0 })).toEqual({ park: 0, wall: 0, early: 0, late: 0 });
  });

  it('hang on the wall where there is room, and not at all without a house', () => {
    const g = garden();
    const place = lampPlace(g)!;
    expect(tileAt(g, place.x, place.y)!.type).toBe('wall');
    expect(['lightwell', 'stairs']).not.toContain(tileAt(g, place.x, place.y + 1)!.type);
    for (const { tile } of findTiles(g, ({ type }) => type === 'wall')) tile.type = 'fence';
    expect(lampPlace(g)).toBeNull();
  });
});

describe('the water', () => {
  it('covers all ponds, faces up, and knows how far the shore is', () => {
    const g = garden();
    for (const [x, y] of [
      [8, 8],
      [9, 8],
      [10, 8],
      [8, 9],
      [9, 9],
      [10, 9],
      [8, 10],
      [9, 10],
      [10, 10],
    ])
      tileAt(g, x, y)!.type = 'pond';
    const surface = waterSurface(g)!;
    const p = surface.getAttribute('position');
    const shore = surface.getAttribute('shore');
    let area = 0;
    let middle = 0;
    for (let i = 0; i < p.count; i += 3) {
      const twice =
        (p.getX(i + 1) - p.getX(i)) * (p.getY(i + 2) - p.getY(i)) -
        (p.getX(i + 2) - p.getX(i)) * (p.getY(i + 1) - p.getY(i));
      expect(twice).toBeGreaterThan(0);
      area += twice / 2;
    }
    for (let i = 0; i < p.count; i++) if (Math.hypot(p.getX(i) - 9.5, p.getY(i) + 9.5) < 0.01) middle = shore.getX(i);
    expect(area).toBeCloseTo(findTiles(g, (t) => t.type === 'pond').length);
    expect(middle).toBe(1);
    expect([...shore.array].every((v) => v >= 0 && v <= 1)).toBe(true);
  });

  it('fills every dish and faces up', () => {
    const g = garden();
    const dishes = findTiles(g, (t) => t.type === 'water');
    const p = dishSurface(g)!.getAttribute('position');
    expect(dishes.length).toBeGreaterThan(0);
    for (let i = 0; i < p.count; i += 3) {
      expect(
        (p.getX(i + 1) - p.getX(i)) * (p.getY(i + 2) - p.getY(i)) -
          (p.getX(i + 2) - p.getX(i)) * (p.getY(i + 1) - p.getY(i)),
      ).toBeGreaterThan(0);
      expect(
        dishes.some(
          ({ x, y }) => Math.hypot(p.getX(i + 1) - x - 0.5, p.getY(i + 1) + y + 0.5) < DISH_WATER.radius + 1e-6,
        ),
      ).toBe(true);
    }
    for (const { tile } of dishes) tile.type = 'grass';
    expect(dishSurface(g)).toBeNull();
  });

  it('is not there without a pond', () => {
    const g = garden();
    for (const { tile } of findTiles(g, ({ type }) => type === 'pond')) tile.type = 'grass';
    expect(waterSurface(g)).toBeNull();
  });
});

describe('the quality of the picture', () => {
  /** Whether it was found too slow within 300 frames that take `took` milliseconds. */
  const slow = (took: number, focused = true): boolean => {
    const pace = new Pace();
    return Array.from({ length: 300 }, (_, i) => pace.tooSlow(1000 + i * took, focused)).includes(true);
  };

  it('goes down only if the frames come too slowly for a while, and the page is in use', () => {
    expect(slow(33)).toBe(false);
    expect(slow(100)).toBe(true);
    expect(slow(100, false)).toBe(false);
  });

  it('goes down within half a minute, however slow the device is', () => {
    for (const took of [100, 599, 601, 800, 2000]) {
      const pace = new Pace();
      let now = 1000;
      let slowAt = 0;
      for (let i = 0; i < 300 && !slowAt; i++) if (pace.tooSlow((now += took), true)) slowAt = now;
      expect(slowAt, `${took} ms`).toBeGreaterThan(0);
      expect(slowAt, `${took} ms`).toBeLessThan(30_000);
    }
  });

  it('is not judged by pauses, such as an open window', () => {
    const pace = new Pace();
    let now = 0;
    for (let i = 0; i < 600; i++) expect(pace.tooSlow((now += i % 50 ? 33 : 5000), true)).toBe(false);
  });
});
