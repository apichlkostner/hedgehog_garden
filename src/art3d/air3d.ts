// The wind that moves leaves, grass and flowers, and the shadows of clouds that drift over the garden with it. Both are parts of the shaders,
// so nothing is built anew, and the shadows of the sun, which are only drawn anew when something moves, don't have to follow.
import { DataTexture, LinearFilter, RedFormat, RepeatWrapping, ShaderChunk, Vector3 } from 'three';
import { layers } from './relief';

/** What one moment is like. */
export interface Air {
  /** In seconds. */
  time: number;
  /** How strong the wind is: 1 on a usual day. */
  wind: number;
  /** How much of the sun a cloud takes away, 0 to 1. 0 if the sun doesn't shine or the whole sky is grey. */
  clouds: number;
}

/** Where the wind blows to. The clouds follow it. */
const WAY = [0.93, 0.36] as const;
/** The picture of the clouds: how many tiles it covers before it repeats, its pixels, and how many tiles per second it drifts. */
const CLOUDS = { size: 72, pixels: 128, speed: 0.7 } as const;

const windTime = { value: 0 }, windForce = { value: 0 };
/** How far the clouds have drifted, as a part of their picture, and how dark their shadows are. */
const cloudDrift = { value: new Vector3() };
let cloudPicture: { value: DataTexture } | null = null;

export function blow({ time, wind, clouds }: Air): void {
  windTime.value = time;
  windForce.value = wind;
  const drift = (time * CLOUDS.speed) / CLOUDS.size;
  cloudDrift.value.set((drift * WAY[0]) % 1, (drift * WAY[1]) % 1, clouds); // a small number, or it would get inexact after hours
}

function picture(): { value: DataTexture } {
  if (cloudPicture) return cloudPicture;
  const n = CLOUDS.pixels, data = new Uint8Array(n * n), at = layers(0.57, [4, 4, 0.56], [9, 9, 0.28], [21, 21, 0.16]);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) data[y * n + x] = Math.round(at(x / n, y / n) * 255);
  const texture = new DataTexture(data, n, n, RedFormat);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.magFilter = texture.minFilter = LinearFilter;
  texture.needsUpdate = true;
  return cloudPicture = { value: texture };
}

/** The parts of a Three.js material's shader that are changed here. */
interface Shader { vertexShader: string; fragmentShader: string; uniforms: Record<string, { value: unknown }> }

/** Where a point lies in the garden, as `name`. */
const placeOf = (name: string): string => `
      vec4 ${name} = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        ${name} = instanceMatrix * ${name};
      #endif
      ${name} = modelMatrix * ${name};`;

/**
 * Lets a shape sway: the higher above the ground, the further. It depends only on the place in the garden, so stem, leaves and head of a flower
 * stay together though they are copies of different shapes.
 */
export function addWind(shader: Shader): void {
  Object.assign(shader.uniforms, { windTime, windForce });
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nuniform float windTime, windForce;')
    .replace('#include <project_vertex>', `#include <project_vertex>${placeOf('blown')}
      vec2 at = blown.xz;
      float gust = 0.3 + 0.45 * sin(windTime * 0.9 - at.x * 0.45 - at.y * 0.2) + 0.3 * sin(windTime * 2.3 - at.x * 1.7 + at.y * 1.3);
      vec2 sway = vec2(${WAY.join(', ')}) * gust + 0.12 * vec2(sin(windTime * 4.7 + at.x * 7.0), sin(windTime * 5.3 + at.y * 8.0));
      sway *= windForce * 0.13 * clamp(blown.y, 0.0, 0.6);
      mvPosition.xyz += mat3(viewMatrix) * vec3(sway.x, 0.0, sway.y);
      gl_Position = projectionMatrix * mvPosition;`);
}

/** For a fragment shader: how much sun gets through the clouds at a place in the garden, 0 to 1. Needs `cloudUniforms()`. */
export const SUN_THROUGH_CLOUDS = `
uniform sampler2D clouds;
uniform vec3 cloudDrift;
float sunThrough(vec2 place) {
  return 1.0 - cloudDrift.z * smoothstep(0.5, 0.64, texture2D(clouds, place / ${CLOUDS.size.toFixed(1)} - cloudDrift.xy).r);
}`;
export const cloudUniforms = (): Record<'clouds' | 'cloudDrift', { value: unknown }> => ({ cloudDrift, clouds: picture() });

/** The line of Three.js in which the light of the sun reaches a surface. */
const SUNLIGHT = 'getDirectionalLightInfo( directionalLight, directLight );';

/** Lets the shadows of clouds fall on a surface. They only take light of the sun away, not that of the sky or of lamps. */
export function addClouds(shader: Shader): void {
  Object.assign(shader.uniforms, cloudUniforms());
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec2 vBelowClouds;')
    .replace('#include <project_vertex>', `#include <project_vertex>${placeOf('below')}
      vBelowClouds = below.xz;`);
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>\nvarying vec2 vBelowClouds;${SUN_THROUGH_CLOUDS}`)
    .replace('#include <lights_fragment_begin>', `float sunny = sunThrough(vBelowClouds);
      ${ShaderChunk.lights_fragment_begin.replace(SUNLIGHT, `${SUNLIGHT}\n directLight.color *= sunny;`)}`);
}
