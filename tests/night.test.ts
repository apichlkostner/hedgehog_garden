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

  it('happens by chance while drinking, and the drone carries the hedgehog out of the garden', () => {
    const { night, a, events } = atThePond(false);
    drink(night, a, 0);
    expect(a).toMatchObject({ state: 'inPond', rescued: true, drank: false });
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
    expect(a).toMatchObject({ state: 'drink', rescued: false, drank: true });
  });

  it('never happens at a pond with a ramp', () => {
    const { night, a } = atThePond(true);
    drink(night, a, 0);
    expect(a).toMatchObject({ state: 'drink', rescued: false });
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
    expect(a).toMatchObject({ state: 'gone', rescued: true });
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
