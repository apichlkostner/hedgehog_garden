// What the garden sounds like. Like the drawing code, this only looks at the game and never changes it.
// soundScene() decides what is to be heard now; Sound plays it with the browser's audio (Web Audio).
// The sounds themselves are computed in synth.ts.
import { type Guest, PHRASE_TIME } from './guests';
import { type Night, DAWN } from './night';
import { LOOP, type Recipe, blackbirdPhrase, chime, crickets, firework, rain } from './synth';
import type { GameState } from './types';
import { ROCKET_RISE, type Rocket } from './winter';

/** What sound.ts gets to know about the game, once per frame. */
export interface Listening {
  game: Pick<GameState, 'garden' | 'temperature' | 'weather'>;
  night: Pick<Night, 'phase'> | null;
  guests: readonly Guest[];
  /** On New Year's Eve; see winter.ts. */
  rockets: readonly Rocket[];
  speed: number;
  /** The game stands still, for example behind a window. */
  paused: boolean;
}

export interface Scene {
  /** Volume of the background. */
  crickets: number;
  rain: number;
  /**
   * The blackbird's current phrase, and for how many seconds it has been singing it. `pan` is from -1 (left edge
   * of the garden) to 1 (right edge).
   */
  song: { phrase: number; elapsed: number; volume: number; pan: number } | null;
  /** A singer sits on its perch, so the end of its last phrase may still be heard. */
  singer: boolean;
  /** Rockets that have just burst. `id` tells them apart. */
  bangs: { id: number; volume: number; pan: number }[];
}

/** From this speed on, only the background plays: the phrases would run into each other. */
const FAST = 4;
// Volumes. All sounds from synth.ts are equally loud.
const CRICKETS = 0.04;
const RAIN = 0.015; // for each ear, see loop()
const SONG = 0.45;
const BANG = 0.2;
/** What is heard when a danger is made safe or cleared away. */
const SAFE_SOUND: Recipe = chime;
const SAFE = 0.12;
/** For how many seconds after its burst a rocket is in the scene. Longer than a frame, so that none is missed. */
const JUST_NOW = 0.3;
/** How many different bangs there are. */
const BANGS = 4;
/** Below this temperature crickets are silent, and from there to WARM they get louder, in °C. */
const COOL = 10;
const WARM = 17;
/** When the crickets begin and when all of them chirp, as fractions of the night. */
const CRICKETS_BEGIN = 0.06;
const CRICKETS_FULL = 0.2;

/** The rain swells and fades within this part of the night, at both ends. */
const RAIN_FADE = 0.04;

const clamp = (v: number): number => Math.max(0, Math.min(1, v));

export function soundScene({ game, night, guests, rockets, speed, paused }: Listening): Scene {
  const scene: Scene = { crickets: 0, rain: 0, song: null, singer: false, bangs: [] };
  if (night) {
    const { phase } = night;
    const dark = clamp(Math.min((phase - CRICKETS_BEGIN) / (CRICKETS_FULL - CRICKETS_BEGIN), (DAWN + 0.06 - phase) / 0.08));
    const warm = game.temperature < COOL ? 0 : 0.35 + 0.65 * clamp((game.temperature - COOL) / (WARM - COOL));
    if (game.weather === 'rain') scene.rain = RAIN * clamp(Math.min(phase, 1 - phase) / RAIN_FADE);
    else scene.crickets = CRICKETS * dark * warm;
  }
  if (paused || speed >= FAST) return scene;

  const pan = (x: number): number => clamp(x / game.garden.w) * 2 - 1;
  scene.bangs = rockets
    .filter((r) => r.age >= ROCKET_RISE && r.age < ROCKET_RISE + JUST_NOW)
    .map((r) => ({ id: r.id, volume: BANG * (0.6 + 0.4 * r.seed), pan: pan(r.x) }));

  const singer = guests.find((a) => a.state === 'sing');
  scene.singer = !!singer;
  if (singer && singer.phrase !== null) {
    scene.song = {
      phrase: singer.phrase, elapsed: PHRASE_TIME - singer.timer, volume: SONG, pan: pan(singer.x),
    };
  }
  return scene;
}

// ---------------------------------------------------------------- playing

/** A preference like the language: kept outside GameState, the same for all gardens. Only there while the sound is on. */
const SOUND_KEY = 'hedgehog-garden-sound';
/** Samples per second. The browser converts them; more would only cost time and memory. */
const RATE = 32000;
/** How far apart left and right are: 1 would put a sound into one ear only. */
const WIDTH = 0.6;
/** A phrase noticed later than this, in seconds, is joined in the middle: after a pause, or when the sound is switched on. */
const LATE = 0.15;
/** Seconds in which the background and the rest follow a change of volume. */
const SLOW = 0.6;
const QUICK = 0.06;

/** What exists once the sound has been switched on. */
interface Player {
  ctx: AudioContext;
  master: GainNode;
  crickets: GainNode;
  /** Only from the first rain on: it takes the longest to compute. */
  rain: GainNode | null;
}

export class Sound {
  on = readPreference();
  private player: Player | null = null;
  private kept = new Map<string, AudioBuffer>();
  /** The phrase played last. It stays here after its end, so that it isn't played twice. */
  private song: { phrase: number; source: AudioBufferSourceNode; gain: GainNode } | null = null;

  /** The rockets that have banged and still glow, so that each bangs only once, also after a pause. */
  private banged = new Set<number>();

  constructor() {
    // Browsers allow sound only after the player has done something. So sound that is still on from the
    // last visit starts with the first click or key. This also wakes it up after a phone call.
    for (const event of ['click', 'keydown']) window.addEventListener(event, () => this.wake());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) void this.player?.ctx.suspend();
      else if (this.player) this.wake();
    });
  }

  toggle(): void {
    this.on = !this.on;
    try {
      if (this.on) localStorage.setItem(SOUND_KEY, 'on');
      else localStorage.removeItem(SOUND_KEY);
    } catch { /* storage disabled */ }
    if (this.on) { this.wake(); return; }
    if (!this.player) return;
    const { ctx, master } = this.player;
    this.stopSong();
    fade(ctx, master, 0, QUICK);
    // Fades out first: a sudden stop clicks.
    setTimeout(() => {
      if (this.on) return;
      // Otherwise the crickets or the rain of this night would be heard when it is switched on again by day.
      for (const node of [this.player!.crickets, this.player!.rain]) {
        node?.gain.cancelScheduledValues(0);
        node?.gain.setValueAtTime(0, ctx.currentTime);
      }
      void ctx.suspend();
    }, 400);
  }

  private wake(): void {
    if (!this.on || document.hidden) return;
    this.player ??= this.start();
    const { ctx, master } = this.player;
    fade(ctx, master, 1, QUICK);
    if (ctx.state !== 'running') ctx.resume().catch(() => {}); // not allowed yet: the next click tries again
  }

  private start(): Player {
    const ctx = new AudioContext();
    const master = ctx.createGain();
    master.gain.value = 0;
    master.connect(ctx.destination);
    return { ctx, master, crickets: this.background(ctx, master, 'crickets', crickets), rain: null };
  }

  /** A loop that always runs, silent at first. */
  private background(ctx: AudioContext, to: AudioNode, name: string, recipe: Recipe, wide = false): GainNode {
    const node = ctx.createGain();
    node.gain.value = 0;
    node.connect(to);
    loop(ctx, this.buffer(ctx, name, recipe, 0), node, wide);
    return node;
  }

  /** Called once per frame. */
  update(now: Listening): void {
    if (!this.on || this.player?.ctx.state !== 'running') return;
    const { ctx } = this.player;
    const scene = soundScene(now);
    fade(ctx, this.player.crickets, scene.crickets, SLOW);
    if (scene.rain) this.player.rain ??= this.background(ctx, this.player.master, 'rain', rain, true);
    if (this.player.rain) fade(ctx, this.player.rain, scene.rain, SLOW);
    // At 2× a phrase rings out in the bird's pause, but not once the bird has gone or the game stands still.
    if (!scene.singer || (scene.song && scene.song.phrase !== this.song?.phrase)) this.stopSong();
    if (scene.song && !this.song) this.sing(scene.song);
    for (const id of this.banged) if (!now.rockets.some((r) => r.id === id)) this.banged.delete(id);
    for (const b of scene.bangs) {
      if (this.banged.has(b.id)) continue;
      this.banged.add(b.id);
      this.bang(b);
    }
  }

  private bang({ id, volume, pan }: Scene['bangs'][number]): void {
    this.once('firework', firework, id % BANGS, volume, pan);
  }

  /** The player has just made a danger safe. Not part of the scene, since it follows an action and not the state of the game. */
  madeSafe(pan: number): void {
    if (this.on && this.player?.ctx.state === 'running') this.once('safe', SAFE_SOUND, 0, SAFE, pan);
  }

  private once(name: string, recipe: Recipe, variant: number, volume: number, pan: number): void {
    const { ctx, master } = this.player!;
    const source = ctx.createBufferSource(), gain = ctx.createGain(), side = ctx.createStereoPanner();
    source.buffer = this.buffer(ctx, name, recipe, variant);
    gain.gain.value = volume;
    side.pan.value = pan * WIDTH;
    source.connect(gain).connect(side).connect(master);
    source.start();
  }

  /** Plays a phrase once, from where the bird is in it. */
  private sing({ phrase, elapsed, volume, pan }: NonNullable<Scene['song']>): void {
    const { ctx, master } = this.player!;
    const source = ctx.createBufferSource(), gain = ctx.createGain(), side = ctx.createStereoPanner();
    const late = elapsed > LATE;
    source.buffer = this.buffer(ctx, 'song', blackbirdPhrase, phrase);
    gain.gain.value = late ? 0 : volume;
    if (late) fade(ctx, gain, volume, QUICK);
    side.pan.value = pan * WIDTH;
    source.connect(gain).connect(side).connect(master);
    source.start(0, late ? elapsed : 0); // the browser removes all three when it has ended
    this.song = { phrase, source, gain };
  }

  private stopSong(): void {
    if (!this.song || !this.player) return;
    const { ctx } = this.player;
    fade(ctx, this.song.gain, 0, QUICK);
    this.song.source.stop(ctx.currentTime + 6 * QUICK);
    this.song = null;
  }

  /** Every sound is computed once, when it is first needed. */
  private buffer(ctx: AudioContext, name: string, recipe: Recipe, variant: number): AudioBuffer {
    const key = `${name},${variant}`;
    let buffer = this.kept.get(key);
    if (!buffer) {
      const data = recipe(RATE, variant);
      buffer = ctx.createBuffer(1, data.length, RATE);
      buffer.copyToChannel(data, 0);
      this.kept.set(key, buffer);
    }
    return buffer;
  }
}

/**
 * Plays a loop without end. A `wide` one plays twice, left and right, half a loop apart: two sounds that have nothing
 * in common for the ear, so that it seems to be all around. Returns how to stop it.
 */
export function loop(ctx: AudioContext, buffer: AudioBuffer, to: AudioNode, wide: boolean): () => void {
  const sources = (wide ? [-1, 1] : [null]).map((side) => {
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    if (side === null) source.connect(to); // a panner in the middle would make it quieter
    else {
      const pan = ctx.createStereoPanner();
      pan.pan.value = side;
      source.connect(pan).connect(to);
    }
    source.start(0, side === 1 ? LOOP / 2 : 0);
    return source;
  });
  return () => { for (const s of sources) s.stop(); };
}

const fade = (ctx: AudioContext, node: GainNode, volume: number, seconds: number): void => {
  node.gain.setTargetAtTime(volume, ctx.currentTime, seconds);
};

function readPreference(): boolean {
  try { return localStorage.getItem(SOUND_KEY) === 'on'; } catch { return false; }
}
