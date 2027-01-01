// Animals that pass through: coming, resting, leaving, and a garden that changes around them.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { newGame } from '../src/sim/game';
import { addDangers, placeItem, removeItem, tileAt, walkable } from '../src/model/garden';
import { type Guest, type GuestKind, PERCH, type Spot, makeGuest } from '../src/sim/guest';
import { seatSpot } from '../src/sim/guest-feeding';
import { Guests, type NightView } from '../src/sim/guests';
import { demoGame, mulberry32, stockGarden, withSeed } from '../src/dev/demo';
import { isOut } from '../src/sim/actor';
import { NIGHT_LENGTH } from '../src/sim/calendar';
import { Night, STEP } from '../src/sim/night';
import type { Garden } from '../src/model/types';
import { plainGame, seedRandom } from './helpers';

const DT = 0.05;
/** Months count from April as 0. */
const JULY = 3;
const AUGUST = 4; // no blackbird sings any more

beforeEach(() => seedRandom(1));
afterEach(() => {
  vi.restoreAllMocks();
});

const garden = (): Garden => plainGame().garden;
const typeUnder = (g: Garden, a: Guest) => tileAt(g, Math.floor(a.x), Math.floor(a.y))?.type;

/** Runs until `stop` is true and returns the seconds it took. */
function runUntil(guests: Guests, g: Garden, stop: () => boolean, max: number, each = () => {}): number {
  for (let t = 0; t < max; t += DT) {
    if (stop()) return t;
    guests.update(g, DT, null);
    each();
  }
  throw new Error(`nothing happened in ${max} s`);
}

/** The middle of the night, with these hedgehogs out. */
const midnight = (...hedgehogs: Spot[]): NightView => ({ phase: 0.5, month: AUGUST, hedgehogs });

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

    let rests = 0;
    let jumps = 0;
    let state = cat.state;
    let air = false;
    const visit = runUntil(
      guests,
      g,
      () => !guests.list.length,
      200,
      () => {
        expect(guests.list.length).toBeLessThan(2);
        expect(typeUnder(g, cat)).not.toBe('pond');
        if (cat.state === 'sit') expect(['grass', 'flowers']).toContain(typeUnder(g, cat));
        if (cat.state === 'sit' && state !== 'sit') rests++;
        state = cat.state;
        const up = cat.up > 0.9;
        if (up && !air) jumps++;
        air = up;
      },
    );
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
    guests.update(garden(), DT, null);
    expect(guests.list).toHaveLength(1);
  });
});

describe('building around it', () => {
  it('finds another way when a pond appears in front of it', () => {
    const g = garden();
    const { guests, cat } = withCat(10, 10, {
      state: 'walk',
      path: [
        [11.5, 10.5],
        [12.5, 10.5],
        [13.5, 10.5],
      ],
    });
    placeItem(g, 12, 10, 'pond');
    runUntil(
      guests,
      g,
      () => cat.state === 'sit',
      60,
      () => expect(typeUnder(g, cat)).not.toBe('pond'),
    );
  });

  it('gets up when something is built under it', () => {
    const g = garden();
    const { guests, cat } = withCat(10, 10, { timer: 100 });
    guests.update(g, DT, null);
    expect(cat.state).toBe('sit');
    placeItem(g, 10, 10, 'pond');
    guests.update(g, DT, null);
    expect(cat.state).toBe('walk');
  });

  it('turns round when its landing place is built over during the jump', () => {
    const g = garden();
    const { guests, cat } = withCat(10, 0, { state: 'walk', path: [[10.5, 1.5]] });
    placeItem(g, 10, 1, 'pond');
    runUntil(
      guests,
      g,
      () => !guests.list.length,
      10,
      () => expect(typeUnder(g, cat)).not.toBe('pond'),
    );
  });

  it('waits between ponds, and still gets out in the end', () => {
    const g = garden();
    for (let y = 9; y <= 11; y++) for (let x = 9; x <= 11; x++) if (x !== 10 || y !== 10) placeItem(g, x, y, 'pond');
    expect(walkable(g, 9, 10)).toBe(false);
    const { guests, cat } = withCat(10, 10, { stay: 20 });
    guests.update(g, DT, null);
    expect(cat.state).toBe('sit');
    runUntil(guests, g, () => !guests.list.length, 60);
    expect(cat.direct).toBe(true);
  });
});

describe('a cat and hedgehogs', () => {
  it('stops and watches when it is shy, then goes away from the hedgehog', () => {
    const g = garden();
    const { guests, cat } = withCat(15, 10, { timer: 100, shy: 3 });
    const hedgehog = { x: 21.5, y: 10.5 };
    guests.update(g, DT, midnight(hedgehog));
    expect(cat.state).toBe('sit');
    hedgehog.x = 17.5;
    guests.update(g, DT, midnight(hedgehog));
    expect(cat.state).toBe('watch');
    for (let t = 0; t < 1; t += DT) guests.update(g, DT, midnight(hedgehog));
    expect(Math.cos(cat.facing)).toBeGreaterThan(0.95); // looks at it
    for (let t = 0; cat.state !== 'sit'; t += DT) {
      if (t > 30) throw new Error('it never sat down');
      guests.update(g, DT, midnight(hedgehog));
      expect(Math.hypot(cat.x - hedgehog.x, cat.y - hedgehog.y)).toBeGreaterThan(1);
    }
    expect(Math.hypot(cat.x - hedgehog.x, cat.y - hedgehog.y)).toBeGreaterThan(3);
  });

  it('does not care when it is bold', () => {
    const g = garden();
    const { guests, cat } = withCat(15, 10, { timer: 100, shy: 0 });
    guests.update(g, DT, midnight({ x: 16.2, y: 10.5 }));
    expect(cat.state).toBe('sit');
  });

  it('goes on when the hedgehogs are gone in the morning', () => {
    const g = garden();
    const { guests, cat } = withCat(15, 10, { state: 'watch', timer: 2, shy: 3 });
    guests.update(g, DT, null);
    expect(cat.state).toBe('walk');
  });

  it('keeps its distance from the hedgehogs of a real night, and does not change that night', () => {
    const play = (shy: number | null) => {
      const game = demoGame({ seed: 1, steep: false, dangers: false, family: false });
      let near = 0;
      let sum = 0;
      const seen: number[] = [];
      withSeed(1, () => {
        const night = new Night(game);
        const guests = new Guests([]);
        const cat = makeGuest('cat', { x: 15.5, y: 8.5, state: 'sit', stay: 1000, shy: shy ?? 0 });
        if (shy !== null) guests.list.push(cat);
        for (let i = 0; !night.done; i++) {
          night.update(STEP);
          const out = night.actors.filter(isOut);
          const simulation = Math.random;
          Math.random = other; // the cat must not use up the night's random numbers
          guests.update(game.garden, STEP, { phase: night.phase, month: AUGUST, hedgehogs: out });
          Math.random = simulation;
          sum++;
          if (out.some((h) => Math.hypot(h.x - cat.x, h.y - cat.y) < 1.5)) near++;
        }
        seen.push(...night.actors.flatMap((a) => [a.x, a.y, a.ate]));
      });
      return { near: near / sum, seen };
    };
    const other = mulberry32(5);
    const none = play(null);
    const bold = play(0);
    const shy = play(3.5);
    expect(bold.seen).toEqual(none.seen);
    expect(shy.seen).toEqual(none.seen);
    expect(shy.near).toBeLessThan(0.05);
  });
});

describe('a cat and a mower', () => {
  const meeting = (luck: number, night: NightView | null = null) => {
    const g = garden();
    const { guests, cat } = withCat(10, 10, { timer: 100, stay: 100, shy: 0 });
    const mower = { x: 11.5, y: 10.5, facing: 1 };
    vi.spyOn(Math, 'random').mockReturnValueOnce(luck);
    guests.update(g, DT, night, [mower]);
    return { g, guests, cat, mower };
  };

  it('it jumps on, rides along for a while and walks off again', () => {
    const { g, guests, cat, mower } = meeting(0);
    expect(cat.state).toBe('ride');
    let time = 0;
    let highest = 0;
    while (cat.state === 'ride' && time < 60) {
      mower.x += DT / 2;
      guests.update(g, DT, null, [mower]);
      highest = Math.max(highest, cat.up);
      time += DT;
      if (time > 1 && cat.state === 'ride') expect([cat.x, cat.y, cat.up]).toEqual([mower.x, mower.y, 0]);
    }
    expect(highest).toBeGreaterThan(0.2);
    expect(time).toBeGreaterThan(9);
    expect(time).toBeLessThan(26);
    expect(cat).toMatchObject({ state: 'walk', mount: null });
  });

  it.each([
    ['without the wish to ride', 0.99, null],
    ['at night', 0, midnight()],
  ] as const)('it steps aside %s', (_, luck, night) => {
    const { g, guests, cat, mower } = meeting(luck, night);
    expect(cat.state).toBe('walk');
    for (let t = 0; t < 2; t += DT) guests.update(g, DT, night, [mower]);
    expect(Math.hypot(cat.x - 10.5, cat.y - 10.5)).toBeGreaterThan(1);
  });

  it('it gets off when the mower is gone, such as in the evening', () => {
    const { g, guests, cat } = meeting(0);
    guests.update(g, DT, midnight(), []);
    expect(cat).toMatchObject({ mount: null, up: 0 });
    expect(cat.state).not.toBe('ride');
  });

  it('two cats do not share one', () => {
    const { g, guests, mower } = meeting(0);
    const second = makeGuest('cat', { x: 12.5, y: 10.5, state: 'sit', timer: 100, stay: 100 });
    guests.list.push(second);
    guests.update(g, DT, null, [mower]);
    expect(second.state).toBe('walk');
  });
});

describe('a blackbird', () => {
  const flyIn = (g: Garden): { guests: Guests; bird: Guest } => {
    const guests = new Guests(['blackbird']);
    guests.call('blackbird');
    guests.update(g, DT, null);
    return { guests, bird: guests.list[0] };
  };

  it.each([1, 2, 3, 4, 5])('flies in, hops about on the ground and flies away (seed %i)', (seed) => {
    seedRandom(seed);
    const game = newGame();
    stockGarden(game);
    const g = game.garden;
    const { guests, bird } = flyIn(g);
    expect(tileAt(g, Math.floor(bird.x), Math.floor(bird.y))).toBeNull();
    let hops = 0;
    let state = bird.state;
    const visit = runUntil(
      guests,
      g,
      () => !guests.list.length,
      120,
      () => {
        if (bird.state === 'sit') expect(['grass', 'leaves']).toContain(typeUnder(g, bird));
        if (bird.state === 'sit' || bird.state === 'walk') expect(bird.up).toBe(0);
        if (bird.state === 'walk' && state !== 'walk') hops++;
        state = bird.state;
      },
    );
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
    guests.update(g, DT, null);
    expect(bird.state).toBe('sit');
    cat.x = 13.5;
    guests.update(g, DT, null);
    expect(bird.state).toBe('leave');
    expect(bird.path[0][0]).toBeLessThan(0); // the cat is on its right
    expect(cat.state).toBe('sit');
  });

  it('flies away from a mower that comes close', () => {
    const g = garden();
    const guests = new Guests([]);
    const bird = makeGuest('blackbird', { x: 20.5, y: 10.5, state: 'sit', timer: 100 });
    guests.list.push(bird);
    guests.update(g, DT, null, [{ x: 26, y: 10.5, facing: 0 }]);
    expect(bird.state).toBe('sit');
    guests.update(g, DT, null, [{ x: 23.5, y: 10.5, facing: 0 }]);
    expect(bird.state).toBe('leave');
    expect(bird.path[0][0]).toBeLessThan(0); // the mower is on its right
  });

  it('is most active in the twilight, and stays away in between', () => {
    const g = garden();
    /** Average number of birds, and the most at a time. */
    const count = (from: number, to: number, start = new Guests(['blackbird'])) => {
      let sum = 0;
      let steps = 0;
      let most = 0;
      for (let t = from * NIGHT_LENGTH; t < to * NIGHT_LENGTH; t += DT) {
        start.update(g, DT, { phase: t / NIGHT_LENGTH, month: AUGUST, hedgehogs: [] });
        sum += start.list.length;
        steps++;
        most = Math.max(most, start.list.length);
      }
      return { average: sum / steps, most, start };
    };
    const evening = count(0, 0.16);
    expect(evening.most).toBeGreaterThan(1);
    expect(evening.most).toBeLessThan(4);
    count(0.16, 0.3, evening.start); // they go to roost
    expect(evening.start.list).toEqual([]);
    expect(count(0.3, 0.8, evening.start).most).toBe(0);
    expect(count(0.8, 1, evening.start).average).toBeGreaterThan(1);
  });

  it('hops out of the way of a hedgehog', () => {
    const guests = new Guests([]);
    const bird = makeGuest('blackbird', { x: 10.5, y: 10.5, state: 'sit', timer: 100 });
    guests.list.push(bird);
    const evening = { phase: 0.1, month: AUGUST, hedgehogs: [{ x: 11.6, y: 10.5 }] };
    for (let t = 0; t < 5; t += DT) guests.update(garden(), DT, evening);
    expect(Math.hypot(bird.x - 11.6, bird.y - 10.5)).toBeGreaterThan(1.5);
  });
});

describe('a singing blackbird', () => {
  /** Plays the evening twilight and calls `each` after every step. */
  const evening = (
    g: Garden,
    month: number,
    each: (birds: Guest[]) => void,
    guests = new Guests(['blackbird']),
  ): Guests => {
    for (let t = 0; t < 0.16 * NIGHT_LENGTH; t += DT) {
      guests.update(g, DT, { phase: t / NIGHT_LENGTH, month, hedgehogs: [] });
      each(guests.list);
    }
    return guests;
  };
  const stocked = (): Garden => {
    const game = newGame();
    stockGarden(game);
    return game.garden;
  };

  it.each([1, 2, 3, 4, 5, 6])('sings on a house or the fence, alone and with pauses (seed %i)', (seed) => {
    seedRandom(seed);
    const g = stocked();
    let singing = 0;
    let pauses = 0;
    const guests = evening(g, JULY, (birds) => {
      expect(birds.filter((a) => a.sings).length).toBeLessThan(2);
      for (const a of birds) {
        if (a.phrase !== null) expect(a.state).toBe('sing');
        if (a.state !== 'sing') continue;
        expect(['house', 'fence']).toContain(typeUnder(g, a));
        expect(a).toMatchObject({ coat: 0, up: PERCH });
        if (a.phrase !== null) singing++;
        else pauses++;
      }
    });
    expect(singing).toBeGreaterThan(0);
    expect(pauses).toBeGreaterThan(0);
    for (let t = 0; t < 20; t += DT) guests.update(g, DT, { phase: 0.3, month: JULY, hedgehogs: [] });
    expect(guests.list).toEqual([]);
  });

  it('is silent from August on', () => {
    for (let seed = 1; seed < 10; seed++) {
      seedRandom(seed);
      evening(stocked(), AUGUST, (birds) => expect(birds.some((a) => a.sings)).toBe(false));
    }
  });

  const singer = (over: Partial<Guest> = {}): Guest =>
    makeGuest('blackbird', {
      x: 10.5,
      y: 0.5,
      up: PERCH,
      state: 'sing',
      sings: true,
      phrase: 3,
      timer: 1,
      stay: 100,
      ...over,
    });
  const twilight: NightView = { phase: 0.1, month: JULY, hedgehogs: [] };

  it('falls silent and flees when a cat comes close', () => {
    const { guests } = withCat(10, 2, { timer: 100 });
    const bird = singer();
    guests.list.push(bird);
    guests.update(garden(), DT, twilight);
    expect(bird).toMatchObject({ state: 'leave', phrase: null });
  });

  it('flies off when its house is taken away, and when the day begins', () => {
    const g = garden();
    placeItem(g, 10, 10, 'house');
    const guests = new Guests([]);
    const bird = singer({ x: 10.5, y: 10.5 });
    guests.list.push(bird);
    guests.update(g, DT, twilight);
    expect(bird.state).toBe('sing');
    removeItem(g, 10, 10);
    guests.update(g, DT, twilight);
    expect(bird.state).toBe('leave');

    guests.list = [singer()];
    runUntil(guests, g, () => !guests.list.length, 30);
  });
});

describe('sparrows', () => {
  const call = (g: Garden): Guests => {
    const guests = new Guests(['sparrow']);
    guests.call('sparrow');
    guests.update(g, DT, null);
    return guests;
  };
  const withFeeder = (): Garden => {
    const g = garden();
    placeItem(g, 15, 10, 'birdfeeder');
    return g;
  };
  /** Nobody sits where another one does. */
  const expectOwnSeats = (flock: Guest[]): void => {
    const seats = flock.flatMap(({ seat }) => (seat ? [seat.n] : []));
    expect(new Set(seats).size).toBe(seats.length);
  };

  it.each([1, 2, 3, 4, 5, 6])('come as a flock, stay together and leave together (seed %i)', (seed) => {
    seedRandom(seed);
    const g = garden();
    const guests = call(g);
    const flock = [...guests.list];
    expect(flock.length).toBeGreaterThanOrEqual(3);
    expect(flock.length).toBeLessThanOrEqual(5);
    runUntil(guests, g, () => flock.every(({ state }) => state !== 'arrive'), 20);
    const [leader] = flock;
    runUntil(
      guests,
      g,
      () => leader.state === 'leave',
      100,
      () => {
        for (const bird of flock) expect(Math.hypot(bird.x - leader.x, bird.y - leader.y)).toBeLessThan(9);
      },
    );
    guests.update(g, DT, null);
    for (const bird of flock) expect(bird.state).toBe('leave');
    expect(runUntil(guests, g, () => !guests.list.length, 20)).toBeLessThan(10);
  });

  it('all flee when a cat comes close to one of them', () => {
    const g = garden();
    const { guests } = withCat(10, 10, { timer: 100 });
    const leader = makeGuest('sparrow', { x: 16.5, y: 10.5, state: 'sit', timer: 100 });
    const near = makeGuest('sparrow', { x: 12.5, y: 10.5, state: 'sit', timer: 100, leader });
    guests.list.push(leader, near);
    guests.update(g, DT, null);
    expect([leader.state, near.state]).toEqual(['leave', 'leave']);
    expect(leader.path[0][0]).toBeGreaterThan(g.w);
  });

  it('leave in the evening as one animal does, not sooner because they are many', () => {
    const g = garden();
    const flocks = 200;
    let seconds = 0;
    for (let i = 0; i < flocks; i++) {
      const guests = new Guests([]);
      const resting = { y: 10.5, state: 'sit', timer: 100, stay: 100 } as const;
      const leader = makeGuest('sparrow', { x: 15.5, ...resting });
      const others = [14.5, 16.5, 17.5, 13.5].map((x) => makeGuest('sparrow', { x, ...resting, leader }));
      guests.list.push(leader, ...others);
      while (leader.state !== 'leave') {
        guests.update(g, DT, midnight());
        seconds += DT;
      }
      guests.update(g, DT, midnight());
      for (const bird of others) expect(bird.state).toBe('leave');
    }
    expect(seconds / flocks).toBeGreaterThan(1.5);
    expect(seconds / flocks).toBeLessThan(2.5);
  });

  it('fly over a mower without turning back', () => {
    const guests = new Guests([]);
    const over = { x: 10.5, y: 10.5, up: 1, direct: true, path: [[20.5, 10.5]] as [number, number][] };
    const bird = makeGuest('sparrow', over);
    guests.list.push(bird);
    guests.update(garden(), DT, null, [{ x: 10.5, y: 10.5, facing: 0 }]);
    expect(bird.state).toBe('arrive');
  });

  it('eat at a feeder, each on a seat of its own', () => {
    let meals = 0;
    for (let seed = 1; seed <= 6; seed++) {
      seedRandom(seed);
      const g = withFeeder();
      const guests = call(g);
      runUntil(
        guests,
        g,
        () => !guests.list.length,
        120,
        () => {
          expectOwnSeats(guests.list);
          for (const bird of guests.list.filter(({ state }) => state === 'feed')) {
            expect(typeUnder(g, bird)).toBe('birdfeeder');
            expect(bird.up).toBeGreaterThan(0);
            meals++;
          }
        },
      );
    }
    expect(meals).toBeGreaterThan(0);
  });

  it('never jump in height, also on a short flight', () => {
    const g = withFeeder();
    const guests = call(g);
    const before = new Map(guests.list.map((bird) => [bird, bird.up]));
    runUntil(
      guests,
      g,
      () => !guests.list.length,
      120,
      () => {
        for (const bird of guests.list) {
          expect(Math.abs(bird.up - before.get(bird)!)).toBeLessThan(0.1);
          before.set(bird, bird.up);
        }
      },
    );
  });

  const eating = (over: Partial<Guest> = {}): Guest => {
    const seat = { x: 15, y: 10, n: 1 };
    const [x, y] = seatSpot(seat);
    return makeGuest('sparrow', { x, y, up: 0.175, seat, state: 'feed', timer: 100, stay: 100, ...over });
  };

  it('make room for a squirrel', () => {
    const g = withFeeder();
    const guests = new Guests([]);
    const bird = eating();
    const squirrel = makeGuest('squirrel', {
      x: 10.5,
      y: 10.5,
      state: 'walk',
      path: [seatSpot({ x: 15, y: 10, n: 1 })],
      seat: { x: 15, y: 10, n: 1 },
      stay: 100,
    });
    guests.list.push(bird, squirrel);
    guests.update(g, DT, null);
    expect(bird.state).toBe('feed'); // it is still far away
    runUntil(guests, g, () => squirrel.state === 'feed', 10);
    expect(bird.seat).toBeNull();
    expect(bird.state).not.toBe('leave');
    expect(typeUnder(g, squirrel)).toBe('birdfeeder');
  });

  it('land close by when a squirrel takes the feeder during the flight', () => {
    const g = withFeeder();
    const seat = { x: 15, y: 10, n: 1 };
    const goal = seatSpot(seat);
    for (let flight = 0; flight < 30; flight++) {
      const guests = new Guests([]);
      const bird = makeGuest('sparrow', { x: 5.5, y: 10.5, up: 1, direct: true, seat, path: [goal] });
      const squirrel = makeGuest('squirrel', { x: 14.5, y: 11.5, state: 'walk', seat, path: [goal], stay: 100 });
      guests.list.push(bird, squirrel);
      guests.update(g, DT, null);
      expect(bird.seat).toBeNull();
      const [x, y] = bird.path[0];
      expect(Math.hypot(x - goal[0], y - goal[1])).toBeLessThan(5);
    }
  });

  it('go elsewhere when the feeder is taken away', () => {
    const g = withFeeder();
    const guests = new Guests([]);
    const bird = eating();
    guests.list.push(bird);
    removeItem(g, 15, 10);
    guests.update(g, DT, null);
    expect(bird.seat).toBeNull();
    runUntil(guests, g, () => bird.state === 'sit', 10);
    expect(bird.up).toBe(0);
  });
});

describe('a squirrel', () => {
  it.each([1, 2, 3, 4, 5, 6, 7, 8])('comes along the fence, and never over the house (seed %i)', (seed) => {
    seedRandom(seed);
    const g = garden();
    addDangers(g);
    const guests = new Guests(['squirrel']);
    guests.call('squirrel');
    guests.update(g, DT, null);
    const [squirrel] = guests.list;
    let onFence = 0;
    runUntil(
      guests,
      g,
      () => squirrel.state !== 'arrive',
      20,
      () => {
        expect(typeUnder(g, squirrel)).not.toBe('wall');
        const type = typeUnder(g, squirrel);
        if (type === 'fence' || type === 'hole') onFence++;
      },
    );
    expect(onFence).toBeGreaterThan(0);
    runUntil(guests, g, () => !guests.list.length, 120);
  });

  it('buries nuts on the lawn, and eats at the feeder', () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 10; seed++) {
      seedRandom(seed);
      const g = garden();
      placeItem(g, 15, 10, 'birdfeeder');
      const guests = new Guests(['squirrel']);
      guests.call('squirrel');
      guests.update(g, DT, null);
      runUntil(
        guests,
        g,
        () => !guests.list.length,
        150,
        () => {
          for (const squirrel of guests.list) {
            seen.add(squirrel.state);
            if (squirrel.state === 'bury') expect(typeUnder(g, squirrel)).toBe('grass');
            if (squirrel.state === 'sit' || squirrel.state === 'bury') expect(squirrel.up).toBe(0);
          }
        },
      );
    }
    expect(seen).toContain('bury');
    expect(seen).toContain('feed');
  });
});

describe('a bird feeder', () => {
  /** Seconds until the first one comes, with the same luck. */
  const wait = (kind: GuestKind, feeder: boolean): number => {
    seedRandom(3);
    const g = garden();
    if (feeder) placeItem(g, 15, 10, 'birdfeeder');
    const guests = new Guests([kind]);
    return runUntil(guests, g, () => guests.list.length > 0, 301);
  };

  it('brings sparrows and squirrels sooner, but not the others', () => {
    for (const kind of ['sparrow', 'squirrel'] as const) expect(wait(kind, true)).toBeLessThan(wait(kind, false) / 2);
    for (const kind of ['cat', 'blackbird'] as const) expect(wait(kind, true)).toBe(wait(kind, false));
  });
});

it.each(['sparrow', 'squirrel'] as const)('a %s stays away at night', (kind) => {
  const g = garden();
  const guests = new Guests([kind]);
  guests.call(kind);
  guests.update(g, DT, null);
  expect(guests.list.length).toBeGreaterThan(0);
  for (let t = 0; t < 40; t += DT) guests.update(g, DT, midnight());
  expect(guests.list).toEqual([]);
  guests.call(kind);
  guests.update(g, DT, midnight());
  expect(guests.list).toEqual([]);
});

it('is found by pointing at it', () => {
  const { guests, cat } = withCat(10, 10);
  expect(guests.at(10.9, 10.2)).toBe(cat);
  expect(guests.at(12, 10.5)).toBeNull();
});

it('of two close together, the nearer one is found', () => {
  const { guests, cat } = withCat(10, 10);
  const bird = makeGuest('sparrow', { x: 11.2, y: 10.5, state: 'sit' });
  guests.list.push(bird);
  expect(guests.at(bird.x, bird.y)).toBe(bird);
  expect(guests.at(cat.x, cat.y)).toBe(cat);
});
