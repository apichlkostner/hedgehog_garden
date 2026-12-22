import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearSave, endNight, loadGame, newGame, saveGame } from '../src/game';
import { insectCapacity, placeItem, tileAt } from '../src/garden';
import { nightlyLoss } from '../src/hedgehog';
import type { GameState, HedgehogRecord } from '../src/types';
import { fakeNight, fixRandom, hog } from './helpers';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('endNight: weight', () => {
  /** A game in which the running night has the given temperature. */
  function at(temperature: number, ...hogs: HedgehogRecord[]): GameState {
    const game = newGame();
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
    const light = hog({ weight: 500 }), heavy = hog({ weight: 1400 });
    endNight(at(10, light, heavy), fakeNight([[light, { ate: 4 }], [heavy, { ate: 4 }]]));
    expect(light.last!.delta).toBeGreaterThan(0);
    expect(heavy.last!.delta).toBeLessThan(0);
  });

  it('keeps weight between 150 g and 1500 g', () => {
    const fat = hog({ weight: 1495 }), thin = hog({ weight: 155 });
    endNight(at(10, fat, thin), fakeNight([[fat, { ate: 10 }], [thin, {}]]));
    expect(fat.weight).toBe(1500);
    expect(thin.weight).toBe(150);
  });

  it('keeps an absent hedgehog of 800 g within 10 g on a night of 10 °C and clears its last visit', () => {
    for (const [r, delta] of [[0, -10], [0.5, 0], [0.999, 10]] as const) {
      fixRandom(r);
      const h = hog({ weight: 800, last: { ate: 1, bowls: 0, drank: false, delta: -7 } });
      endNight(at(10, h), fakeNight([]));
      expect(h.weight).toBe(800 + delta);
      expect(h.last).toBeNull();
    }
  });

  it('lets absent hedgehogs lose weight when they are heavy, and gain when they are light', () => {
    fixRandom(0.5);
    const light = hog({ weight: 400 }), heavy = hog({ weight: 1300 });
    endNight(at(10, light, heavy), fakeNight([]));
    expect(light.weight).toBeGreaterThan(400);
    expect(heavy.weight).toBeLessThan(1300);
  });

  it('lets a hoglet that reaches 450 g grow up and leave the nest', () => {
    const game = newGame();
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
    const game = newGame();
    game.night = night;
    endNight(game, fakeNight([]));
    return game.temperature;
  }

  it('starts at the average of April', () => {
    expect(newGame().temperature).toBe(4);
  });

  it('lies within 4 °C of the average of the month', () => {
    expect([0, 0.5, 0.999].map((r) => next(9, r))).toEqual([10, 14, 18]); // July
  });

  it('follows the month of the coming night', () => {
    expect(next(1, 0.5)).toBe(4);  // still April
    expect(next(2, 0.5)).toBe(8);  // on to May
    expect(next(23, 0.5)).toBe(4); // November is over: April of the next year
  });
});

describe('endNight: coins', () => {
  it('pays 2 per visit, 2 more for a full hedgehog and 1 for a drink', () => {
    const game = newGame();
    const hungry = hog(), full = hog();
    game.hedgehogs.push(hungry, full);
    const report = endNight(game, fakeNight([[hungry, { hunger: 0.6 }], [full, { hunger: 0.3, drank: true }]]));
    expect(report.coins).toBe(2 + 5);
    expect(game.coins).toBe(60 + 7);
  });

  it('pays 8 when a hedgehog moves in and reports it', () => {
    const game = newGame();
    placeItem(game.garden, 8, 14, 'house');
    const h = hog({ nest: '8,14' });
    game.hedgehogs.push(h);
    const report = endNight(game, fakeNight([[h, { newResident: true }]]));
    expect(report.coins).toBe(2 + 8);
    expect(report.lines).toContainEqual({ key: 'movedIn', params: { name: h.name, item: 'house' } });
  });

  it('counts the night', () => {
    const game = newGame();
    const report = endNight(game, fakeNight([]));
    expect(game.night).toBe(1);
    expect(report.night).toBe(1);
    expect(report.seasonEnd).toBeNull();
  });
});

describe('endNight: rescue by drone', () => {
  it('costs 15 coins per hedgehog, which brings none itself, and sends it away for a month', () => {
    const game = newGame();
    const [a, b, c] = [hog({ name: 'A', nest: '8,8' }), hog({ name: 'B' }), hog({ name: 'C' })];
    game.hedgehogs.push(a, b, c);
    game.coins = 100;
    const rep = endNight(game, fakeNight([[a, { rescued: 'pond', hunger: 0 }], [b, { rescued: 'pond' }], [c, {}]]));
    expect(rep.coins).toBe(2); // only for C's visit
    expect(game.coins).toBe(100 + 2 - 30);
    expect(rep.lines).toContainEqual({ key: 'droneRescue', params: { names: ['A', 'B'], coins: 30 } });
    expect([a, b, c].map((r) => r.awayNights)).toEqual([3, 3, 0]);
    expect(a.nest).toBe('8,8');
  });

  it('takes no more coins than there are, counting those of the night', () => {
    const game = newGame();
    const [a, b] = [hog(), hog()];
    game.hedgehogs.push(a, b);
    game.coins = 5;
    const rep = endNight(game, fakeNight([[a, { rescued: 'pond' }], [b, {}]]));
    expect(game.coins).toBe(0);
    expect(rep.lines).toContainEqual({ key: 'droneRescue', params: { names: ['Test'], coins: 7 } });
  });

  it('brings the hedgehog back after three nights, with the same weight', () => {
    const game = newGame();
    const r = hog({ weight: 500, awayNights: 3 });
    game.hedgehogs.push(r);
    const back = [1, 2, 3].map(() => endNight(game, fakeNight([])).lines.some((l) => l.key === 'backAgain'));
    expect(back).toEqual([false, false, true]);
    expect(r).toMatchObject({ awayNights: 0, weight: 500 });
  });

  it('charges one more flight for a mother\'s young, also if they had not come out yet', () => {
    const game = newGame();
    const mum = hog({ name: 'Mum', sex: 'f', nest: '8,8' });
    const [a, b] = ['A', 'B'].map((name) => hog({ name, weight: 200, hoglet: true, mother: mum.id, nest: '8,8' }));
    game.hedgehogs.push(mum, a, b);
    game.coins = 100;
    const rep = endNight(game, fakeNight([
      [mum, { rescued: 'pond' }], [a, { rescued: 'nest' }], [b, { rescued: 'nest', appeared: false }],
    ]));
    expect(game.coins).toBe(100 - 15 - 15);
    expect(rep.lines).toEqual([
      { key: 'droneRescue', params: { names: ['Mum'], coins: 15 } },
      { key: 'youngRescue', params: { mother: 'Mum', names: ['A', 'B'], coins: 15 } },
    ]);
    expect([mum, a, b].map((r) => r.awayNights)).toEqual([3, 3, 3]);
    expect(b.visits).toBe(0);
  });

  it('brings mother and young back together, the young no longer in need of nursing', () => {
    const game = newGame();
    const mum = hog({ name: 'Mum', sex: 'f', nest: '8,8', awayNights: 1 });
    const young = hog({ name: 'A', weight: 200, hoglet: true, mother: mum.id, nest: '8,8', awayNights: 1 });
    game.hedgehogs.push(mum, young);
    const rep = endNight(game, fakeNight([]));
    expect(rep.lines).toEqual([{ key: 'allBackAgain', params: { names: ['Mum', 'A'] } }]);
    expect(young).toMatchObject({ weight: 300, nest: '8,8', hoglet: true, awayNights: 0 });
  });

  // The hoglet fell in one or two nights earlier. With one night left it would be back this morning.
  it.each([2, 1])('keeps a hoglet with %i nights left at the centre until its mother is back', (left) => {
    const game = newGame();
    const mum = hog({ name: 'Mum', sex: 'f', nest: '8,8' });
    const young = hog({ name: 'A', weight: 250, hoglet: true, mother: mum.id, nest: '8,8', awayNights: left });
    const other = hog({ name: 'B', awayNights: 2 });
    game.hedgehogs.push(mum, young, other);
    const rep = endNight(game, fakeNight([[mum, { rescued: 'pond' }]]));
    expect(rep.lines.map((l) => l.key)).toEqual(['droneRescue']); // no second flight, nobody is back
    expect([mum, young, other].map((r) => r.awayNights)).toEqual([3, 3, 1]);
  });

  it('forgets the last visit of hoglets that go or stay with their mother without having come out', () => {
    const game = newGame();
    const last = { ate: 2, bowls: 0, drank: false, delta: 61 };
    const mum = hog({ name: 'Mum', sex: 'f', nest: '8,8' });
    const inNest = hog({ weight: 200, hoglet: true, mother: mum.id, nest: '8,8', last });
    const atCentre = hog({ weight: 200, hoglet: true, mother: mum.id, nest: '8,8', awayNights: 2, last });
    game.hedgehogs.push(mum, inNest, atCentre);
    endNight(game, fakeNight([[mum, { rescued: 'pond', ate: 1 }], [inNest, { rescued: 'nest', appeared: false }]]));
    expect(mum.last).toMatchObject({ ate: 1 });
    expect([inNest, atCentre].map((r) => r.last)).toEqual([null, null]);
  });

  it('gives a heavy hoglet at the centre no claim to its mother\'s nest after the winter', () => {
    const game = newGame();
    game.night = 23;
    const mum = hog({ name: 'Mum', sex: 'f', weight: 1000, nest: '8,14' });
    const young = hog({ name: 'A', weight: 445, hoglet: true, mother: mum.id, nest: '8,14' });
    game.hedgehogs.push(mum, young);
    const { seasonEnd } = endNight(game, fakeNight([
      [mum, { rescued: 'pond' }], [young, { rescued: 'nest', ate: 15, bowls: 4 }],
    ]));
    expect(seasonEnd!.ready.map((h) => h.name)).toEqual(['Mum', 'A']);
    expect(young).toMatchObject({ hoglet: false, nest: null });
    expect(mum.nest).toBe('8,14');
  });

  it('lets a hoglet grow up only after it is back', () => {
    const game = newGame();
    const r = hog({ weight: 460, hoglet: true, nest: '8,8', awayNights: 2 });
    game.hedgehogs.push(r);
    expect(endNight(game, fakeNight([])).lines).toEqual([]);
    expect(r).toMatchObject({ hoglet: true, nest: '8,8' });
    expect(endNight(game, fakeNight([])).lines.map((l) => l.key)).toEqual(['backAgain', 'grownUp']);
  });

  it('ends with the winter', () => {
    const game = newGame();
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
  function august(over: Parameters<typeof hog>[0] = {}): { game: GameState; mum: ReturnType<typeof hog> } {
    const game = newGame();
    game.night = 12;
    game.temperature = 10;
    placeItem(game.garden, 8, 14, 'house');
    const mum = hog({ sex: 'f', weight: 1000, nest: '8,14', ...over });
    game.hedgehogs.push(mum);
    return { game, mum };
  }

  it('gives a well-fed mother in a house a litter in August', () => {
    fixRandom(0); // litter check passes; 2 hoglets of 180 g
    const { game, mum } = august();
    const report = endNight(game, fakeNight([[mum, { ate: 4 }]])); // 100 g eaten, 90 g burned
    expect(mum).toMatchObject({ hadLitter: true, weight: 1000 + 10 - 120 });
    const hoglets = game.hedgehogs.filter((h) => h.mother === mum.id);
    expect(hoglets).toHaveLength(2);
    for (const h of hoglets) {
      expect(h).toMatchObject({ hoglet: true, bornThisYear: true, nest: '8,14', weight: 180 });
    }
    expect(report.lines).toContainEqual({ key: 'litter', params: { mother: mum.name, names: hoglets.map((h) => h.name) } });
  });

  it('pays 5 coins per hoglet', () => {
    fixRandom(0);
    expect(endNight(august().game, fakeNight([])).coins).toBe(2 * 5);
  });

  // The litter check passes when the random number is below the month's chance.
  it.each([
    ['April', 0, 0], ['May', 3, 0], ['June', 6, 0.03], ['July', 9, 0.06],
    ['August', 12, 0.35], ['September', 15, 0.35], ['October', 18, 0], ['November', 21, 0],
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
    ['under 800 g', () => august({ weight: 790 })],
    ['for a second time', () => august({ hadLitter: true })],
    ['for a hoglet', () => august({ hoglet: true })],
    ['without a nest', () => august({ nest: null })],
    ['in a nest that is not a house', () => {
      const s = august({ nest: '9,14' });
      placeItem(s.game.garden, 9, 14, 'leaves');
      return s;
    }],
  ])('gives no litter %s', (_, setup) => {
    fixRandom(0);
    const { game } = setup();
    endNight(game, fakeNight([]));
    expect(game.hedgehogs).toHaveLength(1);
  });
});

describe('endNight: insect populations', () => {
  const K = insectCapacity('logs');

  /** The population of a log pile after a night that starts with `start` and has `eaten` eaten. */
  function after(start: number, eaten = 0, night = 0): number {
    const game = newGame();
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
    const game = newGame();
    endNight(game, fakeNight([]));
    expect(tileAt(game.garden, 5, 5)).not.toHaveProperty('insects');
  });
});

describe('endNight: end of season', () => {
  /** The last night of November, at 10 °C and with average luck, for hedgehogs that stay away. */
  function lastNight(...hogs: HedgehogRecord[]): GameState {
    fixRandom(0.5);
    const game = newGame();
    game.night = 23;
    game.temperature = 10;
    game.hedgehogs.push(...hogs);
    return game;
  }

  it('keeps adults of 800 g and more, sends the rest to a rescue centre and starts a new year', () => {
    const ready = hog({ name: 'Ready', weight: 800, hadLitter: true });
    const light = hog({ name: 'Light', weight: 700 });
    const child = hog({ name: 'Child', weight: 800, mother: light.id });
    const game = lastNight(ready, light, child);

    const report = endNight(game, fakeNight([]));

    expect(report.seasonEnd).toEqual({
      ready: [{ name: 'Ready', weight: 800 }, { name: 'Child', weight: 800 }],
      wintering: [],
      rescued: [{ name: 'Light', weight: 707 }],
      bonus: 20,
    });
    expect(game.hedgehogs).toEqual([ready, child]);
    expect(ready.hadLitter).toBe(false);
    expect(child.mother).toBeNull(); // the mother did not stay
    expect(game).toMatchObject({ night: 0, year: 2, coins: 60 + 20 });
  });

  it('asks only 500 g of young born this year, who count as adults from spring on', () => {
    const young = hog({ name: 'Young', weight: 500, bornThisYear: true });
    const light = hog({ name: 'Light', weight: 450, bornThisYear: true });
    const game = lastNight(young, light);

    const { seasonEnd } = endNight(game, fakeNight([]));

    expect(seasonEnd!.ready.map((h) => h.name)).toEqual(['Young']);
    expect(seasonEnd!.rescued.map((h) => h.name)).toEqual(['Light']);
    expect(young.bornThisYear).toBe(false);
  });

  it('takes a quarter of the weight over the winter', () => {
    const h = hog({ weight: 800 });
    const { seasonEnd } = endNight(lastNight(h), fakeNight([]));
    expect(seasonEnd!.ready[0].weight).toBe(800); // the report shows the weight before winter
    expect(h.weight).toBe(600);
  });

  it('takes no weight from a heavy hedgehog that winters at the rescue centre', () => {
    const away = hog({ weight: 1000, awayNights: 2 });
    endNight(lastNight(away), fakeNight([]));
    expect(away).toMatchObject({ weight: 1000, awayNights: 0 });
  });

  it('brings light hedgehogs back in spring that were at the rescue centre after a fall', () => {
    const game = newGame();
    game.night = 23;
    const mum = hog({ name: 'Mum', sex: 'f', weight: 1000, nest: '8,8' });
    const away = hog({ name: 'Away', weight: 560, nest: '9,9', awayNights: 2 });
    const tonight = hog({ name: 'Tonight', weight: 512 });
    const hoglet = hog({ name: 'Hoglet', weight: 300, hoglet: true, bornThisYear: true, mother: mum.id, nest: '8,8', awayNights: 2 });
    game.hedgehogs.push(mum, away, tonight, hoglet);

    const { seasonEnd } = endNight(game, fakeNight([[mum, {}], [tonight, { rescued: 'pond' }]]));

    expect(seasonEnd!.wintering).toEqual([
      { name: 'Away', weight: 560 }, { name: 'Tonight', weight: 444 }, { name: 'Hoglet', weight: 300 },
    ]);
    expect(seasonEnd).toMatchObject({ rescued: [], bonus: 10 }); // no bonus for those the centre fed up
    expect(game.hedgehogs).toEqual([mum, away, tonight, hoglet]);
    for (const r of [away, tonight]) expect(r).toMatchObject({ weight: 800, awayNights: 0 });
    expect(hoglet).toMatchObject({ weight: 500, awayNights: 0, hoglet: false, bornThisYear: false });
    expect(away.nest).toBe('9,9');
    expect(hoglet.nest).toBeNull(); // its mother's nest
  });

  it('sends a light hedgehog away for good if it came back from the centre that morning', () => {
    const game = newGame();
    game.night = 23;
    game.hedgehogs.push(hog({ weight: 560, awayNights: 1 }));
    expect(endNight(game, fakeNight([])).seasonEnd).toMatchObject({ wintering: [], rescued: [{ weight: 560 }] });
    expect(game.hedgehogs).toEqual([]);
  });
});

describe('save and load', () => {
  let store: Map<string, string>;

  beforeEach(() => {
    store = new Map();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => { store.set(k, v); },
      removeItem: (k: string) => { store.delete(k); },
    });
  });

  it('returns null when there is no save', () => {
    expect(loadGame()).toBeNull();
  });

  it('loads what was saved', () => {
    const game = newGame();
    game.coins = 123;
    game.hedgehogs.push(hog({ nest: '8,14' }));
    saveGame(game);
    expect(loadGame()).toEqual(game);
  });

  it('fills the habitat of a save from before insect populations', () => {
    const game = newGame();
    placeItem(game.garden, 5, 5, 'logs');
    for (const t of game.garden.tiles) delete t.insects;
    saveGame(game);
    const g = loadGame()!.garden;
    expect(tileAt(g, 5, 5)!.insects).toBe(insectCapacity('logs'));
    expect(tileAt(g, 6, 5)).not.toHaveProperty('insects');
  });

  it('keeps a saved population, even an empty one', () => {
    const game = newGame();
    placeItem(game.garden, 5, 5, 'logs');
    tileAt(game.garden, 5, 5)!.insects = 0;
    saveGame(game);
    expect(tileAt(loadGame()!.garden, 5, 5)!.insects).toBe(0);
  });

  it('gives each pond of a save from before ramps one ramp', () => {
    const game = newGame();
    const ponds = [[5, 5], [6, 5], [7, 5], [12, 5]];
    for (const [x, y] of ponds) {
      placeItem(game.garden, x, y, 'pond');
      delete tileAt(game.garden, x, y)!.ramp;
    }
    saveGame(game);
    const g = loadGame()!.garden;
    expect(ponds.map(([x, y]) => tileAt(g, x, y)!.ramp)).toEqual([true, false, false, true]);
  });

  it('has nobody at the rescue centre in a save from before the drone', () => {
    const game = newGame();
    const { awayNights: _, ...old } = hog();
    game.hedgehogs.push(old as HedgehogRecord);
    saveGame(game);
    expect(loadGame()!.hedgehogs[0].awayNights).toBe(0);
  });

  it.each([
    ['a hoglet', { hoglet: true, mother: 1, firstSeen: 13, visits: 4 }, true],
    ['a home-born one that has left the nest', { mother: 1, firstSeen: 8, visits: 9 }, true],
    ['a home-born one from an earlier year, met later in the season', { mother: 1, firstSeen: 20, visits: 5 }, false],
    ['a home-born one with more visits than nights since', { mother: 1, firstSeen: 8, visits: 20 }, false],
    ['a newcomer from September', { firstSeen: 16, visits: 2 }, true],
    ['a newcomer from August', { firstSeen: 14, visits: 2 }, false],
    ['a visitor from an earlier autumn', { firstSeen: 16, visits: 9 }, false],
  ])('tells the year of birth in a save from before that field: %s', (_, over, young) => {
    const game = newGame();
    game.night = 18; // October
    const { bornThisYear: _b, ...old } = hog(over);
    game.hedgehogs.push(old as HedgehogRecord);
    saveGame(game);
    expect(loadGame()!.hedgehogs[0].bornThisYear).toBe(young);
  });

  it('gives a save from before temperatures the average of its month', () => {
    const { temperature: _, ...old } = { ...newGame(), night: 9 };
    saveGame(old as GameState);
    expect(loadGame()!.temperature).toBe(14); // July
  });

  it('gives no ramp to a pond that was saved without one', () => {
    const game = newGame();
    placeItem(game.garden, 5, 5, 'pond');
    saveGame(game);
    expect(tileAt(loadGame()!.garden, 5, 5)!.ramp).toBe(false);
  });

  it('ignores a save with another version', () => {
    store.set('hedgehog-garden-save-v1', JSON.stringify({ ...newGame(), version: 2 }));
    expect(loadGame()).toBeNull();
  });

  it('ignores a broken save', () => {
    store.set('hedgehog-garden-save-v1', '{not json');
    expect(loadGame()).toBeNull();
    store.set('hedgehog-garden-save-v1', 'null');
    expect(loadGame()).toBeNull();
  });

  it('clears the save', () => {
    saveGame(newGame());
    clearSave();
    expect(loadGame()).toBeNull();
  });

  it('does not throw when storage is full', () => {
    vi.stubGlobal('localStorage', { setItem: () => { throw new Error('QuotaExceededError'); } });
    expect(() => saveGame(newGame())).not.toThrow();
  });

  it('does not throw on clearing when storage is blocked', () => {
    vi.stubGlobal('localStorage', { removeItem: () => { throw new Error('SecurityError'); } });
    expect(() => clearSave()).not.toThrow();
  });
});
