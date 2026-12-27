// The garden's sounds, computed in code: every function returns a finished recording as numbers from
// -1 to 1, `rate` per second. Like the drawings, they are made once and kept. Playing them is up to sound.ts.
// No browser needed, so that the tests can check them. The same `seed` (a whole number) gives the same sound.
import { rng } from './draw';

export type Samples = Float32Array<ArrayBuffer>;
export type Recipe = (rate: number, seed: number) => Samples;

/** Seconds of the loops: crickets and rain. */
export const LOOP = 12;
/** All sounds are equally loud: the average level (RMS) of their loudest LOUDNESS_WINDOW seconds. */
export const LOUDNESS = 0.16;
export const LOUDNESS_WINDOW = 0.05;
/** The longest a blackbird's phrase can be, in seconds, its echo included. */
export const MAX_PHRASE = 2.9;

const TAU = Math.PI * 2;
const samples = (seconds: number, rate: number): Samples => new Float32Array(Math.round(seconds * rate));
/** draw.ts wants its seed from 0 to 1. The golden ratio puts neighbouring numbers far apart. */
const random = (seed: number): (() => number) => {
  const r = rng(((seed + 1) * 0.6180339887) % 1);
  r(); // the first number still follows the seed closely
  return r;
};
const smooth = (f: number): number => f * f * (3 - 2 * f);

// ---------------------------------------------------------------- building blocks

/**
 * A filter whose frequency may change with every sample (a "state variable filter"). It splits the sound into
 * what is below, around and above that frequency. `ring` is how much it resonates: 0.7 not at all, 10 like a bell.
 */
class Filter {
  low = 0;
  band = 0;
  high = 0;
  private s1 = 0;
  private s2 = 0;

  constructor(private rate: number, private ring: number) {}

  run(input: number, frequency: number): this {
    const g = Math.tan((Math.PI * Math.min(frequency, this.rate * 0.45)) / this.rate), k = 1 / this.ring;
    this.high = (input - (g + k) * this.s1 - this.s2) / (1 + g * (g + k));
    const v1 = g * this.high, v2 = g * (this.band = v1 + this.s1);
    this.s1 = this.band + v1;
    this.low = v2 + this.s2;
    this.s2 = this.low + v2;
    return this;
  }
}

/** 0 at the start and the end, 1 in between, with soft edges: `attack` and `release` are parts of the whole. */
function envelope(f: number, attack: number, release: number): number {
  if (f <= 0 || f >= 1) return 0;
  return smooth(Math.min(1, f / attack)) * smooth(Math.min(1, (1 - f) / release));
}

/** Brings a sound to the common loudness, but never beyond the range that can be played. */
function level(out: Samples, rate: number): Samples {
  let peak = 0;
  for (const v of out) peak = Math.max(peak, Math.abs(v));
  const k = Math.min(LOUDNESS / loudness(out, rate), 0.95 / peak);
  return out.map((v) => v * k);
}

/** The average level of its loudest moment. */
export function loudness(out: Samples, rate: number): number {
  const n = Math.min(out.length, Math.round(LOUDNESS_WINDOW * rate));
  let sum = 0, most = 0;
  for (let i = 0; i < out.length; i++) {
    sum += out[i] ** 2 - (i >= n ? out[i - n] ** 2 : 0);
    most = Math.max(most, sum);
  }
  return Math.sqrt(most / n);
}

/** Faint, dull repeats, as from walls and trees around: without them a sound seems to come from inside the ear. */
function echo(out: Samples, rate: number, strength: number): Samples {
  const dull = new Filter(rate, 0.7);
  const wet = samples(out.length / rate, rate);
  for (const [seconds, gain] of [[0.031, 0.5], [0.053, 0.42], [0.083, 0.34], [0.127, 0.26], [0.181, 0.18], [0.257, 0.12]]) {
    const d = Math.round(seconds * rate);
    for (let i = d; i < out.length; i++) wet[i] += out[i - d] * gain * strength;
  }
  return out.map((v, i) => v + dull.run(wet[i], 2600).low);
}

// ---------------------------------------------------------------- background

/** Field crickets at different distances: "zri, zri", each chirp made of a few short pulses. */
export function crickets(rate: number, seed: number): Samples {
  const r = random(seed);
  const out = samples(LOOP, rate);
  for (const near of [1, 0.5, 0.32, 0.2]) {
    const pitch = 4300 + r() * 600;
    const chirps = Math.round(LOOP * (1.7 + r() * 0.9)); // a whole number, so that the loop closes
    const pulses = 3 + Math.floor(r() * 2);
    const start = r() * LOOP;
    for (let c = 0; c < chirps; c++) {
      if (r() < 0.12) continue; // a short rest
      const at = start + ((c + r() * 0.12) / chirps) * LOOP;
      for (let p = 0; p < pulses; p++) {
        const begin = Math.round((at + p * 0.034) * rate), n = Math.round(0.02 * rate);
        for (let i = 0; i < n; i++) {
          const f = i / n;
          // Each pulse falls a little in pitch, and the first one of a chirp is the quietest.
          const tone = Math.sin(TAU * (pitch * (i / rate) - (pitch * 0.025 * f * i) / rate / 2));
          out[(begin + i) % out.length] += tone * envelope(f, 0.35, 0.5) * near * (p ? 1 : 0.6);
        }
      }
    }
  }
  return level(out, rate);
}

/**
 * Light rain, modelled on the measurements of a real recording: mostly a steady, bright hiss, the sum of countless
 * drops, and in it some near ones that stand out a little. Each of these is a tiny burst of noise, not a tone. A loop like the crickets.
 */
export function rain(rate: number, seed: number): Samples {
  const r = random(seed), noise = (): number => r() * 2 - 1;
  const out = samples(LOOP, rate);
  // The end of the hiss is blended into its start, so that the loop closes.
  const floor = new Filter(rate, 0.6), top = new Filter(rate, 0.5), blend = Math.round(0.5 * rate);
  for (let i = 0; i < out.length + blend; i++) {
    const v = top.run(floor.run(noise(), 480).high, 9000).low;
    if (i < out.length) out[i] = v * Math.sqrt(Math.min(1, i / blend));
    else out[i - out.length] += v * Math.sqrt(1 - (i - out.length) / blend);
  }
  for (let d = 0; d < LOOP * 220; d++) {
    const near = 0.6 + 3 * r() ** 4, dull = r() < 0.25; // some fall on leaves and wood
    const pitch = dull ? 500 + r() * 700 : 2000 + r() * 8000;
    const fade = (dull ? 0.002 + r() * 0.003 : 0.0006 + r() * 0.002) * rate, n = Math.round(fade * 6);
    const begin = Math.floor(r() * out.length), body = new Filter(rate, dull ? 2 : 0.8);
    for (let i = 0; i < n; i++) {
      out[(begin + i) % out.length] += body.run(noise(), pitch).band * Math.exp(-i / fade) * smooth(1 - i / n) * near;
    }
  }
  // It swells and eases a little. Whole numbers of waves, so that these close as well.
  const [p, q] = [r() * TAU, r() * TAU];
  return level(out.map((v, i) => {
    const turn = (TAU * i) / out.length;
    return v * (1 + 0.1 * Math.sin(2 * turn + p) + 0.07 * Math.sin(5 * turn + q));
  }), rate);
}

// ---------------------------------------------------------------- fireworks

/** A rocket bursting a few streets away: a dull thud without a sharp edge, then faint crackling. */
export function firework(rate: number, seed: number): Samples {
  const r = random(seed);
  const out = samples(1.6, rate);
  const thud = new Filter(rate, 0.8), crackle = new Filter(rate, 1.2);
  const deep = 260 + r() * 160;
  let spark = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / rate, f = i / out.length;
    const boom = thud.run(r() * 2 - 1, 70 + deep * Math.exp(-t * 7)).low * Math.exp(-t * 5) * smooth(Math.min(1, t / 0.012));
    if (r() < (24 / rate) * envelope((t - 0.2) / 1.2, 0.2, 0.7)) spark = 0.5 + r() * 0.5;
    spark *= Math.exp(-1 / (0.006 * rate));
    out[i] = (boom + crackle.run((r() * 2 - 1) * spark, 1500).band * 0.1) * smooth(Math.min(1, (1 - f) * 6));
  }
  return level(out, rate);
}

// ---------------------------------------------------------------- a danger is dealt with

// Three candidates, to be compared on sounds.html. The game plays SAFE_SOUND in sound.ts.

/** Pure, soft tones that ring out, like a small music box: each begins gently, so that nothing clicks. */
export function chime(rate: number, seed: number): Samples {
  const out = samples(1.5, rate), low = 520 + random(seed)() * 12;
  for (const [at, step, loud] of [[0, 1, 0.8], [0.14, 5 / 4, 0.8], [0.28, 3 / 2, 1]]) {
    const begin = Math.round(at * rate), pitch = low * step;
    for (let i = 0; begin + i < out.length; i++) {
      const t = i / rate;
      const tone = Math.sin(TAU * pitch * t) * Math.exp(-t * 4.5) + 0.12 * Math.sin(TAU * 2 * pitch * t) * Math.exp(-t * 9);
      out[begin + i] += tone * loud * smooth(Math.min(1, t / 0.025));
    }
  }
  return level(softEnd(echo(out, rate, 0.4)), rate);
}

/** Someone whistles two notes, content with the work: made like the blackbird's, but lower and slower. */
export function contentWhistle(rate: number, seed: number): Samples {
  const out = samples(1.1, rate), low = 1050 + random(seed)() * 30;
  whistle(out, rate, { at: 0.02, length: 0.2, from: low * 0.97, to: low, bend: 0.01, loud: 0.8 });
  whistle(out, rate, { at: 0.25, length: 0.34, from: low * 1.3, to: low * 4 / 3, bend: 0.01, loud: 1 });
  return level(softEnd(echo(out, rate, 0.5)), rate);
}

/** A single, round drop: one low tone that glides up a little. The plainest of the three. */
export function drop(rate: number, seed: number): Samples {
  const out = samples(0.5, rate), low = 300 + random(seed)() * 15;
  let turn = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / rate;
    turn += (TAU * low * (1 + 0.7 * smooth(Math.min(1, t / 0.12)))) / rate;
    out[i] = Math.sin(turn) * Math.exp(-t * 14) * smooth(Math.min(1, t / 0.015));
  }
  return level(softEnd(echo(out, rate, 0.3)), rate);
}

/** Fades the last fifth out, so that no echo is cut off. */
const softEnd = (out: Samples): Samples => out.map((v, i) => v * smooth(Math.min(1, (1 - (i + 1) / out.length) * 5)));

// ---------------------------------------------------------------- blackbird

/** One phrase of a blackbird: a few slow, fluted notes, then a short, faint twitter far above them. */
export function blackbirdPhrase(rate: number, seed: number): Samples {
  const r = random(seed);
  const out = samples(MAX_PHRASE, rate);
  const notes = 4 + Math.floor(r() * 3);
  let at = 0.02, pitch = 1900 + r() * 500;
  for (let n = 0; n < notes; n++) {
    const length = 0.12 + r() ** 1.5 * 0.2;
    // Steps of two to seven semitones, turning back towards the middle of its range.
    const up = r() < 0.5 + (2150 - pitch) / 1100;
    const next = Math.max(1650, Math.min(2850, pitch * 2 ** (((up ? 1 : -1) * (2 + r() * 5)) / 12)));
    whistle(out, rate, {
      at, length, from: pitch, to: r() < 0.45 ? next : pitch * (0.97 + r() * 0.06), bend: (r() - 0.4) * 0.09, loud: 0.75 + r() * 0.25,
    });
    // Some notes run into the next one, others stand alone.
    at += length + (r() < 0.45 ? -0.015 : 0.03 + r() * 0.06);
    pitch = next;
  }
  at += 0.02;
  const chirps = 4 + Math.floor(r() * 5);
  for (let c = 0; c < chirps; c++) {
    const length = 0.025 + r() * 0.035, from = 3600 + r() * 2600;
    whistle(out, rate, { at, length, from, to: from * (0.7 + r() * 0.7), bend: 0, loud: 0.1 + r() * 0.14 });
    at += length + 0.008 + r() * 0.02;
  }
  const end = Math.min(out.length, Math.round((at + 0.35) * rate)); // the echo fades out
  return level(echo(out.slice(0, end), rate, 0.5), rate);
}

/** A whistled note in Hz, gliding `from` one pitch `to` another; `bend` arches it upwards in the middle. */
interface Whistle { at: number; length: number; from: number; to: number; bend: number; loud: number }

function whistle(out: Samples, rate: number, { at, length, from, to, bend, loud }: Whistle): void {
  const begin = Math.round(at * rate), n = Math.round(length * rate);
  let turn = 0;
  for (let i = 0; i < n && begin + i < out.length; i++) {
    const f = i / n, t = i / rate;
    const pitch = (from + (to - from) * smooth(f)) * (1 + bend * Math.sin(f * Math.PI)) * (1 + 0.004 * Math.sin(t * TAU * 27));
    turn += (pitch / rate) * TAU;
    const tone = Math.sin(turn) + 0.1 * Math.sin(2 * turn + 0.5) + 0.03 * Math.sin(3 * turn);
    out[begin + i] += tone * envelope(f, 0.22, 0.4) * loud * (1 - 0.12 * Math.sin(t * TAU * 19) ** 2);
  }
}
