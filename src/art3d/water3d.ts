// The water of the ponds: small waves, a mirror image of what stands around them, and the glitter of sun or moon. For the mirror image, the
// scene is drawn a second time from below the water, but only while a pond is in the picture.
import { BufferGeometry, type Camera, Color, Float32BufferAttribute, type ShaderMaterial } from 'three';
import { type Line, WATER, shoreOf } from './ground3d';
import { SUN_THROUGH_CLOUDS, cloudUniforms } from './clouds3d';
import { GLITTER, SKY_LAYER } from './sky3d';
import type { Garden } from '../model/types';
import type { Light } from './light3d';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { WATER_ORDER } from './shapes';
import { colour } from './batch';
import { findTiles } from '../model/garden';

/** Squares per side of a tile. At their corners it is known how far the shore is. */
const CELLS = 6;

function toShore(x: number, z: number, shore: readonly Line[]): number {
  let nearest = Infinity;
  for (const [x0, z0, x1, z1] of shore) {
    const dx = x1 - x0, dz = z1 - z0, long = dx * dx + dz * dz;
    const f = long ? Math.min(1, Math.max(0, ((x - x0) * dx + (z - z0) * dz) / long)) : 0;
    nearest = Math.min(nearest, Math.hypot(x - x0 - f * dx, z - z0 - f * dz));
  }
  return nearest;
}

/** The surface of all ponds, or null without any. It lies in x and y, as Reflector wants it, so `y` is the garden's turned round. */
export function waterSurface(g: Garden): BufferGeometry | null {
  const ponds = findTiles(g, (t) => t.type === 'pond');
  if (!ponds.length) return null;
  const all = shoreOf(g), points: number[] = [], shore: number[] = [];
  for (const { x, y } of ponds) {
    const near = all.filter(([x0, z0, x1, z1]) => Math.max(x0, x1) > x - 1 && Math.min(x0, x1) < x + 2 && Math.max(z0, z1) > y - 1 && Math.min(z0, z1) < y + 2);
    const away = Array.from({ length: (CELLS + 1) ** 2 }, (_, i) => Math.min(1, toShore(x + (i % (CELLS + 1)) / CELLS, y + Math.floor(i / (CELLS + 1)) / CELLS, near)));
    for (let j = 0; j < CELLS; j++) for (let i = 0; i < CELLS; i++) {
      for (const [u, v] of [[i, j], [i, j + 1], [i + 1, j + 1], [i, j], [i + 1, j + 1], [i + 1, j]]) {
        points.push(x + u / CELLS, -(y + v / CELLS), 0);
        shore.push(away[v * (CELLS + 1) + u]);
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(points, 3));
  geometry.setAttribute('shore', new Float32BufferAttribute(shore, 1));
  return geometry;
}

const SHADER = {
  name: 'Water',
  uniforms: {
    color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, // these three belong to Reflector
    mirror: { value: 1 }, time: { value: 0 }, rain: { value: 0 }, light: { value: new Color() }, sunlight: { value: new Color() }, sun: { value: new Color() },
    horizon: { value: new Color() }, zenith: { value: new Color() }, toSun: { value: GLITTER },
  },
  vertexShader: `
    uniform mat4 textureMatrix;
    attribute float shore;
    varying vec4 vMirrored;
    varying vec3 vPlace;
    varying float vShore;
    void main() {
      vShore = shore;
      vPlace = (modelMatrix * vec4(position, 1.0)).xyz;
      vMirrored = textureMatrix * vec4(position, 1.0);
      gl_Position = projectionMatrix * viewMatrix * vec4(vPlace, 1.0);
    }`,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform vec3 light, sunlight, sun, horizon, zenith, toSun;
    uniform float mirror, time, rain;
    varying vec4 vMirrored;
    varying vec3 vPlace;
    varying float vShore;
    ${SUN_THROUGH_CLOUDS}
    float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }

    // How steep the water is, from waves that run in different directions.
    vec2 waves(vec2 p) {
      vec2 s = vec2(0.0);
      s += vec2(0.8, 0.6) * cos(dot(p, vec2(0.8, 0.6)) * 7.0 + time * 1.3) * 0.030;
      s += vec2(-0.5, 0.87) * cos(dot(p, vec2(-0.5, 0.87)) * 11.0 + time * 1.7) * 0.030;
      s += vec2(0.95, -0.3) * cos(dot(p, vec2(0.95, -0.3)) * 17.0 + time * 2.3) * 0.022;
      s += vec2(0.3, 0.95) * cos(dot(p, vec2(0.3, 0.95)) * 27.0 + time * 2.9) * 0.018;
      return s;
    }

    // Rings around drops: in each square one after the other, always in another place.
    vec2 drops(vec2 p) {
      vec2 s = vec2(0.0);
      for (int i = 0; i < 2; i++) {
        vec2 q = p * 2.2 + float(i) * 0.5, square = floor(q);
        float turn = time * 1.1 + hash(square + float(i) * 7.0), age = fract(turn);
        vec2 way = fract(q) - 0.3 - 0.4 * vec2(hash(square + floor(turn)), hash(square - floor(turn)));
        float far = length(way), ring = (far - age * 0.45) * 26.0;
        s += way / max(far, 0.01) * sin(ring) * exp(-ring * ring * 0.12) * (1.0 - age) * 0.5;
      }
      return s;
    }

    void main() {
      vec2 steep = waves(vPlace.xz) + rain * drops(vPlace.xz);
      vec3 up = normalize(vec3(-steep.x, 1.0, -steep.y)), eye = normalize(cameraPosition - vPlace);
      // Mirrors more than real water does, because one mostly looks down on it.
      float mirrored = 0.14 + 0.86 * pow(1.0 - max(dot(up, eye), 0.0), 3.0);
      vec3 way = reflect(-eye, up);
      vec3 image = mix(horizon, zenith, pow(max(way.y, 0.0), 0.6));
      if (mirror > 0.5) image = texture2D(tDiffuse, vMirrored.xy / vMirrored.w + steep * 2.4 / vMirrored.w).rgb;

      float sunny = sunThrough(vPlace.xz), deep = smoothstep(0.0, 0.42, vShore);
      vec3 body = mix(vec3(0.10, 0.27, 0.26), vec3(0.012, 0.075, 0.12), deep) * (light + sunlight * sunny);
      // Finer and steeper ripples, too small to be seen themselves, catch the sun here and there.
      vec2 fine = steep * 2.0 + 0.1 * vec2(sin(vPlace.x * 61.0 + time * 3.1 + sin(vPlace.z * 37.0)), sin(vPlace.z * 71.0 - time * 2.7 + sin(vPlace.x * 43.0)));
      float glitter = pow(max(dot(normalize(vec3(-fine.x, 1.0, -fine.y)), normalize(eye + toSun)), 0.0), 1100.0);
      glitter *= sunny;
      // In patches that drift, as the wind makes them.
      glitter *= smoothstep(0.35, 0.95, sin(vPlace.x * 2.3 + time * 0.5 + 1.7 * sin(vPlace.z * 1.9 - time * 0.3)) * sin(vPlace.z * 2.9 + time * 0.4));
      gl_FragColor = vec4(mix(body, image, mirrored) + sun * glitter * 2.5, min(1.0, mix(0.55, 0.93, deep) + mirrored * 0.5 + glitter));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
};

/** How large the mirror image is, compared to the picture. The waves blur it anyway. */
const SCALE = 0.5;

export class Water {
  readonly mesh: Reflector;
  private uniforms: typeof SHADER.uniforms;
  private width = 1;
  private height = 1;
  /** Whether what stands around the ponds is mirrored, or only the sky. */
  private mirrors = true;

  constructor() {
    const mesh = this.mesh = new Reflector(new BufferGeometry(), { shader: SHADER, multisample: 0 }), material = mesh.material as ShaderMaterial;
    this.uniforms = material.uniforms as typeof SHADER.uniforms;
    Object.assign(material.uniforms, cloudUniforms()); // only here: Reflector copies the uniforms, and these are shared
    material.transparent = true;
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = WATER;
    // Before all else that is transparent. Three.js goes by the middle of all ponds, and would paint the water over rings and lights behind it.
    mesh.renderOrder = WATER_ORDER;
    mesh.visible = false;
    const draw = mesh.onBeforeRender, cameraOf = mesh.getReflectionCamera;
    mesh.onBeforeRender = (...all) => { if (this.mirrors) draw.apply(mesh, all); };
    mesh.getReflectionCamera = (camera: Camera): Camera => {
      const mirrored = cameraOf.call(mesh, camera);
      mirrored.layers.set(0); // the garden, but neither the village, which lies too low to be seen in a pond, nor signs and names
      mirrored.layers.enable(SKY_LAYER);
      return mirrored;
    };
  }

  /** From now on only the sky is mirrored. */
  simplify(): void {
    this.mirrors = false;
    this.uniforms.tDiffuse.value = null;
    this.mesh.getRenderTarget().dispose();
  }

  /** The ponds of this garden, or none if they are frozen. */
  show(g: Garden, frozen: boolean): void {
    const surface = frozen ? null : waterSurface(g);
    this.mesh.geometry.dispose();
    this.mesh.geometry = surface ?? new BufferGeometry();
    this.mesh.visible = !!surface;
  }

  /** The size of the picture, in its own pixels. */
  resize(width: number, height: number): void {
    if (width === this.width && height === this.height) return;
    [this.width, this.height] = [width, height];
    this.mesh.getRenderTarget().setSize(Math.max(1, Math.round(width * SCALE)), Math.max(1, Math.round(height * SCALE)));
  }

  /** `rain` and `clouds` are from 0 to 1. */
  update(light: Light, rain: number, clouds: number, time: number): void {
    const u = this.uniforms, sun = colour(light.sun);
    u.mirror.value = this.mirrors ? 1 : 0;
    u.time.value = time;
    u.rain.value = rain;
    u.sun.value.copy(sun).multiplyScalar(Math.min(1.2, light.strength) * Math.max(0, 1 - 2.5 * clouds));
    u.light.value.copy(colour(light.sky)).multiplyScalar(light.glow / Math.PI);
    u.sunlight.value.copy(sun).multiplyScalar(light.strength * 0.7 / Math.PI);
    u.horizon.value.copy(colour(light.haze));
    u.zenith.value.copy(colour(light.zenith));
  }
}
