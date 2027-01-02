// Builders for tests that need hedgehogs or a finished night without running the simulation.
import { vi } from 'vitest';
import { mulberry32 } from '../src/dev/demo';
import { newGame } from '../src/sim/game';
import { createGarden } from '../src/model/garden';
import { QUIRK, TRAIT } from '../src/model/character';
import type { Actor } from '../src/sim/actor';
import type { Night } from '../src/sim/night';
import type { GameState, HedgehogRecord } from '../src/model/types';

let nextId = 100;

/** A hedgehog record with sensible defaults; override what the test is about. */
export function hog(over: Partial<HedgehogRecord> = {}): HedgehogRecord {
  return {
    id: nextId++,
    name: 'Test',
    sex: 'm',
    weight: 500,
    visits: 0,
    nest: null,
    hoglet: false,
    winters: 1,
    frame: 1,
    thirst: 0,
    mother: null,
    father: null,
    hadLitter: false,
    mate: null,
    awayNights: 0,
    worms: 0,
    germs: 0,
    poison: 0,
    firstSeen: 0,
    firstYear: 1,
    weights: [],
    seed: 0.5,
    traits: [TRAIT.curious, TRAIT.persistent],
    quirk: QUIRK.rain,
    last: null,
    ...over,
  };
}

/** A new game without the house and the dangers of a new garden. */
export const plainGame = (): GameState => ({ ...newGame(), garden: createGarden() });

/** What endNight reads from an actor. */
export type ActorResult = Pick<
  Actor,
  | 'ate'
  | 'wormy'
  | 'bowls'
  | 'drank'
  | 'ateBait'
  | 'appeared'
  | 'hunger'
  | 'thirst'
  | 'newResident'
  | 'rescued'
  | 'leftThirsty'
  | 'leavesGarden'
  | 'elsewhere'
>;

/**
 * A finished night in which the given hedgehogs appeared. endNight only reads night.actors
 * and night.eaten (insects eaten by tile key, e.g. { '5,5': 3 }).
 */
export function fakeNight(visits: [HedgehogRecord, Partial<ActorResult>][], eaten: Record<string, number> = {}): Night {
  const actors = visits.map(([rec, r]) => ({
    rec,
    appeared: true,
    ate: 0,
    wormy: 0,
    bowls: 0,
    drank: false,
    ateBait: false,
    hunger: 0.6,
    thirst: 0,
    newResident: false,
    rescued: null,
    leftThirsty: false,
    leavesGarden: false,
    elsewhere: 0,
    ...r,
  }));
  return { actors, quarrels: 0, meals: [], matings: [], eaten: new Map(Object.entries(eaten)) } as unknown as Night;
}

/** Replaces Math.random with a seeded generator until vi.restoreAllMocks(). */
export function seedRandom(seed: number): void {
  vi.spyOn(Math, 'random').mockImplementation(mulberry32(seed));
}

/** Makes Math.random always return value, e.g. 0 to force every random check to pass. */
export function fixRandom(value: number): void {
  vi.spyOn(Math, 'random').mockReturnValue(value);
}
