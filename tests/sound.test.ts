// What the garden sounds like at a given moment. How it sounds is in synth.test.ts.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type Guest, PERCH, PHRASE_TIME, makeGuest } from '../src/sim/guests';
import { newGame } from '../src/sim/game';
import { type Listening, Sound, soundScene } from '../src/sound/sound';
import type { Weather } from '../src/model/types';
import type { Rocket } from '../src/sim/winter';

const { garden } = newGame();

/** A garden by day, unless `phase` is given. */
function listen({
  phase,
  temperature = 15,
  weather = 'mild',
  ...over
}: Partial<Listening> & {
  phase?: number;
  temperature?: number;
  weather?: Weather;
} = {}) {
  const night = phase === undefined ? null : { phase };
  return soundScene({
    game: { garden, temperature, weather },
    night,
    guests: [],
    rockets: [],
    speed: 1,
    paused: false,
    ...over,
  });
}

describe('the background', () => {
  it('is silent by day', () => {
    expect(listen()).toEqual({ crickets: 0, rain: 0, song: null, singer: false, bangs: [] });
  });

  it('has rain only on rainy nights, softer than anything else, and then no crickets', () => {
    const wet = listen({ phase: 0.5, weather: 'rain' });
    expect(wet.rain).toBeGreaterThan(0);
    expect(wet.rain).toBeLessThan(listen({ phase: 0.5, temperature: 20 }).crickets);
    expect(wet.crickets).toBe(0);
    expect(listen({ phase: 0.5 }).rain).toBe(0);
    expect(listen({ weather: 'rain' }).rain).toBe(0);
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
  const singer = (phrase: number | null) =>
    makeGuest('blackbird', { x: 8, y: 0.5, up: PERCH, state: 'sing', sings: true, phrase });

  it('is heard during a phrase, not in the pause', () => {
    expect(listen({ phase: 0.1, guests: [singer(5)] }).song).toMatchObject({ phrase: 5, pan: -0.5 });
    expect(listen({ phase: 0.1, guests: [singer(null)] })).toMatchObject({ song: null, singer: true });
  });
});

it.each([
  ['at 4×', { speed: 4 }],
  ['while the game stands still', { paused: true }],
])('leaves only the background %s', (_, over) => {
  const guests = [makeGuest('blackbird', { state: 'sing', sings: true, phrase: 1 })];
  const scene = listen({ phase: 0.15, guests, ...over });
  expect(scene.song).toBeNull();
  expect(scene.crickets).toBeGreaterThan(0);
  expect(listen({ phase: 0.1, guests, speed: 2 }).song).not.toBeNull();
});

const rocket = (age: number): Rocket => ({ id: 3, at: 28, age, from: { x: 16, y: -1 }, x: 24, y: 5, seed: 0.5 });

it('hears a rocket when it bursts, not while it rises or glows, and not behind a window', () => {
  const at = (age: number, paused = false) => listen({ rockets: [rocket(age)], paused }).bangs;
  expect(at(0.5)).toEqual([]);
  expect(at(0.85)).toMatchObject([{ id: 3, pan: 0.5 }]);
  expect(at(0.85, true)).toEqual([]);
  expect(at(1.5)).toEqual([]);
});

describe('playing', () => {
  /** A stand-in for the browser's audio, which notes what is played. */
  interface Played {
    loop: boolean;
    offset: number;
    stopped: boolean;
  }
  let played: Played[];
  let cricketsVolume: () => number;

  class FakeAudio {
    state = 'running';
    currentTime = 0;
    destination = {};
    private node = () => {
      const node = {
        connect: (to: unknown) => to,
        gain: {
          value: 0,
          setTargetAtTime(v: number) {
            this.value = v;
          },
          setValueAtTime(v: number) {
            this.value = v;
          },
          cancelScheduledValues() {},
        },
        pan: { value: 0 },
      };
      return node;
    };
    private gains = 0;
    createGain = () => {
      const node = this.node();
      if (++this.gains === 2) cricketsVolume = () => node.gain.value; // the first one is the master
      return node;
    };
    createStereoPanner = this.node;
    createBuffer = () => ({ copyToChannel() {} });
    createBufferSource = () => {
      const entry: Played = { loop: false, offset: 0, stopped: false };
      return {
        connect: (to: unknown) => to,
        set loop(v: boolean) {
          entry.loop = v;
        },
        start(_: number, offset = 0) {
          entry.offset = offset;
          played.push(entry);
        },
        stop() {
          entry.stopped = true;
        },
      };
    };
    suspend = async () => {
      this.state = 'suspended';
    };
    resume = async () => {
      this.state = 'running';
    };
  }

  beforeEach(() => {
    played = [];
    vi.useFakeTimers();
    vi.stubGlobal('AudioContext', FakeAudio);
    vi.stubGlobal('window', { addEventListener() {} });
    vi.stubGlobal('document', { hidden: false, addEventListener() {} });
    vi.stubGlobal('localStorage', { getItem: () => null, setItem() {}, removeItem() {} });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  const songs = (): Played[] => played.filter((p) => !p.loop);
  const now = (guests: Guest[], over: Partial<Listening> = {}): Listening => ({
    game: { garden, temperature: 15, weather: 'mild' },
    night: { phase: 0.15 },
    guests,
    rockets: [],
    speed: 1,
    paused: false,
    ...over,
  });
  /** Someone who is `elapsed` seconds into a phrase. */
  const singing = (elapsed: number) =>
    makeGuest('blackbird', { state: 'sing', sings: true, phrase: 1, timer: PHRASE_TIME - elapsed });
  const switchedOn = (): Sound => {
    const sound = new Sound();
    sound.toggle();
    return sound;
  };

  it('plays a phrase once, and lets it ring out while the bird pauses', () => {
    const sound = switchedOn();
    const bird = singing(0.05);
    for (let i = 0; i < 5; i++) sound.update(now([bird]));
    bird.phrase = null;
    sound.update(now([bird]));
    expect(songs()).toEqual([{ loop: false, offset: 0, stopped: false }]);
  });

  it.each([
    ['a pause', { paused: true }],
    ['4×', { speed: 4 }],
  ])('goes on in the middle of the phrase after %s', (_, over) => {
    const sound = switchedOn();
    const bird = singing(0);
    sound.update(now([bird]));
    sound.update(now([bird], over));
    expect(songs()[0].stopped).toBe(true);
    bird.timer = PHRASE_TIME - 0.8;
    sound.update(now([bird]));
    expect(songs()).toHaveLength(2);
    expect(songs()[1].offset).toBeCloseTo(0.8);
  });

  it('falls silent when the bird flies off, or in another garden', () => {
    const sound = switchedOn();
    const bird = singing(0);
    sound.update(now([bird]));
    Object.assign(bird, { state: 'leave', phrase: null });
    sound.update(now([bird]));
    expect(songs()[0].stopped).toBe(true);
    sound.update(now([singing(0)]));
    sound.update(now([]));
    expect(songs()[1].stopped).toBe(true);
  });

  it('lets each rocket bang once', () => {
    const sound = switchedOn();
    for (const age of [0.7, 0.82, 0.9]) sound.update(now([], { rockets: [rocket(age)] }));
    sound.update(now([], { rockets: [rocket(0.9)], paused: true })); // a window opens and closes again
    for (const age of [0.9, 1, 1.2]) sound.update(now([], { rockets: [rocket(age)] }));
    expect(songs()).toHaveLength(1);
    sound.update(now([]));
    sound.update(now([], { rockets: [rocket(0.82)] })); // the next winter counts its rockets from 0 again
    expect(songs()).toHaveLength(2);
  });

  it('keeps nothing of the night for when it is switched on again', () => {
    const sound = switchedOn();
    sound.update(now([singing(0)]));
    expect(cricketsVolume()).toBeGreaterThan(0);
    sound.toggle();
    vi.advanceTimersByTime(500);
    expect(songs()[0].stopped).toBe(true);
    expect(cricketsVolume()).toBe(0);
  });
});
