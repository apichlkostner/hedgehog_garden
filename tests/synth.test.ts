// The computed sounds: what can be checked without ears.
import { describe, expect, it } from 'vitest';
import { LOUDNESS, MAX_PHRASE, type Recipe, type Samples, blackbirdPhrase, chime, contentWhistle, crickets, drop, firework, loudness, rain } from '../src/synth';

const RATE = 24000;
const ALL: [string, Recipe][] = Object.entries({ crickets, rain, blackbirdPhrase, firework, chime, contentWhistle, drop });
const SEEDS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];

const peak = (s: Samples): number => s.reduce((m, v) => Math.max(m, Math.abs(v)), 0);

/** How strong one pitch is in a sound (Goertzel's algorithm: a Fourier sum without a sine per sample). */
function strength(s: Samples, hz: number): number {
  const c = 2 * Math.cos((hz / RATE) * Math.PI * 2);
  let a = 0, b = 0;
  for (let i = 0; i < s.length; i++) {
    const next = s[i] + c * a - b;
    b = a;
    a = next;
  }
  return a * a + b * b - c * a * b;
}

/** The share of the sound between two pitches. */
function share(s: Samples, from: number, to: number): number {
  let inside = 0, all = 0;
  for (let hz = 100; hz < 10000; hz += 20) {
    const v = strength(s, hz);
    all += v;
    if (hz >= from && hz <= to) inside += v;
  }
  return inside / all;
}

describe.each(ALL)('%s', (_, recipe) => {
  it('can be played: no clipping, equally loud, silent at the edges of a single sound', () => {
    for (const seed of recipe === crickets || recipe === rain ? [0, 1] : SEEDS) {
      const s = recipe(RATE, seed);
      expect(s.every(Number.isFinite)).toBe(true);
      expect(peak(s)).toBeLessThan(0.96);
      expect(loudness(s, RATE)).toBeGreaterThan(LOUDNESS * 0.6);
      expect(loudness(s, RATE)).toBeLessThan(LOUDNESS * 1.01);
    }
  });

  it('is the same for the same seed, and another for another seed', () => {
    expect(recipe(RATE, 3)).toEqual(recipe(RATE, 3));
    expect(recipe(RATE, 3)).not.toEqual(recipe(RATE, 4));
  });
});

it.each([['crickets', crickets], ['rain', rain]])('the %s repeat without a jump', (_, recipe) => {
  const s = recipe(RATE, 0);
  let step = 0;
  for (let i = 1; i < s.length; i++) step = Math.max(step, Math.abs(s[i] - s[i - 1]));
  expect(Math.abs(s[0] - s[s.length - 1])).toBeLessThanOrEqual(step);
});

it.each([['the blackbird', blackbirdPhrase], ['a firework', firework], ['a chime', chime], ['a whistle', contentWhistle], ['a drop', drop]])('%s starts and ends quietly', (_, recipe) => {
  for (const seed of SEEDS) {
    const s = recipe(RATE, seed);
    expect(Math.abs(s[0])).toBeLessThan(0.01);
    expect(Math.abs(s[s.length - 1])).toBeLessThan(0.01);
  }
});

it('the blackbird whistles where a real one does, for about two seconds', () => {
  for (const seed of SEEDS) {
    const s = blackbirdPhrase(RATE, seed);
    expect(share(s, 1500, 3100)).toBeGreaterThan(0.85);
    expect(s.length / RATE).toBeGreaterThan(1);
    expect(s.length / RATE).toBeLessThanOrEqual(MAX_PHRASE);
  }
});

it('fireworks are a dull thud', () => {
  for (const seed of [0, 1, 2, 3]) expect(share(firework(RATE, seed), 100, 600)).toBeGreaterThan(0.7);
});

it('crickets chirp far above the blackbird', () => {
  expect(share(crickets(RATE, 0).slice(0, RATE), 4000, 5200)).toBeGreaterThan(0.9);
});

it('rain is a bright, steady hiss like in a real recording, not a series of clicks', () => {
  const s = rain(RATE, 0), part = s.slice(0, RATE);
  expect(share(part, 100, 1000)).toBeLessThan(0.2);
  expect(share(part, 4000, 10000)).toBeGreaterThan(0.35);
  // Kurtosis: 3 for pure noise, 4 to 7 in the recording, above 14 for the clicks of the first version.
  const mean = (power: number): number => s.reduce((sum, v) => sum + v ** power, 0) / s.length;
  expect(mean(4) / mean(2) ** 2).toBeGreaterThan(3);
  expect(mean(4) / mean(2) ** 2).toBeLessThan(7);
});
