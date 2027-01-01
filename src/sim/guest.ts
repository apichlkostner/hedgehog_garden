// An animal that passes through the garden, and what is typical of its kind. What it does is in guests.ts.
import { between } from '../model/numbers';
import type { TilePos, TileType } from '../model/types';

export type TimeOfDay = 'day' | 'twilight' | 'night';
export type GuestKind = 'cat' | 'blackbird' | 'squirrel' | 'sparrow';
export type GuestState = 'arrive' | 'walk' | 'sit' | 'watch' | 'ride' | 'sing' | 'feed' | 'bury' | 'leave';

/** States that only some kinds have. */
export type GuestAct = Extract<GuestState, 'sing' | 'feed' | 'bury'>;

/** A spot in the garden, in tiles, as a float. */
export interface Spot {
  x: number;
  y: number;
}

export const distance = (one: Spot, other: Spot): number => Math.hypot(one.x - other.x, one.y - other.y);

/** What an animal can ride on. */
export interface Vehicle extends Spot {
  facing: number;
}

/** A place on the board of a bird feeder: the feeder's tile, and the number in FEEDER_SEATS. */
export interface Seat extends TilePos {
  n: number;
}

export interface Guest {
  kind: GuestKind;
  /** Which of its kind's coats it wears. */
  coat: number;
  /** In tiles, as for hedgehogs. Outside the garden while it comes and goes. */
  x: number;
  y: number;
  /** Height above the ground: 0 on it, 1 right above the fence, or as high as it flies. */
  up: number;
  facing: number;
  /** Points still to walk to, in tiles. */
  path: [number, number][];
  state: GuestState;
  /** How close a hedgehog may come, in tiles, before it stops and then goes elsewhere. 0 if it doesn't care. */
  shy: number;
  /** The mower it rides on, or is jumping onto. */
  mount: Vehicle | null;
  /** Seconds in which it doesn't stop for hedgehogs, so that it gets away from the last one. */
  hurry: number;
  /** Seconds until it gets up again, or has watched long enough. */
  timer: number;
  /** Seconds until it wants to leave. */
  stay: number;
  moving: boolean;
  /** Seconds by which its small movements are ahead, so that a flock isn't in step. Only for the picture. */
  rhythm: number;
  /** Came to sing: it flies to a perch, sings there and leaves again, without walking about. */
  sings: boolean;
  /** Which phrase of its song it is singing, or null in between. `timer` runs until the phrase or the pause ends. */
  phrase: number | null;
  /** Goes straight across everything: it flies, or found no other way out. */
  direct: boolean;
  /** Whom it follows in a flock. Null for the leader itself, and for all that come alone. */
  leader: Guest | null;
  /** Where it eats, or is on its way to. Nobody else takes this seat. */
  seat: Seat | null;
}

export type Range = [min: number, max: number];

interface GuestDef {
  coats: number;
  /** How many come together. */
  group: Range;
  /** Seconds until the first one comes, after opening the garden, and until the next, after one has left. */
  firstWait: Range;
  wait: Range;
  /** How many are here at most, or how many flocks. Where it is 0, they stay away, and those still here leave. */
  most: Record<TimeOfDay, number>;
  /** How much faster the wait passes in the twilight. */
  twilightRush: number;
  /** How fast it flies, in tiles per second. Null if it jumps over the fence instead. */
  flies: number | null;
  /** How many tiles it runs along the top of the fence when it comes. Null if it jumps straight down. */
  fenceRun: Range | null;
  /** It flees from these, when they come this close, in tiles. */
  fears: (GuestKind | 'mower')[];
  fearsFrom: number;
  /** How likely it jumps onto a mower that comes close by day (0 to 1). Otherwise it gets out of its way. Null if it ignores mowers. */
  rides: number | null;
  /** How many of them are shy of hedgehogs (0 to 1), and from which distance. */
  shy: { share: number; from: Range };
  /** Tiles per second on the lawn. */
  speed: number;
  /** Seconds in the garden. */
  stay: Range;
  /** Seconds of one rest. */
  rest: Range;
  /** How far away its next resting place is, in tiles. */
  walk: Range;
  restsOn: TileType[];
  /** How often it buries a nut instead of resting, where that is on the lawn (0 to 1). */
  buries: number;
  /**
   * Eats at bird feeders: how much faster the wait passes if there is one, whether it wants the feeder for itself, and how high the board
   * is, as Guest.up. Null if it doesn't care for them.
   */
  feeds: { rush: number; alone: boolean; up: number } | null;
  /** Its males (coat 0) sing in the twilight of these months, counted from April as 0. Null if it doesn't sing. */
  singsIn: Range | null;
}

export const GUESTS: Record<GuestKind, GuestDef> = {
  cat: {
    coats: 4,
    group: [1, 1],
    firstWait: [60, 300],
    wait: [180, 300],
    most: { day: 1, twilight: 1, night: 1 },
    twilightRush: 1,
    flies: null,
    fenceRun: null,
    fears: [],
    fearsFrom: 0,
    rides: 0.7, // a joke, as on robot vacuums
    shy: { share: 0.6, from: [2.5, 4.5] },
    speed: 1.6,
    stay: [50, 75],
    rest: [4, 10],
    walk: [4, 12],
    restsOn: ['grass', 'flowers'],
    buries: 0,
    feeds: null,
    singsIn: null,
  },
  blackbird: {
    coats: 2,
    group: [1, 1],
    firstWait: [20, 90],
    wait: [60, 150],
    most: { day: 1, twilight: 3, night: 0 },
    twilightRush: 15, // busiest after sunset and before sunrise
    flies: 7,
    fenceRun: null,
    fears: ['cat', 'mower'],
    fearsFrom: 4,
    rides: null,
    shy: { share: 1, from: [1.5, 2] },
    speed: 2.6,
    stay: [30, 60],
    rest: [1.5, 5],
    walk: [1, 3],
    restsOn: ['grass', 'leaves'], // it turns leaves over
    buries: 0,
    feeds: null,
    singsIn: [0, 3], // until July, as in nature
  },
  squirrel: {
    coats: 2,
    group: [1, 1],
    firstWait: [90, 300],
    wait: [180, 300],
    most: { day: 1, twilight: 0, night: 0 },
    twilightRush: 1,
    flies: null,
    fenceRun: [4, 11],
    fears: ['cat', 'mower'],
    fearsFrom: 2.5,
    rides: null,
    shy: { share: 0, from: [0, 0] }, // it never meets one
    speed: 3.4,
    stay: [40, 70],
    rest: [1.5, 4],
    walk: [3, 9],
    restsOn: ['grass', 'leaves'],
    buries: 0.5,
    feeds: { rush: 3, alone: true, up: 0.72 },
    singsIn: null,
  },
  sparrow: {
    coats: 2,
    group: [3, 5],
    firstWait: [60, 240],
    wait: [120, 240],
    most: { day: 1, twilight: 0, night: 0 },
    twilightRush: 1,
    flies: 6,
    fenceRun: null,
    fears: ['cat', 'mower'],
    fearsFrom: 2.2, // bold, and a flock would hardly ever come down otherwise
    rides: null,
    shy: { share: 0, from: [0, 0] }, // it never meets one
    speed: 2.2,
    stay: [30, 60],
    rest: [0.8, 3],
    walk: [1, 3],
    restsOn: ['grass', 'flowers'],
    buries: 0,
    feeds: { rush: 4, alone: false, up: 0.175 },
    singsIn: null,
  },
};

/** How high a singer sits, on a house or the fence, as part of the height at which it flies. */
export const PERCH = 0.25;
/** Seconds of one phrase of its song. */
export const PHRASE_TIME = 2.4;

/** The part of the night that is still twilight in the evening, and where it begins again, as fractions of the night. */
const EVENING_ENDS = 0.16;
const MORNING_BEGINS = 0.8;

/** `phase` is the fraction of the night that has passed, or null by day. */
export function timeOfDay(phase: number | null): TimeOfDay {
  if (phase === null) return 'day';
  return phase < EVENING_ENDS || phase >= MORNING_BEGINS ? 'twilight' : 'night';
}

export function makeGuest(kind: GuestKind, over: Partial<Guest> = {}): Guest {
  const { coats, shy, stay } = GUESTS[kind];
  return {
    kind,
    coat: Math.floor(Math.random() * coats),
    x: 0,
    y: 0,
    up: 0,
    facing: 0,
    path: [],
    state: 'arrive',
    shy: Math.random() < shy.share ? between(shy.from) : 0,
    mount: null,
    hurry: 0,
    timer: 0,
    stay: between(stay),
    moving: false,
    rhythm: Math.random() * 20,
    sings: false,
    phrase: null,
    direct: false,
    leader: null,
    seat: null,
    ...over,
  };
}

const AT_REST: GuestState[] = ['sit', 'watch', 'sing', 'feed', 'bury'];

/** Whether it stays where it is: on the ground, on its perch, at a feeder, or on a mower once it has landed there. */
export const isResting = ({ state, moving }: Guest): boolean =>
  AT_REST.includes(state) || (state === 'ride' && !moving);
