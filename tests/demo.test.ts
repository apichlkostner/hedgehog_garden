// Demo mode: reading the URL and building the same garden every time.
import { describe, expect, it } from 'vitest';
import { demoGame, demoGuests, demoSleepers, openDemo, readDemo, withSeed } from '../src/dev/demo';
import { SEASON_NIGHTS, preyActivity, monthIndex } from '../src/sim/calendar';
import { ITEMS, def, findTiles, isSafe, parseKey, tileAt } from '../src/model/garden';
import { familyOf } from '../src/model/kinship';
import { exportText, parseImport } from '../src/sim/saves';
import { GUESTS } from '../src/sim/guest';
import { Night, STEP } from '../src/sim/night';

describe('readDemo', () => {
  it('is off without the demo parameter', () => {
    expect(readDemo('')).toBeNull();
    expect(readDemo('?night=0.4&seed=2')).toBeNull();
  });

  it('shows the day with seed 1 by default', () => {
    expect(readDemo('?demo')).toEqual({
      seed: 1,
      night: null,
      steep: false,
      dangers: false,
      full: false,
      family: false,
      courtship: false,
      album: false,
      ill: false,
      guests: false,
      month: null,
      weather: 'mild',
      winter: null,
    });
  });

  it('reads the night and the seed', () => {
    expect(readDemo('?demo&night=0.4&seed=7')).toEqual({
      seed: 7,
      night: 0.4,
      steep: false,
      dangers: false,
      full: false,
      family: false,
      courtship: false,
      album: false,
      ill: false,
      guests: false,
      month: null,
      weather: 'mild',
      winter: null,
    });
    expect(readDemo('?demo&night=0')).toEqual({
      seed: 1,
      night: 0,
      steep: false,
      dangers: false,
      full: false,
      family: false,
      courtship: false,
      album: false,
      ill: false,
      guests: false,
      month: null,
      weather: 'mild',
      winter: null,
    });
  });

  it('reads the steep pond', () => {
    expect(readDemo('?demo&steep')).toEqual({
      seed: 1,
      night: null,
      steep: true,
      dangers: false,
      full: false,
      family: false,
      courtship: false,
      album: false,
      ill: false,
      guests: false,
      month: null,
      weather: 'mild',
      winter: null,
    });
  });

  it('reads the full garden', () => {
    expect(readDemo('?demo&full')!.full).toBe(true);
  });

  it('reads the ill hedgehogs', () => {
    expect(readDemo('?demo&ill')!.ill).toBe(true);
  });

  it('reads the passing animals', () => {
    expect(readDemo('?demo&guests')!.guests).toBe(true);
  });

  it.each(['1', '-0.1', 'abc', ''])('rejects night=%s', (v) => {
    expect(() => readDemo(`?demo&night=${v}`)).toThrow('night');
  });

  it('reads the month', () => {
    expect(readDemo('?demo&month=10')!.month).toBe(10);
  });

  it.each(['3', '13', '4.5', 'abc', ''])('rejects month=%s', (v) => {
    expect(() => readDemo(`?demo&month=${v}`)).toThrow('month');
  });

  it('reads how far the winter is', () => {
    expect(readDemo('?demo&winter=0.55')!.winter).toBe(0.55);
  });

  it.each(['1', '-0.1', 'abc', ''])('rejects winter=%s', (v) => {
    expect(() => readDemo(`?demo&winter=${v}`)).toThrow('winter');
  });

  it.each(['1.5', 'abc', ''])('rejects seed=%s', (v) => {
    expect(() => readDemo(`?demo&seed=${v}`)).toThrow('seed');
  });
});

describe('demoGame', () => {
  const demo = (seed: number) => demoGame({ seed, steep: false, dangers: false, family: false });

  it('keeps the dangers of a new garden only when asked', () => {
    const open = (dangers: boolean) => {
      const { garden } = demoGame({ seed: 1, steep: false, dangers, family: false });
      return (
        findTiles(garden, (t) => t.type === 'pellets').length +
        findTiles(garden, () => true).filter(({ x, y }) => !isSafe(garden, x, y)).length
      );
    };
    expect(open(false)).toBe(0);
    expect(open(true)).toBe(6); // light well, two tiles of stairs, mower, slug pellets twice
  });

  it('starts in the month it is asked for, and on the last night for the winter', () => {
    const month = (month: number | null) =>
      monthIndex(demoGame({ seed: 1, steep: false, dangers: false, family: false, month }));
    expect([null, 4, 10, 11, 12].map(month)).toEqual([0, 0, 6, 7, 7]);
    expect(demoGame({ seed: 1, steep: false, dangers: false, family: false, month: 12 }).night).toBe(SEASON_NIGHTS - 1);
  });

  it('contains every item', () => {
    const types = new Set(demo(1).garden.tiles.map((t) => t.type));
    for (const item of Object.keys(ITEMS)) expect(types).toContain(item);
  });

  it('gives the same garden for the same seed, and another for another seed', () => {
    expect(demo(3)).toEqual(demo(3));
    expect(demo(3)).not.toEqual(demo(4));
  });

  it('has a safe pond, unless it is asked for a steep one', () => {
    expect(isSafe(demo(1).garden, 16, 10)).toBe(true);
    expect(isSafe(demoGame({ seed: 1, steep: true, dangers: false, family: false }).garden, 16, 10)).toBe(false);
  });
});

it('has a passing animal of every kind and coat, resting where it would rest', () => {
  const { garden } = demoGame({ seed: 1, steep: false, dangers: false, family: false });
  const all = demoGuests(null);
  for (const [kind, { coats, restsOn }] of Object.entries(GUESTS)) {
    const some = all.filter((a) => a.kind === kind);
    expect(new Set(some.map((a) => a.coat))).toEqual(new Set(Array(coats).keys()));
    for (const { x, y, seat, up, state } of some) {
      if (up > 0 && state !== 'leave' && !seat) continue; // on its way along the fence
      const places = seat ? ['birdfeeder'] : restsOn;
      expect(places).toContain(tileAt(garden, Math.floor(x), Math.floor(y))!.type);
    }
  }
  const birds = (night: number): number => demoGuests(night).filter((a) => a.kind === 'blackbird').length;
  expect([birds(0.1), birds(0.4), birds(0.9)]).toEqual([3, 0, 3]); // in the twilight one of them sings
  const singer = demoGuests(0.1).find((a) => a.sings)!;
  expect(tileAt(garden, Math.floor(singer.x), Math.floor(singer.y))!.type).toBe('house');
});

it('lets its sleepers lie in real nests', () => {
  const { garden } = demoGame({ seed: 1, steep: false, dangers: false, family: false });
  expect(demoSleepers.map(({ nest }) => !!def(tileAt(garden, ...parseKey(nest))!.type).nest)).toEqual([
    true,
    true,
    true,
  ]);
});

it('shows the weather it is asked for', () => {
  expect(demoGame(readDemo('?demo&weather=rain')!).weather).toBe('rain');
  expect(demoGame(readDemo('?demo&weather=dry')!)).toMatchObject({ weather: 'dry', dryNights: 1 });
  expect(() => readDemo('?demo&weather=fog')).toThrow();
});

describe('the family demo', () => {
  it('stops where the mother has just fallen in, and the drone then finds her hoglets', () => {
    const demo = openDemo('?demo&family')!;
    const game = demoGame(demo);
    withSeed(demo.seed, () => {
      // as showDemoNight() in main.ts plays it
      const night = new Night(game, () => {}, preyActivity(game));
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

it('stops with &courtship where a male circles a female, whatever the seed', () => {
  for (const seed of [1, 2]) {
    const demo = openDemo(`?demo&courtship&seed=${seed}`)!;
    const game = demoGame(demo);
    const night = withSeed(demo.seed, () => {
      const running = new Night(game, () => {}, preyActivity(game));
      while (running.phase < demo.night!) running.update(STEP);
      return running;
    });
    expect(night.actors.map(({ state }) => state).sort()).toEqual(['courted', 'courting']);
  }
});

it('has a family of three generations for &album', () => {
  const game = demoGame({ seed: 1, steep: false, dangers: false, family: false, album: true });
  const grandchild = game.hedgehogs.find(({ hoglet }) => hoglet)!;
  const { mothersSide, fathersSide, siblings } = familyOf(game, grandchild);
  expect([mothersSide.mother, mothersSide.father, fathersSide.parent]).not.toContain(null);
  expect(siblings.length).toBeGreaterThan(0);
  expect(parseImport(exportText(game))).not.toBeNull();
});
