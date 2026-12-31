// Rain and falling snow: functions of the time, like in the 2D view, but falling through the depth of the garden.
import {
  AdditiveBlending,
  BufferGeometry,
  Color,
  DynamicDrawUsage,
  Float32BufferAttribute,
  Group,
  InstancedMesh,
  LineBasicMaterial,
  LineSegments,
  Matrix4,
  MeshBasicMaterial,
  Points,
  PointsMaterial,
  RingGeometry,
} from 'three';
import { H, W } from '../model/garden';
import { rng } from '../art/draw';
import { spot } from './textures';

/** How far above the ground they appear, and how far they reach over the fence, in tiles. */
const CEILING = 8;
const MARGIN = 2;

const DROPS = 520;
/** How far a drop drifts to the side per tile that it falls. */
const SLANT = 0.12;
const SPLASHES = 130;
const SPLASH_TIME = 0.55; // seconds
const SPLASH = new Color('#d6e4f4');

export class Rain {
  readonly group = new Group();
  private positions = new Float32BufferAttribute(new Float32Array(DROPS * 6), 3).setUsage(DynamicDrawUsage);
  private streaks = new LineSegments(
    new BufferGeometry().setAttribute('position', this.positions),
    new LineBasicMaterial({
      color: '#cedef0',
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
    }),
  );
  /** Rings where drops hit the ground. They fade by getting darker, because their light is added to what lies below. */
  private splashes = new InstancedMesh(
    new RingGeometry(0.8, 1, 14).rotateX(-Math.PI / 2),
    new MeshBasicMaterial({
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
    }),
    SPLASHES,
  );

  constructor() {
    this.streaks.frustumCulled = this.splashes.frustumCulled = false;
    this.group.add(this.streaks, this.splashes);
  }

  /** `amount` is from 0 to 1. */
  update(time: number, amount: number): void {
    this.group.visible = amount > 0;
    if (!this.group.visible) return;
    const r = rng(0.7);
    const drops = Math.floor(DROPS * amount);
    const splashes = Math.floor(SPLASHES * amount);
    for (let i = 0; i < drops; i++) {
      const long = 0.3 + r() * 0.3;
      const h = CEILING - ((r() * CEILING + time * (10 + long * 8)) % CEILING);
      const x = r() * (W + 2 * MARGIN) - MARGIN - (CEILING - h) * SLANT;
      const z = r() * (H + 2 * MARGIN) - MARGIN;
      this.positions.setXYZ(2 * i, x, h, z);
      this.positions.setXYZ(2 * i + 1, x + long * SLANT, h + long, z);
    }
    this.positions.needsUpdate = true;
    this.streaks.geometry.setDrawRange(0, drops * 2);
    const place = new Matrix4();
    const light = new Color();
    for (let i = 0; i < splashes; i++) {
      const turn = time / SPLASH_TIME + r();
      const age = turn % 1;
      const size = 0.03 + age * 0.12;
      const at = rng((Math.floor(turn) * 0.618034 + i * 0.0137) % 1); // another place for every drop
      this.splashes.setMatrixAt(i, place.makeScale(size, 1, size).setPosition(at() * W, 0.025, at() * H));
      this.splashes.setColorAt(i, light.copy(SPLASH).multiplyScalar(0.4 * (1 - age)));
    }
    this.splashes.count = splashes;
    this.splashes.instanceMatrix.needsUpdate = true;
    if (this.splashes.instanceColor) this.splashes.instanceColor.needsUpdate = true;
  }
}

const FLAKES = 900;

export class Snowfall {
  private positions = new Float32BufferAttribute(new Float32Array(FLAKES * 3), 3).setUsage(DynamicDrawUsage);
  readonly points = new Points(
    new BufferGeometry().setAttribute('position', this.positions),
    new PointsMaterial({
      size: 0.2,
      map: spot([
        [0, 'rgba(255,255,255,1)'],
        [0.5, 'rgba(255,255,255,0.9)'],
        [1, 'rgba(255,255,255,0)'],
      ]),
      transparent: true,
      depthWrite: false,
    }),
  );

  constructor() {
    this.points.frustumCulled = false;
  }

  /** `amount` is from 0 to 1. */
  update(time: number, amount: number): void {
    this.points.visible = amount > 0;
    if (!this.points.visible) return;
    const r = rng(0.4);
    const flakes = Math.floor(FLAKES * amount);
    for (let i = 0; i < flakes; i++) {
      const h = CEILING - ((r() * CEILING + time * (1 + r() * 0.8)) % CEILING);
      const sway = r() * 6;
      this.positions.setXYZ(
        i,
        r() * (W + 2 * MARGIN) - MARGIN + Math.sin(time * 0.9 + sway) * 0.3,
        h,
        r() * (H + 2 * MARGIN) - MARGIN + Math.cos(time * 0.7 + sway) * 0.2,
      );
    }
    this.positions.needsUpdate = true;
    this.points.geometry.setDrawRange(0, flakes);
  }
}
