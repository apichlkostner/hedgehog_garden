// The winter between two seasons: it plays by itself and changes nothing.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { demoGame, demoSleepers } from '../src/dev/demo';
import { createGarden, tileAt, walkable } from '../src/model/garden';
import { STEP } from '../src/sim/night';
import type { Garden } from '../src/model/types';
import { ROCKET_RISE, type Sleeper, WINTER_LENGTH, Winter, type WinterNote } from '../src/sim/winter';
import { seedRandom } from './helpers';

afterEach(() => {
  vi.restoreAllMocks();
});

const { garden } = demoGame({ seed: 1, steep: false, dangers: true, family: false });

/** Plays a winter to its end, and returns the notes in order. */
function play(
  g: Garden,
  sleepers: readonly Sleeper[],
  onStep: (w: Winter) => void = () => {},
): { winter: Winter; notes: WinterNote[] } {
  const winter = new Winter(g, sleepers);
  const notes: WinterNote[] = [];
  for (let i = 0; !winter.done; i++) {
    if (i > (WINTER_LENGTH + 1) / STEP) throw new Error('the winter does not end');
    winter.update(STEP);
    if (notes.at(-1) !== winter.note) notes.push(winter.note);
    onStep(winter);
  }
  return { winter, notes };
}

describe.each([1, 2, 3, 4, 5])('a winter with seed %i', (seed) => {
  beforeEach(() => seedRandom(seed));

  it('lasts a minute, tells its story and leaves the garden alone', () => {
    const before = structuredClone(garden);
    const { winter, notes } = play(garden, demoSleepers);
    expect(WINTER_LENGTH).toBe(60);
    expect(notes).toEqual(['sleep', 'weak', 'stirs', 'fireworks', 'calm', 'newYear', 'thaw']);
    expect(winter.hogs).toEqual([]);
    expect(garden).toEqual(before);
  });

  it('wakes the sleepers with fireworks, and all of them are back before the night ends', () => {
    const scared = new Set<string>();
    let late = 0;
    play(garden, demoSleepers, (w) => {
      for (const h of w.hogs) if (h.state === 'scared') scared.add(h.rec.name);
      if (w.month === 'january') late = Math.max(late, w.hogs.filter((h) => h.rec.name).length);
    });
    expect([...scared].sort()).toEqual(demoSleepers.map((s) => s.name).sort());
    expect(late).toBe(0);
  });

  it('never leads a hedgehog through a wall, a pond or a pit', () => {
    play(garden, demoSleepers, (w) => {
      for (const h of w.hogs)
        if (h.state !== 'airlift') expect(walkable(garden, Math.floor(h.x), Math.floor(h.y))).toBe(true);
    });
  });

  it('has two strangers fetched by the drone, by day', () => {
    const fetched = new Set<number>();
    play(garden, demoSleepers, (w) => {
      for (const h of w.hogs)
        if (h.state === 'airlift') {
          expect(h.rec.name).toBe('');
          fetched.add(h.rec.id);
        }
      if (w.hogs.some((h) => h.state === 'weak')) expect(w.dark).toBe(0);
    });
    expect(fetched.size).toBe(2);
  });
});

describe('gardens with little in them', () => {
  /** Only lawn and fence, with or without the hole. */
  function empty(hole: boolean): Garden {
    const g = createGarden();
    for (const t of g.tiles) {
      if (t.type === 'shrub') t.type = 'grass';
      if (t.type === 'hole' && !hole) t.type = 'fence';
    }
    return g;
  }

  it('lets strangers in through the hole if nobody sleeps there', () => {
    const from = new Set<string>();
    const g = empty(true);
    play(g, [], (w) => {
      for (const h of w.hogs) from.add(tileAt(g, h.home.x, h.home.y)!.type);
    });
    expect([...from]).toEqual(['hole']);
  });

  it('stays quiet without any way in, and says nothing about hedgehogs that are not there', () => {
    const { notes } = play(empty(false), [], (w) => expect(w.hogs).toEqual([]));
    expect(notes).toEqual(['sleep', 'fireworks', 'calm', 'thaw']);
  });

  it('copes with a nest that nobody can leave', () => {
    const g = empty(true);
    tileAt(g, 5, 5)!.type = 'house';
    for (const [x, y] of [
      [4, 5],
      [6, 5],
      [5, 4],
      [5, 6],
    ])
      tileAt(g, x, y)!.type = 'pond';
    expect(play(g, [{ name: 'Moss', nest: '5,5', seed: 0.5 }]).winter.hogs).toEqual([]);
  });
});

it('changes the look only in the dark', () => {
  seedRandom(1);
  let stage = 'frost';
  const seen = [stage];
  play(garden, [], (w) => {
    if (w.stage === stage) return;
    seen.push((stage = w.stage));
    expect(w.dark).toBeGreaterThan(0.9);
  });
  expect(seen).toEqual(['frost', 'snow', 'thaw']);
});

it.each([false, true])('wakes nobody before the first rocket has burst (calm: %s)', (calm) => {
  for (let seed = 1; seed <= 20; seed++) {
    seedRandom(seed);
    const winter = new Winter(garden, demoSleepers, calm);
    while (!winter.hogs.some((h) => h.state === 'scared')) winter.update(STEP);
    expect(Math.max(...winter.rockets.map((r) => r.age))).toBeGreaterThanOrEqual(ROCKET_RISE);
  }
});

it("fires rockets only on New Year's Eve, and fewer for those who want less motion", () => {
  const count = (calm: boolean): number => {
    seedRandom(1);
    const winter = new Winter(garden, [], calm);
    const ids = new Set<number>();
    while (!winter.done) {
      winter.update(STEP);
      for (const r of winter.rockets) {
        expect(winter.month).toBe('newYearsEve');
        ids.add(r.id);
      }
    }
    return ids.size;
  };
  expect(count(true)).toBeGreaterThan(0);
  expect(count(true)).toBeLessThan(count(false) / 2);
});
