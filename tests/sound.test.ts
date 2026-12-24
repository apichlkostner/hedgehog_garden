// What the garden sounds like at a given moment. How it sounds is in synth.test.ts.
import { describe, expect, it } from 'vitest';
import { PERCH, makeGuest } from '../src/guests';
import { newGame } from '../src/game';
import { type Listening, soundScene } from '../src/sound';

const { garden } = newGame();

/** A garden by day, unless `phase` is given. */
function listen({ phase, temperature = 15, ...over }: Partial<Listening> & {
  phase?: number; temperature?: number;
} = {}) {
  const night = phase === undefined ? null : { phase };
  return soundScene({ game: { garden, temperature }, night, guests: [], speed: 1, paused: false, ...over });
}

describe('the background', () => {
  it('is silent by day', () => {
    expect(listen()).toEqual({ crickets: 0, song: null });
  });

  it('has crickets only on warm nights, and more of them the warmer it is', () => {
    const at = (temperature: number): number => listen({ phase: 0.5, temperature }).crickets;
    expect(at(9)).toBe(0);
    expect(at(10)).toBeGreaterThan(0);
    expect(at(16)).toBeGreaterThan(at(12));
    expect(listen({ phase: 0 }).crickets).toBe(0);
    expect(listen({ phase: 1 }).crickets).toBe(0);
  });
});

describe('the singing blackbird', () => {
  const singer = (phrase: number | null) => makeGuest('blackbird', { x: 8, y: 0.5, up: PERCH, state: 'sing', sings: true, phrase });

  it('is heard during a phrase, not in the pause', () => {
    expect(listen({ phase: 0.1, guests: [singer(5)] }).song).toMatchObject({ phrase: 5, pan: -0.5 });
    expect(listen({ phase: 0.1, guests: [singer(null)] }).song).toBeNull();
  });
});

it.each([['at 4×', { speed: 4 }], ['while the game stands still', { paused: true }]])('leaves only the background %s', (_, over) => {
  const guests = [makeGuest('blackbird', { sings: true, phrase: 1 })];
  const scene = listen({ phase: 0.15, guests, ...over });
  expect(scene.song).toBeNull();
  expect(scene.crickets).toBeGreaterThan(0);
  expect(listen({ phase: 0.1, guests, speed: 2 }).song).not.toBeNull();
});
