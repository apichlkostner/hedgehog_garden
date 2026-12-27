// The test page sounds.html, on the dev server only: listen to the sounds of synth.ts and see their spectrum.
// The texts are for developers, so there is no tr().
import { loop } from './sound';
import { type Recipe, type Samples, blackbirdPhrase, chime, contentWhistle, crickets, drop, firework, rain } from './synth';

interface Entry {
  name: string;
  hint: string;
  recipe: Recipe;
  /** Volume at the start, 0 to 1. */
  volume: number;
  /** Seconds of silence between two of them, at least and at most. Null for a loop without pauses. */
  pause: [number, number] | null;
  /** A loop that plays left and right, half a loop apart. */
  wide?: boolean;
}

const ENTRIES: Entry[] = [
  { name: 'Crickets', hint: 'On warm nights. A loop of 12 seconds.', recipe: crickets, volume: 0.1, pause: null },
  { name: 'Rain', hint: 'On rainy nights, very quiet. Best heard with headphones: it is spread from left to right. A loop of 12 seconds.', recipe: rain, volume: 0.03, pause: null, wide: true },
  { name: 'Blackbird', hint: 'A new phrase every time, with the pauses a real one makes.', recipe: blackbirdPhrase, volume: 0.35, pause: [1.5, 3] },
  { name: 'Firework', hint: 'New Year\'s Eve, a few streets away. It should sound dull and far off, not frightening.', recipe: firework, volume: 0.22, pause: [0.3, 1.2] },
  { name: 'Danger dealt with, A: chime', hint: 'Three soft tones, like a music box. The game plays this one.', recipe: chime, volume: 0.17, pause: [1.5, 2.5] },
  { name: 'Danger dealt with, B: whistle', hint: 'Someone whistles two notes, content with the work.', recipe: contentWhistle, volume: 0.17, pause: [1.5, 2.5] },
  { name: 'Danger dealt with, C: drop', hint: 'One round, low tone.', recipe: drop, volume: 0.17, pause: [1.5, 2.5] },
];

const TOP = 8000;      // the highest pitch shown, in Hz
const WINDOW = 512;    // samples per column of the picture
const PICTURE_RATE = 24000;

let audio: AudioContext | null = null;
let seed = 0;

function buffer(ctx: AudioContext, recipe: Recipe): AudioBuffer {
  const data = recipe(ctx.sampleRate, seed++);
  const b = ctx.createBuffer(1, data.length, ctx.sampleRate);
  b.copyToChannel(data, 0);
  return b;
}

/** Plays until the returned function is called. */
function play(e: Entry, volume: () => number, onSound: () => void): () => void {
  const ctx = (audio ??= new AudioContext());
  void ctx.resume();
  const gain = ctx.createGain();
  gain.connect(ctx.destination);
  const follow = setInterval(() => { gain.gain.setTargetAtTime(volume(), ctx.currentTime, 0.05); }, 50);
  gain.gain.value = volume();
  let stop = (): void => {}, timer = 0, stopped = false;
  const next = (): void => {
    onSound();
    const sound = buffer(ctx, e.recipe);
    if (!e.pause) { stop = loop(ctx, sound, gain, !!e.wide); return; }
    const source = ctx.createBufferSource(), [min, max] = e.pause;
    source.buffer = sound;
    source.connect(gain);
    source.onended = () => { if (!stopped) timer = window.setTimeout(next, (min + Math.random() * (max - min)) * 1000); };
    source.start();
    stop = () => source.stop();
  };
  next();
  return () => { stopped = true; clearInterval(follow); clearTimeout(timer); stop(); gain.disconnect(); };
}

/** One row per pitch: the waves that a column is compared with, fading out at both ends. Computed only once. */
const HEIGHT = 110;
const WAVES = Array.from({ length: HEIGHT }, (_, y) => {
  const step = (((y + 0.5) / HEIGHT) * TOP * Math.PI * 2) / PICTURE_RATE;
  const wave = (f: (x: number) => number): Float32Array =>
    Float32Array.from({ length: WINDOW }, (_, i) => f(step * i) * (0.5 - 0.5 * Math.cos((i / WINDOW) * Math.PI * 2)));
  return { cos: wave(Math.cos), sin: wave(Math.sin) };
});

/** The strength of each pitch over time: a plain Fourier sum. */
function drawSpectrum(canvas: HTMLCanvasElement, data: Samples): void {
  const w = canvas.width = 360, h = canvas.height = HEIGHT;
  const ctx = canvas.getContext('2d')!;
  const columns = new Float32Array(w * h);
  let most = 0;
  for (let x = 0; x < w; x++) {
    const start = Math.floor((x / w) * Math.max(1, data.length - WINDOW));
    for (let y = 0; y < h; y++) {
      const { cos, sin } = WAVES[y];
      let re = 0, im = 0;
      for (let i = 0; i < WINDOW; i++) {
        const v = data[start + i] ?? 0;
        re += v * cos[i];
        im += v * sin[i];
      }
      most = Math.max(most, columns[y * w + x] = Math.hypot(re, im));
    }
  }
  for (let x = 0; x < w; x++) for (let y = 0; y < h; y++) {
    const light = Math.max(0, 1 + Math.log10(columns[y * w + x] / most + 1e-6) / 2.5); // down to -50 dB
    ctx.fillStyle = `hsl(${50 - light * 10} 90% ${light * 75}%)`;
    ctx.fillRect(x, h - 1 - y, 1, 1);
  }
}

const list = document.getElementById('sounds')!;
const switches: { on: () => void; off: () => void }[] = [];

function button(parent: HTMLElement, start: () => () => void): { on: () => void; off: () => void } {
  const b = document.createElement('button');
  let stop: (() => void) | null = null;
  const off = (): void => { stop?.(); stop = null; b.textContent = '▶ Play'; };
  const on = (): void => { if (!stop) { stop = start(); b.textContent = '■ Stop'; } };
  b.addEventListener('click', () => (stop ? off() : on()));
  off();
  parent.append(b);
  return { on, off };
}

function section(name: string, hint: string): { box: HTMLElement; row: HTMLElement } {
  const box = document.createElement('section');
  box.innerHTML = `<h2>${name}</h2><p>${hint}</p><div class="row"></div>`;
  list.append(box);
  return { box, row: box.querySelector('.row')! };
}

const all = section('All together', 'More than the game ever plays at once. Good for comparing the volumes.');
button(all.row, () => {
  for (const s of switches) s.on();
  return () => { for (const s of switches) s.off(); };
});

for (const e of ENTRIES) {
  const { box, row } = section(e.name, e.hint);
  const volume = Object.assign(document.createElement('input'), { type: 'range', min: '0', max: '1', step: '0.01', value: String(e.volume) });
  volume.setAttribute('aria-label', `Volume: ${e.name}`);
  const canvas = document.createElement('canvas');
  const show = (s: number): void => drawSpectrum(canvas, e.recipe(PICTURE_RATE, s));
  // Loops keep their first picture: it shows the whole loop, whatever the seed.
  switches.push(button(row, () => play(e, () => Number(volume.value) ** 2 * 4, () => { if (e.pause) show(seed); })));
  row.append('Volume', volume);
  box.append(canvas);
  show(0);
}
