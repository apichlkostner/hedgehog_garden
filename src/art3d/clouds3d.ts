// The shadows of clouds that drift over the garden. They are a part of the shaders, so nothing is built anew, and the shadows of the sun, which
// are only drawn anew when something moves, don't have to follow.
import { DataTexture, LinearFilter, RedFormat, RepeatWrapping, ShaderChunk, Vector3 } from 'three';
import { WIND_WAY } from './wind3d';
import { layers } from './relief';

/** The picture of the clouds: how many tiles it covers before it repeats, its pixels, and how many tiles per second it drifts. */
const CLOUDS = { size: 72, pixels: 128, speed: 0.7 } as const;

/** How far the clouds have drifted, as a part of their picture, and how dark their shadows are. */
const cloudDrift = { value: new Vector3() };
let cloudPicture: { value: DataTexture } | null = null;

/** `time` in seconds. `dark`: how much of the sun a cloud takes away, 0 to 1. 0 if the sun doesn't shine or the whole sky is grey. */
export function driftClouds(time: number, dark: number): void {
  const drift = (time * CLOUDS.speed) / CLOUDS.size;
  cloudDrift.value.set((drift * WIND_WAY[0]) % 1, (drift * WIND_WAY[1]) % 1, dark); // a small number, or it would get inexact after hours
}

function picture(): { value: DataTexture } {
  if (cloudPicture) return cloudPicture;
  const n = CLOUDS.pixels;
  const data = new Uint8Array(n * n);
  const at = layers(0.57, [4, 4, 0.56], [9, 9, 0.28], [21, 21, 0.16]);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) data[y * n + x] = Math.round(at(x / n, y / n) * 255);
  const texture = new DataTexture(data, n, n, RedFormat);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.magFilter = texture.minFilter = LinearFilter;
  texture.needsUpdate = true;
  return (cloudPicture = { value: texture });
}

/** The parts of a Three.js material's shader that are changed here. */
interface Shader {
  vertexShader: string;
  fragmentShader: string;
  uniforms: Record<string, { value: unknown }>;
}

/** For a fragment shader: how much sun gets through the clouds at a place in the garden, 0 to 1. Needs `cloudUniforms()`. */
export const SUN_THROUGH_CLOUDS = `
uniform sampler2D clouds;
uniform vec3 cloudDrift;
float sunThrough(vec2 place) {
  return 1.0 - cloudDrift.z * smoothstep(0.5, 0.64, texture2D(clouds, place / ${CLOUDS.size.toFixed(1)} - cloudDrift.xy).r);
}`;
export const cloudUniforms = (): Record<'clouds' | 'cloudDrift', { value: unknown }> => ({
  cloudDrift,
  clouds: picture(),
});

/** The line of Three.js in which the light of the sun reaches a surface. */
const SUNLIGHT = 'getDirectionalLightInfo( directionalLight, directLight );';

/** Lets the shadows of clouds fall on a surface. They only take light of the sun away, not that of the sky or of lamps. */
export function addClouds(shader: Shader): void {
  Object.assign(shader.uniforms, cloudUniforms());
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec2 vBelowClouds;')
    .replace(
      '#include <project_vertex>',
      `#include <project_vertex>
      vec4 below = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        below = instanceMatrix * below;
      #endif
      vBelowClouds = (modelMatrix * below).xz;`,
    );
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>\nvarying vec2 vBelowClouds;${SUN_THROUGH_CLOUDS}`)
    .replace(
      '#include <lights_fragment_begin>',
      `float sunny = sunThrough(vBelowClouds);
      ${ShaderChunk.lights_fragment_begin.replace(SUNLIGHT, `${SUNLIGHT}\n directLight.color *= sunny;`)}`,
    );
}
