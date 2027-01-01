// The relief of surfaces in the 3D view, as far as it can be checked without a picture.
import { HEDGEHOG_SKINS, sculpted } from '../src/art3d/sculpt';
import {
  BOX,
  BUNCH,
  CONCRETE_PIT,
  FAR_BUNCH,
  LEAF,
  LEAFY_CORE,
  STEEL_BOX,
  TRUNK,
  TUFT,
  WOOD_BOX,
  lawnMaterial,
} from '../src/art3d/shapes';
import { type Material, MeshStandardMaterial, ShaderLib, Texture } from 'three';
import { PIXELS, SURFACES, type SurfaceKind, reliefPicture } from '../src/art3d/relief';
import { describe, expect, it } from 'vitest';

const SNOW = [
  'vFacesUp = normalize(',
  'float covered = smoothstep(',
  'mix(diffuseColor.rgb, vec3(0.88, 0.92, 0.98), covered)',
];
const RELIEF = [
  'vReal = position',
  'uniform sampler2D relief;',
  'vec4 surface;',
  'diffuseColor.rgb *= 1.0 + (surface.b',
  'normal = normalize(normal - alongU',
];
const RAIN = ['uniform float wetness;', 'float soaked = wetness', 'uniform float wetFilm;'];
const SHINE = [
  'diffuseColor.rgb = pow(',
  'float film = soaked * wetFilm',
  'outgoingLight = mix(outgoingLight, mix(wetHorizon',
];
const CLOUDS = [
  'uniform sampler2D clouds;',
  'vBelowClouds = (modelMatrix * below).xz',
  'float sunny = sunThrough(vBelowClouds)',
  'directLight.color *= sunny;',
];
const WIND = ['uniform float windTime, windForce;', 'vec3 blown = ', 'mvPosition.xyz += mat3(viewMatrix) * blown'];
const KINDS = Object.keys(SURFACES) as SurfaceKind[];

describe('the relief of surfaces', () => {
  it.each(KINDS)('%s is level on the whole, not flat, and has no seam', (kind) => {
    const data = reliefPicture(kind);
    const n = PIXELS;
    const at = (x: number, y: number, k: number): number => data[(y * n + x) * 4 + k];
    let u = 0;
    let v = 0;
    let steepest = 0;
    for (let i = 0; i < data.length; i += 4) {
      u += data[i] - 127.5;
      v += data[i + 1] - 127.5;
      steepest = Math.max(steepest, Math.abs(data[i] - 127.5), Math.abs(data[i + 1] - 127.5));
    }
    // Otherwise the whole surface would lean to one side, and be too bright or too dark.
    expect(Math.abs(u / n / n)).toBeLessThan(2);
    expect(Math.abs(v / n / n)).toBeLessThan(2);
    expect(steepest).toBeGreaterThan(10);
    // From the last pixel to the first one, the lightness changes no more than elsewhere.
    const jump = (x: number): number => {
      let sum = 0;
      for (let y = 0; y < n; y++) sum += Math.abs(at(x, y, 2) - at((x + 1) % n, y, 2));
      return sum / n;
    };
    const usual = Array.from({ length: n - 1 }, (_, x) => jump(x));
    expect(jump(n - 1)).toBeLessThanOrEqual(Math.max(...usual) * 1.1);
  });

  // Each part of our shaders replaces a line of those of Three.js. If an update renames a line, the part would silently be missing.
  it.each<[string, () => Material, string[]]>([
    ['matt, with snow', () => BOX.material, [...SNOW, ...RAIN]],
    ['grass, with snow', () => TUFT.material, [...SNOW, 'float faceDirection = 1.0;']],
    ['shining, with snow', () => STEEL_BOX.material, [...SNOW, 'metalnessFactor *= 1.0 - covered']],
    [
      'relief, with snow',
      () => WOOD_BOX.material,
      [...SNOW, ...RELIEF, ...RAIN, ...SHINE, 'metalnessFactor *= 1.0 - covered'],
    ],
    ['relief in a pit', () => CONCRETE_PIT.material, ['#define covered 0.0', ...RELIEF]],
    ['the lawn', () => lawnMaterial(new Texture(), true), ['#define covered snowCover', ...RELIEF]],
    ['the simple lawn', () => lawnMaterial(new Texture(), false), []],
    ['leaves', () => LEAF.material, [...SNOW]],
    ['bunches of leaves', () => BUNCH.material, [...SNOW, ...WIND, 'float faceDirection = 1.0;']],
    ['bunches of leaves far away', () => FAR_BUNCH.material, [...SNOW, ...WIND, 'float faceDirection = 1.0;']],
    ['trunks', () => TRUNK.material, [...SNOW, ...WIND, ...RELIEF, ...RAIN, ...SHINE]],
    ['the core of a shrub', () => LEAFY_CORE.material, [...SNOW, ...WIND, ...RAIN]],
    ['animals', () => sculpted, []],
    ['hedgehogs', () => HEDGEHOG_SKINS.dark, ['uniform float hedgehogGlow;', 'diffuseColor.rgb * hedgehogGlow;']],
  ])('all parts of the shader are in their places: %s', (_, material, parts) => {
    const m = material();
    const { vertexShader, fragmentShader } = m instanceof MeshStandardMaterial ? ShaderLib.standard : ShaderLib.lambert;
    const shader = { vertexShader, fragmentShader, uniforms: {} as Record<string, unknown> };
    m.onBeforeCompile(shader as never, null as never);
    const all = `${shader.vertexShader}\n${shader.fragmentShader}`;
    for (const part of [...parts, ...CLOUDS]) expect(all.split(part).length - 1, part).toBe(1);
    // Walls and fences must not lean.
    if (!parts.includes(WIND[0])) expect(all).not.toContain('windForce');
    // `covered` must be known before it is used, and the relief must colour the surface before the snow lies on it.
    const at = (text: string): number => shader.fragmentShader.indexOf(text);
    const first = shader.fragmentShader.search(/\bcovered\b/);
    expect(first).toBe(Math.max(-1, at('covered = smoothstep'), at('covered 0.0'), at('covered snowCover')));
    if (parts.includes(SNOW[2]) && parts.includes(RELIEF[3])) expect(at(RELIEF[3])).toBeLessThan(at(SNOW[2]));
    if (parts.includes(RELIEF[3]) && parts.includes(SHINE[0])) {
      expect(at(RELIEF[3])).toBeLessThan(at(SHINE[0]));
      expect(at(SHINE[0])).toBeLessThan(at(SNOW[2]));
    }
    // Every uniform that is declared by us has a value.
    const before = `${vertexShader}\n${fragmentShader}`;
    const declared = [...all.matchAll(/uniform \w+ ([\w, ]+);/g)].filter(([line]) => !before.includes(line));
    expect(declared.length).toBeGreaterThan(0);
    for (const name of declared.flatMap(([, names]) => names.split(', '))) expect(shader.uniforms).toHaveProperty(name);
  });
});
