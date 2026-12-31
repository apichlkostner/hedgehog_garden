// The dangers of a new garden: light well, cellar stairs, mower and slug pellets, open and made safe.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { endNight, newGame, rewardSafeHouse } from '../src/sim/game';
import { parseGame } from '../src/sim/old-saves';
import {
  allDangers,
  canFix,
  canPlace,
  clearPellets,
  findTiles,
  fix,
  houseDangers,
  insectCapacity,
  isHedgehogFriendly,
  isSafe,
  pitEdges,
  placeItem,
  plaquePlace,
  removeItem,
  removeRamp,
  tileAt,
} from '../src/model/garden';
import { Guests } from '../src/sim/guests';
import { de } from '../src/lang/de';
import { en } from '../src/lang/en';
import type { Msg } from '../src/model/messages';
import { DayMowers, Mower } from '../src/sim/mower';
import { type Actor, hadAccident } from '../src/sim/actor';
import { DAWN, Night, STEP } from '../src/sim/night';
import { exportText, parseImport } from '../src/sim/saves';
import type { DangerType, GameState, TileType } from '../src/model/types';
import { fakeNight, fixRandom, hog, plainGame, seedRandom } from './helpers';

afterEach(() => {
  vi.restoreAllMocks();
});

function put(game: GameState, x: number, y: number, type: TileType, fixed = false): void {
  Object.assign(tileAt(game.garden, x, y)!, { type, fixed });
}

/** A night in which a mother of 900 g and hoglets of these weights have just come out of their house at (16,10). */
function family(game: GameState, ...weights: number[]) {
  seedRandom(1);
  removeItem(game.garden, 0, 10); // no visitors
  placeItem(game.garden, 16, 10, 'house');
  const mum = hog({ name: 'Mum', sex: 'f', weight: 900, nest: '16,10' });
  game.hedgehogs.push(
    mum,
    ...weights.map((weight) => hog({ weight, nest: '16,10', hoglet: true, winters: 0, mother: mum.id })),
  );
  const events: Msg[] = [];
  const night = new Night(game, (m) => events.push(m));
  for (const a of night.actors) a.spawnAt = 0;
  night.update(STEP);
  const [mother, ...young] = night.actors;
  return { night, mother, young, events };
}

/** Lets a hedgehog walk from the tile at x=9 to the one at x=11, both in row 10. */
function walkPast(a: Actor): void {
  Object.assign(a, {
    x: 9.5,
    y: 10.5,
    state: 'wander',
    timer: 0,
    untilRethink: 99,
    path: [
      [10.5, 10.5],
      [11.5, 10.5],
    ],
  });
}

function run(night: Night, until: () => boolean): void {
  while (!until()) {
    if (night.done) throw new Error('the night ended first');
    night.update(STEP);
  }
}

describe('a new garden', () => {
  it('has a house wall and open dangers, which can all be dealt with', () => {
    const { garden } = newGame();
    const unsafe = () => findTiles(garden, () => true).filter(({ x, y }) => !isSafe(garden, x, y));
    expect(new Set(unsafe().map(({ tile }) => tile.type))).toEqual(new Set(['lightwell', 'stairs', 'mower']));
    for (const { x, y } of unsafe()) if (canFix(garden, x, y).ok) fix(garden, x, y);
    expect(unsafe()).toEqual([]);
    const pellets = findTiles(garden, (t) => t.type === 'pellets');
    expect(pellets.length).toBeGreaterThan(0);
    for (const { x, y } of pellets) {
      expect(canFix(garden, x, y)).toEqual({ ok: false, reason: 'justRemove' });
      expect(clearPellets(garden, x, y)).toBe(true);
      expect(tileAt(garden, x, y)!.type).toBe('grass');
    }
  });

  it('keeps its house: nothing is built there, removed, or made unsafe again', () => {
    const { garden } = newGame();
    for (const [x, y] of [
      [12, 0],
      [13, 1],
      [17, 1],
      [20, 1],
    ]) {
      const { type } = tileAt(garden, x, y)!;
      expect(canPlace(garden, x, y, 'flowers')).toEqual({ ok: false, reason: 'isHouse' });
      expect(canPlace(garden, x, y, 'hole').ok).toBe(false);
      expect(removeItem(garden, x, y)).toBeNull();
      if (canFix(garden, x, y).ok) fix(garden, x, y);
      expect(removeRamp(garden, x, y)).toBeNull();
      expect(isSafe(garden, x, y)).toBe(true);
      expect(tileAt(garden, x, y)!.type).toBe(type);
    }
  });

  it('needs one fix for both tiles of the stairs', () => {
    const { garden } = newGame();
    fix(garden, 18, 1);
    expect(isSafe(garden, 17, 1)).toBe(true);
    expect(canFix(garden, 17, 1)).toEqual({ ok: false, reason: 'alreadySafe' });
    expect(isSafe(garden, 13, 1)).toBe(false);
  });

  it('is not entered by cats over the house', () => {
    const { garden } = newGame();
    for (let seed = 1; seed <= 150; seed++) {
      seedRandom(seed);
      const guests = new Guests(['cat']);
      guests.call('cat');
      guests.update(garden, STEP, null);
      const [{ x, y }] = guests.list;
      expect(y < 0 && x > 11 && x < 21).toBe(false);
    }
  });
});

it('counts the dangers of the house that are dealt with, each kind once', () => {
  const { garden } = newGame();
  const done = () => houseDangers(garden)!.done;
  expect(houseDangers(garden)).toEqual({ done: 0, total: 4 });
  fix(garden, 17, 1); // one of the two tiles of stairs
  expect(done()).toBe(1);
  const [first, second] = findTiles(garden, (t) => t.type === 'pellets');
  clearPellets(garden, first.x, first.y);
  expect(done()).toBe(1);
  clearPellets(garden, second.x, second.y);
  expect(done()).toBe(2);
  placeItem(garden, 15, 10, 'pond'); // bought, so it isn't one of them
  fix(garden, 13, 1);
  fix(garden, 20, 1);
  expect(houseDangers(garden)).toEqual({ done: 4, total: 4 });
  expect(houseDangers(plainGame().garden)).toBeNull();
});

it('counts all ponds as one more danger, also in a garden without a house', () => {
  const { garden } = plainGame();
  expect(allDangers(garden)).toEqual({ done: 0, total: 0 });
  placeItem(garden, 5, 5, 'pond');
  placeItem(garden, 15, 10, 'pond');
  fix(garden, 5, 5);
  expect(allDangers(garden)).toEqual({ done: 0, total: 1 });
  fix(garden, 15, 10);
  expect(allDangers(garden)).toEqual({ done: 1, total: 1 });
});

describe('a safe house', () => {
  /** Deals with all dangers of the house but the light well. */
  const nearlySafe = () => {
    const game = newGame();
    const { garden } = game;
    for (const { x, y } of findTiles(garden, (t) => t.type === 'pellets')) clearPellets(garden, x, y);
    fix(garden, 17, 1);
    fix(garden, 20, 1);
    return { game, garden };
  };

  it('is rewarded once, for the last of its dangers', () => {
    const { game, garden } = nearlySafe();
    const before = houseDangers(garden);
    expect(rewardSafeHouse(game, before)).toBeNull();
    fix(garden, 13, 1);
    expect(rewardSafeHouse(game, before)).toEqual({ key: 'houseSafe', params: { coins: 15, plaque: true } });
    expect(rewardSafeHouse(game, houseDangers(garden))).toBeNull();
    expect(game.coins).toBe(75);
  });

  it('wears a plaque as long as no pond is without a ramp', () => {
    const { game, garden } = nearlySafe();
    const before = houseDangers(garden);
    placeItem(garden, 15, 10, 'pond');
    fix(garden, 13, 1);
    expect(rewardSafeHouse(game, before)).toMatchObject({ params: { plaque: false } });
    expect(isHedgehogFriendly(garden)).toBe(false);
    expect(allDangers(garden)).toEqual({ done: 4, total: 5 });
    fix(garden, 15, 10);
    expect(allDangers(garden)).toEqual({ done: 5, total: 5 });
    expect(isHedgehogFriendly(garden)).toBe(true);
    expect(tileAt(garden, plaquePlace(garden)!.x, plaquePlace(garden)!.y)!.type).toBe('wall');
    removeRamp(garden, 15, 10);
    expect(isHedgehogFriendly(garden)).toBe(false);
  });

  it('is not there in a garden from before the house', () => {
    const { garden } = plainGame();
    expect([isHedgehogFriendly(garden), plaquePlace(garden)]).toEqual([false, null]);
  });
});

it.each([en, de])('nothing gives the dangers away in $langName', ({ log, tools, page }) => {
  const told = [
    log.welcome({}),
    log.tip({}),
    log.dangers({}),
    log.freshGarden({}),
    page.dangerHint,
    ...Object.values(tools).map((t) => t.desc),
  ].join(' ');
  expect(told).not.toMatch(/pellet|mower|stairs|well\b|Schneckenkorn|Mäh|treppe|schacht/i);
});

describe('saved dangers', () => {
  it('turn the ramp of an older save into a fix, and add nothing to its garden', () => {
    const game = plainGame();
    for (const [x, ramp] of [
      [5, true],
      [9, false],
    ] as const) {
      placeItem(game.garden, x, 5, 'pond');
      const t = tileAt(game.garden, x, 5)!;
      delete t.fixed;
      Object.assign(t, { ramp });
    }
    const { garden } = parseGame(JSON.stringify(game))!;
    expect(tileAt(garden, 5, 5)).toMatchObject({ type: 'pond', fixed: true });
    expect(tileAt(garden, 9, 5)).toMatchObject({ type: 'pond', fixed: false });
    for (const t of garden.tiles) expect(t).not.toHaveProperty('ramp');
    expect(garden.tiles.map((t) => t.type)).toEqual(game.garden.tiles.map((t) => t.type));
  });

  it('survive an export, but not with a broken fix', () => {
    const game = newGame();
    fix(game.garden, 13, 1);
    expect(parseImport(exportText(game))!.game).toEqual(game);
    Object.assign(tileAt(game.garden, 13, 1)!, { fixed: 'yes' });
    expect(parseImport(exportText(game))).toBeNull();
  });

  it('are named in the log, and an old log means the pond', () => {
    expect(en.log.fellIn({ name: 'Pip' })).toContain('the pond');
    expect(en.log.fellIn({ name: 'Pip', danger: 'stairs' })).toContain('the cellar stairs');
    expect(en.log.droneRescue({ names: ['Pip'], coins: 15 })).toContain('ramp');
    expect(en.log.droneRescue({ names: ['Pip'], coins: 15, danger: 'mower' })).toContain('timer');
    expect(en.log.droneRescue({ names: ['Pip'], coins: 0, danger: 'mower', nextCost: 15 })).toMatch(/free.*15.*timer/);
  });
});

describe.each(['lightwell', 'stairs'] as const)('walking past: %s', (type) => {
  const past = (fixed: boolean) => {
    const game = plainGame();
    put(game, 10, 9, type, fixed);
    return family(game, 200, 400);
  };

  it('may end in it, and the drone comes', () => {
    const { night, mother, events } = past(false);
    walkPast(mother);
    const insect = { x: 0, y: 0, dead: false, claimed: mother } as unknown as NonNullable<Actor['insect']>;
    mother.insect = insect;
    fixRandom(0);
    run(night, () => mother.rescued !== null);
    expect(mother).toMatchObject({ rescued: type, state: 'trapped', insect: null });
    expect(insect.claimed).toBeNull();
    expect(events).toContainEqual({ key: 'fellIn', params: { name: 'Mum', danger: type } });
    run(night, () => mother.state === 'airlift');
    expect([mother.x, mother.y]).toEqual([10.5, 9.5]);
    run(night, () => mother.state === 'gone');
  });

  it('goes well with luck, once it is safe, and for small hoglets', () => {
    for (const [fixed, roll, who] of [
      [false, 0.99, 0],
      [true, 0, 0],
      [false, 0, 1],
    ] as const) {
      const { night } = past(fixed);
      const a = night.actors[who];
      a.mother = null;
      walkPast(a);
      fixRandom(roll);
      run(night, () => a.x > 11);
      expect(a.rescued).toBeNull();
    }
  });

  it('is worth one message a night when somebody passes it and it is safe', () => {
    for (const fixed of [true, false]) {
      const {
        night,
        mother,
        young: [small, big],
        events,
      } = past(fixed);
      const passed = () => events.filter((m) => m.key === 'passedSafely');
      fixRandom(0.99);
      const pass = (a: Actor): void => {
        a.mother = null;
        walkPast(a);
        run(night, () => a.x > 11);
      };
      pass(small); // would not have fallen in anyway
      expect(passed()).toEqual([]);
      pass(mother);
      pass(big);
      expect(passed()).toEqual(fixed ? [{ key: 'passedSafely', params: { name: 'Mum', danger: type } }] : []);
    }
  });

  it('can happen on the way home, and to a hoglet that goes out alone', () => {
    const {
      night,
      young: [, big],
    } = past(false);
    walkPast(big);
    Object.assign(big, { goingHome: true, state: 'toNest' });
    fixRandom(0);
    run(night, () => big.rescued !== null);
    night.t = DAWN * night.duration;
    night.update(STEP);
    expect(big.state).toBe('trapped');
  });
});

describe('a mower', () => {
  /** The mower stands right beside this hedgehog. */
  const meet = (m: Mower, a: Actor): void => {
    a.x = m.x + 0.4;
    a.y = m.y;
  };
  const withMower = (...weights: number[]) => {
    const game = plainGame();
    put(game, 10, 15, 'mower');
    const f = family(game, ...weights);
    return { ...f, game, mower: f.night.mowers[0] };
  };

  it('stays on the lawn all night, and gets around', () => {
    for (let seed = 1; seed <= 5; seed++) {
      const game = newGame();
      placeItem(game.garden, 10, 8, 'flowers');
      placeItem(game.garden, 20, 12, 'pond');
      seedRandom(seed);
      const mower = Mower.from(game.garden, { x: 20, y: 1 })!;
      const visited = new Set<string>();
      while (mower.y < 2.5) mower.update(STEP); // out of its station
      for (let t = 0; t < 120; t += STEP) {
        mower.update(STEP);
        const x = Math.floor(mower.x);
        const y = Math.floor(mower.y);
        expect(['grass', 'pellets']).toContain(tileAt(game.garden, x, y)!.type);
        visited.add(`${x},${y}`);
      }
      expect(visited.size).toBeGreaterThan(50);
    }
  });

  it('stays at its station if there is no lawn around it', () => {
    const { garden } = plainGame();
    for (const [x, y] of [
      [9, 5],
      [11, 5],
      [10, 4],
      [10, 6],
    ])
      placeItem(garden, x, y, 'shrub');
    expect(Mower.from(garden, { x: 10, y: 5 })).toBeNull();
  });

  it('runs by day, with a timer or without, and copes with what is built in its way', () => {
    const { garden } = plainGame();
    Object.assign(tileAt(garden, 10, 5)!, { type: 'mower', fixed: true });
    const mowers = new DayMowers();
    const drive = (seconds: number): void => {
      for (let t = 0; t < seconds; t += STEP) mowers.update(garden, STEP);
    };
    seedRandom(1);
    drive(20);
    expect(mowers.list).toHaveLength(1);
    const [{ x, y }] = mowers.list;
    expect(Math.hypot(x - 10.5, y - 5.5)).toBeGreaterThan(2);
    placeItem(garden, Math.floor(x), Math.floor(y), 'pond'); // right under it
    mowers.update(garden, STEP);
    expect(mowers.list[0]).toMatchObject({ x: 10.5, y: 5.5 }); // starts again at its station
    for (const [px, py] of [
      [9, 5],
      [11, 5],
      [10, 4],
      [10, 6],
    ]) {
      if (tileAt(garden, px, py)!.type === 'grass') placeItem(garden, px, py, 'shrub');
    }
    expect(new DayMowers().list).toEqual([]);
    const shutIn = new DayMowers();
    shutIn.update(garden, STEP);
    expect(shutIn.list).toEqual([]);
  });

  it('hurts a hedgehog, and then the drone searches for her young', () => {
    const {
      night,
      mother,
      young: [y],
      mower,
      events,
    } = withMower(200);
    meet(mower, mother);
    fixRandom(0);
    night.update(STEP);
    expect(mother).toMatchObject({ rescued: 'mower', state: 'hurt', path: [] });
    expect(events).toContainEqual({ key: 'mowerHurt', params: { name: 'Mum' } });
    seedRandom(1);
    run(night, () => y.state === 'gone');
    expect(y.rescued).toBe('nest');
  });

  it('can hurt a hoglet that the search has sent home: the drone then takes only the others', () => {
    const {
      night,
      mother,
      young: [small, big],
      mower,
      events,
    } = withMower(200, 400);
    const hurt = (a: Actor) => {
      meet(mower, a);
      fixRandom(0);
      night.update(STEP);
      expect(a).toMatchObject({ rescued: 'mower', state: 'hurt' });
      seedRandom(1);
    };
    hurt(mother);
    run(night, () => mother.y < 0);
    Object.assign(big, { x: 25.5, y: 16.5, state: 'idle', path: [] }); // still out when the search starts
    run(night, () => night.drones.length > 0);
    expect(big.state).toBe('toNest');
    hurt(big);
    run(night, () => night.drones.length === 0);
    expect(small).toMatchObject({ rescued: 'nest', state: 'gone' });
    run(night, () => big.state === 'gone'); // with a drone of its own
    expect(big.rescued).toBe('mower');
    expect(events.filter((e) => e.key === 'foundYoung')).toEqual([
      { key: 'foundYoung', params: { names: [small.rec.name] } },
    ]);
  });

  it('may turn away in time: one meeting counts once, and the hedgehog walks on', () => {
    const { night, mother, mower } = withMower();
    meet(mower, mother);
    fixRandom(0.99);
    night.update(STEP);
    expect(mother).toMatchObject({ rescued: null, state: 'sniff', path: [] });
    fixRandom(0); // would hurt it, but this is still the same meeting
    night.update(STEP);
    expect(mother.rescued).toBeNull();
    seedRandom(1);
    run(night, () => mother.path.length > 0);
  });

  it('gives a nest free again that the hedgehog was about to move into', () => {
    const { night, mother, mower } = withMower();
    Object.assign(mother, { goingHome: true, claimNest: '5,5' });
    meet(mower, mother);
    fixRandom(0.99);
    night.update(STEP);
    expect(mother.claimNest).toBeNull();
    seedRandom(1);
    run(night, () => mother.state === 'toNest'); // goes home before dawn as it had planned
  });

  it('spares small hoglets, and runs only by day with a timer', () => {
    const {
      night,
      young: [y],
      mower,
      game,
    } = withMower(200);
    meet(mower, y);
    fixRandom(0);
    night.update(STEP);
    expect(y.rescued).toBeNull();
    fix(game.garden, 10, 15);
    expect(new Night(game).mowers).toEqual([]);
  });
});

it.each<DangerType>(['lightwell', 'stairs', 'mower'])(
  'a safe %s changes nothing about a night but its tile',
  (type) => {
    const play = (tile: TileType) => {
      const game = plainGame();
      put(game, 12, 8, tile, true);
      const { night } = family(game, 200, 400);
      while (!night.done) night.update(STEP);
      return night.actors.map(({ x, y, ate, hunger }) => ({ x, y, ate, hunger }));
    };
    expect(play(type)).toEqual(play('wall'));
  },
);

it('only open pits have dangerous edges', () => {
  const { garden } = newGame();
  expect(pitEdges(garden).get('13,2')).toEqual({ x: 13, y: 1 });
  fix(garden, 13, 1);
  fix(garden, 17, 1);
  expect(pitEdges(garden).size).toBe(0);
});

it('the morning report names every danger, and each flight is paid', () => {
  const game = plainGame();
  game.coins = 100;
  game.knownAccidents = ['pond', 'mower'];
  const hogs = (['pond', 'mower', 'mower'] as const).map(
    (rescued, i) => [hog({ name: `H${i}` }), { rescued }] as const,
  );
  game.hedgehogs.push(...hogs.map(([r]) => r));
  const { lines } = endNight(game, fakeNight(hogs.map(([r, o]) => [r, o])));
  expect(lines).toEqual([
    { key: 'droneRescue', params: { names: ['H0'], coins: 15, danger: 'pond' } },
    { key: 'droneRescue', params: { names: ['H1', 'H2'], coins: 30, danger: 'mower' } },
  ]);
  expect(game.coins).toBe(55);
  expect(hadAccident({ rescued: 'nest' } as Actor)).toBe(false);
});

describe('slug pellets', () => {
  /** Two log piles, one within reach of the pellets. */
  const withPellets = () => {
    const game = plainGame();
    put(game, 10, 10, 'pellets');
    placeItem(game.garden, 12, 10, 'logs');
    placeItem(game.garden, 20, 10, 'logs');
    const insects = (x: number) => tileAt(game.garden, x, 10)!.insects!;
    return { game, near: () => insects(12), far: () => insects(20) };
  };
  const nights = (game: GameState, n: number): void => {
    for (let i = 0; i < n; i++) endNight(game, fakeNight([]));
  };

  it('kill the insects around them, which recover once they are gone', () => {
    const { game, near, far } = withPellets();
    const start = near();
    nights(game, 6);
    expect(near()).toBeLessThan(start / 4);
    expect(far()).toBeGreaterThan(start);
    clearPellets(game.garden, 10, 10);
    nights(game, 12);
    expect(near()).toBeGreaterThan(insectCapacity('logs') * 0.6);
  });

  it('make the morning report hint at them once, when the insects of an established item get few', () => {
    const { game } = withPellets();
    const hints = (n: number) =>
      Array.from({ length: n }, () => endNight(game, fakeNight([])).lines.filter((l) => l.key === 'insectsDying'));
    expect(hints(6).flat()).toEqual([]); // new items were never full
    tileAt(game.garden, 12, 10)!.insects = insectCapacity('logs');
    const hint = [{ key: 'insectsDying', params: { item: 'logs' } }];
    expect(hints(6)).toEqual([[], hint, [], [], [], []]);
  });

  it('also keep them from recovering over the winter', () => {
    const { game, near, far } = withPellets();
    nights(game, 24);
    expect(game.year).toBe(2);
    expect(near()).toBeLessThan(0.1);
    expect(far()).toBe(insectCapacity('logs'));
  });
});
