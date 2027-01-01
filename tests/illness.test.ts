// Illness: the loads, dirty feeders, sick hedgehogs by day, and the rescue centre.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { hibernationWeight } from '../src/model/hedgehog';
import { stockGarden } from '../src/dev/demo';
import { neglect, runSeason } from '../scripts/season';
import { placeItem, removeItem, tileAt } from '../src/model/garden';
import { health, illnessOf } from '../src/model/health';
import type { Msg } from '../src/model/messages';
import type { GameState, HedgehogRecord } from '../src/model/types';
import { SEASON_NIGHTS } from '../src/sim/calendar';
import { RESCUE_NIGHTS, endNight } from '../src/sim/game';
import { parseGame } from '../src/sim/old-saves';
import { callCentre, cleanFeeder, sickByDay } from '../src/sim/illness';
import { DayMowers } from '../src/sim/mower';
import { Night, STEP } from '../src/sim/night';
import { exportText, parseImport } from '../src/sim/saves';
import { type ActorResult, fakeNight, fixRandom, hog, plainGame, seedRandom } from './helpers';

afterEach(() => {
  vi.restoreAllMocks();
});

const LAST = { ate: 1, bowls: 0, drank: true, delta: 0 };
/** Lies in the garden by day. */
const sickHog = (over: Partial<HedgehogRecord> = {}) => hog({ worms: 0.9, last: LAST, ...over });

function gameWith(...hogs: HedgehogRecord[]): GameState {
  const game = plainGame();
  game.nextId = 1000;
  game.hedgehogs.push(...hogs);
  return game;
}

/** Plays the same night again and again. */
function nights(game: GameState, h: HedgehogRecord, n: number, result: Partial<ActorResult>): Msg[] {
  const lines: Msg[] = [];
  for (let i = 0; i < n; i++) lines.push(...endNight(game, fakeNight([[h, result]])).lines);
  return lines;
}

/** A night in which these hedgehogs eat one portion each at the feeder on 5,5. */
function mealsAt55(...hogs: HedgehogRecord[]): Night {
  const night = fakeNight(hogs.map((h) => [h, { bowls: 1 }]));
  night.meals.push(...hogs.map((rec) => ({ rec, feeder: '5,5' })));
  return night;
}

describe('health', () => {
  it('follows from the heavier load', () => {
    expect(health({ worms: 0.4, germs: 0.1, poison: 0 })).toBe('fit');
    expect(health({ worms: 0.6, germs: 0.1, poison: 0 })).toBe('signs');
    expect(health({ worms: 0.2, germs: 0.85, poison: 0 })).toBe('sick');
    expect(illnessOf({ worms: 0.6, germs: 0.1, poison: 0 })).toBe('worms');
    expect(illnessOf({ worms: 0.2, germs: 0.85, poison: 0 })).toBe('germs');
  });
});

describe('worms', () => {
  it('come with slugs and worms, not with other insects', () => {
    const slugs = hog({ id: 1 });
    const beetles = hog({ id: 1 });
    nights(gameWith(slugs), slugs, 1, { ate: 6, wormy: 6 });
    nights(gameWith(beetles), beetles, 1, { ate: 6 });
    expect(slugs.worms).toBeGreaterThan(0.1);
    expect(beetles.worms).toBe(0);
  });

  it('go away by themselves in a well-fed hedgehog, and get the better of a thin one', () => {
    const fat = hog({ id: 5, weight: 1200, worms: 0.6 });
    const thin = hog({ id: 5, weight: 350, worms: 0.6 });
    nights(gameWith(fat), fat, 8, { ate: 5, wormy: 1 });
    const lines = nights(gameWith(thin), thin, 8, { ate: 2, wormy: 2 });
    expect(health(fat)).toBe('fit');
    expect(health(thin)).toBe('sick');
    expect(lines).toContainEqual({ key: 'fellIll', params: { name: 'Test', illness: 'worms' } });
  });

  it('cost weight once they show, but not before', () => {
    const lost = (worms: number): number => {
      const h = hog({ weight: 800, worms });
      nights(gameWith(h), h, 1, {});
      return h.last!.delta;
    };
    expect(lost(0.4)).toBe(lost(0));
    expect(lost(0.75)).toBeLessThan(lost(0) - 15);
  });

  it('are pointed out once, and only in a hedgehog that was here', () => {
    const here = hog({ id: 5, weight: 350, worms: 0.48 });
    const elsewhere = hog({ id: 5, weight: 350, worms: 0.48 });
    const lines = nights(gameWith(here), here, 3, { ate: 2, wormy: 2 });
    expect(lines.filter((l) => l.key === 'signs')).toHaveLength(1);
    expect(endNight(gameWith(elsewhere), fakeNight([])).lines.filter((l) => l.key === 'signs')).toHaveLength(0);
  });

  it('are reported in one that fell ill elsewhere, as soon as it lies here', () => {
    const h = hog({ worms: 0.9 });
    const game = gameWith(h);
    expect(endNight(game, fakeNight([])).lines.map((l) => l.key)).not.toContain('fellIll');
    expect(endNight(game, fakeNight([[h, {}]])).lines).toContainEqual({
      key: 'fellIll',
      params: { name: 'Test', illness: 'worms' },
    });
    expect(sickByDay(game)).toHaveLength(1);
  });
});

describe('dirty feeders', () => {
  const withFeeder = (dirt?: number, ...hogs: HedgehogRecord[]): GameState => {
    const game = gameWith(...hogs);
    placeItem(game.garden, 5, 5, 'food');
    if (dirt !== undefined) tileAt(game.garden, 5, 5)!.dirt = dirt;
    return game;
  };
  const dirtAt55 = (game: GameState): number => tileAt(game.garden, 5, 5)!.dirt ?? 0;

  it('get dirtier with every meal, and more so if an ill one eats there', () => {
    const one = hog();
    const other = hog();
    const ill = hog({ germs: 0.7 });
    const [single, both, withIll] = [[one], [one, other], [one, ill]].map((eaters) => {
      const game = withFeeder(undefined, ...eaters);
      endNight(game, mealsAt55(...eaters));
      return dirtAt55(game);
    });
    expect(both).toBeCloseTo(2 * single);
    expect(withIll).toBeGreaterThan(both);
  });

  it('pass on germs only once they are dirty', () => {
    const germs = [0, 0.25, 0.9].map((dirt) => {
      const h = hog({ id: 1 });
      endNight(withFeeder(dirt, h), mealsAt55(h));
      return h.germs;
    });
    expect(germs[0]).toBe(0);
    expect(germs[1]).toBe(0);
    expect(germs[2]).toBeGreaterThan(0.1);
  });

  it('can be cleaned by day, but only if they need it', () => {
    const game = withFeeder(0.8);
    expect(cleanFeeder(game.garden, 5, 5)).toBe(true);
    expect(dirtAt55(game)).toBeLessThan(0.3);
    expect(cleanFeeder(game.garden, 5, 5)).toBe(false);
    expect(cleanFeeder(game.garden, 6, 5)).toBe(false);
  });

  it('leave the dirt behind when they are moved, where it fades', () => {
    const game = withFeeder(0.8);
    removeItem(game.garden, 5, 5);
    expect(dirtAt55(game)).toBe(0.8);
    const before = dirtAt55(game);
    endNight(game, fakeNight([]));
    expect(dirtAt55(game)).toBeLessThan(before);
    tileAt(game.garden, 5, 5)!.dirt = 0.005;
    endNight(game, fakeNight([]));
    expect(tileAt(game.garden, 5, 5)).not.toHaveProperty('dirt');
  });

  it('are pointed out when they become very dirty', () => {
    const eaters = [hog(), hog(), hog(), hog()];
    const game = withFeeder(0.55, ...eaters);
    expect(endNight(game, mealsAt55(...eaters)).lines).toContainEqual({ key: 'feederDirty', params: {} });
    expect(endNight(game, mealsAt55(...eaters)).lines).not.toContainEqual({ key: 'feederDirty', params: {} });
  });
});

describe('a sick hedgehog by day', () => {
  it('lies on the lawn, near its nest, and always in the same place', () => {
    const game = gameWith(sickHog({ nest: '8,14' }), sickHog(), sickHog());
    placeItem(game.garden, 8, 14, 'house');
    const lying = sickByDay(game);
    expect(lying).toHaveLength(3);
    expect(sickByDay(game)).toEqual(lying);
    for (const { x, y } of lying) expect(tileAt(game.garden, x, y)!.type).toBe('grass');
    expect(new Set(lying.map(({ x, y }) => `${x},${y}`)).size).toBe(3);
    expect(Math.hypot(lying[0].x - 8, lying[0].y - 14)).toBeLessThan(6);
  });

  it('is only seen if it was here last night, and not at the rescue centre already', () => {
    expect(
      sickByDay(gameWith(sickHog({ last: null }), sickHog({ awayNights: 2 }), hog({ worms: 0.6, last: LAST }))),
    ).toEqual([]);
  });

  it('goes to the rescue centre with its hoglets when the player calls, for free, and comes back well and well fed', () => {
    const mother = sickHog({ name: 'Mum', sex: 'f', weight: 600 });
    const young = hog({ name: 'Pip', hoglet: true, winters: 0, weight: 160, mother: mother.id, worms: 0.4 });
    const game = gameWith(mother, young);
    const { coins } = game;
    expect(callCentre(game, mother, RESCUE_NIGHTS)).toEqual({
      key: 'centreCalled',
      params: { name: 'Mum', young: ['Pip'] },
    });
    expect(game.coins).toBe(coins);
    expect(sickByDay(game)).toEqual([]);
    for (let i = 0; i < RESCUE_NIGHTS; i++) {
      expect(mother.awayNights).toBe(RESCUE_NIGHTS - i);
      endNight(game, fakeNight([]));
    }
    expect([mother.awayNights, young.awayNights]).toEqual([0, 0]);
    expect(health(mother)).toBe('fit');
    expect(mother.weight).toBeGreaterThanOrEqual(hibernationWeight(hog()));
    expect(young.weight).toBe(300);
  });

  it('takes along only those hoglets that are not there yet, but they go home together', () => {
    const mother = sickHog({ name: 'Mum', sex: 'f' });
    const [here, away] = [0, 1].map((awayNights) =>
      hog({ name: `Pip${awayNights}`, hoglet: true, mother: mother.id, awayNights }),
    );
    expect(callCentre(gameWith(mother, here, away), mother, RESCUE_NIGHTS).params).toEqual({
      name: 'Mum',
      young: ['Pip0'],
    });
    expect([here.awayNights, away.awayNights]).toEqual([RESCUE_NIGHTS, RESCUE_NIGHTS]);
  });

  it('is not run over by the mower', () => {
    seedRandom(3);
    const game = plainGame();
    tileAt(game.garden, 20, 1)!.type = 'mower';
    const mowers = new DayMowers();
    const avoid = [
      { x: 18.5, y: 5.5 },
      { x: 10.5, y: 10.5 },
    ];
    let nearest = Infinity;
    for (let i = 0; i < 20_000; i++) {
      mowers.update(game.garden, STEP, avoid);
      for (const m of mowers.list) for (const p of avoid) nearest = Math.min(nearest, Math.hypot(m.x - p.x, m.y - p.y));
    }
    expect(nearest).toBeGreaterThan(0.9);
    expect(nearest).toBeLessThan(2); // it did come by
  });
});

describe('a sick hedgehog that nobody helped', () => {
  /** Plays a night and the morning after it. */
  function play(game: GameState): { events: Msg[]; night: Night; lines: Msg[] } {
    const events: Msg[] = [];
    const night = new Night(game, (m) => events.push(m));
    while (!night.done) night.update(STEP);
    return { events, night, lines: endNight(game, night).lines };
  }

  it('is fetched by the drone at night, which costs coins and takes longer', () => {
    seedRandom(1);
    const h = sickHog({ name: 'Ill' });
    const game = gameWith(h);
    game.coins = 500;
    const { events, night, lines } = play(game);
    expect(events).toContainEqual({ key: 'sickFound', params: { name: 'Ill' } });
    expect(night.actors.filter((a) => a.rec === h)).toHaveLength(1);
    expect(night.actors.find((a) => a.rec === h)).toMatchObject({
      rescued: 'sick',
      state: 'gone',
      ate: 0,
      appeared: false,
    });
    expect(lines).toContainEqual({ key: 'sickRescue', params: { names: ['Ill'], coins: 15 } });
    expect(h.awayNights).toBeGreaterThan(RESCUE_NIGHTS);
    expect(h.visits).toBe(0);
  });

  it('has its hoglets fetched too, for as long as it stays away', () => {
    seedRandom(1);
    const mother = sickHog({ name: 'Mum', sex: 'f', weight: 700, nest: '8,14' });
    const young = [140, 150].map((weight) =>
      hog({ hoglet: true, winters: 0, weight, mother: mother.id, nest: '8,14' }),
    );
    const game = gameWith(mother, ...young);
    placeItem(game.garden, 8, 14, 'house');
    const { events, night, lines } = play(game);
    expect(events.map((m) => m.key)).toContain('foundYoung');
    for (const a of night.actors) expect(a.appeared && a.rec.mother === mother.id).toBe(false); // they waited in the nest
    expect(lines.map((m) => m.key)).toContain('youngRescue');
    for (const y of young) expect(y.awayNights).toBe(mother.awayNights);
  });

  it('stays there as long as its mother after an accident of its own', () => {
    const mother = sickHog({ sex: 'f' });
    const young = hog({ hoglet: true, winters: 0, weight: 300, mother: mother.id });
    endNight(
      gameWith(mother, young),
      fakeNight([
        [mother, { rescued: 'sick' }],
        [young, { rescued: 'pond' }],
      ]),
    );
    expect(mother.awayNights).toBeGreaterThan(RESCUE_NIGHTS);
    expect(young.awayNights).toBe(mother.awayNights);
  });

  it('does not come out with its mother if it is a hoglet', () => {
    seedRandom(1);
    const mother = hog({ name: 'Mum', sex: 'f', weight: 900, nest: '8,14' });
    const young = sickHog({ name: 'Ill', hoglet: true, winters: 0, weight: 200, mother: mother.id, nest: '8,14' });
    const game = gameWith(mother, young);
    placeItem(game.garden, 8, 14, 'house');
    const keys = play(game).events.map((m) => m.key);
    expect(keys).toContain('wakesUp');
    expect(keys).not.toContain('familyOut');
  });

  it('is cared for over the winter, however light it is', () => {
    const ill = sickHog({ name: 'Ill', weight: 450 });
    const heavy = sickHog({ name: 'Heavy', weight: 1000 });
    const light = hog({ weight: 450 });
    const game = gameWith(ill, heavy, light);
    game.night = SEASON_NIGHTS - 1;
    tileAt(game.garden, 5, 5)!.dirt = 0.9;
    const { seasonEnd, lines } = endNight(
      game,
      fakeNight([
        [ill, {}],
        [heavy, {}],
        [light, {}],
      ]),
    );
    expect(lines.map((l) => l.key)).not.toContain('fellIll'); // nobody can help it before the winter
    expect(tileAt(game.garden, 5, 5)).not.toHaveProperty('dirt');
    expect(seasonEnd!.wintering.map((h) => h.name)).toEqual(['Ill', 'Heavy']);
    expect(game.hedgehogs).toEqual([ill, heavy]);
    for (const h of game.hedgehogs) {
      expect(health(h)).toBe('fit');
      expect(h.weight).toBeGreaterThanOrEqual(hibernationWeight(hog()));
    }
  });
});

describe('a night with ill hedgehogs', () => {
  it('counts worms and slugs, and notes who ate at which feeder', () => {
    seedRandom(2);
    const game = plainGame();
    stockGarden(game);
    const night = new Night(game);
    while (!night.done) night.update(STEP);
    const sum = (f: 'ate' | 'wormy' | 'bowls') => night.actors.reduce((n, a) => n + a[f], 0);
    expect(sum('wormy')).toBeGreaterThan(0);
    expect(sum('wormy')).toBeLessThan(sum('ate'));
    expect(night.meals).toHaveLength(sum('bowls'));
    for (const { feeder } of night.meals) expect(['17,14', '12,3']).toContain(feeder);
  });

  it('shows droppings only of those with an upset stomach', () => {
    const droppings = [{ worms: 0.65 }, { germs: 0.65 }].map((load) => {
      seedRandom(4);
      const game = gameWith(hog({ nest: '8,14', ...load }));
      removeItem(game.garden, 0, 10); // nobody else
      placeItem(game.garden, 8, 14, 'house');
      const night = new Night(game);
      while (!night.done) night.update(STEP);
      return night.droppings.length;
    });
    expect(droppings[0]).toBe(0);
    expect(droppings[1]).toBeGreaterThan(1);
  });
});

describe('hoglets', () => {
  it('start with a part of what their mother carries', () => {
    fixRandom(0);
    const mother = hog({ sex: 'f', weight: 1000, nest: '8,14', worms: 0.4 });
    const game = gameWith(mother);
    placeItem(game.garden, 8, 14, 'house');
    game.night = 12; // August
    const father = hog();
    game.hedgehogs.push(father);
    mother.mate = { id: father.id, night: 0 };
    endNight(game, fakeNight([[mother, { ate: 4 }]]));
    const young = game.hedgehogs.filter((h) => h.hoglet);
    expect(young.length).toBeGreaterThan(0);
    for (const y of young) expect(y.worms).toBeCloseTo(mother.worms / 2);
  });
});

describe('saves', () => {
  it('get loads that do not show if they are from before illness', () => {
    const { worms: _w, germs: _g, ...old } = hog();
    const game = gameWith(old as HedgehogRecord);
    expect(health(parseGame(JSON.stringify(game))!.hedgehogs[0])).toBe('fit');
  });

  it.each([
    [
      'worms',
      (g: GameState) => {
        g.hedgehogs[0].worms = 2;
      },
    ],
    [
      'germs',
      (g: GameState) => {
        (g.hedgehogs[0] as { germs: unknown }).germs = '<b>';
      },
    ],
    [
      'dirt',
      (g: GameState) => {
        g.garden.tiles[40].dirt = -1;
      },
    ],
  ])('from a file are refused with impossible %s', (_, spoil) => {
    const game = gameWith(hog());
    expect(parseImport(exportText(game))).not.toBeNull();
    spoil(game);
    expect(parseImport(exportText(game))).toBeNull();
  });
});

// Balance guard: illness is rare where feeders are kept clean, and a problem where they are not.
describe('looking after the garden', () => {
  const illIn = (byDay?: typeof neglect) =>
    [1, 2, 3, 4].reduce(
      (n, seed) =>
        n +
        runSeason(seed, stockGarden, undefined, undefined, byDay).messages.filter((m) => m.key === 'fellIll').length,
      0,
    );

  it('keeps most hedgehogs well', () => {
    const tended = illIn();
    const neglected = illIn(neglect);
    expect(tended).toBeLessThanOrEqual(4);
    expect(neglected).toBeGreaterThan(tended + 4);
    expect(neglected).toBeLessThan(40);
  });
});
