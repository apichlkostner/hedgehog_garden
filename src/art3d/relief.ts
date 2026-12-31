// The relief of surfaces, computed in code: how high the grain of wood, the furrows of bark or the tiles of a roof are, as small pictures
// that repeat without a seam, and the part of a shader that lays them on a model. Only used at high quality: see `simple` in batch.ts.
import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RGBAFormat, RepeatWrapping } from 'three';
import { rng } from '../art/draw';

/** How high the surface is at a place in the picture, both from 0 to 1. Only differences count, the unit doesn't matter: see `steep`. */
type Height = (u: number, v: number) => number;

/** Where the picture begins on each copy of a shape: all at their own middle, or as if one surface went on over all of them, or anywhere. */
const CENTRED = 0;
const JOINED = 1;
const ANYWHERE = 7.37;

interface Surface {
  /** How many tiles the picture covers. */
  size: number;
  /** The usual slope of the relief: 1 is 45 degrees. */
  steep: number;
  /** How much darker the low places are and how much lighter the high ones. */
  tint: number;
  /** 0 is a mirror, 1 is matt. */
  rough: number;
  /** How much of the rain stays on it as a film that shines, 0 to 1. What soaks it up mostly gets darker. */
  wet: number;
  start: number;
  /** The picture's `u` runs along the longest side of the shape, as grain does. Otherwise `v` is the depth on flat ground. */
  along?: boolean;
  height: () => Height;
}

const smooth = (t: number): number => t * t * (3 - 2 * t);
const step = (from: number, to: number, x: number): number =>
  smooth(Math.min(1, Math.max(0, (x - from) / (to - from))));
const part = (x: number): number => x - Math.floor(x);

/** Soft random spots from 0 to 1, `nu` by `nv` in the picture, which repeat at its edges. */
function noise(nu: number, nv: number, seed: number): Height {
  const r = rng(seed);
  const spots = Float32Array.from({ length: nu * nv }, r);
  return (u, v) => {
    const x = part(u) * nu;
    const y = part(v) * nv;
    const x0 = Math.floor(x) % nu;
    const y0 = Math.floor(y) % nv;
    const x1 = (x0 + 1) % nu;
    const y1 = (y0 + 1) % nv;
    const fx = smooth(part(x));
    const fy = smooth(part(y));
    const a = spots[y0 * nu + x0];
    const b = spots[y1 * nu + x0];
    const top = a + (spots[y0 * nu + x1] - a) * fx;
    const bottom = b + (spots[y1 * nu + x1] - b) * fx;
    return top + (bottom - top) * fy;
  };
}

/** Several kinds of spots on top of each other: how many there are of each, and how high. */
export function layers(seed: number, ...list: [nu: number, nv: number, high: number][]): Height {
  const all = list.map(([nu, nv, high], i) => ({ at: noise(nu, nv, part(seed + i * 0.137)), high }));
  return (u, v) => all.reduce((sum, { at, high }) => sum + at(u, v) * high, 0);
}

/** Pebbles that lie side by side, `n` by `n`. */
function pebbles(n: number, seed: number): Height {
  const r = rng(seed);
  const stones = Array.from({ length: n * n }, () => ({
    x: 0.2 + r() * 0.6,
    y: 0.2 + r() * 0.6,
    high: 0.6 + r() * 0.4,
  }));
  return (u, v) => {
    const x = part(u) * n;
    const y = part(v) * n;
    const cx = Math.floor(x);
    const cy = Math.floor(y);
    let top = 0;
    for (let i = -1; i <= 1; i++)
      for (let k = -1; k <= 1; k++) {
        const stone = stones[((cy + k + n) % n) * n + ((cx + i + n) % n)];
        const d = Math.hypot(cx + i + stone.x - x, cy + k + stone.y - y);
        top = Math.max(top, stone.high * Math.sqrt(Math.max(0, 1 - (d / 0.72) ** 2)));
      }
    return top;
  };
}

/** Rows and columns of roof tiles in the picture. */
const ROOF_TILES = 4;
/** One row of roof tiles, in tiles of the garden. */
export const ROOF_ROW = 0.211;

export const SURFACES = {
  wood: {
    size: 1,
    steep: 0.14,
    tint: 0.15,
    rough: 0.72,
    wet: 0.4,
    start: ANYWHERE,
    along: true,
    height: () => {
      const grain = layers(0.11, [2, 18, 1], [3, 44, 0.6], [5, 96, 0.3]);
      const bend = noise(3, 3, 0.31);
      return (u, v) => grain(u, v + bend(u, v) * 0.06);
    },
  },
  /** Weathered shingles. They are small, dark and often in the shade, where only the tint shows, so both grain and tint are coarse. */
  shingle: {
    size: 0.6,
    steep: 0.35,
    tint: 0.6,
    rough: 0.85,
    wet: 0.25,
    start: ANYWHERE,
    along: true,
    height: () => {
      const grain = layers(0.21, [2, 13, 1], [3, 30, 0.7], [6, 64, 0.3]);
      const cracks = noise(3, 16, 0.39);
      return (u, v) => grain(u, v) + step(0, 0.12, Math.abs(cracks(u, v) - 0.5)) * 0.5;
    },
  },
  /** The sawn end of a log, with its middle in the corners of the picture. */
  rings: {
    size: 0.5,
    steep: 0.25,
    tint: 0.24,
    rough: 0.8,
    wet: 0.2,
    start: CENTRED,
    height: () => {
      const bend = noise(4, 4, 0.23);
      const fine = noise(60, 60, 0.47);
      return (u, v) => {
        const d = Math.hypot(u - Math.round(u), v - Math.round(v));
        return Math.sin((d + bend(u, v) * 0.035) * 24 * Math.PI) * 0.5 + fine(u, v) * 0.5;
      };
    },
  },
  bark: {
    size: 0.8,
    steep: 0.5,
    tint: 0.38,
    rough: 0.95,
    wet: 0.2,
    start: ANYWHERE,
    along: true,
    height: () => {
      const furrows = noise(5, 18, 0.17);
      const cracks = noise(12, 9, 0.29);
      const rough = noise(30, 60, 0.41);
      const bend = noise(4, 4, 0.53);
      return (u, v) => {
        const w = v + bend(u, v) * 0.1;
        return (
          step(0, 0.4, Math.abs(furrows(u, w) * 2 - 1)) +
          step(0, 0.2, Math.abs(cracks(u, w) * 2 - 1)) * 0.35 +
          rough(u, v) * 0.3
        );
      };
    },
  },
  plaster: {
    size: 1.5,
    steep: 0.08,
    tint: 0.05,
    rough: 0.92,
    wet: 0.05,
    start: JOINED,
    height: () => layers(0.13, [5, 5, 1], [28, 28, 0.6], [64, 64, 0.5]),
  },
  concrete: {
    size: 1.2,
    steep: 0.1,
    tint: 0.12,
    rough: 0.88,
    wet: 1,
    start: JOINED,
    height: () => {
      const ground = layers(0.19, [5, 5, 1], [16, 16, 0.4], [80, 80, 0.35]);
      const pores = noise(48, 48, 0.61);
      return (u, v) => ground(u, v) - step(0.82, 0.95, pores(u, v)) * 0.6;
    },
  },
  stone: {
    size: 0.7,
    steep: 0.2,
    tint: 0.17,
    rough: 0.85,
    wet: 0.7,
    start: ANYWHERE,
    height: () => {
      const ground = layers(0.37, [5, 5, 1], [13, 13, 0.5], [40, 40, 0.25]);
      const veins = noise(6, 6, 0.71);
      return (u, v) => ground(u, v) + step(0, 0.08, Math.abs(veins(u, v) - 0.5)) * 0.4;
    },
  },
  /** Seen from the front, `v` leads down the roof. A strip of roof must lie with its middle between two rows. */
  roof: {
    size: ROOF_ROW * ROOF_TILES,
    steep: 0.55,
    tint: 0.24,
    rough: 0.8,
    wet: 0.4,
    start: CENTRED,
    height: () => {
      const each = noise(ROOF_TILES * 4, ROOF_TILES * 4, 0.43);
      const rough = noise(70, 70, 0.59);
      return (u, v) => {
        const row = Math.floor(part(v) * ROOF_TILES);
        const down = part(v * ROOF_TILES);
        const across = part(u * ROOF_TILES + (row % 2) * 0.5);
        return down * 0.9 + step(0, 0.14, Math.min(across, 1 - across)) * 0.6 + rough(u, v) * 0.12 + each(u, v) * 0.15;
      };
    },
  },
  clay: {
    size: 0.6,
    steep: 0.1,
    tint: 0.12,
    rough: 0.75,
    wet: 0.3,
    start: ANYWHERE,
    height: () => layers(0.67, [4, 4, 1], [15, 15, 0.5], [50, 50, 0.3]),
  },
  earth: {
    size: 1,
    steep: 0.4,
    tint: 0.3,
    rough: 1,
    wet: 0.25,
    start: JOINED,
    height: () => layers(0.73, [6, 6, 1], [17, 17, 0.8], [42, 42, 0.5]),
  },
  gravel: {
    size: 1,
    steep: 0.4,
    tint: 0.25,
    rough: 0.9,
    wet: 0.3,
    start: JOINED,
    height: () => {
      const stones = pebbles(15, 0.83);
      const ground = noise(4, 4, 0.89);
      return (u, v) => stones(u, v) + ground(u, v) * 0.4;
    },
  },
  lawn: {
    size: 2.5,
    steep: 0.13,
    tint: 0.07,
    rough: 1,
    wet: 0,
    start: JOINED,
    height: () => layers(0.97, [9, 9, 0.4], [56, 40, 0.7], [120, 84, 0.8]),
  },
} as const satisfies Record<string, Surface>;
export type SurfaceKind = keyof typeof SURFACES;

/** Pixels on each side of a picture. */
export const PIXELS = 256;
/** The steepest slope that a picture can hold. */
const STEEPEST = 2;

/** Four bytes per pixel: the slopes along `u` and `v`, with 0 in the middle, how light it is, and nothing. */
export function reliefPicture(kind: SurfaceKind): Uint8Array {
  const { height, steep } = SURFACES[kind];
  const at = height();
  const n = PIXELS;
  const heights = new Float32Array(n * n);
  let sum = 0;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) sum += heights[y * n + x] = at(x / n, y / n);
  const mean = sum / (n * n);
  const slopes = new Float32Array(n * n * 2);
  let spread = 0;
  let slope = 0;
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const i = y * n + x;
      slopes[i * 2] = heights[y * n + ((x + 1) % n)] - heights[y * n + ((x + n - 1) % n)];
      slopes[i * 2 + 1] = heights[((y + 1) % n) * n + x] - heights[((y + n - 1) % n) * n + x];
      slope += slopes[i * 2] ** 2 + slopes[i * 2 + 1] ** 2;
      spread += (heights[i] - mean) ** 2;
    }
  const steeper = steep / Math.sqrt(slope / (n * n)) / STEEPEST;
  const contrast = 0.25 / Math.sqrt(spread / (n * n));
  const data = new Uint8Array(n * n * 4);
  const byte = (x: number): number => Math.round(127.5 + 127.5 * Math.max(-1, Math.min(1, x)));
  for (let i = 0; i < n * n; i++) {
    data[i * 4] = byte(slopes[i * 2] * steeper);
    data[i * 4 + 1] = byte(slopes[i * 2 + 1] * steeper);
    data[i * 4 + 2] = byte((heights[i] - mean) * contrast * 2);
    data[i * 4 + 3] = 255;
  }
  return data;
}

const pictures = new Map<SurfaceKind, DataTexture>();
function picture(kind: SurfaceKind): DataTexture {
  let texture = pictures.get(kind);
  if (!texture) {
    pictures.set(kind, (texture = new DataTexture(reliefPicture(kind), PIXELS, PIXELS, RGBAFormat)));
    texture.wrapS = texture.wrapT = RepeatWrapping;
    texture.magFilter = LinearFilter;
    texture.minFilter = LinearMipmapLinearFilter; // so the relief fades by itself where it would be too fine to be seen
    texture.generateMipmaps = true;
    texture.anisotropy = 4;
    texture.needsUpdate = true;
  }
  return texture;
}

/** Computes all pictures one by one, with a pause after each, so that the page goes on meanwhile. Otherwise the first frame would do it at once. */
export async function prepareRelief(): Promise<void> {
  for (const kind of Object.keys(SURFACES) as SurfaceKind[]) {
    picture(kind);
    await new Promise((done) => setTimeout(done));
  }
}

/** Frees the memory of all pictures. */
export function freeRelief(): void {
  for (const texture of pictures.values()) texture.dispose();
  pictures.clear();
}

/** The parts of a Three.js material's shader that are changed here. */
interface Shader {
  vertexShader: string;
  fragmentShader: string;
  uniforms: Record<string, { value: unknown }>;
}

/**
 * Lays the relief on a shape by its real size, however it is scaled: from the side on which each point lies, seen from the shape itself.
 * Snow fills it: where `covered` is 1, the surface is smooth. It has to be declared before `color_fragment`.
 * What differs between surfaces is in the uniforms, so they share one program: each takes long to be translated on a slow device.
 */
export function addRelief(shader: Shader, kind: SurfaceKind): void {
  const { size, start, tint } = SURFACES[kind];
  const along = 'along' in SURFACES[kind];
  Object.assign(shader.uniforms, {
    relief: { value: picture(kind) },
    reliefLook: { value: [1 / size, start, tint, along ? 1 : 0] },
  });
  const varyings =
    'varying vec3 vReal;\nvarying vec3 vFace;\nvarying vec3 vAcross;\nvarying vec3 vUp;\nvarying vec3 vDeep;';
  // With grain, the axes are exchanged so that the longest side becomes x.
  const turn = `
      if (reliefLook.w < 0.5) { /* no grain */ }
      else if (big.y > big.x && big.y >= big.z) { vReal = vReal.yzx; vFace = vFace.yzx; axes = mat3(axes[1], axes[2], axes[0]); }
      else if (big.z > big.x) { vReal = vReal.zxy; vFace = vFace.zxy; axes = mat3(axes[2], axes[0], axes[1]); }`;
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>\n${varyings}\nuniform vec4 reliefLook;`)
    .replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      vec3 big = vec3(1.0), origin = vec3(0.0);
      mat3 axes = mat3(1.0);
      #ifdef USE_INSTANCING
        axes = mat3(instanceMatrix);
        big = vec3(length(axes[0]), length(axes[1]), length(axes[2]));
        axes = mat3(axes[0] / big.x, axes[1] / big.y, axes[2] / big.z);
        origin = instanceMatrix[3].xyz;
      #endif
      vReal = position * big + origin * reliefLook.y;
      vFace = objectNormal / big;
      ${turn}
      vAcross = mat3(modelViewMatrix) * axes[0];
      vUp = mat3(modelViewMatrix) * axes[1];
      vDeep = mat3(modelViewMatrix) * axes[2];`,
    );
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>\n${varyings}\nuniform vec4 reliefLook;\nuniform sampler2D relief;`)
    .replace(
      '#include <color_fragment>',
      `#include <color_fragment>
      vec3 facing = abs(vFace), real = vReal * reliefLook.x, realX = dFdx(real), realY = dFdy(real), alongU = vAcross, alongV = vUp;
      vec4 surface; // the size of a pixel is taken before the side is chosen, or a line would show where two sides meet
      if (facing.y >= facing.x && facing.y >= facing.z) { surface = textureGrad(relief, real.xz, realX.xz, realY.xz); alongV = vDeep; }
      else if (facing.z >= facing.x) surface = textureGrad(relief, real.xy, realX.xy, realY.xy);
      else { surface = textureGrad(relief, real.zy, realX.zy, realY.zy); alongU = vDeep; }
      diffuseColor.rgb *= 1.0 + (surface.b * 2.0 - 1.0) * reliefLook.z * (1.0 - covered);`,
    )
    .replace(
      '#include <normal_fragment_maps>',
      `#include <normal_fragment_maps>
      vec2 slope = (surface.rg * 2.0 - 1.0) * ${STEEPEST.toFixed(1)} * (1.0 - covered);
      normal = normalize(normal - alongU * slope.x - alongV * slope.y);`,
    );
}
