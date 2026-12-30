// What lies around the garden: the edge of a village. Only scenery: it is the same for every garden, nothing in it can be clicked, and the
// simulation knows nothing about it. Behind the garden (z < 0) things may be tall. Beside it and in front they stay low, because the
// view turns, and they would hide the hedgehogs.
import { Batch, disposeBatch } from './batch';
import { BOX, RAYS, TUFT } from './shapes';
import { type Rgb, mix, rng } from '../art/draw';
import { H, W } from '../model/garden';
import type { Group } from 'three';
import type { SeasonLook } from '../art/season-art';

type Area = readonly [x0: number, z0: number, x1: number, z1: number];

/** How far the fields reach. The haze hides their end. */
const FAR = 90;
/** Where the neighbours' gardens and the meadow end, and the fields begin. */
export const EDGE: Area = [-9, -12, W + 10, H + 4];
/** The farm track in front of the garden: its middle, and how far its ruts are from it. */
const TRACK = H + 1.8;
const RUT = 0.42;

const EARTH: Rgb = [128, 106, 76];
const GRAVEL: Rgb = [158, 146, 122];

/** What grows on a field. Its colours follow the reeds, which turn from green to straw. The lawn's would not do: they become white at once. */
type Crop = 'corn' | 'grass' | 'ploughed';
const FIELDS: readonly { area: Area; crop: Crop }[] = [
  { area: [-FAR, EDGE[1], EDGE[0], EDGE[3]], crop: 'corn' },
  { area: [EDGE[2], EDGE[1], W + FAR, EDGE[3]], crop: 'grass' },
  { area: [-FAR, -32, 3, EDGE[1]], crop: 'grass' },
  { area: [3, -28, 21, EDGE[1]], crop: 'corn' },
  { area: [21, -34, W + FAR, EDGE[1]], crop: 'ploughed' },
  { area: [-FAR, EDGE[3], 12, H + 40], crop: 'ploughed' },
  { area: [12, EDGE[3], W + FAR, H + 40], crop: 'corn' },
];

function cropColour(crop: Crop, look: SeasonLook): Rgb {
  if (crop === 'ploughed') return mix(EARTH, look.reeds, 0.25);
  return crop === 'corn' ? mix(look.reeds, [206, 184, 104], 0.45) : mix(look.reeds, [150, 184, 92], 0.4);
}

/** A flat piece of ground. `h` keeps pieces that lie on each other apart. */
function plot(batch: Batch, [x0, z0, x1, z1]: Area, rgb: Rgb, h: number, light = 1): void {
  batch.add(BOX, { at: [(x0 + x1) / 2, h / 2, (z0 + z1) / 2], size: [x1 - x0, h, z1 - z0] }, rgb, light);
}

function fields(batch: Batch, look: SeasonLook): void {
  for (const { area, crop } of FIELDS) {
    const [x0, z0, x1, z1] = area, rgb = cropColour(crop, look);
    plot(batch, area, rgb, 0.02);
    // Rows show that it is a field. They run from left to right, so that they don't flicker in the distance.
    for (let z = z0 + 0.8; z < z1 - 0.4; z += 1.1) plot(batch, [x0 + 0.5, z, x1 - 0.5, z + 0.45], rgb, 0.04, 0.955);
  }
}

function track(batch: Batch): void {
  for (const side of [-1, 1]) {
    const z = TRACK + side * RUT;
    plot(batch, [-FAR, z - 0.24, W + FAR, z + 0.24], GRAVEL, 0.03);
  }
}

function tuft(batch: Batch, x: number, z: number, height: number, rgb: Rgb, r: () => number): void {
  batch.add(TUFT, { at: [x, 0, z], size: [0.4, height * (0.7 + r() * 0.6), 0.4], turn: [0, (r() - 0.5) * 1.6, 0] }, rgb, 0.82 + r() * 0.36);
}

/** Longer grass where no mower goes: along the fence, between the ruts, and on the meadow to the left. */
function wildGrass(batch: Batch, look: SeasonLook): void {
  const r = rng(0.37), blade = mix(...look.lawn, 0.6);
  for (let i = 0; i < 260; i++) tuft(batch, r() * W, H - 0.4 + r() * 0.9, 0.18, blade, r);
  for (let i = 0; i < 90; i++) {
    tuft(batch, r() * W, 0.35 - r() * 0.5, 0.2, blade, r);
    tuft(batch, W - 0.4 + r() * 0.5, r() * H, 0.18, blade, r);
  }
  for (let i = 0; i < 160; i++) tuft(batch, -10 + r() * (W + 20), TRACK + (r() - 0.5) * 0.3, 0.1, blade, r);
  for (let i = 0; i < 800; i++) {
    const x = EDGE[0] + r() * (0.4 - EDGE[0]), z = r() * (EDGE[3] - 3);
    tuft(batch, x, z, 0.1 + 0.2 * look.growth, blade, r);
    if (r() < look.daisies * 1.5) batch.add(RAYS, { at: [x, 0.1 + 0.16 * look.growth, z], size: 0.09 }, r() < 0.5 ? [250, 250, 240] : [240, 208, 84]);
  }
}

/** The models of the surroundings. They depend only on the look. */
export function buildVillage(look: SeasonLook): Group {
  const batch = new Batch();
  fields(batch, look);
  track(batch);
  wildGrass(batch, look);
  const group = batch.build();
  // Shadows are half of the work of a frame, and most of the village lies outside the light that casts them.
  for (const mesh of group.children) mesh.castShadow = false;
  return group;
}

export const disposeVillage = disposeBatch;
