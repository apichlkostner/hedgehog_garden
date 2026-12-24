// What the garden sounds like. Like the drawing code, this only looks at the game and never changes it.
// soundScene() decides what is to be heard now; Sound plays it with the browser's audio (Web Audio).
// The sounds themselves are computed in synth.ts.
import type { Guest } from './guests';
import { type Night, DAWN } from './night';
import { type Recipe, blackbirdPhrase, crickets } from './synth';
import type { GameState } from './types';

/** What sound.ts gets to know about the game, once per frame. */
export interface Listening {
  game: Pick<GameState, 'garden' | 'temperature'>;
  night: Pick<Night, 'phase'> | null;
  guests: readonly Guest[];
  speed: number;
  /** The game stands still, for example behind a window. */
  paused: boolean;
}

export interface Scene {
  /** Volume of the background. */
  crickets: number;
  /** The blackbird's current phrase. `pan` is from -1 (left edge of the garden) to 1 (right edge). */
  song: { phrase: number; volume: number; pan: number } | null;
}

/** From this speed on, only the background plays: the phrases would run into each other. */
const FAST = 4;
// Volumes. All sounds from synth.ts are equally loud.
const CRICKETS = 0.04;
const SONG = 0.45;
/** Below this temperature crickets are silent, and from there to WARM they get louder, in °C. */
const COOL = 10;
const WARM = 17;
/** When the crickets begin and when all of them chirp, as fractions of the night. */
const CRICKETS_BEGIN = 0.06;
const CRICKETS_FULL = 0.2;

const clamp = (v: number): number => Math.max(0, Math.min(1, v));

export function soundScene({ game, night, guests, speed, paused }: Listening): Scene {
  const scene: Scene = { crickets: 0, song: null };
  if (night) {
    const { phase } = night;
    const dark = clamp(Math.min((phase - CRICKETS_BEGIN) / (CRICKETS_FULL - CRICKETS_BEGIN), (DAWN + 0.06 - phase) / 0.08));
    const warm = game.temperature < COOL ? 0 : 0.35 + 0.65 * clamp((game.temperature - COOL) / (WARM - COOL));
    scene.crickets = CRICKETS * dark * warm;
  }
  if (paused || speed >= FAST) return scene;

  const singer = guests.find((a) => a.phrase !== null);
  if (singer) scene.song = { phrase: singer.phrase!, volume: SONG, pan: clamp(singer.x / game.garden.w) * 2 - 1 };
  return scene;
}

// ---------------------------------------------------------------- playing

/** A preference like the language: kept outside GameState, the same for all gardens. Only there while the sound is on. */
const SOUND_KEY = 'hedgehog-garden-sound';
/** Samples per second. The browser converts them; more would only cost time and memory. */
const RATE = 32000;
/** How far apart left and right are: 1 would put a sound into one ear only. */
const WIDTH = 0.6;
/** Seconds in which the background and the rest follow a change of volume. */
const SLOW = 0.6;
const QUICK = 0.06;

/** What exists once the sound has been switched on. */
interface Player {
  ctx: AudioContext;
  master: GainNode;
  /** Everything but the background, so that it can be silenced at once. */
  front: GainNode;
  crickets: GainNode;
}

export class Sound {
  on = readPreference();
  private player: Player | null = null;
  private kept = new Map<string, AudioBuffer>();
  private phrase: number | null = null;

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
    fade(ctx, master, 0, QUICK);
    // Fades out first: a sudden stop clicks.
    setTimeout(() => { if (!this.on) void ctx.suspend(); }, 400);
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
    const gain = (to: AudioNode, volume: number): GainNode => {
      const node = ctx.createGain();
      node.gain.value = volume;
      node.connect(to);
      return node;
    };
    const master = gain(ctx.destination, 0);
    const background = (name: string, recipe: Recipe): GainNode => {
      const node = gain(master, 0);
      const source = ctx.createBufferSource();
      source.buffer = this.buffer(ctx, name, recipe, 0);
      source.loop = true;
      source.connect(node);
      source.start();
      return node;
    };
    return { ctx, master, front: gain(master, 1), crickets: background('crickets', crickets) };
  }

  /** Called once per frame. */
  update(now: Listening): void {
    if (!this.on || this.player?.ctx.state !== 'running') return;
    const { ctx, front } = this.player;
    const scene = soundScene(now);
    fade(ctx, this.player.crickets, scene.crickets, SLOW);
    fade(ctx, front, now.paused || now.speed >= FAST ? 0 : 1, QUICK);
    const phrase = scene.song?.phrase ?? null;
    if (scene.song && phrase !== this.phrase) this.sing(scene.song);
    this.phrase = phrase;
  }

  /** Plays a phrase once. */
  private sing({ phrase, volume, pan }: NonNullable<Scene['song']>): void {
    const { ctx, front } = this.player!;
    const source = ctx.createBufferSource(), gain = ctx.createGain(), side = ctx.createStereoPanner();
    source.buffer = this.buffer(ctx, 'song', blackbirdPhrase, phrase);
    gain.gain.value = volume;
    side.pan.value = pan * WIDTH;
    source.connect(gain).connect(side).connect(front);
    source.start(); // the browser removes all three when it has ended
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

const fade = (ctx: AudioContext, node: GainNode, volume: number, seconds: number): void => {
  node.gain.setTargetAtTime(volume, ctx.currentTime, seconds);
};

function readPreference(): boolean {
  try { return localStorage.getItem(SOUND_KEY) === 'on'; } catch { return false; }
}
