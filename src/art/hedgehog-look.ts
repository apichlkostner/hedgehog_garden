// What makes each hedgehog look different: the features that vary among European hedgehogs, drawn from its seed. In the album all of
// them show, in the garden only the tone: there the finished pictures are kept for each tone, not for each hedgehog.
import { type Rgb, mix, rng } from './draw';

/** How light a hedgehog is in the garden, where finer differences would get lost. */
export type Tone = 'dark' | 'usual' | 'light' | 'blond';

export interface Look {
  tone: Tone;
  /** The bands of a spine, from the root to the tip, and where the dark one begins and ends, from 0 to 1. */
  root: Rgb;
  band: Rgb;
  tip: Rgb;
  bandFrom: number;
  bandTo: number;
  /** The fur of the face, darker around the eyes and the snout, and of the flanks. */
  face: Rgb;
  mask: Rgb;
  flank: Rgb;
  /** Nose, ears and feet. */
  skin: Rgb;
  nose: Rgb;
  /** How many of its spines have no dark band. */
  paleSpines: number;
}

/** Share of blond ones, with pale spines, pink skin and dark eyes. In nature they are far rarer, except on a few islands. */
const BLOND = 1 / 150;
/** Share of those with a few pale spines among the others. */
const SOME_PALE = 0.35;
const MOST_PALE = 14;
/** From which lightness on, 0 to 1, a hedgehog counts as dark or light in the garden. */
const DARK_BELOW = 0.25;
const LIGHT_ABOVE = 0.75;

const BLOND_LOOK: Look = {
  tone: 'blond',
  root: [236, 222, 190],
  band: [214, 184, 134],
  tip: [252, 246, 228],
  bandFrom: 0.5,
  bandTo: 0.7,
  face: [250, 240, 220],
  mask: [236, 212, 180],
  flank: [246, 234, 210],
  skin: [232, 168, 156],
  nose: [214, 130, 124],
  paleSpines: 0,
};

const looks = new Map<number, Look>();

/** The same seed always gives the same look. */
export function hedgehogLook(seed: number): Look {
  let look = looks.get(seed);
  if (!look) looks.set(seed, (look = drawLook(rng(seed))));
  return look;
}

function drawLook(random: () => number): Look {
  const isBlond = random() < BLOND;
  const lightness = random();
  const warmth = random();
  const furLightness = random();
  const bandFrom = 0.4 + random() * 0.14;
  const bandWidth = 0.2 + random() * 0.14;
  const hasPaleSpines = random() < SOME_PALE;
  const paleSpines = hasPaleSpines ? 3 + Math.floor(random() * (MOST_PALE - 3)) : 0;
  if (isBlond) return BLOND_LOOK;
  /** Between the darkest and the lightest: greyish brown or reddish brown. */
  const brown = (dark: Rgb, light: Rgb, f: number): Rgb =>
    mix(mix(dark, light, f), [dark[0] * 1.35, dark[1], dark[2] * 0.8], warmth * 0.35);
  return {
    tone: toneOf(lightness),
    root: brown([128, 102, 76], [206, 180, 142], lightness),
    band: brown([34, 24, 18], [104, 76, 54], lightness),
    tip: mix([214, 190, 152], [250, 238, 212], lightness),
    bandFrom,
    bandTo: bandFrom + bandWidth,
    face: brown([150, 118, 86], [226, 198, 158], furLightness),
    mask: brown([62, 42, 30], [118, 84, 60], furLightness),
    flank: brown([92, 68, 48], [232, 214, 184], furLightness),
    skin: [112, 80, 64],
    nose: [30, 21, 19],
    paleSpines,
  };
}

function toneOf(lightness: number): Tone {
  if (lightness < DARK_BELOW) return 'dark';
  return lightness > LIGHT_ABOVE ? 'light' : 'usual';
}
