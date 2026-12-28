// Illness: the loads and dirty feeders.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { stockGarden } from '../src/dev/demo';
import { placeItem, removeItem, tileAt } from '../src/model/garden';
import { health, illnessOf } from '../src/model/health';
import type { Msg } from '../src/model/messages';
import type { GameState, HedgehogRecord } from '../src/model/types';
import { endNight, parseGame } from '../src/sim/game';
import { cleanFeeder } from '../src/sim/illness';
import { Night, STEP } from '../src/sim/night';
import { exportText, parseImport } from '../src/sim/saves';
import { type ActorResult, fakeNight, fixRandom, hog, plainGame, seedRandom } from './helpers';

afterEach(() => { vi.restoreAllMocks(); });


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
    expect(health({ worms: 0.4, germs: 0.1 })).toBe('fit');
    expect(health({ worms: 0.6, germs: 0.1 })).toBe('signs');
    expect(health({ worms: 0.2, germs: 0.85 })).toBe('sick');
    expect(illnessOf({ worms: 0.6, germs: 0.1 })).toBe('worms');
    expect(illnessOf({ worms: 0.2, germs: 0.85 })).toBe('germs');
  });
});

describe('worms', () => {
  it('come with slugs and worms, not with other insects', () => {
    const slugs = hog({ id: 1 }), beetles = hog({ id: 1 });
    nights(gameWith(slugs), slugs, 1, { ate: 6, wormy: 6 });
    nights(gameWith(beetles), beetles, 1, { ate: 6 });
    expect(slugs.worms).toBeGreaterThan(0.1);
    expect(beetles.worms).toBe(0);
  });

  it('go away by themselves in a well-fed hedgehog, and get the better of a thin one', () => {
    const fat = hog({ id: 5, weight: 1200, worms: 0.6 }), thin = hog({ id: 5, weight: 350, worms: 0.6 });
    nights(gameWith(fat), fat, 8, { ate: 5, wormy: 1 });
    nights(gameWith(thin), thin, 8, { ate: 2, wormy: 2 });
    expect(health(fat)).toBe('fit');
    expect(health(thin)).toBe('sick');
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
    const here = hog({ id: 5, weight: 350, worms: 0.48 }), elsewhere = hog({ id: 5, weight: 350, worms: 0.48 });
    const lines = nights(gameWith(here), here, 3, { ate: 2, wormy: 2 });
    expect(lines.filter((l) => l.key === 'signs')).toHaveLength(1);
    expect(endNight(gameWith(elsewhere), fakeNight([])).lines.filter((l) => l.key === 'signs')).toHaveLength(0);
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
    const one = hog(), other = hog(), ill = hog({ germs: 0.7 });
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
    const eaters = [hog(), hog(), hog(), hog()], game = withFeeder(0.55, ...eaters);
    expect(endNight(game, mealsAt55(...eaters)).lines).toContainEqual({ key: 'feederDirty', params: {} });
    expect(endNight(game, mealsAt55(...eaters)).lines).not.toContainEqual({ key: 'feederDirty', params: {} });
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
    ['worms', (g: GameState) => { g.hedgehogs[0].worms = 2; }],
    ['germs', (g: GameState) => { (g.hedgehogs[0] as { germs: unknown }).germs = '<b>'; }],
    ['dirt', (g: GameState) => { g.garden.tiles[40].dirt = -1; }],
  ])('from a file are refused with impossible %s', (_, spoil) => {
    const game = gameWith(hog());
    expect(parseImport(exportText(game))).not.toBeNull();
    spoil(game);
    expect(parseImport(exportText(game))).toBeNull();
  });
});
