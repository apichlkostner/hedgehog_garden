// How a night uses the insect populations of the habitat tiles.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { STEP, stockGarden } from '../scripts/season';
import { newGame } from '../src/game';
import { insectCapacity, parseKey, placeItem, removeItem, tileAt } from '../src/garden';
import { type Insect, Night } from '../src/night';
import type { GameState } from '../src/types';
import { seedRandom } from './helpers';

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
