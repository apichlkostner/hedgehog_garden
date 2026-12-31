// The sky as a dome. The camera looks down and never sees it, but water, glass and steel mirror it.
import {
  BackSide,
  Mesh,
  PMREMGenerator,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  Vector3,
  type WebGLRenderer,
} from 'three';
import type { Light } from './light3d';
import { colour } from './batch';
import { mirrorSky } from './shapes';

/** Only the mirror image in the water shows what lies in this layer: see water3d.ts. */
export const SKY_LAYER = 2;

/**
 * Where sun or moon stands in the mirrored sky: low behind the garden, or it would never glitter on the water. The real light comes from the
 * front, so that what faces the viewer isn't dark.
 */
export const GLITTER = new Vector3(-0.3, 0.5, -0.81).normalize();

const material = new ShaderMaterial({
  side: BackSide,
  depthWrite: false,
  fog: false,
  uniforms: {
    horizon: { value: colour([255, 255, 255]) },
    zenith: { value: colour([255, 255, 255]) },
    ground: { value: colour([255, 255, 255]) },
    sun: { value: colour([255, 255, 255]) },
    disc: { value: 0 },
    clouds: { value: 0 },
    time: { value: 0 },
    toSun: { value: GLITTER },
  },
  vertexShader: `
    varying vec3 vWay;
    void main() {
      vWay = position;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: `
    uniform vec3 horizon, zenith, ground, sun, toSun;
    uniform float disc, clouds, time;
    varying vec3 vWay;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float noise(vec2 p) {
      vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
    }
    void main() {
      vec3 way = normalize(vWay);
      vec3 sky = mix(horizon, zenith, pow(max(way.y, 0.0), 0.6));
      float near = max(dot(way, toSun), 0.0);
      sky += sun * (0.25 * pow(near, 12.0) + disc * 3.0 * smoothstep(0.9994, 0.9999, near));
      vec2 at = way.xz / (max(way.y, 0.0) + 0.25) * 2.2 + time * 0.015;
      float cloud = noise(at) * 0.55 + noise(at * 2.1) * 0.3 + noise(at * 4.3) * 0.15;
      vec3 bright = mix(horizon, sun, 0.35) * 1.1;
      sky = mix(sky, bright, smoothstep(0.62 - clouds * 0.4, 0.85, cloud) * 0.75 * smoothstep(0.0, 0.2, way.y));
      gl_FragColor = vec4(mix(ground, sky, smoothstep(-0.05, 0.03, way.y)), 1.0);
    }`,
});

/** The picture of the sky in shining things is made anew when its colours have changed by more than this, of 255. */
const STEP = 6;

export class SkyDome {
  readonly mesh = new Mesh(new SphereGeometry(90, 32, 16), material);
  /** A second one, alone in its scene, of which the picture for shining things is taken. */
  private alone = new Scene();
  private generator: PMREMGenerator;
  private picture: ReturnType<PMREMGenerator['fromScene']> | null = null;
  private shows: number[] = [];

  constructor(gl: WebGLRenderer) {
    this.generator = new PMREMGenerator(gl);
    this.alone.add(new Mesh(this.mesh.geometry, material));
    this.mesh.layers.set(SKY_LAYER);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -1;
  }

  /** `clouds`: how much of the sky they cover, 0 to 1. */
  update(light: Light, clouds: number, time: number): void {
    const { uniforms: u } = material;
    const up = Math.min(1, light.strength);
    u.horizon.value.copy(colour(light.haze));
    u.zenith.value.copy(colour(light.zenith));
    u.ground.value.copy(colour(light.ground, 0.7));
    u.sun.value.copy(colour(light.sun)).multiplyScalar(up);
    u.clouds.value = clouds;
    u.time.value = time;
    const shows = [...light.haze, ...light.zenith, ...light.ground, ...light.sun.map((c) => c * up), clouds * 100];
    u.disc.value = Math.max(0, 1 - 2.5 * clouds);
    if (this.picture && shows.every((v, i) => Math.abs(v - this.shows[i]) < STEP)) return;
    this.shows = shows;
    const disc = u.disc.value;
    u.disc.value = 0; // so small and bright that it would leave spots
    const before = this.picture;
    this.picture = this.generator.fromScene(this.alone, 0, 1, 200, { size: 64 });
    mirrorSky(this.picture.texture);
    before?.dispose();
    u.disc.value = disc;
  }
}
