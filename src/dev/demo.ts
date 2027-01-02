// Demo mode for graphics checks (?demo, development only), and the seeded randomness and
// well-stocked garden it shares with the season simulation (scripts/) and the tests.
// These run in Node, so import.meta.env stays in main.ts.
import {
  NIGHTS_PER_MONTH,
  SEASON_NIGHTS,
  WEATHERS,
  averageTemperature,
  nightsPlayed,
  preyActivity,
} from '../sim/calendar';
import { newGame } from '../sim/game';
import {
  ITEMS,
  canFix,
  canPlace,
  clearAway,
  findTiles,
  fix,
  holes,
  placeItem,
  removeItem,
  tileAt,
} from '../model/garden';
import { facingAtFeeder, seatSpot } from '../sim/guest-feeding';
import { GUESTS, type Guest, PERCH, makeGuest, timeOfDay } from '../sim/guest';
import { newHedgehog } from '../model/hedgehog';
import { Night, STEP } from '../sim/night';
import type { FormerHedgehog, GameState, HedgehogRecord, ItemType, TilePos, Weather } from '../model/types';
import type { Sleeper } from '../sim/winter';

export interface Demo {
  seed: number;
  /** Fraction of the night to stop at, or null for the garden by day. */
  night: number | null;
  /** Leaves out the pond's ramp, so that hedgehogs can fall in. */
  steep: boolean;
  /** Leaves the house's dangers as they are in a new garden: open pits, a mower at night, slug pellets, bait for rats. */
  dangers: boolean;
  /** Plants on nearly every tile, to see how they grow together. See fillGarden(). */
  full: boolean;
  /** A mother with hoglets instead of visitors; she falls into the pond. See openDemo(). */
  family: boolean;
  /** June, and a male has just begun to circle a female. See openDemo(). */
  courtship: boolean;
  /** A family of three generations, some of whom have left. See addLineage(). */
  album: boolean;
  /** Hedgehogs with worms, with germs, and one lying ill in the garden, and dirty feeders. See addPatients(). */
  ill: boolean;
  /** Passing animals of every kind and coat. See demoGuests(). */
  guests: boolean;
  /** April (4) to November (11), or 12 for the garden in winter. Null for the usual one: April, or August for the family. */
  month: number | null;
  weather: Weather;
  /** Fraction of the winter between two seasons to stop at, or null. */
  winter: number | null;
}

/** Who sleeps in the stocked garden during the demo's winter. */
export const demoSleepers: readonly Sleeper[] = [
  { name: 'Bramble', nest: '8,14', seed: 0.1 },
  { name: 'Hazel', nest: '24,6', seed: 0.5 },
  { name: 'Moss', nest: '6,5', seed: 0.9 },
];

/** Reads `?demo&night=0.4&seed=7&steep&dangers&full&family&courtship&album&ill&guests&month=10&weather=rain&winter=0.5` from the URL's query; null without `demo`. */
export function readDemo(search: string): Demo | null {
  const params = new URLSearchParams(search);
  if (!params.has('demo')) return null;
  const seed = readNumber(params, 'seed') ?? 1;
  if (!Number.isInteger(seed)) throw new Error('demo: seed must be an integer');
  const night = readNumber(params, 'night');
  if (night !== null && !(night >= 0 && night < 1)) throw new Error('demo: night must be from 0 to below 1');
  const month = readNumber(params, 'month');
  if (month !== null && !(Number.isInteger(month) && month >= 4 && month <= 12))
    throw new Error('demo: month must be from 4 to 12');
  const winter = readNumber(params, 'winter');
  if (winter !== null && !(winter >= 0 && winter < 1)) throw new Error('demo: winter must be from 0 to below 1');
  const weather = (params.get('weather') ?? 'mild') as Weather;
  if (!WEATHERS.includes(weather)) throw new Error(`demo: weather must be one of ${WEATHERS.join(', ')}`);
  return {
    seed,
    night,
    steep: params.has('steep'),
    dangers: params.has('dangers'),
    full: params.has('full'),
    family: params.has('family'),
    courtship: params.has('courtship'),
    album: params.has('album'),
    ill: params.has('ill'),
    guests: params.has('guests'),
    month,
    weather,
    winter,
  };
}

/**
 * The demo for a URL. For `&family` it takes the first seed whose night shows the whole story, and
 * without `&night=` it stops where the mother has just fallen in. Falls happen by chance, so a fixed
 * seed would show something else after every change to the simulation.
 */
export function openDemo(search: string): Demo | null {
  const demo = readDemo(search);
  if (demo?.courtship) return { ...demo, night: demo.night ?? carouselTime(demo) };
  if (!demo?.family) return demo;
  for (let seed = demo.seed; seed < demo.seed + 1000; seed++) {
    const fall = fallOfMother({ ...demo, seed });
    if (fall !== null) return { ...demo, seed, night: demo.night ?? fall };
  }
  throw new Error('demo: no night found in which the mother falls into the pond');
}

/** Some seconds after a male has begun to circle a female, as a fraction of the night. */
function carouselTime(demo: Demo): number {
  const game = demoGame(demo);
  return withSeed(demo.seed, () => {
    const night = new Night(game, () => {}, preyActivity(game));
    while (!night.done && !night.actors.some(({ state }) => state === 'courting')) night.update(STEP);
    if (night.done) throw new Error('demo: no courtship in this night');
    return night.phase + CAROUSEL_SECONDS / night.duration;
  });
}

/** When the mother falls in, as a fraction of the night; null unless the drone also finds her young. */
function fallOfMother(demo: Demo): number | null {
  const game = demoGame(demo);
  return withSeed(demo.seed, () => {
    let found = false;
    const night = new Night(
      game,
      (m) => {
        found ||= m.key === 'foundYoung';
      },
      preyActivity(game),
    );
    const mother = night.actors.find((a) => !a.rec.hoglet)!;
    let fall: number | null = null;
    while (!night.done && !found) {
      night.update(STEP);
      // Early enough to watch the search even if the rest of the night goes differently.
      if (night.phase > 0.5 && fall === null) return null;
      if (mother.rescued) fall ??= night.phase + STEP / night.duration;
    }
    return found ? fall : null;
  });
}

/** A parameter as a number: null if it is missing, NaN if it is empty or not a number. */
function readNumber(params: URLSearchParams, name: string): number | null {
  const raw = params.get(name);
  if (raw === null) return null;
  return raw.trim() === '' ? NaN : Number(raw);
}

/** Seconds into the carousel at which `&courtship` stops: he has reached his circle, and it lasts at least twice as long. */
const CAROUSEL_SECONDS = 5;

/** Not in stockGarden(): the scripts that compare the balance don't need it. */
const FEEDERS: Record<'sparrow' | 'squirrel', TilePos> = { sparrow: { x: 25, y: 3 }, squirrel: { x: 28, y: 15 } };

/** A new game with the stocked garden; the same settings give the same garden. */
export function demoGame({
  seed,
  steep,
  dangers,
  family,
  full = false,
  ill = false,
  courtship = false,
  album = false,
  month = null,
  weather = 'mild',
}: Pick<Demo, 'seed' | 'steep' | 'dangers' | 'family'> &
  Partial<Pick<Demo, 'full' | 'ill' | 'courtship' | 'album' | 'month' | 'weather'>>): GameState {
  return withSeed(seed, () => {
    const game = newGame();
    game.firstTasksDone = true; // no list beside a garden that has everything
    stockGarden(game, { ramp: !steep && !family, dangers });
    for (const { x, y } of Object.values(FEEDERS)) placeItem(game.garden, x, y, 'birdfeeder');
    if (full) fillGarden(game);
    if (family) addFamily(game);
    if (ill) addPatients(game);
    if (courtship) addCouple(game);
    if (album) addLineage(game);
    if (month !== null) {
      // The winter follows the last night, so that playing on leads to the season report and to April.
      game.night = month === 12 ? SEASON_NIGHTS - 1 : (month - 4) * NIGHTS_PER_MONTH;
      game.temperature = averageTemperature(game);
    }
    game.weather = weather;
    if (weather === 'dry') game.dryNights = 1;
    return game;
  });
}

/**
 * Every kind in all its coats, moving, resting or eating; at night only those that come at that time, and in the
 * twilight a singing blackbird on a house. The same on every load, and no effect on the night.
 */
export function demoGuests(night: number | null): Guest[] {
  const walking = { state: 'walk', moving: true, stay: 30 } as const;
  const sitting = { state: 'sit', timer: 5, stay: 30 } as const;
  const song = { state: 'sing', sings: true, up: PERCH, phrase: 1, timer: 1.4, stay: 30 } as const;
  const singer =
    timeOfDay(night) === 'twilight'
      ? [makeGuest('blackbird', { coat: 0, x: 24.5, y: 6.5, facing: -0.5, ...song })]
      : [];
  return [
    ...singer,
    makeGuest('cat', { coat: 0, x: 17.5, y: 7.5, facing: 0.3, path: [[18.5, 7.5]], ...walking }),
    makeGuest('cat', { coat: 1, x: 4.5, y: 11.5, facing: -0.6, ...sitting }),
    makeGuest('cat', { coat: 2, x: 26.5, y: 10.5, facing: 2.6, path: [[25.5, 10.5]], ...walking }),
    makeGuest('cat', { coat: 3, x: 13.5, y: 16.5, facing: 0.8, ...sitting }),
    makeGuest('blackbird', { coat: 0, x: 24.5, y: 15.5, facing: 2.9, ...sitting }),
    makeGuest('blackbird', {
      coat: 1,
      x: 9.5,
      y: 2.5,
      facing: 0.4,
      up: 1,
      path: [[40, 15]],
      ...walking,
      state: 'leave',
      direct: true,
    }),
    ...demoFeederGuests(),
  ]
    .filter((a) => GUESTS[a.kind].most[timeOfDay(night)] > 0)
    .map((a, i) => ({ ...a, rhythm: i * 5.1 }));
}

/** Squirrels and sparrows, each at a feeder of their own and elsewhere. Far enough from the cats and the mower, or they would flee at once. */
function demoFeederGuests(): Guest[] {
  const atFeeder = (kind: 'sparrow' | 'squirrel', coat: number, n: number): Guest => {
    const seat = { ...FEEDERS[kind], n };
    const [x, y] = seatSpot(seat);
    const up = GUESTS[kind].feeds?.up;
    return makeGuest(kind, { coat, x, y, up, seat, facing: facingAtFeeder(kind), state: 'feed', timer: 5, stay: 30 });
  };
  const resting = { timer: 5, stay: 30 } as const;
  return [
    atFeeder('sparrow', 0, 0),
    atFeeder('sparrow', 1, 1),
    atFeeder('squirrel', 0, 1),
    makeGuest('sparrow', { coat: 0, x: 26.5, y: 5.5, facing: 2.5, state: 'sit', ...resting }),
    makeGuest('sparrow', { coat: 1, x: 27.5, y: 4.5, facing: 0.6, state: 'sit', ...resting }),
    makeGuest('squirrel', { coat: 1, x: 22.5, y: 9.5, facing: 0.4, state: 'bury', ...resting }),
    makeGuest('squirrel', {
      coat: 0,
      x: 7.5,
      y: 0.5,
      facing: 0,
      up: 1,
      moving: true,
      path: [[9.5, 0.5]],
      ...resting,
    }),
  ];
}

/** Mostly shrubs and flowers, with other habitat between them and a clearing in the middle. */
function fillGarden({ garden }: GameState): void {
  const mixture: ItemType[] = [
    'shrub',
    'shrub',
    'shrub',
    'shrub',
    'flowers',
    'flowers',
    'flowers',
    'flowers',
    'logs',
    'logs',
    'leaves',
    'compost',
  ];
  for (const { x, y } of findTiles(garden, (t) => t.type === 'grass')) {
    const type = mixture[Math.floor(Math.random() * mixture.length)];
    const clearing = Math.hypot((x - 20) / 5, (y - 7) / 5) < 1;
    if (!clearing && canPlace(garden, x, y, type).ok) placeItem(garden, x, y, type);
  }
}

/** One resident per nest: too ill to leave, with a cough, and with an upset stomach. */
function addPatients(game: GameState): void {
  const last = { ate: 5, bowls: 1, drank: true, delta: -30 };
  for (const [name, nest, worms, germs] of [
    ['Bramble', '8,14', 0.9, 0.1],
    ['Hazel', '24,6', 0.65, 0.1],
    ['Moss', '6,5', 0.2, 0.65],
  ] as const) {
    game.hedgehogs.push(
      Object.assign(newHedgehog(game, { weight: 750, nest, worms, germs }), { name, visits: 3, last }),
    );
  }
  tileAt(game.garden, 17, 14)!.dirt = 0.8;
  tileAt(game.garden, 12, 3)!.dirt = 0.35;
}

/** August, a mother with four hoglets in a house, and no way in for anyone else. */
function addFamily(game: GameState): void {
  for (const { x, y } of holes(game.garden)) removeItem(game.garden, x, y);
  game.night = 4 * NIGHTS_PER_MONTH;
  game.temperature = averageTemperature(game);
  const nest = '8,14'; // the house further from the pond, so that the drone tries the other one first
  const mother = newHedgehog(game, { weight: 900, nest });
  Object.assign(mother, { name: 'Bramble', sex: 'f', hadLitter: true });
  game.hedgehogs.push(mother);
  for (const [name, weight] of [
    ['Pip', 125],
    ['Fern', 135],
    ['Quill', 145],
    ['Rowan', 160],
  ] as const) {
    const hoglet = newHedgehog(game, { weight, nest, hoglet: true, mother: mother.id });
    game.hedgehogs.push(Object.assign(hoglet, { name }));
  }
}

/** June, a male and a female in the two houses, and no way in for anyone else. */
function addCouple(game: GameState): void {
  for (const { x, y } of holes(game.garden)) removeItem(game.garden, x, y);
  game.night = 2 * NIGHTS_PER_MONTH;
  game.temperature = averageTemperature(game);
  for (const [name, sex, nest, seed] of [
    ['Hazel', 'f', '8,14', 0.9],
    ['Conker', 'm', '24,6', 0.1],
  ] as const) {
    const hedgehog = newHedgehog(game, { weight: 950, nest, winters: 2, worms: 0, germs: 0 });
    game.hedgehogs.push(Object.assign(hedgehog, { name, sex, seed }));
  }
}

/** September of the third year: grandparents, parents, and a litter with its aunt. */
function addLineage(game: GameState): void {
  game.year = 3;
  game.night = 5 * NIGHTS_PER_MONTH + 2;
  game.temperature = averageTemperature(game);
  const add = (name: string, sex: 'f' | 'm', born: number, over: Partial<FormerHedgehog> = {}): HedgehogRecord => {
    const hedgehog = newHedgehog(game, { winters: game.year - born, worms: 0.1, germs: 0.1 });
    const isBornHere = over.mother !== undefined;
    const firstYear = Math.max(1, born);
    Object.assign(hedgehog, { name, sex, firstYear, firstSeen: isBornHere ? BORN_IN_AUGUST : 2, visits: 14 }, over);
    hedgehog.weights = madeUpWeights(hedgehog, over.leftYear ? over.leftYear * SEASON_NIGHTS : nightsPlayed(game));
    hedgehog.weight = hedgehog.weights[hedgehog.weights.length - 1];
    return hedgehog;
  };
  const grandmother = add('Bramble', 'f', -1, { leftYear: 2 });
  const grandfather = add('Conker', 'm', 0);
  const parents = { mother: grandmother.id, father: grandfather.id };
  const mother = add('Hazel', 'f', 1, { ...parents, nest: '8,14', hadLitter: true });
  const aunt = add('Moss', 'f', 1, parents);
  const uncle = add('Spike', 'm', 1, { ...parents, leftYear: 1 });
  const father = add('Thistle', 'm', 1);
  game.former.push(grandmother as FormerHedgehog, uncle as FormerHedgehog);
  game.hedgehogs.push(grandfather, mother, aunt, father);
  for (const [name, sex] of [
    ['Pip', 'f'],
    ['Fern', 'f'],
    ['Quill', 'm'],
  ] as const) {
    const young = { mother: mother.id, father: father.id, nest: '8,14', hoglet: true };
    game.hedgehogs.push(add(name, sex, game.year, young));
  }
}

const BORN_IN_AUGUST = 4 * NIGHTS_PER_MONTH;

/** Up to the night `end`, counted from the garden's first: growing in the first year, and then thin in spring and round in autumn. */
function madeUpWeights({ firstYear, firstSeen, winters, mother }: HedgehogRecord, end: number): number[] {
  const start = (firstYear - 1) * SEASON_NIGHTS + firstSeen;
  const full = winters ? 980 : 620;
  return Array.from({ length: end - start }, (_, i) => {
    const isGrowing = mother !== null && start + i < firstYear * SEASON_NIGHTS;
    const night = (start + i) % SEASON_NIGHTS;
    const usual = isGrowing ? 140 + i * 42 : full * (0.68 + (0.34 * night) / SEASON_NIGHTS);
    return Math.round(usual + (Math.random() - 0.5) * 50);
  });
}

/** Small seeded generator (mulberry32): the same seed gives the same numbers. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Runs fn with Math.random replaced by a seeded generator, then restores it. */
export function withSeed<T>(seed: number, fn: () => T): T {
  const original = Math.random;
  Math.random = mulberry32(seed);
  try {
    return fn();
  } finally {
    Math.random = original;
  }
}

/** Fixes every danger, or clears it away. */
export function makeSafe({ garden }: GameState): void {
  for (const { x, y } of findTiles(garden, () => true)) {
    clearAway(garden, x, y);
    if (canFix(garden, x, y).ok) fix(garden, x, y);
  }
}

/**
 * A well-stocked garden with every item that matters to hedgehogs: habitat, two houses, water, food and a second hole. It is safe,
 * unless the pond should have no ramp, or the dangers of a new garden should stay. `water: false` leaves out pond and dish.
 */
export function stockGarden(game: GameState, { ramp = true, dangers = false, water = true } = {}): void {
  if (!dangers) makeSafe(game);
  const items: [number, number, ItemType][] = [
    [5, 4, 'logs'],
    [6, 4, 'logs'],
    [5, 5, 'compost'],
    [6, 5, 'leaves'],
    [7, 5, 'leaves'],
    [10, 8, 'flowers'],
    [11, 8, 'flowers'],
    [12, 8, 'flowers'],
    [10, 9, 'shrub'],
    [11, 9, 'shrub'],
    [20, 12, 'logs'],
    [21, 12, 'compost'],
    [22, 12, 'leaves'],
    [20, 13, 'flowers'],
    [21, 13, 'flowers'],
    [8, 14, 'house'],
    [24, 6, 'house'],
    [15, 10, 'pond'],
    [16, 10, 'pond'],
    [14, 5, 'water'],
    [17, 14, 'food'],
    [12, 3, 'food'],
    [31, 10, 'hole'],
  ];
  for (const [x, y, type] of items) {
    if (!water && ITEMS[type].water) continue;
    if (!canPlace(game.garden, x, y, type).ok) throw new Error(`cannot place ${type} at ${x},${y}`);
    placeItem(game.garden, x, y, type);
  }
  if (ramp && water) fix(game.garden, 15, 10);
}
