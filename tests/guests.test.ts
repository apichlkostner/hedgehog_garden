// Animals that pass through: coming, resting, leaving, and a garden that changes around them.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { newGame } from '../src/game';
import { placeItem, tileAt, walkable } from '../src/garden';
import { type Guest, Guests, makeGuest } from '../src/guests';
import { stockGarden } from '../src/demo';
import type { Garden } from '../src/types';
import { seedRandom } from './helpers';

const DT = 0.05;

beforeEach(() => seedRandom(1));
afterEach(() => { vi.restoreAllMocks(); });

const garden = (): Garden => newGame().garden;
const typeUnder = (g: Garden, a: Guest) => tileAt(g, Math.floor(a.x), Math.floor(a.y))?.type;

/** Runs until `stop` is true and returns the seconds it took. */
function runUntil(guests: Guests, g: Garden, stop: () => boolean, max: number, each = () => {}): number {
  for (let t = 0; t < max; t += DT) {
    if (stop()) return t;
    guests.update(g, DT, false);
    each();
  }
  throw new Error(`nothing happened in ${max} s`);
}

/** Guests with one cat standing at the centre of a tile. */
function withCat(x: number, y: number, over: Partial<Guest> = {}): { guests: Guests; cat: Guest } {
  const guests = new Guests(['cat']);
  const cat = makeGuest('cat', { x: x + 0.5, y: y + 0.5, state: 'sit', timer: 0, ...over });
  guests.list.push(cat);
  return { guests, cat };
}

describe('a visit', () => {
  it.each([1, 2, 3, 4, 5])('comes over the fence, rests only in fitting places, and leaves again (seed %i)', (seed) => {
    seedRandom(seed);
    const game = newGame();
    stockGarden(game);
    const g = game.garden;
    const guests = new Guests(['cat']);
    const wait = runUntil(guests, g, () => guests.list.length > 0, 301);
    expect(wait).toBeGreaterThan(59);
    const [cat] = guests.list;
    expect(tileAt(g, Math.floor(cat.x), Math.floor(cat.y))).toBeNull(); // still outside

    let rests = 0, jumps = 0, state = cat.state, air = false;
    const visit = runUntil(guests, g, () => !guests.list.length, 200, () => {
      expect(guests.list.length).toBeLessThan(2);
      expect(typeUnder(g, cat)).not.toBe('pond');
      if (cat.state === 'sit') expect(['grass', 'flowers']).toContain(typeUnder(g, cat));
      if (cat.state === 'sit' && state !== 'sit') rests++;
      state = cat.state;
      const up = cat.up > 0.9;
      if (up && !air) jumps++;
      air = up;
    });
    expect(visit).toBeGreaterThan(50);
    expect(visit).toBeLessThan(120);
    expect(rests).toBeGreaterThan(1);
    expect(jumps).toBe(2);
    expect(cat.direct).toBe(false);

    const pause = runUntil(guests, g, () => guests.list.length > 0, 301);
    expect(pause).toBeGreaterThan(179);
  });

  it('comes at once when called', () => {
    const guests = new Guests(['cat']);
    guests.call('cat');
    guests.update(garden(), DT, false);
    expect(guests.list).toHaveLength(1);
  });
});

describe('building around it', () => {
  it('finds another way when a pond appears in front of it', () => {
    const g = garden();
    const { guests, cat } = withCat(10, 10, {
      state: 'walk', path: [[11.5, 10.5], [12.5, 10.5], [13.5, 10.5]],
    });
    placeItem(g, 12, 10, 'pond');
    runUntil(guests, g, () => cat.state === 'sit', 60, () => expect(typeUnder(g, cat)).not.toBe('pond'));
  });

  it('gets up when something is built under it', () => {
    const g = garden();
    const { guests, cat } = withCat(10, 10, { timer: 100 });
    guests.update(g, DT, false);
    expect(cat.state).toBe('sit');
    placeItem(g, 10, 10, 'pond');
    guests.update(g, DT, false);
    expect(cat.state).toBe('walk');
  });

  it('turns round when its landing place is built over during the jump', () => {
    const g = garden();
    const { guests, cat } = withCat(10, 0, { state: 'walk', path: [[10.5, 1.5]] });
    placeItem(g, 10, 1, 'pond');
    runUntil(guests, g, () => !guests.list.length, 10, () => expect(typeUnder(g, cat)).not.toBe('pond'));
  });

  it('waits between ponds, and still gets out in the end', () => {
    const g = garden();
    for (let y = 9; y <= 11; y++) for (let x = 9; x <= 11; x++) if (x !== 10 || y !== 10) placeItem(g, x, y, 'pond');
    expect(walkable(g, 9, 10)).toBe(false);
    const { guests, cat } = withCat(10, 10, { stay: 20 });
    guests.update(g, DT, false);
    expect(cat.state).toBe('sit');
    runUntil(guests, g, () => !guests.list.length, 60);
    expect(cat.direct).toBe(true);
  });
});

describe('a blackbird', () => {
  const flyIn = (g: Garden): { guests: Guests; bird: Guest } => {
    const guests = new Guests(['blackbird']);
    guests.call('blackbird');
    guests.update(g, DT, false);
    return { guests, bird: guests.list[0] };
  };

  it.each([1, 2, 3, 4, 5])('flies in, hops about on the ground and flies away (seed %i)', (seed) => {
    seedRandom(seed);
    const game = newGame();
    stockGarden(game);
    const g = game.garden;
    const { guests, bird } = flyIn(g);
    expect(tileAt(g, Math.floor(bird.x), Math.floor(bird.y))).toBeNull();
    let hops = 0, state = bird.state;
    const visit = runUntil(guests, g, () => !guests.list.length, 120, () => {
      if (bird.state === 'sit') expect(['grass', 'leaves']).toContain(typeUnder(g, bird));
      if (bird.state === 'sit' || bird.state === 'walk') expect(bird.up).toBe(0);
      if (bird.state === 'walk' && state !== 'walk') hops++;
      state = bird.state;
    });
    expect(visit).toBeGreaterThan(30);
    expect(hops).toBeGreaterThan(2);
    expect(bird.up).toBe(1);
  });

  it('lands somewhere else when something is built on its landing place', () => {
    const g = garden();
    const { guests, bird } = flyIn(g);
    const [x, y] = bird.path[0].map(Math.floor);
    placeItem(g, x, y, 'pond');
    runUntil(guests, g, () => bird.state === 'sit', 20);
    expect(typeUnder(g, bird)).toBe('grass');
  });

  it('flies away from a cat that comes close, but not from one far away', () => {
    const g = garden();
    const { guests, cat } = withCat(20, 10, { timer: 100 });
    const bird = makeGuest('blackbird', { x: 10.5, y: 10.5, state: 'sit', timer: 100 });
    guests.list.push(bird);
    guests.update(g, DT, false);
    expect(bird.state).toBe('sit');
    cat.x = 13.5;
    guests.update(g, DT, false);
    expect(bird.state).toBe('leave');
    expect(bird.path[0][0]).toBeLessThan(0); // the cat is on its right
    expect(cat.state).toBe('sit');
  });

  it('stays away at night, and leaves when it begins', () => {
    const g = garden();
    const { guests, bird } = flyIn(g);
    runUntil(guests, g, () => bird.state === 'sit', 20);
    guests.update(g, DT, true);
    expect(bird.state).toBe('leave');
    for (let t = 0; t < 400; t += DT) guests.update(g, DT, true);
    expect(guests.list).toEqual([]);
  });
});

it('is found by pointing at it', () => {
  const { guests, cat } = withCat(10, 10);
  expect(guests.at(10.9, 10.2)).toBe(cat);
  expect(guests.at(12, 10.5)).toBeNull();
});
