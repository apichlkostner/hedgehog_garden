import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { demoGame } from '../src/dev/demo';
import { newGame } from '../src/sim/game';
import { parseGame } from '../src/sim/old-saves';
import { QUIRK, QUIRKS, TRAIT, TRAITS } from '../src/model/character';
import { insectCapacity, placeItem, tileAt } from '../src/model/garden';
import {
  addGarden,
  deleteGarden,
  duplicateGarden,
  exportText,
  openCurrent,
  openNew,
  parseImport,
  readGarden,
  readList,
  renameGarden,
  saveGarden,
  setCurrent,
} from '../src/sim/saves';
import type { GameState, HedgehogRecord } from '../src/model/types';
import { hog } from './helpers';

const OLD_KEY = 'hedgehog-garden-save-v1';

afterEach(() => {
  vi.unstubAllGlobals();
});

const withCoins = (coins: number): GameState => ({ ...newGame(), coins });

describe('reading a saved game', () => {
  const reload = (game: GameState) => parseGame(JSON.stringify(game));

  it('gives back what was saved', () => {
    const game = withCoins(123);
    game.hedgehogs.push(hog({ nest: '8,14' }));
    expect(reload(game)).toEqual(game);
  });

  it('fills the habitat of a save from before insect populations', () => {
    const game = newGame();
    placeItem(game.garden, 5, 5, 'logs');
    for (const t of game.garden.tiles) delete t.insects;
    const g = reload(game)!.garden;
    expect(tileAt(g, 5, 5)!.insects).toBe(insectCapacity('logs'));
    expect(tileAt(g, 6, 5)).not.toHaveProperty('insects');
  });

  it('keeps a saved population, even an empty one', () => {
    const game = newGame();
    placeItem(game.garden, 5, 5, 'logs');
    tileAt(game.garden, 5, 5)!.insects = 0;
    expect(tileAt(reload(game)!.garden, 5, 5)!.insects).toBe(0);
  });

  it('gives each pond of a save from before ramps one ramp', () => {
    const game = newGame();
    const ponds = [
      [5, 5],
      [6, 5],
      [7, 5],
      [12, 5],
    ];
    for (const [x, y] of ponds) {
      placeItem(game.garden, x, y, 'pond');
      delete tileAt(game.garden, x, y)!.fixed;
    }
    const g = reload(game)!.garden;
    expect(ponds.map(([x, y]) => tileAt(g, x, y)!.fixed)).toEqual([true, false, false, true]);
  });

  it('has nobody at the rescue centre in a save from before the drone', () => {
    const game = newGame();
    const { awayNights: _, ...old } = hog();
    game.hedgehogs.push(old as HedgehogRecord);
    expect(reload(game)!.hedgehogs[0].awayNights).toBe(0);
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
    const { winters: _w, frame: _f, thirst: _t, ...old } = hog(over);
    game.hedgehogs.push(old as HedgehogRecord);
    expect(reload(game)!.hedgehogs[0]).toMatchObject({ winters: young ? 0 : 1, frame: 1, thirst: 0 });
  });

  it.each([
    [true, 0],
    [false, 1],
  ])('turns the old mark for the young of this year (%s) into an age', (bornThisYear, winters) => {
    const game = newGame();
    const { winters: _w, frame: _f, thirst: _t, ...old } = hog();
    game.hedgehogs.push({ ...old, bornThisYear } as unknown as HedgehogRecord);
    const [h] = reload(game)!.hedgehogs;
    expect(h).toMatchObject({ winters, frame: 1, thirst: 0 });
    expect(h).not.toHaveProperty('bornThisYear');
  });

  it('gives a save from before temperatures the average of its month', () => {
    const { temperature: _, ...old } = { ...newGame(), night: 9 };
    expect(reload(old as GameState)!.temperature).toBe(14); // July
  });

  it('gives a save from before the weather a mild night', () => {
    const { weather: _w, dryNights: _d, knownAccidents: _k, ...old } = newGame();
    expect(reload(old as GameState)).toMatchObject({ weather: 'mild', dryNights: 0, knownAccidents: [] });
  });

  it('gives no ramp to a pond that was saved without one', () => {
    const game = newGame();
    placeItem(game.garden, 5, 5, 'pond');
    expect(tileAt(reload(game)!.garden, 5, 5)!.fixed).toBe(false);
  });

  it('makes up a life story for a save from before the album', () => {
    const game = { ...newGame(), night: 8, year: 3, nextId: 7 };
    const { father: _a, mate: _b, firstYear: _c, weights: _d, seed: _e, traits: _f, quirk: _g, ...old } = hog();
    game.hedgehogs = [
      { ...old, id: 4, mother: 1, winters: 2, weight: 640 },
      { ...old, id: 5, firstSeen: 6, visits: 2 },
      { ...old, id: 6, firstSeen: 20 },
    ] as HedgehogRecord[];
    const { former: _h, ...oldGame } = game;
    const loaded = reload(oldGame as GameState)!;
    expect(loaded.former).toEqual([]);
    expect(loaded.hedgehogs.map(({ firstYear }) => firstYear)).toEqual([1, 3, 2]);
    expect(loaded.hedgehogs[0]).toMatchObject({ father: null, mate: null, weights: [640] });
    expect(loaded.hedgehogs[0].seed).not.toBe(loaded.hedgehogs[1].seed);
    expect(parseImport(exportText(loaded))).not.toBeNull();
  });

  it.each([
    ['numbers', [TRAIT.curious, 999], 999],
    ['words, as saved before the numbers', ['bolts', 'curious'], 'rain'],
    ['something else', 'constructor', null],
  ])('replaces a character it does not know: %s', (_, traits, quirk) => {
    const game = { ...newGame(), nextId: 1000 };
    const unknown = { traits, quirk } as unknown as HedgehogRecord;
    game.hedgehogs = [{ ...hog({ id: 1 }), ...unknown }, hog({ id: 2 })];
    game.former = [{ ...hog({ id: 3 }), ...unknown, leftYear: 1 }];
    const { hedgehogs, former } = parseImport(exportText(game))!.game;
    for (const hedgehog of [hedgehogs[0], former[0]]) {
      expect(hedgehog.traits).toHaveLength(2);
      for (const trait of hedgehog.traits) expect(TRAITS).toContain(trait);
      expect(QUIRKS).toContain(hedgehog.quirk);
    }
    expect(hedgehogs[1]).toMatchObject({ traits: [TRAIT.curious, TRAIT.persistent], quirk: QUIRK.rain });
  });

  it('refuses another version and broken text', () => {
    expect(parseGame(JSON.stringify({ ...newGame(), version: 2 }))).toBeNull();
    expect(parseGame('{not json')).toBeNull();
    expect(parseGame('null')).toBeNull();
  });
});

describe('several gardens', () => {
  let store: Map<string, string>;

  beforeEach(() => {
    store = new Map();
    vi.stubGlobal('localStorage', {
      get length() {
        return store.size;
      },
      key: (i: number) => [...store.keys()][i] ?? null,
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        store.set(k, v);
      },
      removeItem: (k: string) => {
        store.delete(k);
      },
    });
  });

  it('starts with a new garden and opens it again', () => {
    const { id, game } = openCurrent();
    game.coins = 123;
    saveGarden(id!, game);
    expect(openCurrent()).toEqual({ id, game });
    expect(readList().gardens).toHaveLength(1);
  });

  it('finds the save from before there were several, and keeps its place', () => {
    store.set(OLD_KEY, JSON.stringify(withCoins(77)));
    const { id, game } = openCurrent();
    expect([id, game.coins]).toEqual([1, 77]);
    saveGarden(1, withCoins(78));
    expect(parseGame(store.get(OLD_KEY)!)!.coins).toBe(78);
    expect(addGarden(newGame())).toBe(2);
    expect(readList().gardens.map((g) => g.id)).toEqual([1, 2]);
  });

  it('finds all gardens when the list is lost', () => {
    for (let i = 0; i < 3; i++) addGarden(withCoins(i));
    store.set('hedgehog-garden-saves', '{broken');
    expect(readList()).toEqual({ current: 1, nextId: 4, gardens: [{ id: 1 }, { id: 2 }, { id: 3 }] });
  });

  it('opens the garden that was chosen last', () => {
    openCurrent();
    const second = openNew().id;
    expect(openCurrent().id).toBe(second);
    setCurrent(1);
    expect(openCurrent().id).toBe(1);
  });

  it('duplicates into an independent garden', () => {
    const a = addGarden(withCoins(10))!;
    const b = duplicateGarden(a, 'Copy')!;
    saveGarden(b, withCoins(20));
    expect(readGarden(a)!.coins).toBe(10);
    expect(readGarden(b)!.coins).toBe(20);
    expect(readList().gardens[1].name).toBe('Copy');
    expect(duplicateGarden(99, 'Nothing')).toBeNull();
  });

  it('renames, and forgets an empty name', () => {
    const id = addGarden(newGame())!;
    renameGarden(id, ' Pond test ');
    expect(readList().gardens[0].name).toBe('Pond test');
    renameGarden(id, '  ');
    expect(readList().gardens[0].name).toBeUndefined();
  });

  it('deletes a garden for good, even if another tab still has it open', () => {
    openCurrent();
    const { id, game } = openNew();
    deleteGarden(id!);
    expect(saveGarden(id!, game)).toBe(false);
    expect(readGarden(id!)).toBeNull();
    expect(readList().current).toBe(1);
    expect(addGarden(newGame())).toBe(id! + 1); // the id is not used again
  });

  it("leaves a garden alone that it can't read", () => {
    store.set(OLD_KEY, '{not json');
    expect(openCurrent().id).toBe(2);
    expect(store.get(OLD_KEY)).toBe('{not json');
  });

  it('reports a full storage when adding, and leaves nothing behind', () => {
    const id = addGarden(withCoins(5))!;
    const before = new Map(store);
    localStorage.setItem = () => {
      throw new Error('QuotaExceededError');
    };
    expect(addGarden(newGame())).toBeNull();
    expect(saveGarden(id, newGame())).toBe(false);
    expect(store).toEqual(before);
  });

  it('exports a garden with its name, and imports the same one', () => {
    const game = withCoins(42);
    placeItem(game.garden, 5, 5, 'house');
    game.hedgehogs.push(hog({ id: 1, nest: '5,5' }));
    game.nextId = 2;
    expect(parseImport(exportText(game, 'Tom & "Pond"'))).toEqual({ name: 'Tom & "Pond"', game });
  });

  it('stays playable when storage is disabled', () => {
    const blocked = () => {
      throw new Error('SecurityError');
    };
    vi.stubGlobal('localStorage', {
      get length() {
        return blocked();
      },
      key: blocked,
      getItem: blocked,
      setItem: blocked,
      removeItem: blocked,
    });
    expect(openCurrent()).toMatchObject({ id: null, game: { coins: 60 } });
    expect(() => deleteGarden(1)).not.toThrow();
  });
});

describe('importing a file', () => {
  /** A file whose game was changed by `spoil`. */
  const file = (spoil: (g: any) => void = () => {}) => {
    const game = demoGame({ seed: 1, steep: false, dangers: true, family: false });
    game.hedgehogs.push(hog({ id: game.nextId++ }));
    spoil(game);
    return JSON.stringify({ app: 'hedgehog-garden', game });
  };

  it('accepts the stocked garden', () => {
    expect(parseImport(file())).not.toBeNull();
  });

  it.each(['', '{not json', 'null', '[]', '{}', '{"app":"hedgehog-garden"}', JSON.stringify(newGame())])(
    'refuses a file that is no exported garden: %.30s',
    (text) => {
      expect(parseImport(text)).toBeNull();
    },
  );

  it.each<[string, (g: any) => void]>([
    [
      'another version',
      (g) => {
        g.version = 2;
      },
    ],
    [
      'another garden size',
      (g) => {
        g.garden.w = 10;
      },
    ],
    [
      'missing tiles',
      (g) => {
        g.garden.tiles.pop();
      },
    ],
    [
      'an unknown tile',
      (g) => {
        g.garden.tiles[40].type = 'volcano';
      },
    ],
    [
      'a tile named like an object method',
      (g) => {
        g.garden.tiles[40].type = 'constructor';
      },
    ],
    [
      'text instead of coins',
      (g) => {
        g.coins = 'many';
      },
    ],
    [
      'a night after the season',
      (g) => {
        g.night = 24;
      },
    ],
    [
      'no hedgehog list',
      (g) => {
        delete g.hedgehogs;
      },
    ],
    [
      'a hedgehog without weight',
      (g) => {
        delete g.hedgehogs[0].weight;
      },
    ],
    [
      'a hedgehog id that would be given again',
      (g) => {
        g.nextId = g.hedgehogs[0].id;
      },
    ],
    [
      'a nest outside the garden',
      (g) => {
        g.hedgehogs[0].nest = '99,99';
      },
    ],
    [
      'a nest on the lawn',
      (g) => {
        g.hedgehogs[0].nest = '3,3';
        g.garden.tiles[3 * 32 + 3] = { type: 'grass', seed: 0 };
      },
    ],
    [
      'a seed outside 0 to 1, which would stop the drawing',
      (g) => {
        g.garden.tiles[40].seed = 1e300;
      },
    ],
    [
      'a weight no hedgehog can have',
      (g) => {
        g.hedgehogs[0].weight = 1e300;
      },
    ],
    [
      'a build no hedgehog can have',
      (g) => {
        g.hedgehogs[0].frame = 5;
      },
    ],
    [
      'a thirst above 1',
      (g) => {
        g.hedgehogs[0].thirst = 2;
      },
    ],
    [
      'an age that is no number',
      (g) => {
        g.hedgehogs[0].winters = 'old';
      },
    ],
    [
      'former hedgehogs that are no list',
      (g) => {
        g.former = {};
      },
    ],
    [
      'a former hedgehog with an id of one still here',
      (g) => {
        g.former = [{ ...g.hedgehogs[0], nest: null, leftYear: 1 }];
      },
    ],
    [
      'a father that is no id',
      (g) => {
        g.hedgehogs[0].father = 'Tom';
      },
    ],
    [
      'a mate without a night',
      (g) => {
        g.hedgehogs[0].mate = { id: 1 };
      },
    ],
    [
      'an impossible weight in its past',
      (g) => {
        g.hedgehogs[0].weights = [500, 1e300];
      },
    ],
    [
      'looks outside 0 to 1',
      (g) => {
        g.hedgehogs[0].seed = -1;
      },
    ],
    [
      'an impossible temperature',
      (g) => {
        g.temperature = 1e300;
      },
    ],
    [
      "a weather that doesn't exist",
      (g) => {
        g.weather = 'fog';
      },
    ],
    [
      'an unknown accident',
      (g) => {
        g.knownAccidents = ['wolf' as never];
      },
    ],
    [
      'an accident listed twice',
      (g) => {
        g.knownAccidents = ['pond', 'pond'];
      },
    ],
    [
      'an endless dry spell',
      (g) => {
        g.dryNights = 1000;
      },
    ],
    [
      'a count too large to count on',
      (g) => {
        g.nextId = 2 ** 53;
      },
    ],
    [
      'two hedgehogs with one id',
      (g) => {
        g.hedgehogs.push({ ...g.hedgehogs[0] });
      },
    ],
    [
      'a broken log',
      (g) => {
        g.log = [null];
      },
    ],
  ])('refuses %s', (_, spoil) => {
    expect(parseImport(file(spoil))).toBeNull();
  });

  it("limits the insects, so that a night can't run forever", () => {
    const { game } = parseImport(
      file((g) => {
        for (const t of g.garden.tiles) t.insects = 1e300;
      }),
    )!;
    for (const t of game.garden.tiles) expect(t.insects).toBe(insectCapacity(t.type));
  });

  it('removes HTML from names and log', () => {
    const evil = '<img src=x onerror="alert(1)">';
    const { game } = parseImport(
      file((g) => {
        g.hedgehogs[0].name = evil;
        g.log = [
          { night: 0, year: 1, msg: evil },
          { night: 0, year: 1, message: { key: 'visitor', params: { name: evil } } },
        ];
      }),
    )!;
    expect(JSON.stringify([game.hedgehogs, game.log])).not.toMatch(/[<>&]/);
    expect(game.hedgehogs[0].name).toBe('img src=x onerror=alert(1)');
  });
});
