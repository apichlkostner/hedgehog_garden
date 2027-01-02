// Age, build, the winter goal, and what hunger and thirst do to a hedgehog.
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  FRAME_SPREAD,
  HUNGRY,
  THIRSTY,
  VERY_HUNGRY,
  buildOf,
  dehydration,
  foodElsewhere,
  foodNeed,
  hibernationWeight,
  hungerFromWeight,
  inheritedFrame,
  newHedgehog,
  waterNeed,
} from '../src/model/hedgehog';
import { placeItem } from '../src/model/garden';
import { endNight } from '../src/sim/game';
import { discharge } from '../src/sim/illness';
import { STEP, Night } from '../src/sim/night';
import { type ActorResult, fakeNight, fixRandom, hog, plainGame, seedRandom } from './helpers';
import type { GameState, HedgehogRecord } from '../src/model/types';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('the winter goal', () => {
  it('is 500 g for all young of this year, whatever their build', () => {
    for (const frame of [0.85, 1, 1.15]) expect(hibernationWeight(hog({ winters: 0, frame }))).toBe(500);
  });

  it('grows with the age until the third autumn, and with the build', () => {
    expect([1, 2, 3, 9].map((winters) => hibernationWeight(hog({ winters })))).toEqual([750, 950, 950, 950]);
    expect(hibernationWeight(hog({ winters: 2, frame: 1.1 }))).toBe(1045);
    expect(hibernationWeight(hog({ winters: 2, frame: 0.9 }))).toBe(855);
  });

  it('lets a large hedgehog find more food elsewhere than a small one', () => {
    expect(foodElsewhere(hog({ frame: 1.1 }))).toBeGreaterThan(foodElsewhere(hog({ frame: 0.9 })));
  });

  it('makes everyone a year older after the winter', () => {
    const game = plainGame();
    game.night = 23;
    const young = hog({ winters: 0, weight: 700 });
    const old = hog({ winters: 3, weight: 1200 });
    game.hedgehogs.push(young, old);
    endNight(game, fakeNight([]));
    expect([young.winters, old.winters]).toEqual([1, 4]);
  });
});

describe('the build', () => {
  it('stays in its range and has a word', () => {
    seedRandom(1);
    const frames = Array.from({ length: 500 }, () => newHedgehog(plainGame()).frame);
    expect(Math.min(...frames)).toBeGreaterThanOrEqual(1 - FRAME_SPREAD);
    expect(Math.max(...frames)).toBeLessThanOrEqual(1 + FRAME_SPREAD);
    expect([0.9, 1, 1.1].map((frame) => buildOf(hog({ frame })))).toEqual(['small', 'medium', 'large']);
  });

  it('comes half from the parents, in equal shares', () => {
    fixRandom(0.5); // the other half is average
    expect(inheritedFrame(hog({ frame: 1.1 }), hog({ frame: 1 }))).toBeCloseTo(1.025);
  });
});

describe('hunger', () => {
  it('is greater at dusk for one far below its goal, but not for a hoglet or a heavy one', () => {
    expect(hungerFromWeight(hog({ weight: 375 }))).toBeCloseTo(0.2);
    expect(hungerFromWeight(hog({ weight: 900 }))).toBe(0);
    expect(hungerFromWeight(hog({ weight: 150, winters: 0, hoglet: true }))).toBe(0);
  });

  it('is what a night starts with, and a large hedgehog gets less full from an insect', () => {
    const start = (over: Partial<HedgehogRecord>): number => {
      seedRandom(3);
      const game = plainGame();
      placeItem(game.garden, 8, 14, 'house');
      const h = hog({ nest: '8,14', ...over });
      game.hedgehogs.push(h);
      return new Night(game).actors.find((a) => a.rec === h)!.hunger;
    };
    expect(start({ weight: 375 })).toBeCloseTo(start({ weight: 750 }) + 0.2);

    const afterOneInsect = (frame: number): number => {
      seedRandom(3);
      const game = plainGame();
      placeItem(game.garden, 8, 14, 'house');
      const h = hog({ nest: '8,14', weight: 1200, frame });
      game.hedgehogs.push(h);
      const night = new Night(game);
      const a = night.actors.find((o) => o.rec === h)!;
      while (!a.ate && !night.done) night.update(STEP);
      expect(a.ate).toBe(1);
      return a.hunger;
    };
    expect(afterOneInsect(1.15)).toBeGreaterThan(afterOneInsect(0.85));
  });

  it('changes its word where the behaviour changes', () => {
    expect([HUNGRY, HUNGRY + 0.01, VERY_HUNGRY + 0.01].map(foodNeed)).toEqual([0, 1, 2]);
    expect([THIRSTY, THIRSTY + 0.01, 1].map(waterNeed)).toEqual([0, 1, 2]);
  });
});

describe('thirst', () => {
  /** The morning after a night in which this hedgehog was here and got as thirsty as given. */
  function morning(
    weather: GameState['weather'],
    thirst: number,
    over: Partial<HedgehogRecord> = {},
    night: Partial<ActorResult> = {},
  ) {
    const game = plainGame();
    game.weather = weather;
    const h = hog({ weight: 800, ...over });
    game.hedgehogs.push(h);
    endNight(game, fakeNight([[h, { thirst, ...night }]]));
    return h;
  }

  it('lasts only after a dry night, and less if the hedgehog was elsewhere too', () => {
    expect(morning('dry', 0.9).thirst).toBeCloseTo(0.9);
    expect(morning('dry', 0.9, {}, { elsewhere: 0.5 }).thirst).toBeCloseTo(0.63);
    for (const weather of ['mild', 'rain'] as const) expect(morning(weather, 0.9).thirst).toBe(0);
  });

  it('costs weight and defence when it is great, and nothing when it is small', () => {
    expect(morning('dry', 1).weight).toBe(morning('dry', 0.5).weight - 64);
    expect(dehydration(hog({ thirst: 0.6 }))).toBe(0);
    expect(morning('dry', 1, { worms: 0.4 }).worms).toBeGreaterThan(morning('dry', 0.5, { worms: 0.4 }).worms);
  });

  it('is gone if the hedgehog drank here or was rescued', () => {
    expect(morning('dry', 0.9, {}, { drank: true }).thirst).toBe(0);
    expect(morning('dry', 0.9, {}, { rescued: 'pond' }).thirst).toBe(0);
  });

  it('stays great for one that gave up on the garden, and greatest for one that went to bed without water', () => {
    const left = morning('dry', 1, {}, { leftThirsty: true, leavesGarden: true }).thirst;
    expect(left).toBeGreaterThan(0.8);
    expect(left).toBeLessThan(1);
    expect(morning('dry', 1, {}, { leftThirsty: true }).thirst).toBe(1);
  });

  it('is gone in spring and after the rescue centre', () => {
    const game = plainGame();
    Object.assign(game, { night: 23, weather: 'dry' });
    const h = hog({ weight: 1200 });
    game.hedgehogs.push(h);
    endNight(game, fakeNight([[h, { thirst: 1 }]]));
    expect(h.thirst).toBe(0);
    const back = hog({ thirst: 1, awayNights: 1 });
    discharge(back);
    expect(back.thirst).toBe(0);
  });

  it('is quenched by milk', () => {
    const game = plainGame();
    game.weather = 'dry';
    const mother = hog({ sex: 'f', weight: 900 });
    const young = hog({ winters: 0, hoglet: true, weight: 200, mother: mother.id });
    game.hedgehogs.push(mother, young);
    endNight(
      game,
      fakeNight([
        [mother, { thirst: 1 }],
        [young, { thirst: 1 }],
      ]),
    );
    expect([mother.thirst, young.thirst]).toEqual([1, 0]);
  });

  it('is still there the next evening, until the hedgehog drinks', () => {
    seedRandom(2);
    const game = plainGame();
    placeItem(game.garden, 8, 14, 'house');
    placeItem(game.garden, 10, 14, 'water');
    const h = hog({ nest: '8,14', thirst: 0.5 });
    game.hedgehogs.push(h);
    game.nextId = 5000;
    const night = new Night(game, () => {});
    const a = night.actors.find((o) => o.rec === h)!;
    expect(a.thirst).toBeGreaterThanOrEqual(0.7);
    while (!night.done) night.update(STEP);
    expect(a.drank).toBe(true);
  });
});

describe('June and July', () => {
  it('cost a grown male more than a female or a young one', () => {
    const lost = (night: number, over: Partial<HedgehogRecord>): number => {
      const game = plainGame();
      Object.assign(game, { night, temperature: 10 });
      const h = hog({ weight: 480, ...over });
      game.hedgehogs.push(h);
      endNight(game, fakeNight([[h, {}]]));
      return 480 - h.weight;
    };
    const [MAY, JULY] = [3, 9];
    expect(lost(JULY, { sex: 'm' })).toBeGreaterThan(lost(JULY, { sex: 'f' }));
    expect(lost(MAY, { sex: 'm' })).toBe(lost(MAY, { sex: 'f' }));
    expect(lost(JULY, { sex: 'm', winters: 0 })).toBe(lost(JULY, { sex: 'f', winters: 0 }));
  });
});
