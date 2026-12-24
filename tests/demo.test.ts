// Demo mode: reading the URL and building the same garden every time.
import { describe, expect, it } from 'vitest';
import { demoGame, demoGuests, openDemo, readDemo, withSeed } from '../src/demo';
import { insectMultiplier } from '../src/game';
import { ITEMS, pondIsSafe, tileAt } from '../src/garden';
import { GUESTS } from '../src/guests';
import { Night, STEP } from '../src/night';

describe('readDemo', () => {
  it('is off without the demo parameter', () => {
    expect(readDemo('')).toBeNull();
    expect(readDemo('?night=0.4&seed=2')).toBeNull();
  });

  it('shows the day with seed 1 by default', () => {
    expect(readDemo('?demo')).toEqual({ seed: 1, night: null, steep: false, family: false, cat: false });
  });

  it('reads the night and the seed', () => {
    expect(readDemo('?demo&night=0.4&seed=7')).toEqual({ seed: 7, night: 0.4, steep: false, family: false, cat: false });
    expect(readDemo('?demo&night=0')).toEqual({ seed: 1, night: 0, steep: false, family: false, cat: false });
  });

  it('reads the steep pond', () => {
    expect(readDemo('?demo&steep')).toEqual({ seed: 1, night: null, steep: true, family: false, cat: false });
  });

  it('reads the cats', () => {
    expect(readDemo('?demo&cat')!.cat).toBe(true);
  });

  it.each(['1', '-0.1', 'abc', ''])('rejects night=%s', (v) => {
    expect(() => readDemo(`?demo&night=${v}`)).toThrow('night');
  });

  it.each(['1.5', 'abc', ''])('rejects seed=%s', (v) => {
    expect(() => readDemo(`?demo&seed=${v}`)).toThrow('seed');
  });
});

describe('demoGame', () => {
  const demo = (seed: number) => demoGame({ seed, steep: false, family: false });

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
    expect(pondIsSafe(demoGame({ seed: 1, steep: true, family: false }).garden, 16, 10)).toBe(false);
  });
});

it('has a cat of every coat, resting where cats rest', () => {
  const { garden } = demoGame({ seed: 1, steep: false, family: false });
  const cats = demoGuests();
  expect(cats.map((c) => c.coat)).toEqual([...Array(GUESTS.cat.coats).keys()]);
  for (const { x, y } of cats) expect(GUESTS.cat.restsOn).toContain(tileAt(garden, Math.floor(x), Math.floor(y))!.type);
});

describe('the family demo', () => {
  it('stops where the mother has just fallen in, and the drone then finds her hoglets', () => {
    const demo = openDemo('?demo&family')!;
    const game = demoGame(demo);
    withSeed(demo.seed, () => { // as showDemoNight() in main.ts plays it
      const night = new Night(game, () => {}, insectMultiplier(game));
      const [mother, ...young] = night.actors;
      const steps = Math.floor((demo.night! * night.duration) / STEP);
      for (let i = 0; i < steps; i++) night.update(STEP);
      expect(mother.state).toBe('inPond');
      expect(mother.path).not.toEqual([]); // still sliding in
      while (!night.done) night.update(STEP);
      expect(young.some((y) => y.rescued === 'nest')).toBe(true);
      expect(young.every((y) => y.rescued)).toBe(true); // one may have fallen in itself
    });
  });

  it('keeps the time it is asked for', () => {
    expect(openDemo('?demo&family&night=0.6')!.night).toBe(0.6);
  });

  it('leaves the other demos as they are', () => {
    expect(openDemo('')).toBeNull();
    expect(openDemo('?demo&seed=3')).toEqual(readDemo('?demo&seed=3'));
  });
});
