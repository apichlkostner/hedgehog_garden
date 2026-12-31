// How a night uses the insect populations of the habitat tiles, and falls into ponds.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { stockGarden } from '../src/dev/demo';
import { insectCapacity, parseKey, placeItem, fix, removeItem, tileAt } from '../src/model/garden';
import type { Actor, Insect } from '../src/sim/actor';
import { leash } from '../src/sim/family';
import { DAWN, Night, STEP } from '../src/sim/night';
import type { Msg } from '../src/model/messages';
import type { GameState } from '../src/model/types';
import { fixRandom, hog, seedRandom, plainGame } from './helpers';

afterEach(() => {
  vi.restoreAllMocks();
});

/** Runs a whole night and returns it with every insect that surfaced. */
function play(game: GameState): { night: Night; surfaced: Insect[] } {
  const night = new Night(game);
  const all = new Set<Insect>();
  while (!night.done) {
    night.update(STEP);
    for (const i of night.insects) all.add(i);
  }
  return { night, surfaced: [...all] };
}

/** Sets every population to a fraction of its capacity. */
function fill(game: GameState, fraction: number): void {
  for (const t of game.garden.tiles) {
    const capacity = insectCapacity(t.type);
    if (capacity) t.insects = capacity * fraction;
  }
}

describe('new hedgehogs', () => {
  it.each([
    ['April', 0, false],
    ['August', 14, false],
    ['September', 15, true],
    ['November', 23, true],
  ])('met in %s: born this year or not', (_, night, young) => {
    seedRandom(1);
    const game = plainGame();
    game.night = night;
    const met = new Night(game).actors.map((a) => a.rec);
    expect(met.length).toBeGreaterThan(0);
    for (const r of met) {
      expect(r).toMatchObject({ hoglet: false, mother: null });
      expect(r.winters === 0).toBe(young);
    }
  });
});

describe('surfacing', () => {
  /** Ten log piles and no fence hole, so nobody eats anything. */
  function surfacedAt(fraction: number): Insect[] {
    seedRandom(1);
    const game = plainGame();
    removeItem(game.garden, 0, 10);
    for (let x = 5; x < 15; x++) placeItem(game.garden, x, 5, 'logs');
    fill(game, fraction);
    return play(game).surfaced;
  }

  it('is proportional to how full the habitat is', () => {
    const [empty, half, full] = [0, 0.5, 1].map((f) => surfacedAt(f).length);
    expect(full).toBeGreaterThan(empty + 30);
    expect(Math.abs(half - (empty + full) / 2)).toBeLessThanOrEqual(1);
  });

  it('leaves only lawn worms when all habitat is empty', () => {
    const surfaced = surfacedAt(0);
    expect(surfaced.length).toBeGreaterThan(0);
    expect(surfaced.every((i) => i.home.tile.type === 'grass')).toBe(true);
  });
});

describe('eating', () => {
  function stockedNight() {
    seedRandom(1);
    const game = plainGame();
    stockGarden(game);
    fill(game, 1);
    const before = JSON.stringify(game.garden.tiles.map((t) => t.insects));
    return { game, before, ...play(game) };
  }

  it('counts every insect eaten, by the tile it came from, except lawn worms', () => {
    const { game, night, surfaced } = stockedNight();
    const worms = surfaced.filter((i) => i.dead && i.home.tile.type === 'grass').length;
    const ate = night.actors.reduce((n, a) => n + a.ate, 0);
    const eaten = [...night.eaten.values()].reduce((a, b) => a + b, 0);
    expect(eaten).toBeGreaterThan(0);
    expect(eaten).toBe(ate - worms);
    for (const k of night.eaten.keys()) {
      expect(insectCapacity(tileAt(game.garden, ...parseKey(k))!.type)).toBeGreaterThan(0);
    }
  });

  it('lowers the count on the home tile during the night', () => {
    const { night, surfaced } = stockedNight();
    const homes = new Set(surfaced.filter((i) => i.dead && i.home.capacity).map((i) => i.home));
    expect(homes.size).toBe(night.eaten.size);
    for (const h of homes) {
      expect(h.insects).toBeCloseTo(Math.max(0, h.capacity - night.eaten.get(`${h.x},${h.y}`)!));
    }
  });

  it('does not change the saved populations', () => {
    const { game, before } = stockedNight();
    expect(JSON.stringify(game.garden.tiles.map((t) => t.insects))).toBe(before);
  });
});

function playUntil(night: Night, reached: () => boolean): void {
  while (!reached()) {
    if (night.done) throw new Error('the night ended first');
    night.update(STEP);
  }
}

/** Plays on until the hedgehog has reached the water, with every random roll at `roll`. */
function drink(night: Night, a: Actor, roll: number): void {
  fixRandom(roll);
  playUntil(night, () => a.state !== 'toWater');
  seedRandom(2);
}

describe('falling into a pond', () => {
  /** A garden with one pond, played until a thirsty hedgehog walks to it. */
  function atThePond(ramp: boolean) {
    seedRandom(1);
    const game = plainGame();
    placeItem(game.garden, 5, 10, 'pond');
    if (ramp) fix(game.garden, 5, 10);
    const events: Msg[] = [];
    const night = new Night(game, (m) => events.push(m));
    for (const a of night.actors) Object.assign(a, { spawnAt: 0, thirst: 1, hunger: 0 });
    const a = night.actors[0];
    playUntil(night, () => a.state === 'toWater');
    return { game, night, a, events };
  }

  it('happens by chance while drinking, and the drone carries the hedgehog out of the garden', () => {
    const { night, a, events } = atThePond(false);
    drink(night, a, 0);
    expect(a).toMatchObject({ state: 'inPond', rescued: 'pond', drank: false });
    expect(events).toContainEqual({ key: 'fellIn', params: { name: a.rec.name, danger: 'pond' } });
    playUntil(night, () => a.state === 'airlift');
    expect([a.x, a.y]).toEqual([5.5, 10.5]); // in the middle of the pond tile
    playUntil(night, () => a.state !== 'airlift');
    expect(a.state).toBe('gone');
    expect(a.y).toBeLessThan(0);
  });

  it('does not happen when the roll is lucky', () => {
    const { night, a } = atThePond(false);
    drink(night, a, 0.5);
    expect(a).toMatchObject({ state: 'drink', rescued: null, drank: true });
  });

  it('never happens at a pond with a ramp', () => {
    const { night, a } = atThePond(true);
    drink(night, a, 0);
    expect(a).toMatchObject({ state: 'drink', rescued: null });
  });

  it('is not interrupted by dawn', () => {
    const { night, a } = atThePond(false);
    drink(night, a, 0);
    night.t = DAWN * night.duration;
    night.update(STEP);
    expect(a).toMatchObject({ state: 'inPond', goingHome: false });
  });

  it('counts as a rescue even if the night ends during the flight, also for a resident', () => {
    const { night, a } = atThePond(false);
    drink(night, a, 0);
    a.rec.nest = '8,8';
    night.t = night.duration - STEP;
    night.update(STEP);
    expect(night.done).toBe(true);
    expect(a).toMatchObject({ state: 'gone', rescued: 'pond' });
  });

  it('keeps hedgehogs at the rescue centre away, and their nests taken', () => {
    seedRandom(1);
    const game = plainGame();
    placeItem(game.garden, 3, 10, 'house');
    const away = [hog({ nest: '3,10', awayNights: 2 }), hog({ awayNights: 1 })];
    // Regular visitors that would move into a free house.
    game.hedgehogs.push(...away, ...Array.from({ length: 5 }, () => hog({ visits: 3 })));
    const { night } = play(game);
    expect(night.actors.length).toBeGreaterThan(0);
    for (const r of away) expect(night.actors.some((a) => a.rec === r)).toBe(false);
    expect(game.hedgehogs.filter((r) => r.nest === '3,10')).toEqual([away[0]]);
  });
});

describe('searching for the young of a rescued mother', () => {
  const NEST = { x: 20, y: 15 };

  /**
   * A mother with hoglets of the given weights falls into a pond near an empty house; her own house
   * is further away. Without a fence hole nobody else comes.
   */
  function motherFalls(weights: number[]) {
    seedRandom(1);
    const game = plainGame();
    removeItem(game.garden, 0, 10);
    placeItem(game.garden, 10, 5, 'pond');
    placeItem(game.garden, 12, 3, 'house');
    placeItem(game.garden, NEST.x, NEST.y, 'house');
    const nest = `${NEST.x},${NEST.y}`;
    const mum = hog({ name: 'Mum', sex: 'f', nest });
    game.hedgehogs.push(
      mum,
      ...weights.map((weight, i) => hog({ name: `H${i}`, weight, hoglet: true, mother: mum.id, nest })),
    );
    const events: Msg[] = [];
    const night = new Night(game, (m) => events.push(m));
    const [mother, ...young] = night.actors;
    Object.assign(mother, { spawnAt: 0, thirst: 1, hunger: 0 });
    for (const y of young) Object.assign(y, { spawnAt: 0, thirst: 0 });
    playUntil(night, () => mother.state === 'toWater');
    drink(night, mother, 0);
    expect(mother.state).toBe('inPond');
    return { night, mother, young, events };
  }

  it('looks at the nearer house first and takes all her hoglets', () => {
    const { night, young, events } = motherFalls([200, 250, 400]);
    playUntil(night, () => night.drones.length > 0);
    expect(events).toContainEqual({ key: 'searchYoung', params: { mother: 'Mum' } });
    const stops = new Set<string>();
    playUntil(night, () => {
      for (const d of night.drones) if (d.hover < 2) stops.add(`${d.x},${d.y}`);
      return young[0].state === 'airlift';
    });
    expect([...stops]).toEqual(['12.5,3.5', '20.5,15.5']);
    expect(events).toContainEqual({ key: 'foundYoung', params: { names: ['H0', 'H1', 'H2'] } });
    playUntil(night, () => night.drones.length === 0);
    for (const y of young) expect(y).toMatchObject({ rescued: 'nest', state: 'gone' });
  });

  it('waits over the nest until all hoglets are home', () => {
    const {
      night,
      mother,
      young: [near, far],
    } = motherFalls([200, 200]);
    playUntil(night, () => mother.y < 0);
    Object.assign(far, { x: 2.5, y: 3.5, state: 'idle', path: [] }); // far away when the search starts
    playUntil(night, () => night.drones.length > 0);
    expect(far.state).toBe('toNest');
    playUntil(night, () => near.state === 'sleeping' && night.drones[0].hover <= 0 && night.drones[0].y > 15);
    expect(far.state).not.toBe('sleeping');
    playUntil(night, () => far.state === 'airlift');
    expect([far.x, far.y]).toEqual([near.x, near.y]);
    expect(night.phase).toBeLessThan(DAWN); // sent home by the search, not by the dawn
  });

  /** The player has removed their house: they are visitors now, and the hoglets have nowhere to wait. */
  function homeless({ mother, young }: { mother: Actor; young: Actor[] }): void {
    for (const a of [mother, ...young]) {
      a.rec.nest = null;
      a.kind = 'visitor';
    }
  }

  it('fetches hoglets without a nest where they are, one after the other', () => {
    const family = motherFalls([200, 200]);
    const {
      night,
      mother,
      young: [near, far],
      events,
    } = family;
    homeless(family);
    playUntil(night, () => mother.y < 0);
    Object.assign(near, { x: 14.5, y: 3.5, state: 'idle', path: [], timer: 0 });
    Object.assign(far, { x: 25.5, y: 16.5, state: 'idle', path: [], timer: 0 });
    playUntil(night, () => near.state === 'airlift');
    expect(far).toMatchObject({ rescued: null, moving: false });
    playUntil(night, () => far.state === 'airlift');
    expect([near.x, near.y]).toEqual([far.x, far.y]); // both in the basket
    playUntil(night, () => night.drones.length === 0);
    for (const y of [near, far]) expect(y).toMatchObject({ rescued: 'nest', state: 'gone' });
    expect(events.filter((e) => e.key === 'foundYoung')).toHaveLength(2);
  });

  it('comes back for a hoglet that enters the garden only later that night', () => {
    const family = motherFalls([200]);
    const {
      night,
      mother,
      young: [late],
    } = family;
    homeless(family);
    Object.assign(late, { state: 'waiting', appeared: false, spawnAt: night.t + 20 });
    playUntil(night, () => mother.state === 'gone');
    expect(night.drones).toEqual([]);
    playUntil(night, () => late.state === 'gone');
    expect(late.rescued).toBe('nest');
  });

  it('counts the hoglets as rescued when the morning interrupts the search', () => {
    const { night, young } = motherFalls([200, 350]);
    night.t = night.duration - STEP; // the drone has not even lifted the mother yet
    night.update(STEP);
    for (const y of young) expect(y).toMatchObject({ rescued: 'nest', state: 'gone' });
  });

  it('does not happen when the hoglets in the garden are not hers', () => {
    const { night, mother, young, events } = motherFalls([200]);
    young[0].rec.mother = null;
    playUntil(night, () => mother.state === 'gone');
    expect(night.drones).toEqual([]);
    expect(events.some((e) => e.key === 'searchYoung')).toBe(false);
  });
});

describe('a family walk', () => {
  const NEST = '16,10';
  const FIRST = 12; // seconds after dusk that the mother leaves

  /** A mother and hoglets of the given weights in a house. Without a fence hole nobody else comes. */
  function family(weights: number[], prepare: (game: GameState) => void = () => {}, seed = 1) {
    seedRandom(seed);
    const game = plainGame();
    removeItem(game.garden, 0, 10);
    placeItem(game.garden, 16, 10, 'house');
    prepare(game);
    const mum = hog({ name: 'Mum', sex: 'f', weight: 900, nest: NEST });
    game.hedgehogs.push(
      mum,
      ...weights.map((weight, i) => hog({ name: `H${i}`, weight, hoglet: true, mother: mum.id, nest: NEST })),
    );
    const events: Msg[] = [];
    const night = new Night(game, (m) => events.push(m));
    const [mother, ...young] = night.actors;
    return { night, mother, young, events };
  }

  const away = (a: Actor, b: Actor) => Math.hypot(a.x - b.x, a.y - b.y);

  /** The average and the greatest distance to the mother until dawn, over a few seeded nights. */
  function distances(weight: number) {
    const all: number[] = [];
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const { night, mother, young } = family([weight, weight], undefined, seed);
      playUntil(night, () => young.every((y) => y.appeared));
      while (night.phase < DAWN) {
        night.update(STEP);
        for (const y of young) all.push(away(y, mother));
      }
    }
    return { mean: all.reduce((a, b) => a + b, 0) / all.length, max: Math.max(...all) };
  }

  it('starts together, with one log line', () => {
    const { night, mother, young, events } = family([200, 250, 300]);
    playUntil(night, () => young.every((y) => y.appeared));
    for (const y of young) {
      expect(y.spawnAt).toBeGreaterThanOrEqual(mother.spawnAt);
      expect(y.spawnAt).toBeLessThan(mother.spawnAt + 3);
    }
    expect(Math.hypot(mother.x - 16.5, mother.y - 10.5)).toBeLessThan(0.1); // she waited until all were out
    expect(events).toEqual([{ key: 'familyOut', params: { mother: 'Mum', names: ['H0', 'H1', 'H2'] } }]);
  });

  it('is only for small hoglets: from 350 g on they go out alone', () => {
    const {
      night,
      mother,
      young: [small, big],
      events,
    } = family([349, 350]);
    expect(small.mother).toBe(mother);
    expect(big.mother).toBeNull();
    playUntil(night, () => big.appeared && small.appeared);
    expect(events).toContainEqual({ key: 'familyOut', params: { mother: 'Mum', names: ['H0'] } });
    expect(events).toContainEqual({ key: 'hogletOut', params: { name: 'H1' } });
  });

  it('does not happen without the mother', () => {
    seedRandom(1);
    const game = plainGame();
    placeItem(game.garden, 16, 10, 'house');
    const mum = hog({ sex: 'f', nest: NEST, awayNights: 2 });
    game.hedgehogs.push(mum, hog({ name: 'Alone', weight: 200, hoglet: true, mother: mum.id, nest: NEST }));
    const events: Msg[] = [];
    const night = new Night(game, (m) => events.push(m));
    while (!night.done) night.update(STEP);
    expect(night.actors[0].mother).toBeNull();
    expect(events).toContainEqual({ key: 'hogletOut', params: { name: 'Alone' } });
  });

  it('keeps hoglets near their mother, the light ones closer than the heavy ones', () => {
    const light = distances(200);
    const heavy = distances(340);
    expect(light.mean).toBeLessThan(leash(200));
    expect(light.max).toBeLessThan(leash(200) + 4);
    expect(heavy.max).toBeLessThan(leash(340) + 4);
    expect(heavy.mean).toBeGreaterThan(light.mean + 0.5);
  });

  it('sets off together: a hoglet follows a walking mother sooner than a resting one', () => {
    const {
      night,
      mother,
      young: [y],
    } = family([200]);
    playUntil(night, () => y.appeared);
    /** What the hoglet does next, 3 tiles from her: within its leash, but only just. */
    const next = (path: [number, number][]) => {
      Object.assign(mother, {
        x: 16.5,
        y: 13.5,
        timer: path.length ? 0 : 5,
        state: path.length ? 'wander' : 'sniff',
        path,
      });
      Object.assign(y, { x: 19.5, y: 13.5, timer: 0, state: 'idle', path: [], hunger: 0 });
      night.update(STEP);
      return y.state;
    };
    expect(leash(200)).toBeGreaterThan(3);
    expect(next([])).not.toBe('follow');
    expect(next([[10.5, 13.5]])).toBe('follow');
  });

  it('is a group: the hoglets stay close to each other', () => {
    let near = 0;
    let all = 0;
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const { night, young } = family([150, 150, 150], undefined, seed);
      playUntil(night, () => young.every((y) => y.appeared));
      while (night.phase < DAWN) {
        night.update(STEP);
        for (const y of young) {
          all++;
          if (young.every((o) => away(y, o) < 4)) near++;
        }
      }
    }
    expect(near / all).toBeGreaterThan(0.9);
  });

  it('makes room: hoglets on the same spot step apart, also from their mother', () => {
    const { night, mother, young } = family([150, 150, 150]);
    playUntil(night, () => young.every((y) => y.appeared));
    // All on one spot, looking the same way and standing still.
    for (const a of [mother, ...young])
      Object.assign(a, { x: 12.5, y: 12.5, facing: 0, state: 'sniff', timer: 5, path: [] });
    const until = night.t + 3;
    playUntil(night, () => night.t >= until);
    const [a, b, c] = young;
    for (const [p, q] of [
      [a, b],
      [a, c],
      [b, c],
    ])
      expect(away(p, q)).toBeGreaterThan(0.5);
    for (const y of young) expect(away(y, mother)).toBeGreaterThan(0.8);
  });

  it('does not push a hoglet into a pond', () => {
    const {
      night,
      mother,
      young: [y],
    } = family([150], (game) => {
      placeItem(game.garden, 13, 12, 'pond');
    });
    playUntil(night, () => y.appeared);
    Object.assign(mother, { x: 12.5, y: 12.5, state: 'sniff', timer: 5, path: [] });
    Object.assign(y, { x: 12.95, y: 12.5, state: 'sniff', timer: 5, path: [] });
    const until = night.t + 3;
    playUntil(night, () => night.t >= until);
    expect(y.x).toBeLessThan(13);
  });

  it('waits for a hoglet that is far behind, which then catches up', () => {
    const {
      night,
      mother,
      young: [y],
    } = family([200]);
    playUntil(night, () => y.appeared && mother.state === 'wander');
    Object.assign(y, { x: 3.5, y: 3.5, path: [], timer: 0, state: 'idle' });
    playUntil(night, () => mother.path.length === 0); // she finishes the way she is on
    const { x, y: my } = mother;
    playUntil(night, () => away(y, mother) < leash(200) + 2);
    expect([mother.x, mother.y]).toEqual([x, my]);
    playUntil(night, () => mother.path.length > 0);
    expect(night.phase).toBeLessThan(DAWN);
  });

  it('lets a hoglet eat what it finds on the way', () => {
    const {
      night,
      mother,
      young: [y],
    } = family([300]);
    playUntil(night, () => y.appeared && y.state === 'follow');
    night.insects.length = 0;
    Object.assign(mother, { x: 20.5, y: 12.5, hunger: 0, timer: 5, state: 'sniff', path: [] });
    Object.assign(y, { x: 14.5, y: 12.5, path: [[15.5, 12.5]] }); // behind, and following
    const home = { x: 0, y: 0, tile: tileAt(night.g, 5, 5)!, capacity: 0, insects: 0, kinds: [], strength: 0 };
    expect(away(y, mother)).toBeGreaterThan(leash(300)); // too far to smell what lies at her feet
    night.insects.push({
      x: (mother.x + y.x) / 2,
      y: (mother.y + y.y) / 2,
      home,
      kind: 'worm',
      age: 0,
      life: 99,
      dead: false,
      claimed: null,
      phase: 0,
    });
    Object.assign(y, { hunger: 0.9, untilRethink: 0 });
    night.update(STEP);
    expect(y).toMatchObject({ state: 'toInsect', insect: night.insects[0] });
  });

  it('goes home behind the mother: the hoglets go in after her', () => {
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const { night, mother, young } = family([200, 340], undefined, seed);
      playUntil(night, () => mother.state === 'toNest');
      while (mother.state === 'toNest') {
        for (const y of young) expect(y.state).toBe('follow');
        night.update(STEP);
      }
      expect(mother.state).toBe('sleeping');
      for (const y of young) expect(away(y, mother)).toBeLessThan(leash(y.rec.weight) + 1);
      playUntil(night, () => young.every((y) => y.state === 'sleeping'));
      expect(night.done).toBe(false);
    }
  });

  it('lets a hoglet that is far behind finish its hunt before it follows on', () => {
    const {
      night,
      mother,
      young: [y],
    } = family([200]);
    playUntil(night, () => y.appeared);
    const insect: Insect = {
      x: 16.5,
      y: 12.5,
      home: { x: 16, y: 12, tile: tileAt(night.g, 16, 12)!, capacity: 0, insects: 0, kinds: [], strength: 0 },
      kind: 'worm',
      age: 0,
      life: 99,
      dead: false,
      claimed: null,
      phase: 0,
    };
    night.insects.splice(0, Infinity, insect);
    // The insect lies within the leash around her, the hoglet is still well outside.
    Object.assign(mother, { x: 19.5, y: 12.5, hunger: 0, timer: 20, state: 'sniff', path: [] });
    Object.assign(y, {
      x: 12.5,
      y: 12.5,
      hunger: 0.9,
      state: 'follow',
      path: [[13.5, 12.5]],
      timer: 0,
      untilRethink: 0,
    });
    night.update(STEP);
    expect(y.state).toBe('toInsect');
    playUntil(night, () => y.state !== 'toInsect');
    expect(y).toMatchObject({ state: 'eat', ate: 1 });
  });

  it('lets a hoglet give up an insect when its mother has moved on', () => {
    const {
      night,
      mother,
      young: [y],
    } = family([200]);
    playUntil(night, () => y.appeared);
    const insect: Insect = {
      x: 12.5,
      y: 12.5,
      home: { x: 12, y: 12, tile: tileAt(night.g, 12, 12)!, capacity: 0, insects: 0, kinds: [], strength: 0 },
      kind: 'worm',
      age: 0,
      life: 99,
      dead: false,
      claimed: y,
      phase: 0,
    };
    night.insects.splice(0, Infinity, insect);
    Object.assign(mother, { x: 20.5, y: 12.5, hunger: 0, timer: 20, state: 'sniff', path: [] });
    // Still near her: it may fetch the insect. Too far away as well: it follows.
    Object.assign(y, { x: 17.5, y: 12.5, state: 'toInsect', insect, path: [[12.5, 12.5]], timer: 0, untilRethink: 0 });
    night.update(STEP);
    expect(y).toMatchObject({ state: 'toInsect', insect });
    Object.assign(y, { x: 15.5, untilRethink: 0 });
    night.update(STEP);
    expect(y).toMatchObject({ state: 'follow', insect: null });
    expect(insect.claimed).toBeNull();
  });

  it('ends together in the nest', () => {
    const { night, mother, young } = family([200, 340]);
    while (!night.done) night.update(STEP);
    for (const a of [mother, ...young]) {
      expect(a).toMatchObject({ state: 'sleeping', x: 16.5, y: 10.5 });
    }
  });

  describe('at a pond without a ramp', () => {
    /** Everybody is thirsty next to a pond. */
    function thirsty(weight: number) {
      const f = family([weight], (game) => {
        placeItem(game.garden, 18, 10, 'pond');
      });
      for (const a of f.night.actors) Object.assign(a, { spawnAt: FIRST, hunger: 0 });
      f.mother.thirst = 0;
      f.young[0].thirst = 1;
      return f;
    }

    it('a small hoglet drinks from a dish instead, also when it is out alone', () => {
      for (const alone of [false, true]) {
        const f = family([200], (game) => {
          placeItem(game.garden, 18, 10, 'pond');
          placeItem(game.garden, 16, 12, 'water');
        });
        for (const a of f.night.actors) Object.assign(a, { spawnAt: FIRST, hunger: 0, thirst: 1 });
        const [y] = f.young;
        if (alone) {
          y.mother = null;
          f.mother.young = [];
        }
        playUntil(f.night, () => y.state === 'drink');
        expect([Math.floor(y.x), Math.floor(y.y)]).toEqual([16, 12]);
      }
    });

    it('a small hoglet does not drink there, so it cannot fall in', () => {
      const {
        night,
        young: [y],
      } = thirsty(349);
      while (!night.done) {
        night.update(STEP);
        expect(y.state).not.toBe('toWater');
      }
      expect(y).toMatchObject({ drank: false, rescued: null });
    });

    it('one that goes out alone does, and can', () => {
      const {
        night,
        young: [y],
      } = thirsty(350);
      playUntil(night, () => y.state === 'toWater');
      drink(night, y, 0);
      expect(y).toMatchObject({ state: 'inPond', rescued: 'pond' });
    });

    it('the young stay near while their mother waits for the drone, then the search begins', () => {
      const {
        night,
        mother,
        young: [y],
      } = thirsty(200);
      mother.thirst = 1;
      playUntil(night, () => mother.state === 'toWater');
      drink(night, mother, 0);
      expect(mother.state).toBe('inPond');
      playUntil(night, () => y.path.length === 0 && y.state === 'sniff');
      const spot = [y.x, y.y];
      playUntil(night, () => mother.state === 'gone');
      expect(Math.hypot(y.x - spot[0], y.y - spot[1])).toBeLessThan(0.1); // one step on its way home
      expect(night.drones).toHaveLength(1);
      playUntil(night, () => y.state === 'gone');
      expect(y.rescued).toBe('nest');
    });
  });
});
