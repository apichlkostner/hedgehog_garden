// The rockets of New Year's Eve as sparks in the air. For a moment they light up the snow below them.
import {
  AdditiveBlending,
  BufferGeometry,
  DynamicDrawUsage,
  Float32BufferAttribute,
  Group,
  PointLight,
  Points,
  PointsMaterial,
} from 'three';
import { REACH, SPARKS, burst, color } from '../art/fireworks-art';
import { ROCKET_RISE, type Rocket } from '../sim/winter';
import { type Rgb, mix, rng } from '../art/draw';
import { TILE as T } from '../model/garden';
import { colour } from './batch';
import { spot } from './textures';

/** Where they burst, in tiles above the ground: low enough to be in the picture. */
const BURST = 3.2;
/** Points in the tail of a spark, and in the trail of a rising rocket. */
const TAIL = 4;
const TRAIL = 8;
/** More sparks than in the drawing: they fill a ball, not a circle. */
const BALL = SPARKS * 2;
/** More than are ever in the air at once. */
const MOST = 6 * BALL * TAIL;
/** Brighter than white, so that light spreads around them: see picture3d.ts. */
const BRIGHT = 5;
/** Rockets that light up the garden at the same time. */
const LIGHTS = 3;

export class Rockets {
  readonly group = new Group();
  private positions = new Float32BufferAttribute(new Float32Array(MOST * 3), 3).setUsage(DynamicDrawUsage);
  private colours = new Float32BufferAttribute(new Float32Array(MOST * 3), 3).setUsage(DynamicDrawUsage);
  private points = new Points(
    new BufferGeometry().setAttribute('position', this.positions).setAttribute('color', this.colours),
    new PointsMaterial({
      size: 0.34,
      map: spot([
        [0, 'rgba(255,255,255,1)'],
        [0.25, 'rgba(255,255,255,0.7)'],
        [1, 'rgba(255,255,255,0)'],
      ]),
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      vertexColors: true,
    }),
  );
  private lights = Array.from({ length: LIGHTS }, () => new PointLight('#fff', 0, 14, 1.4));
  private used = 0;

  constructor() {
    this.points.frustumCulled = false;
    this.group.add(this.points, ...this.lights);
  }

  /** Null outside the winter: then their lights are taken out altogether, because each one makes the whole picture slower. */
  update(rockets: readonly Rocket[] | null): void {
    this.group.visible = !!rockets;
    if (!rockets) return;
    this.used = 0;
    for (const light of this.lights) light.intensity = 0;
    let lit = 0;
    for (const r of rockets) {
      const f = burst(r);
      if (f <= 0) {
        this.trail(r);
        continue;
      }
      this.sparks(r, f);
      const light = this.lights[lit++];
      if (!light) continue;
      light.position.set(r.x, BURST, r.y);
      light.color.copy(colour(color(r)));
      light.intensity = 16 * Math.min(1, f * 5) * (1 - f) ** 1.5;
    }
    this.points.geometry.setDrawRange(0, this.used);
    this.positions.needsUpdate = this.colours.needsUpdate = true;
  }

  private point(x: number, h: number, z: number, rgb: Rgb, light: number): void {
    if (this.used >= MOST) return;
    const { r, g, b } = colour(rgb);
    this.positions.setXYZ(this.used, x, h, z);
    this.colours.setXYZ(this.used++, r * light * BRIGHT, g * light * BRIGHT, b * light * BRIGHT);
  }

  private trail(r: Rocket): void {
    for (let i = 0; i < TRAIL; i++) {
      const e = 1 - (1 - Math.max(0, r.age / ROCKET_RISE - i * 0.04)) ** 2; // slower towards the top
      this.point(
        r.from.x + (r.x - r.from.x) * e,
        BURST * e,
        r.from.y + (r.y - r.from.y) * e,
        [255, 220, 160],
        0.8 * (1 - i / TRAIL),
      );
    }
  }

  private sparks(r: Rocket, f: number): void {
    const random = rng(r.seed);
    const far = 1 - (1 - f) ** 3;
    const light = Math.min(1, (1 - f) * 1.6);
    const tip = mix([255, 250, 235], color(r), Math.min(1, 0.4 + f));
    for (let i = 0; i < BALL; i++) {
      // Evenly over a ball, along a spiral.
      const up = 1 - (2 * (i + 0.5)) / BALL;
      const turn = i * 2.39996 + random() * 0.4;
      const flat = Math.sqrt(1 - up * up);
      const reach = (REACH / T) * (0.6 + random() * 0.4);
      for (let k = 0; k < TAIL; k++) {
        const d = far * reach * (1 - k * 0.08);
        this.point(
          r.x + Math.cos(turn) * flat * d,
          BURST + up * d - f * f * 0.5,
          r.y + Math.sin(turn) * flat * d,
          k ? color(r) : tip,
          light * (1 - k / TAIL),
        );
      }
    }
  }
}
