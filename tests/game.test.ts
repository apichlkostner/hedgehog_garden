import { afterEach, describe, expect, it, vi } from 'vitest';
import { endNight } from '../src/sim/game';
import { insectCapacity, placeItem, tileAt } from '../src/model/garden';
import { nightlyLoss } from '../src/model/hedgehog';
import { TRAIT } from '../src/model/character';
import { SEASON_NIGHTS } from '../src/sim/calendar';
import type { GameState, HedgehogRecord } from '../src/model/types';
import { fakeNight, fixRandom, hog, plainGame } from './helpers';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('endNight: weight', () => {
  /** A game in which the running night has the given temperature. */
  function at(temperature: number, ...hogs: HedgehogRecord[]): GameState {
    const game = plainGame();
    game.temperature = temperature;
    game.hedgehogs.push(...hogs);
    return game;
  }

  it('adds 25 g per bug and 60 g per bowl, minus what the night costs', () => {
    const h = hog({ weight: 1000 });
    endNight(at(10, h), fakeNight([[h, { ate: 3, bowls: 1 }]]));
    expect(h.weight).toBe(1000 + 75 + 60 - 90);
    expect(h.last).toEqual({ ate: 3, bowls: 1, drank: false, delta: 45 });
    expect(h.visits).toBe(1);
  });

  it('gives a light hedgehog more from the same food than a heavy one', () => {
    const light = hog({ weight: 500 });
    const heavy = hog({ weight: 1400 });
    endNight(
      at(10, light, heavy),
      fakeNight([
        [light, { ate: 4 }],
        [heavy, { ate: 4 }],
      ]),
    );
    expect(light.last!.delta).toBeGreaterThan(0);
    expect(heavy.last!.delta).toBeLessThan(0);
  });

  it('keeps weight between 100 g and 1500 g', () => {
    const fat = hog({ weight: 1495 });
    const thin = hog({ weight: 105 });
    endNight(
      at(10, fat, thin),
      fakeNight([
        [fat, { ate: 10 }],
        [thin, {}],
      ]),
    );
    expect(fat.weight).toBe(1500);
    expect(thin.weight).toBe(100);
  });

  it('keeps an absent hedgehog at nine tenths of its goal within 10 g on a night of 10 °C and clears its last visit', () => {
    for (const [r, delta] of [
      [0, -10],
      [0.5, 0],
      [0.999, 10],
    ] as const) {
      fixRandom(r);
      const h = hog({ weight: 675, last: { ate: 1, bowls: 0, drank: false, delta: -7 } });
      endNight(at(10, h), fakeNight([]));
      expect(h.weight).toBe(675 + delta);
      expect(h.last).toBeNull();
    }
  });

  it('lets absent hedgehogs lose weight when they are heavy, and gain when they are light', () => {
    fixRandom(0.5);
    const light = hog({ weight: 400 });
    const heavy = hog({ weight: 1300 });
    endNight(at(10, light, heavy), fakeNight([]));
    expect(light.weight).toBeGreaterThan(400);
    expect(heavy.weight).toBeLessThan(1300);
  });

  it('gives a hoglet below 300 g milk, if its mother is there', () => {
    const mum = hog({ sex: 'f', weight: 900 });
    const [nursed, weaned, alone] = [
      [299, mum.id],
      [300, mum.id],
      [299, 1],
    ].map(([weight, mother]) => hog({ weight, mother, hoglet: true, winters: 0, nest: '8,8' }));
    endNight(
      at(10, mum, nursed, weaned, alone),
      fakeNight([
        [mum, {}],
        [nursed, {}],
        [weaned, {}],
        [alone, {}],
      ]),
    );
    const loss = Math.round(nightlyLoss(299, 10));
    expect(nursed.last!.delta).toBe(85 - loss);
    expect(alone.last!.delta).toBe(-loss);
    expect(weaned.last!.delta).toBeLessThan(0);
  });

  it('lets a hoglet that reaches 450 g grow up and leave the nest', () => {
    const game = plainGame();
    const h = hog({ weight: 440, hoglet: true, nest: '8,14' });
    game.hedgehogs.push(h);
    const report = endNight(game, fakeNight([[h, { ate: 3 }]]));
    expect(h).toMatchObject({ weight: 455, hoglet: false, nest: null });
    expect(report.lines).toContainEqual({ key: 'grownUp', params: { name: h.name, weight: 455 } });
  });
});

describe('nightlyLoss', () => {
  it('is 90 g for 1,000 g at 10 °C', () => {
    expect(nightlyLoss(1000, 10)).toBeCloseTo(90);
  });

  it('is larger for a heavy hedgehog, but a smaller share of its weight', () => {
    expect(nightlyLoss(1200, 10)).toBeGreaterThan(nightlyLoss(300, 10));
    expect(nightlyLoss(1200, 10) / 1200).toBeLessThan(nightlyLoss(300, 10) / 300);
  });

  it('is higher for young of this year, but only above 500 g', () => {
    expect(nightlyLoss(400, 10, true)).toBe(nightlyLoss(400, 10));
    expect(nightlyLoss(750, 10, true)).toBeCloseTo(1.5 * nightlyLoss(750, 10));
  });

  it('grows in step with the gap to the body temperature of 35 °C', () => {
    expect(nightlyLoss(800, 5) / nightlyLoss(800, 20)).toBeCloseTo(30 / 15);
  });
});

describe('night temperature', () => {
  /** The temperature drawn after the given night of the season. */
  function next(night: number, random: number): number {
    fixRandom(random);
    const game = plainGame();
    game.night = night;
    endNight(game, fakeNight([]));
    return game.temperature;
  }

  it('starts at the average of April', () => {
    expect(plainGame().temperature).toBe(4);
  });

  it('lies within 4 °C of the average of the month', () => {
    expect([0, 0.5, 0.999].map((r) => next(9, r))).toEqual([10, 14, 18]); // July
  });

  it('follows the month of the coming night', () => {
    expect(next(1, 0.5)).toBe(4); // still April
    expect(next(2, 0.5)).toBe(8); // on to May
    expect(next(23, 0.5)).toBe(4); // November is over: April of the next year
  });
});

describe('endNight: coins', () => {
  it('pays only 1 for a hedgehog that left thirsty, however much it ate', () => {
    const game = plainGame();
    const { coins } = endNight(
      game,
      fakeNight([
        [hog(), { hunger: 0.1, leftThirsty: true }],
        [hog(), { hunger: 0.1 }],
      ]),
    );
    expect(coins).toBe(1 + 4);
  });

  it('pays 2 per visit, 2 more for a full hedgehog and 1 for a drink', () => {
    const game = plainGame();
    const hungry = hog();
    const full = hog();
    game.hedgehogs.push(hungry, full);
    const report = endNight(
      game,
      fakeNight([
        [hungry, { hunger: 0.6 }],
        [full, { hunger: 0.3, drank: true }],
      ]),
    );
    expect(report.coins).toBe(2 + 5);
    expect(game.coins).toBe(60 + 7);
  });

  it('pays 8 when a hedgehog moves in and reports it', () => {
    const game = plainGame();
    placeItem(game.garden, 8, 14, 'house');
    const h = hog({ nest: '8,14' });
    game.hedgehogs.push(h);
    const report = endNight(game, fakeNight([[h, { newResident: true }]]));
    expect(report.coins).toBe(2 + 8);
    expect(report.lines).toContainEqual({ key: 'movedIn', params: { name: h.name, item: 'house' } });
  });

  it('counts the night', () => {
    const game = plainGame();
    const report = endNight(game, fakeNight([]));
    expect(game.night).toBe(1);
    expect(report.night).toBe(1);
    expect(report.seasonEnd).toBeNull();
  });
});

describe('endNight: rescue by drone', () => {
  it('costs 15 coins per hedgehog, which brings none itself, and sends it away for a month', () => {
    const game = plainGame();
    const [a, b, c] = [hog({ name: 'A', nest: '8,8' }), hog({ name: 'B' }), hog({ name: 'C' })];
    game.hedgehogs.push(a, b, c);
    game.coins = 100;
    game.knownAccidents = ['pond'];
    const rep = endNight(
      game,
      fakeNight([
        [a, { rescued: 'pond', hunger: 0 }],
        [b, { rescued: 'pond' }],
        [c, {}],
      ]),
    );
    expect(rep.coins).toBe(2); // only for C's visit
    expect(game.coins).toBe(100 + 2 - 30);
    expect(rep.lines).toContainEqual({ key: 'droneRescue', params: { names: ['A', 'B'], coins: 30, danger: 'pond' } });
    expect([a, b, c].map((r) => r.awayNights)).toEqual([3, 3, 0]);
    expect(a.nest).toBe('8,8');
  });

  it('is free in the first night with an accident at a danger, also for the young, and never again', () => {
    const game = plainGame();
    const mum = hog({ name: 'Mum', sex: 'f', nest: '8,8' });
    const young = hog({ name: 'A', weight: 200, hoglet: true, mother: mum.id, nest: '8,8' });
    const other = hog({ name: 'B' });
    game.hedgehogs.push(mum, young, other);
    game.coins = 100;
    const first = endNight(
      game,
      fakeNight([
        [mum, { rescued: 'pond' }],
        [young, { rescued: 'nest' }],
        [other, { rescued: 'pond' }],
      ]),
    );
    expect(game.coins).toBe(100);
    expect(first.lines).toEqual([
      { key: 'droneRescue', params: { names: ['Mum', 'B'], coins: 0, danger: 'pond', nextCost: 15 } },
      { key: 'youngRescue', params: { mother: 'Mum', names: ['A'], coins: 0, free: true } },
    ]);
    expect(game.knownAccidents).toEqual(['pond']);

    endNight(game, fakeNight([[other, { rescued: 'pond' }]]));
    expect(game.coins).toBe(85);
    endNight(game, fakeNight([[other, { rescued: 'mower' }]])); // another danger
    expect(game.coins).toBe(85);
    expect(game.knownAccidents).toEqual(['pond', 'mower']);
  });

  it('is free only at the danger that is new, when there are accidents at two in one night', () => {
    const game = plainGame();
    const [mum, other] = [hog({ name: 'Mum', sex: 'f', nest: '8,8' }), hog({ name: 'B' })];
    const young = hog({ name: 'A', weight: 200, hoglet: true, mother: mum.id, nest: '8,8' });
    game.hedgehogs.push(mum, young, other);
    game.coins = 100;
    game.knownAccidents = ['pond'];
    const { lines } = endNight(
      game,
      fakeNight([
        [mum, { rescued: 'pond' }],
        [young, { rescued: 'nest' }],
        [other, { rescued: 'mower' }],
      ]),
    );
    expect(lines).toEqual([
      { key: 'droneRescue', params: { names: ['Mum'], coins: 15, danger: 'pond' } },
      { key: 'droneRescue', params: { names: ['B'], coins: 0, danger: 'mower', nextCost: 15 } },
      { key: 'youngRescue', params: { mother: 'Mum', names: ['A'], coins: 15 } },
    ]);
    expect(game.coins).toBe(70);
  });

  it('takes no more coins than there are, counting those of the night', () => {
    const game = plainGame();
    const [a, b] = [hog(), hog()];
    game.hedgehogs.push(a, b);
    game.coins = 5;
    game.knownAccidents = ['pond'];
    const rep = endNight(
      game,
      fakeNight([
        [a, { rescued: 'pond' }],
        [b, {}],
      ]),
    );
    expect(game.coins).toBe(0);
    expect(rep.lines).toContainEqual({ key: 'droneRescue', params: { names: ['Test'], coins: 7, danger: 'pond' } });
  });

  it('brings the hedgehog back after three nights, with the same weight', () => {
    const game = plainGame();
    const r = hog({ weight: 500, awayNights: 3 });
    game.hedgehogs.push(r);
    const back = [1, 2, 3].map(() => endNight(game, fakeNight([])).lines.some((l) => l.key === 'backAgain'));
    expect(back).toEqual([false, false, true]);
    expect(r).toMatchObject({ awayNights: 0, weight: 500 });
  });

  it("charges one more flight for a mother's young, also if they had not come out yet", () => {
    const game = plainGame();
    const mum = hog({ name: 'Mum', sex: 'f', nest: '8,8' });
    const [a, b] = ['A', 'B'].map((name) => hog({ name, weight: 200, hoglet: true, mother: mum.id, nest: '8,8' }));
    game.hedgehogs.push(mum, a, b);
    game.coins = 100;
    game.knownAccidents = ['pond'];
    const rep = endNight(
      game,
      fakeNight([
        [mum, { rescued: 'pond' }],
        [a, { rescued: 'nest' }],
        [b, { rescued: 'nest', appeared: false }],
      ]),
    );
    expect(game.coins).toBe(100 - 15 - 15);
    expect(rep.lines).toEqual([
      { key: 'droneRescue', params: { names: ['Mum'], coins: 15, danger: 'pond' } },
      { key: 'youngRescue', params: { mother: 'Mum', names: ['A', 'B'], coins: 15 } },
    ]);
    expect([mum, a, b].map((r) => r.awayNights)).toEqual([3, 3, 3]);
    expect(b.visits).toBe(0);
  });

  it('brings mother and young back together, the young no longer in need of nursing', () => {
    const game = plainGame();
    const mum = hog({ name: 'Mum', sex: 'f', nest: '8,8', awayNights: 1 });
    const young = hog({ name: 'A', weight: 200, hoglet: true, mother: mum.id, nest: '8,8', awayNights: 1 });
    game.hedgehogs.push(mum, young);
    const rep = endNight(game, fakeNight([]));
    expect(rep.lines).toEqual([{ key: 'allBackAgain', params: { names: ['Mum', 'A'] } }]);
    expect(young).toMatchObject({ weight: 300, nest: '8,8', hoglet: true, awayNights: 0 });
  });

  // The hoglet fell in one or two nights earlier. With one night left it would be back this morning.
  it.each([2, 1])('keeps a hoglet with %i nights left at the centre until its mother is back', (left) => {
    const game = plainGame();
    const mum = hog({ name: 'Mum', sex: 'f', nest: '8,8' });
    const young = hog({ name: 'A', weight: 250, hoglet: true, mother: mum.id, nest: '8,8', awayNights: left });
    const other = hog({ name: 'B', awayNights: 2 });
    game.hedgehogs.push(mum, young, other);
    const rep = endNight(game, fakeNight([[mum, { rescued: 'pond' }]]));
    expect(rep.lines.map((l) => l.key)).toEqual(['droneRescue']); // no second flight, nobody is back
    expect([mum, young, other].map((r) => r.awayNights)).toEqual([3, 3, 1]);
  });

  it('forgets the last visit of hoglets that go or stay with their mother without having come out', () => {
    const game = plainGame();
    const last = { ate: 2, bowls: 0, drank: false, delta: 61 };
    const mum = hog({ name: 'Mum', sex: 'f', nest: '8,8' });
    const inNest = hog({ weight: 200, hoglet: true, mother: mum.id, nest: '8,8', last });
    const atCentre = hog({ weight: 200, hoglet: true, mother: mum.id, nest: '8,8', awayNights: 2, last });
    game.hedgehogs.push(mum, inNest, atCentre);
    endNight(
      game,
      fakeNight([
        [mum, { rescued: 'pond', ate: 1 }],
        [inNest, { rescued: 'nest', appeared: false }],
      ]),
    );
    expect(mum.last).toMatchObject({ ate: 1 });
    expect([inNest, atCentre].map((r) => r.last)).toEqual([null, null]);
  });

  it("gives a heavy hoglet at the centre no claim to its mother's nest after the winter", () => {
    const game = plainGame();
    game.night = 23;
    const mum = hog({ name: 'Mum', sex: 'f', weight: 1000, nest: '8,14' });
    const young = hog({ name: 'A', weight: 445, hoglet: true, mother: mum.id, nest: '8,14' });
    game.hedgehogs.push(mum, young);
    const { seasonEnd } = endNight(
      game,
      fakeNight([
        [mum, { rescued: 'pond' }],
        [young, { rescued: 'nest', ate: 15, bowls: 4 }],
      ]),
    );
    expect(seasonEnd!.ready.map((h) => h.name)).toEqual(['Mum', 'A']);
    expect(young).toMatchObject({ hoglet: false, nest: null });
    expect(mum.nest).toBe('8,14');
  });

  it('lets a hoglet grow up only after it is back', () => {
    const game = plainGame();
    const r = hog({ weight: 460, hoglet: true, nest: '8,8', awayNights: 2 });
    game.hedgehogs.push(r);
    expect(endNight(game, fakeNight([])).lines).toEqual([]);
    expect(r).toMatchObject({ hoglet: true, nest: '8,8' });
    expect(endNight(game, fakeNight([])).lines.map((l) => l.key)).toEqual(['backAgain', 'grownUp']);
  });

  it('ends with the winter', () => {
    const game = plainGame();
    game.night = 23;
    const r = hog({ weight: 700 });
    game.hedgehogs.push(r);
    endNight(game, fakeNight([[r, { rescued: 'pond' }]]));
    expect(game).toMatchObject({ night: 0, year: 2 });
    expect(r.awayNights).toBe(0);
  });
});

describe('endNight: litters', () => {
  /** A game in August (night 12) with a well-fed mother in a hedgehog house at 8,14. */
  function august(over: Parameters<typeof hog>[0] = {}): Record<'mum' | 'dad', HedgehogRecord> & { game: GameState } {
    const game = plainGame();
    game.night = 12;
    game.temperature = 10;
    placeItem(game.garden, 8, 14, 'house');
    const dad = hog({ name: 'Dad', traits: [TRAIT.standsFirm, TRAIT.persistent] });
    const mum = hog({ sex: 'f', weight: 1000, nest: '8,14', mate: { id: dad.id, night: 0 }, ...over });
    game.hedgehogs.push(mum);
    game.former.push({ ...dad, leftYear: 1 }); // out of the way, but still the father
    return { game, mum, dad };
  }

  it('gives a well-fed mother in a house a litter in August', () => {
    fixRandom(0); // litter check passes; 2 hoglets of 120 g
    const { game, mum, dad } = august();
    const report = endNight(game, fakeNight([[mum, { ate: 4 }]])); // 100 g eaten, 90 g burned
    expect(mum).toMatchObject({ hadLitter: true, weight: 1000 + 10 - 120 });
    const hoglets = game.hedgehogs.filter((h) => h.mother === mum.id);
    expect(hoglets).toHaveLength(2);
    for (const h of hoglets) {
      expect(h).toMatchObject({ hoglet: true, winters: 0, nest: '8,14', weight: 120, father: dad.id, weights: [120] });
    }
    expect(report.lines).toContainEqual({
      key: 'litter',
      params: { mother: mum.name, father: 'Dad', names: hoglets.map((h) => h.name) },
    });
  });

  it('pays 5 coins per hoglet', () => {
    fixRandom(0);
    expect(endNight(august().game, fakeNight([])).coins).toBe(2 * 5);
  });

  // The litter check passes when the random number is below the month's chance.
  it.each([
    ['April', 0, 0],
    ['May', 3, 0],
    ['June', 6, 0.03],
    ['July', 9, 0.06],
    ['August', 12, 0.35],
    ['September', 15, 0.35],
    ['October', 18, 0],
    ['November', 21, 0],
  ])('has the right chance in %s', (_, night, chance) => {
    const litterAt = (random: number): boolean => {
      vi.restoreAllMocks();
      fixRandom(random);
      const { game, mum } = august();
      game.night = night;
      endNight(game, fakeNight([]));
      return mum.hadLitter;
    };
    expect(litterAt(chance)).toBe(false);
    if (chance) expect(litterAt(chance - 0.001)).toBe(true);
  });

  it.each([
    ['for a male', () => august({ sex: 'm' })],
    ['to a female far below her winter goal', () => august({ weight: 700 })],
    ['to a female born this year', () => august({ winters: 0 })],
    ['for a second time', () => august({ hadLitter: true })],
    ['to a female that has not mated', () => august({ mate: null })],
    ['to a female that mated less than a month ago', () => august({ mate: { id: 1, night: 10 } })],
    ['for a hoglet', () => august({ hoglet: true })],
    ['without a nest', () => august({ nest: null })],
    [
      'in a nest that is not a house',
      () => {
        const s = august({ nest: '9,14' });
        placeItem(s.game.garden, 9, 14, 'leaves');
        return s;
      },
    ],
  ])('gives no litter %s', (_, setup) => {
    fixRandom(0);
    const { game } = setup();
    endNight(game, fakeNight([]));
    expect(game.hedgehogs).toHaveLength(1);
  });
});

describe('endNight: the story of a life', () => {
  it('keeps every weight, and with whom a female mated', () => {
    const game = plainGame();
    game.night = 6;
    const [male, female] = [hog({ weights: [480] }), hog({ sex: 'f' })];
    game.hedgehogs.push(male, female);
    const night = fakeNight([]);
    night.matings.push({ mother: female, father: male });
    endNight(game, night);
    expect(male.weights).toEqual([480, male.weight]);
    expect(female.mate).toEqual({ id: male.id, night: 6 });
  });

  it('remembers those that leave in November, and who their children are', () => {
    const game = plainGame();
    game.night = SEASON_NIGHTS - 1;
    const mother = hog({ sex: 'f', weight: 400, nest: '8,14', mate: { id: 1, night: 9 } });
    const child = hog({ weight: 900, mother: mother.id });
    game.hedgehogs.push(mother, child);
    endNight(game, fakeNight([]));
    expect(game.hedgehogs).toEqual([child]);
    expect(child.mother).toBe(mother.id);
    expect(game.former).toMatchObject([{ id: mother.id, leftYear: 1, nest: null }]);
    expect(game.former[0].weights).toHaveLength(1);
  });
});

describe('endNight: insect populations', () => {
  const K = insectCapacity('logs');

  /** The population of a log pile after a night that starts with `start` and has `eaten` eaten. */
  function after(start: number, eaten = 0, night = 0): number {
    const game = plainGame();
    game.night = night;
    placeItem(game.garden, 5, 5, 'logs');
    const t = tileAt(game.garden, 5, 5)!;
    t.insects = start;
    endNight(game, fakeNight([], { '5,5': eaten }));
    return t.insects;
  }

  it('takes the eaten insects off before the population grows', () => {
    expect(after(K, 5)).toBe(after(K - 5));
  });

  it('grows fastest at medium density', () => {
    const growth = (p: number) => after(p) - p;
    expect(growth(K / 2)).toBeGreaterThan(growth(K * 0.1));
    expect(growth(K / 2)).toBeGreaterThan(growth(K * 0.9));
  });

  it('stays full, and never goes above capacity', () => {
    expect(after(K)).toBe(K);
    expect(after(K * 0.99)).toBeLessThanOrEqual(K);
  });

  it('recovers from zero, also when more was eaten than lived there', () => {
    expect(after(0)).toBeGreaterThan(0);
    expect(after(0.4, 2)).toBe(after(0));
  });

  it('refills over the winter', () => {
    expect(after(1, 1, 23)).toBe(K);
  });

  it('leaves tiles without a population alone', () => {
    const game = plainGame();
    endNight(game, fakeNight([]));
    expect(tileAt(game.garden, 5, 5)).not.toHaveProperty('insects');
  });
});

describe('endNight: end of season', () => {
  /** The last night of November, at 10 °C and with average luck, for hedgehogs that stay away. */
  function lastNight(...hogs: HedgehogRecord[]): GameState {
    fixRandom(0.5);
    const game = plainGame();
    game.night = 23;
    game.temperature = 10;
    game.hedgehogs.push(...hogs);
    return game;
  }

  it('keeps those that reached their goal, sends the rest to a rescue centre and starts a new year', () => {
    const ready = hog({ name: 'Ready', weight: 800, hadLitter: true });
    const light = hog({ name: 'Light', weight: 700 });
    const child = hog({ name: 'Child', weight: 800, mother: light.id });
    const game = lastNight(ready, light, child);

    const report = endNight(game, fakeNight([]));

    expect(report.seasonEnd).toEqual({
      ready: [
        { name: 'Ready', weight: 791, goal: 750 },
        { name: 'Child', weight: 791, goal: 750 },
      ],
      wintering: [],
      leaving: [{ name: 'Light', weight: 698, goal: 750 }],
      bonus: 20,
      asleep: [],
    });
    expect(game.hedgehogs).toEqual([ready, child]);
    expect(ready.hadLitter).toBe(false);
    expect(game.former).toHaveLength(1); // the mother did not stay, but is not forgotten
    expect(child.mother).toBe(game.former[0].id);
    expect(game).toMatchObject({ night: 0, year: 2, coins: 60 + 20 });
  });

  it('asks only 500 g of young born this year, who count as adults from spring on', () => {
    const young = hog({ name: 'Young', weight: 500, winters: 0 });
    const light = hog({ name: 'Light', weight: 450, winters: 0 });
    const game = lastNight(young, light);

    const { seasonEnd } = endNight(game, fakeNight([]));

    expect(seasonEnd!.ready.map((h) => h.name)).toEqual(['Young']);
    expect(seasonEnd!.leaving.map((h) => h.name)).toEqual(['Light']);
    expect(young.winters).toBe(1);
  });

  it('takes a quarter of the weight over the winter', () => {
    const h = hog({ weight: 800 });
    const { seasonEnd } = endNight(lastNight(h), fakeNight([]));
    expect(seasonEnd!.ready[0].weight).toBe(791); // the report shows the weight before winter
    expect(h.weight).toBe(593);
  });

  it('takes no weight from a heavy hedgehog that winters at the rescue centre', () => {
    const away = hog({ weight: 1000, awayNights: 2 });
    endNight(lastNight(away), fakeNight([]));
    expect(away).toMatchObject({ weight: 1000, awayNights: 0 });
  });

  it('brings light hedgehogs back in spring that were at the rescue centre after a fall', () => {
    const game = plainGame();
    game.night = 23;
    const mum = hog({ name: 'Mum', sex: 'f', weight: 1000, nest: '8,8' });
    const away = hog({ name: 'Away', weight: 560, nest: '9,9', awayNights: 2 });
    const tonight = hog({ name: 'Tonight', weight: 512 });
    const hoglet = hog({
      name: 'Hoglet',
      weight: 300,
      hoglet: true,
      winters: 0,
      mother: mum.id,
      nest: '8,8',
      awayNights: 2,
    });
    game.hedgehogs.push(mum, away, tonight, hoglet);

    const { seasonEnd } = endNight(
      game,
      fakeNight([
        [mum, {}],
        [tonight, { rescued: 'pond' }],
      ]),
    );

    expect(seasonEnd!.wintering).toEqual([
      { name: 'Away', weight: 560, goal: 750 },
      { name: 'Tonight', weight: 444, goal: 750 },
      { name: 'Hoglet', weight: 300, goal: 500 },
    ]);
    expect(seasonEnd).toMatchObject({ leaving: [], bonus: 10, asleep: [{ name: 'Mum', nest: '8,8' }] }); // no bonus for those the centre fed up
    expect(game.hedgehogs).toEqual([mum, away, tonight, hoglet]);
    for (const r of [away, tonight]) expect(r).toMatchObject({ weight: 750, awayNights: 0 });
    expect(hoglet).toMatchObject({ weight: 500, awayNights: 0, hoglet: false, winters: 1 });
    expect(away.nest).toBe('9,9');
    expect(hoglet.nest).toBeNull(); // its mother's nest
  });

  it('sends a light hedgehog away for good if it came back from the centre that morning', () => {
    const game = plainGame();
    game.night = 23;
    game.hedgehogs.push(hog({ weight: 560, awayNights: 1 }));
    expect(endNight(game, fakeNight([])).seasonEnd).toMatchObject({ wintering: [], leaving: [{ weight: 560 }] });
    expect(game.hedgehogs).toEqual([]);
  });
});
