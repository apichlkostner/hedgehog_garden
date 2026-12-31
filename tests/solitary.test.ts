// Hedgehogs stay for a part of the night, avoid each other and quarrel at the feeder.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { stockGarden } from '../src/dev/demo';
import { endNight } from '../src/sim/game';
import { placeItem, removeItem } from '../src/model/garden';
import { type Actor, distance } from '../src/sim/actor';
import { DAWN, Night, STEP } from '../src/sim/night';
import type { Msg } from '../src/model/messages';
import type { GameState, HedgehogRecord } from '../src/model/types';
import { fakeNight, fixRandom, hog, plainGame, seedRandom } from './helpers';

afterEach(() => {
  vi.restoreAllMocks();
});

/** A garden with a house at 8,14, a fence hole at 0,10 and these hedgehogs. Nobody new comes. */
function garden(hogs: HedgehogRecord[], setup: (game: GameState) => void = () => {}): GameState {
  seedRandom(3);
  const game = plainGame();
  placeItem(game.garden, 8, 14, 'house');
  game.hedgehogs.push(...hogs);
  setup(game);
  return game;
}

/** Plays the night and returns when each hedgehog was gone or in bed, as a fraction of the night. */
function play(night: Night): Map<HedgehogRecord, number> {
  const ended = new Map<HedgehogRecord, number>();
  while (!night.done) {
    night.update(STEP);
    for (const a of night.actors) {
      if ((a.state === 'gone' || a.state === 'sleeping') && !ended.has(a.rec)) ended.set(a.rec, night.phase);
    }
  }
  return ended;
}

const actorOf = (night: Night, r: HedgehogRecord): Actor => night.actors.find((a) => a.rec === r)!;

describe('a part of the night', () => {
  it('is what a new visitor stays, and the rest brings some food elsewhere', () => {
    const night = new Night(garden([]));
    const ended = play(night);
    expect(night.actors.length).toBeGreaterThan(0);
    for (const a of night.actors) {
      expect(a.state).toBe('gone');
      expect(a.elsewhere).toBeGreaterThan(0.3);
      expect(a.elsewhere).toBeLessThan(1);
    }
    expect(Math.min(...ended.values())).toBeLessThan(DAWN);
  });

  it('is what a resident stays too, and it keeps its nest', () => {
    const r = hog({ weight: 900, nest: '8,14' });
    const night = new Night(garden([r]));
    expect(play(night).get(r)).toBeLessThan(DAWN);
    expect(actorOf(night, r)).toMatchObject({ state: 'gone', leftThirsty: false });
    expect(actorOf(night, r).elsewhere).toBeGreaterThan(0);
    expect(r.nest).toBe('8,14');
  });

  it('is the whole night if there is no way out', () => {
    const r = hog({ weight: 900, nest: '8,14' });
    const night = new Night(
      garden([r], ({ garden }) => {
        removeItem(garden, 0, 10);
      }),
    );
    expect(play(night).get(r)).toBeGreaterThan(DAWN);
    expect(actorOf(night, r)).toMatchObject({ state: 'sleeping', elsewhere: 0 });
  });

  it('is the whole night for a mother and her hoglets', () => {
    const mother = hog({ sex: 'f', weight: 900, nest: '8,14' });
    const young = [200, 400].map((weight) =>
      hog({ weight, hoglet: true, winters: 0, mother: mother.id, nest: '8,14' }),
    );
    const night = new Night(garden([mother, ...young]));
    const ended = play(night);
    for (const r of [mother, ...young]) {
      expect(ended.get(r)).toBeGreaterThan(DAWN);
      expect(actorOf(night, r).state).toBe('sleeping');
    }
  });

  it('is the whole night for a visitor that may move in', () => {
    const r = hog({ weight: 900, visits: 3 });
    const night = new Night(garden([r]));
    const a = actorOf(night, r);
    expect(a).toBeDefined();
    while (!night.done) {
      night.update(STEP);
      a.hunger = Math.min(a.hunger, 0.4);
    }
    expect(a.newResident).toBe(true);
    expect(r.nest).toBe('8,14');
  });

  it('has only as many visitors waiting for a nest as there are free ones', () => {
    const hogs = [1, 2, 3].map(() => hog({ weight: 900, visits: 3 }));
    const night = new Night(garden(hogs, ({ garden }) => placeItem(garden, 31, 10, 'hole')));
    const known = night.actors.filter((a) => hogs.includes(a.rec));
    expect(known.length).toBeGreaterThan(1);
    while (!night.done) {
      night.update(STEP);
      for (const a of known) a.hunger = Math.min(a.hunger, 0.4);
      expect(known.filter((a) => a.settling).length).toBeLessThanOrEqual(1);
    }
    expect(known.filter((a) => a.newResident)).toHaveLength(1);
  });

  it('is given to everyone in turn, so that visitors arrive spread out', () => {
    const night = new Night(garden([], stockGardenWithoutHouse));
    const at = night.actors.map((a) => a.spawnAt / night.duration).sort((p, q) => p - q);
    expect(at.length).toBeGreaterThan(3);
    const slot = 0.65 / at.length;
    at.forEach((t, i) => {
      expect(Math.floor((t - 0.03) / slot)).toBe(i);
    });
  });

  it('brings weight for the time elsewhere', () => {
    const game = plainGame();
    const [here, away] = [hog({ weight: 800 }), hog({ weight: 800 })];
    game.hedgehogs.push(here, away);
    endNight(
      game,
      fakeNight([
        [here, {}],
        [away, { elsewhere: 0.5 }],
      ]),
    );
    expect(away.weight - here.weight).toBe(30);
  });
});

/** Two residents out on the lawn, 2 tiles apart, with nobody else about. */
function pair(over: Partial<HedgehogRecord>[] = [{}, {}], events: Msg[] = []) {
  const hogs = over.map((o, i) => hog({ name: 'AB'[i], weight: 900, nest: '8,14', ...o }));
  const game = garden(hogs, ({ garden }) => {
    removeItem(garden, 0, 10);
    placeItem(garden, 20, 8, 'food');
  });
  const night = new Night(game, (m) => events.push(m));
  const [a, b] = night.actors;
  for (const x of [a, b]) Object.assign(x, { spawnAt: 0, state: 'idle', appeared: true, thirst: 0 });
  return { night, a, b };
}

describe('two that meet', () => {
  it('sometimes go for each other and quarrel, which is not about the food', () => {
    const events: Msg[] = [];
    const { night, a, b } = pair([{}, {}], events);
    Object.assign(a, { x: 14.5, y: 10.5, state: 'wander', path: [[20.5, 10.5]] });
    Object.assign(b, { x: 16.5, y: 10.5, state: 'sniff', timer: 5 });
    fixRandom(0);
    night.update(STEP);
    expect([a.state, b.state]).toEqual(['quarrel', 'quarrel']);
    while (a.state === 'quarrel' || b.state === 'quarrel') night.update(STEP);
    expect(events).toContainEqual({ key: 'quarrelMet', params: expect.anything() });
    expect(night.quarrels).toBe(0);
    expect([a.state, b.state].sort()).toEqual(['idle', 'rolledUp']);
    expect([a.shunned, b.shunned]).toEqual([null, null]);
  });

  it('do not quarrel across a pond', () => {
    const { night, a, b } = pair();
    placeItem(night.g, 15, 10, 'pond');
    Object.assign(a, { x: 14.5, y: 10.5, state: 'wander', path: [[14.5, 14.5]] });
    Object.assign(b, { x: 16.5, y: 10.5, state: 'sniff', timer: 5 });
    fixRandom(0);
    night.update(STEP);
    expect(a.state).toBe('avoid');
  });

  it('go different ways', () => {
    const { night, a, b } = pair();
    fixRandom(0.5);
    Object.assign(a, { x: 14.5, y: 10.5, state: 'wander', path: [[20.5, 10.5]] });
    Object.assign(b, { x: 16.5, y: 10.5, state: 'sniff', timer: 5 });
    night.update(STEP);
    expect(a.state).toBe('avoid');
    let nearest = Infinity;
    for (let t = 0; t < 4; t += STEP) {
      night.update(STEP);
      nearest = Math.min(nearest, distance(a, b));
    }
    expect(nearest).toBeGreaterThan(1.5);
    expect(distance(a, b)).toBeGreaterThan(2.5);
  });

  it('do not mind if one is a hoglet', () => {
    const { night, a, b } = pair([{}, { weight: 400, hoglet: true }]);
    Object.assign(a, { x: 14.5, y: 10.5, state: 'wander', path: [[20.5, 10.5]] });
    Object.assign(b, { x: 16.5, y: 10.5, state: 'sniff', timer: 5 });
    night.update(STEP);
    expect(a.state).toBe('wander');
  });
});

describe('at the feeder', () => {
  /** B eats, and A arrives with every random roll at `roll`. */
  function arrive(roll: number, over?: Partial<HedgehogRecord>[]) {
    const events: Msg[] = [];
    const { night, a, b } = pair(over, events);
    const feeder = { x: 20, y: 8, tile: night.g.tiles[8 * night.g.w + 20] };
    // The night's own reference to the feeder, as decide() would set it.
    const own = (night as unknown as { foodTiles: (typeof feeder)[] }).foodTiles[0];
    Object.assign(b, { x: 21.12, y: 8.5, facing: Math.PI, state: 'feed', timer: 9, feeder: own, seat: 0, bowls: 1 });
    Object.assign(a, { x: 18.5, y: 8.5, facing: 0, state: 'toFood', feeder: own, path: [[20.5, 8.5]], hunger: 0.9 });
    fixRandom(roll);
    while (a.state === 'toFood') {
      const { x } = a;
      night.update(STEP);
      expect(Math.abs(a.x - x)).toBeLessThan(0.15); // it walks to its place, without a jump
    }
    return { night, a, b, events, own };
  }

  /** Plays on until the quarrel is decided, with every random roll at `roll`. */
  function decide(night: Night, roll: number): void {
    fixRandom(roll);
    while (!night.quarrels) night.update(STEP);
  }

  it('one may start a quarrel, in which they shove each other around', () => {
    const { night, a, b } = arrive(0);
    expect([a.state, b.state]).toEqual(['quarrel', 'quarrel']);
    seedRandom(1);
    const start = { x: a.x, y: a.y };
    let furthest = 0;
    while (!night.quarrels) {
      night.update(STEP);
      furthest = Math.max(furthest, Math.hypot(a.x - start.x, a.y - start.y));
      expect(distance(a, b)).toBeLessThan(1.3);
    }
    expect(furthest).toBeGreaterThan(0.3);
  });

  it('the loser may roll up and is pushed away; the winner eats, and the loser shuns that feeder', () => {
    const { night, a, b, events, own } = arrive(0);
    decide(night, 0);
    expect(b.state).toBe('rolledUp');
    expect(b.shunned?.feeder).toBe(own);
    expect(events).toContainEqual({ key: 'quarrel', params: { winner: 'A', loser: 'B' } });
    const from = { x: b.x, y: b.y };
    while (a.state === 'quarrel') night.update(STEP);
    expect(Math.hypot(b.x - from.x, b.y - from.y)).toBeGreaterThan(0.5);
    seedRandom(1);
    for (let t = 0; t < 4; t += STEP) night.update(STEP);
    expect(a).toMatchObject({ state: 'feed', bowls: 1 });
    expect(b.state).not.toBe('rolledUp');
  });

  it('spines and ball come and go gradually', () => {
    const { night, a, b } = arrive(0);
    night.update(STEP);
    expect(a.curl).toBeGreaterThan(0);
    expect(a.curl).toBeLessThan(1);
    decide(night, 0);
    expect(a.curl).toBe(1);
    expect(b.curl).toBeLessThan(1.5);
    for (let t = 0; t < 1; t += STEP) night.update(STEP);
    expect(b.curl).toBe(2);
    seedRandom(1);
    for (let t = 0; t < 8; t += STEP) night.update(STEP);
    expect([a.curl, b.curl]).toEqual([0, 0]);
  });

  it('or the loser just goes away', () => {
    const { night, a, b } = arrive(0);
    decide(night, 0.99);
    expect(b.state).toBe('toFood');
    expect(a.state).toBe('avoid');
  });

  it('ends if something happens to one of them', () => {
    const { night, a, b } = arrive(0);
    Object.assign(b, { state: 'idle', timer: 0 });
    night.update(STEP);
    night.update(STEP);
    expect(a.state).not.toBe('quarrel');
    expect(night.quarrels).toBe(0);
  });

  it('or they eat side by side', () => {
    const { night, a, b } = arrive(0.9);
    expect([a.state, b.state]).toEqual(['feed', 'feed']);
    expect(distance(a, b)).toBeGreaterThan(1);
    expect(night.quarrels).toBe(0);
  });

  it('the one that was eating finishes its meal if it wins, without another portion', () => {
    const { night, b, own } = arrive(0);
    const portions = own.tile.portions;
    expect(b.mealLeft).toBeGreaterThan(0);
    decide(night, 0.99); // B wins
    seedRandom(1);
    while (b.state !== 'feed') night.update(STEP);
    expect(b.timer).toBeLessThan(9);
    expect(b.bowls).toBe(1);
    expect(own.tile.portions).toBe(portions);
  });

  it('the loser finds no food at the feeder it shuns, however hungry it is', () => {
    const { night, b } = arrive(0);
    decide(night, 0);
    seedRandom(1);
    for (let t = 0; t < 20; t += STEP) {
      b.hunger = 0.9;
      night.insects.length = 0;
      night.update(STEP);
      expect(b.state).not.toBe('toFood');
    }
    while (b.state !== 'toFood') {
      b.hunger = 0.9;
      night.insects.length = 0;
      night.update(STEP);
    }
    expect(night.t).toBeGreaterThan(b.shunned!.until - 1);
  });

  it.each(['siblings', 'mother and child'])('%s never quarrel', (who) => {
    const child = { weight: 400, hoglet: true };
    const { a, b } =
      who === 'siblings'
        ? arrive(0, [
            { ...child, mother: 7 },
            { ...child, mother: 7 },
          ])
        : arrive(0, [{ id: 7 }, { ...child, mother: 7 }]);
    expect([a.state, b.state]).toEqual(['feed', 'feed']);
  });

  it('nobody quarrels with a small hoglet', () => {
    const { a, b } = arrive(0, [{}, { weight: 250, hoglet: true }]);
    expect([a.state, b.state]).toEqual(['feed', 'feed']);
  });

  it('the heavier one wins more often, but not always', () => {
    const wins = (roll: number): string => {
      const { night, events } = arrive(0, [{ weight: 1200 }, { weight: 600 }]);
      decide(night, roll);
      return events.flatMap((e) => (e.key === 'quarrel' ? [e.params.winner] : []))[0];
    };
    expect([wins(0.5), wins(0.79), wins(0.81)]).toEqual(['A', 'A', 'B']); // 1200² to 600² is 4 to 1
  });

  it.each([
    [1, false],
    [2, true],
  ])('after %i quarrels the morning report gives advice: %s', (quarrels, advice) => {
    const night = Object.assign(fakeNight([]), { quarrels });
    expect(endNight(plainGame(), night).lines.some((l) => l.key === 'quarrels')).toBe(advice);
  });
});

it('a stocked garden is never as crowded as all its visitors together', () => {
  const game = garden([], stockGardenWithoutHouse);
  for (let i = 0; i < 6; i++) endNight(game, playThrough(new Night(game)));
  const night = new Night(game);
  let most = 0;
  while (!night.done) {
    night.update(STEP);
    if (night.phase < DAWN)
      most = Math.max(
        most,
        night.actors.filter((a) => a.appeared && a.state !== 'gone' && a.state !== 'sleeping').length,
      );
  }
  expect(night.actors.length).toBeGreaterThanOrEqual(9);
  expect(most).toBeLessThan(night.actors.length);
});

/** stockGarden() places its own house at 8,14. */
function stockGardenWithoutHouse(game: GameState): void {
  removeItem(game.garden, 8, 14);
  stockGarden(game);
}
function playThrough(night: Night): Night {
  while (!night.done) night.update(STEP);
  return night;
}
