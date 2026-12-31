// The weather: how it is drawn, what it does to the prey, and what hedgehogs do without water.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MAX_DRY_NIGHTS, SEASON_NIGHTS, WEATHERS, averageTemperature, preyActivity } from '../src/sim/calendar';
import { endNight } from '../src/sim/game';
import { placeItem, removeItem } from '../src/model/garden';
import type { Msg } from '../src/model/messages';
import type { Actor } from '../src/sim/actor';
import { DAWN, Night, STEP } from '../src/sim/night';
import type { GameState, Weather } from '../src/model/types';
import { fakeNight, fixRandom, hog, plainGame, seedRandom } from './helpers';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('drawing the weather', () => {
  /** The weather of many seasons, night by night. */
  function seasons(years: number): { month: number; weather: Weather; dryNights: number }[] {
    seedRandom(1);
    const game = plainGame();
    return Array.from({ length: years * SEASON_NIGHTS }, () => {
      endNight(game, fakeNight([]));
      return { month: Math.floor(game.night / 3), weather: game.weather, dryNights: game.dryNights };
    });
  }

  it('has every kind, and dry spells mostly from July to September', () => {
    const all = seasons(100);
    expect(new Set(all.map((n) => n.weather))).toEqual(new Set(WEATHERS));
    const dry = (months: number[]) => {
      const nights = all.filter((n) => months.includes(n.month));
      return nights.filter((n) => n.weather === 'dry').length / nights.length;
    };
    expect(dry([3, 4, 5])).toBeGreaterThan(2 * dry([0, 1, 2]));
    expect(dry([3, 4])).toBeLessThan(0.5);
  });

  it('keeps a dry spell for two to four nights, but not over the winter', () => {
    const lengths = new Set<number>();
    let run = 0;
    let cut = false;
    for (const { month, weather, dryNights } of seasons(100)) {
      expect(dryNights > 0).toBe(weather === 'dry');
      expect(dryNights).toBeLessThanOrEqual(MAX_DRY_NIGHTS);
      if (weather === 'dry') {
        run++;
        cut ||= month === 0;
        continue;
      }
      if (run && !cut) lengths.add(run);
      run = 0;
      cut = false;
    }
    expect([...lengths].sort((a, b) => a - b)).toEqual([2, 3, 4]);
  });

  it('tells the player about the next night, unless it is mild', () => {
    const forecast = (random: number) => {
      fixRandom(random);
      const game = plainGame();
      game.night = 12; // August
      return endNight(game, fakeNight([])).forecast;
    };
    expect(forecast(0)).toEqual({ key: 'forecast', params: { weather: 'dry' } });
    expect(forecast(0.3)).toEqual({ key: 'forecast', params: { weather: 'rain' } });
    expect(forecast(0.9)).toBeNull();
  });
});

describe('what is out', () => {
  function activity(weather: Weather, colder = 0) {
    const game = plainGame();
    game.weather = weather;
    game.temperature = averageTemperature(game) - colder;
    return preyActivity(game);
  }

  it('rain brings worms and slugs, a dry night hides them', () => {
    for (const kind of ['worm', 'slug'] as const) {
      expect(activity('rain')[kind]).toBeGreaterThan(2 * activity('mild')[kind]);
      expect(activity('dry')[kind]).toBeLessThan(activity('mild')[kind] / 5);
    }
    expect(activity('dry').beetle).toBeGreaterThan(activity('mild').beetle / 2);
  });

  it('a cold night keeps insects in, and a warm one is like a usual one', () => {
    expect(activity('mild', 4).beetle).toBeLessThan(0.7 * activity('mild').beetle);
    expect(activity('mild', 4).worm).toBeGreaterThan(0.9 * activity('mild').worm);
    expect(activity('mild', -4)).toEqual(activity('mild'));
  });

  it('decides which prey a tile sends up', () => {
    seedRandom(1);
    const game = plainGame();
    removeItem(game.garden, 0, 10); // nobody comes in to eat
    for (let x = 5; x < 15; x++) placeItem(game.garden, x, 5, 'shrub');
    const none = { ...preyActivity(game), slug: 0 };
    const night = new Night(game, () => {}, none);
    const kinds = new Set<string>();
    while (!night.done) {
      night.update(STEP);
      for (const i of night.insects) kinds.add(i.kind);
    }
    expect(kinds).toEqual(new Set(['caterpillar', 'worm']));
  });
});

describe('thirst', () => {
  /** A resident in a house at 8,14, with a fence hole at 0,10 as in every new garden. */
  function play(weather: Weather, setup: (game: GameState) => void = () => {}) {
    seedRandom(2);
    const game = plainGame();
    game.weather = weather;
    placeItem(game.garden, 8, 14, 'house');
    const rec = hog({ id: 1, sex: 'f', weight: 900, nest: '8,14' });
    game.nextId = 50;
    game.hedgehogs.push(rec);
    setup(game);
    const events: Msg[] = [];
    const night = new Night(game, (m) => events.push(m));
    /** When each hedgehog was gone or in bed. */
    const ended = new Map<Actor, number>();
    while (!night.done) {
      night.update(STEP);
      for (const a of night.actors)
        if ((a.state === 'gone' || a.state === 'sleeping') && !ended.has(a)) ended.set(a, night.phase);
    }
    const resident = night.actors.find((a) => a.rec === rec)!;
    return { game, night, events: events.map((e) => e.key), resident, ended: ended.get(resident)! };
  }

  it('makes a hedgehog leave before dawn on a dry night without water, but it keeps its nest', () => {
    const { events, resident, ended } = play('dry', (game) => {
      game.hedgehogs[0].thirst = 0.4;
    });
    expect(events).toContain('thirstyLeft');
    expect(ended).toBeLessThan(DAWN);
    expect(resident).toMatchObject({ state: 'gone', leftThirsty: true });
    expect(resident.rec.nest).toBe('8,14');
  });

  it.each(['mild', 'rain'] as const)('lets nobody leave thirsty on a night with %s weather', (weather) => {
    const { events, resident } = play(weather);
    expect(events).not.toContain('thirstyLeft');
    expect(resident).toMatchObject({ state: 'gone', leftThirsty: false }); // it only moved on
  });

  it('is no problem with a dish of water', () => {
    const { events, resident } = play('dry', ({ garden }) => placeItem(garden, 12, 12, 'water'));
    expect(events).not.toContain('thirstyLeft');
    expect(resident).toMatchObject({ drank: true, leftThirsty: false });
  });

  it('sends a resident to bed early if there is no way out', () => {
    const { events, resident, ended } = play('dry', ({ garden }) => removeItem(garden, 0, 10));
    expect(events).toContain('thirstyHome');
    expect(resident.state).toBe('sleeping');
    expect(ended).toBeLessThan(DAWN);
  });

  it('sends a mother home early together with her young', () => {
    const { night, events, resident } = play('dry', (game) => {
      for (const id of [2, 3])
        game.hedgehogs.push(hog({ id, weight: 200, nest: '8,14', hoglet: true, winters: 0, mother: 1 }));
      removeItem(game.garden, 0, 10);
    });
    expect(events.filter((k) => k === 'thirstyHome')).toHaveLength(1);
    const family = [resident, ...night.actors.filter((a) => a.rec.mother === 1)];
    expect(family).toHaveLength(3);
    for (const a of family)
      expect(a).toMatchObject({ state: 'sleeping', goingHome: true, leavesGarden: false, leftThirsty: true });
  });

  it('does not let a mother without a nest move in where she found no water', () => {
    const { events, resident } = play('dry', (game) => {
      game.hedgehogs[0].nest = null; // the player removed her house; another one is free
      game.hedgehogs[0].visits = 5;
      for (const id of [2, 3]) game.hedgehogs.push(hog({ id, weight: 200, hoglet: true, winters: 0, mother: 1 }));
    });
    expect(events).toContain('thirstyHome');
    expect(resident).toMatchObject({ leftThirsty: true, newResident: false });
    expect(resident.rec.nest).toBeNull();
  });
});
