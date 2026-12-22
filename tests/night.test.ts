// How a night uses the insect populations of the habitat tiles, and falls into ponds.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { stockGarden } from '../src/demo';
import { newGame } from '../src/game';
import { insectCapacity, parseKey, placeItem, placeRamp, removeItem, tileAt } from '../src/garden';
import { type Actor, DAWN, type Insect, Night, STEP } from '../src/night';
import type { Msg } from '../src/messages';
import type { GameState } from '../src/types';
import { fixRandom, hog, seedRandom } from './helpers';

afterEach(() => { vi.restoreAllMocks(); });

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
  it.each([['April', 0, false], ['August', 14, false], ['September', 15, true], ['November', 23, true]])(
    'met in %s: born this year or not', (_, night, young) => {
      seedRandom(1);
      const game = newGame();
      game.night = night;
      const met = new Night(game).actors.map((a) => a.rec);
      expect(met.length).toBeGreaterThan(0);
      for (const r of met) expect(r).toMatchObject({ bornThisYear: young, hoglet: false, mother: null });
    });
});

describe('surfacing', () => {
  /** Ten log piles and no fence hole, so nobody eats anything. */
  function surfacedAt(fraction: number): Insect[] {
    seedRandom(1);
    const game = newGame();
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
    expect(surfaced.every((i) => i.home.t.type === 'grass')).toBe(true);
  });
});

describe('eating', () => {
  function stockedNight() {
    seedRandom(1);
    const game = newGame();
    stockGarden(game);
    fill(game, 1);
    const before = JSON.stringify(game.garden.tiles.map((t) => t.insects));
    return { game, before, ...play(game) };
  }

  it('counts every insect eaten, by the tile it came from, except lawn worms', () => {
    const { game, night, surfaced } = stockedNight();
    const worms = surfaced.filter((i) => i.dead && i.home.t.type === 'grass').length;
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
    const game = newGame();
    placeItem(game.garden, 5, 10, 'pond');
    if (ramp) placeRamp(game.garden, 5, 10);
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
    expect(events).toContainEqual({ key: 'fellIn', params: { name: a.rec.name } });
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
    const game = newGame();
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
    const game = newGame();
    removeItem(game.garden, 0, 10);
    placeItem(game.garden, 10, 5, 'pond');
    placeItem(game.garden, 12, 3, 'house');
    placeItem(game.garden, NEST.x, NEST.y, 'house');
    const nest = `${NEST.x},${NEST.y}`;
    const mum = hog({ name: 'Mum', sex: 'f', nest });
    game.hedgehogs.push(mum, ...weights.map((weight, i) =>
      hog({ name: `H${i}`, weight, hoglet: true, mother: mum.id, nest })));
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
    const { night, mother, young: [near, far] } = motherFalls([200, 200]);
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
    for (const a of [mother, ...young]) { a.rec.nest = null; a.kind = 'visitor'; }
  }

  it('fetches hoglets without a nest where they are, one after the other', () => {
    const family = motherFalls([200, 200]);
    const { night, mother, young: [near, far], events } = family;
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
    const { night, mother, young: [late] } = family;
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
