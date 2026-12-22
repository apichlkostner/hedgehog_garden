// Demo mode: reading the URL and building the same garden every time.
import { describe, expect, it } from 'vitest';
import { demoGame, readDemo } from '../src/demo';
import { ITEMS, pondIsSafe } from '../src/garden';

describe('readDemo', () => {
  it('is off without the demo parameter', () => {
    expect(readDemo('')).toBeNull();
    expect(readDemo('?night=0.4&seed=2')).toBeNull();
  });

  it('shows the day with seed 1 by default', () => {
    expect(readDemo('?demo')).toEqual({ seed: 1, night: null, steep: false });
  });

  it('reads the night and the seed', () => {
    expect(readDemo('?demo&night=0.4&seed=7')).toEqual({ seed: 7, night: 0.4, steep: false });
    expect(readDemo('?demo&night=0')).toEqual({ seed: 1, night: 0, steep: false });
  });

  it('reads the steep pond', () => {
    expect(readDemo('?demo&steep')).toEqual({ seed: 1, night: null, steep: true });
  });

  it.each(['1', '-0.1', 'abc', ''])('rejects night=%s', (v) => {
    expect(() => readDemo(`?demo&night=${v}`)).toThrow('night');
  });

  it.each(['1.5', 'abc', ''])('rejects seed=%s', (v) => {
    expect(() => readDemo(`?demo&seed=${v}`)).toThrow('seed');
  });
});

describe('demoGame', () => {
  const demo = (seed: number) => demoGame({ seed, steep: false });

  it('contains every item', () => {
    const types = new Set(demo(1).garden.tiles.map((t) => t.type));
    for (const item of Object.keys(ITEMS)) expect(types).toContain(item);
  });

  it('gives the same garden for the same seed, and another for another seed', () => {
    expect(demo(3)).toEqual(demo(3));
    expect(demo(3)).not.toEqual(demo(4));
  });

  it('has a safe pond, unless it is asked for a steep one', () => {
    expect(pondIsSafe(demo(1).garden, 16, 10)).toBe(true);
    expect(pondIsSafe(demoGame({ seed: 1, steep: true }).garden, 16, 10)).toBe(false);
  });
});
