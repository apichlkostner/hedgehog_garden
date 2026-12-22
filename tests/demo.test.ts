// Demo mode: reading the URL and building the same garden every time.
import { describe, expect, it } from 'vitest';
import { demoGame, readDemo } from '../src/demo';
import { ITEMS } from '../src/garden';

describe('readDemo', () => {
  it('is off without the demo parameter', () => {
    expect(readDemo('')).toBeNull();
    expect(readDemo('?night=0.4&seed=2')).toBeNull();
  });

  it('shows the day with seed 1 by default', () => {
    expect(readDemo('?demo')).toEqual({ seed: 1, night: null });
  });

  it('reads the night and the seed', () => {
    expect(readDemo('?demo&night=0.4&seed=7')).toEqual({ seed: 7, night: 0.4 });
    expect(readDemo('?demo&night=0')).toEqual({ seed: 1, night: 0 });
  });

  it.each(['1', '-0.1', 'abc', ''])('rejects night=%s', (v) => {
    expect(() => readDemo(`?demo&night=${v}`)).toThrow('night');
  });

  it.each(['1.5', 'abc', ''])('rejects seed=%s', (v) => {
    expect(() => readDemo(`?demo&seed=${v}`)).toThrow('seed');
  });
});

describe('demoGame', () => {
  it('contains every item', () => {
    const types = new Set(demoGame(1).garden.tiles.map((t) => t.type));
    for (const item of Object.keys(ITEMS)) expect(types).toContain(item);
  });

  it('gives the same garden for the same seed, and another for another seed', () => {
    expect(demoGame(3)).toEqual(demoGame(3));
    expect(demoGame(3)).not.toEqual(demoGame(4));
  });
});
