// Where the garden is seen from, and which place in it lies under the mouse. Knows no DOM, so it also runs in Node.
// One tile is one unit. The garden's x stays x, its y is the depth z, and heights are y.
import { PerspectiveCamera, Plane, Raycaster, Vector2, Vector3 } from 'three';
import { H, W } from '../model/garden';

/** Degrees between the ground and the line of sight: at the start, when the village is seen too, and how far it can be tilted. */
const TILT = 27;
const TILT_RANGE = [25, 80] as const;
/** How far the garden can be turned to each side, in degrees. Not all around, so that building stays easy. */
const TURN_MAX = 50;
/** At the start, seen a little from the side. */
const TURN = 20;
const ZOOM_MAX = 5;
/** Room left around the garden when all of it is seen, as part of the picture. */
const MARGIN = 0.02;
/** Nothing in the garden is higher, and the steps in which the line of sight is followed, in height and along the ground, in tiles. */
const HIGHEST = 3.3;
const LOOK_STEP = 0.04;
const LOOK_ALONG = 0.05; // a fence is thin
const UP = new Vector3(0, 1, 0);
/** What must be in the picture: the corners of the garden, on the ground and as high as the fence. */
const CORNERS = [0, W].flatMap((x) => [0, H].flatMap((z) => [0, 0.7].map((y) => new Vector3(x, y, z))));

const rad = (degrees: number): number => (degrees * Math.PI) / 180;
const clamp = (v: number, min: number, max: number): number => Math.min(max, Math.max(min, v));

export class GardenCamera {
  readonly camera = new PerspectiveCamera(28, W / H, 1, 200);
  /** The place on the ground in the middle of the picture. */
  private target = new Vector3(W / 2, 0, H / 2);
  private tilt = TILT;
  private turn = TURN;
  private zoom = 1;

  constructor() {
    this.place();
  }

  /** Turns and tilts the view, in degrees. */
  orbit(turn: number, tilt: number): void {
    this.turn = clamp(this.turn + turn, -TURN_MAX, TURN_MAX);
    this.tilt = clamp(this.tilt + tilt, ...TILT_RANGE);
    this.place();
  }

  /** Zooms by a factor. What lies under the point (from -1 to 1, y up) stays there, as far as the garden's edge allows. */
  zoomAt(factor: number, x: number, y: number): void {
    const before = this.groundAt(x, y);
    this.zoom = clamp(this.zoom * factor, 1, ZOOM_MAX);
    this.place();
    const after = this.groundAt(x, y);
    if (before && after) this.target.add(before.sub(after));
    this.place();
  }

  /** Moves the garden with the finger: what lay under the first point then lies under the second one, as far as the garden's edge allows. */
  pan(fromX: number, fromY: number, toX: number, toY: number): void {
    const from = this.groundAt(fromX, fromY);
    const to = this.groundAt(toX, toY);
    if (!from || !to) return;
    this.target.add(from.sub(to));
    this.place();
  }

  /** Whether only a part of the garden is seen. */
  get close(): boolean {
    return this.zoom > 1.02;
  }

  /** How deep in the picture the farthest corner of the garden lies. Behind it the haze begins. */
  get depth(): number {
    return Math.max(...CORNERS.map((c) => -c.clone().applyMatrix4(this.camera.matrixWorldInverse).z));
  }

  /** Moves softly towards a place in the garden. Zoomed out, everything is seen anyway. */
  follow(x: number, z: number, seconds: number): void {
    if (!this.close) return;
    this.target.lerp(new Vector3(x, 0, z), 1 - Math.exp(-seconds * 3));
    this.place();
  }

  /**
   * The place that is seen at a point: on the ground, or on something that stands there. `heightAt` is how high things are there.
   * For a thing, the place is where the line of sight meets it, so it lies in the thing's tile.
   */
  placeAt(x: number, y: number, heightAt: (x: number, z: number) => number): Vector3 | null {
    const ground = this.groundAt(x, y);
    if (!ground) return null;
    const { position } = this.camera;
    const step = position.clone().sub(ground).divideScalar(position.y);
    step.multiplyScalar(Math.min(LOOK_STEP, LOOK_ALONG / Math.hypot(step.x, step.z)));
    const at = ground.clone().addScaledVector(step, Math.ceil(HIGHEST / step.y));
    for (; at.y > step.y / 2; at.sub(step)) if (heightAt(at.x, at.z) >= at.y) return at;
    return ground;
  }

  /** The place on the ground, or at another height, under a point of the picture (from -1 to 1, y up). Null if there is only sky. */
  groundAt(x: number, y: number, height = 0): Vector3 | null {
    const ray = new Raycaster();
    ray.setFromCamera(new Vector2(x, y), this.camera);
    return ray.ray.intersectPlane(new Plane(UP, -height), new Vector3());
  }

  private place(): void {
    // Zoomed out, all of the garden is seen from its middle; the closer, the further to its edges one can go.
    const free = 1 - 1 / this.zoom;
    this.target.x = clamp(this.target.x, (W / 2) * (1 - free), (W / 2) * (1 + free));
    this.target.z = clamp(this.target.z, (H / 2) * (1 - free), (H / 2) * (1 + free));
    const middle = new Vector3(W / 2, 0, H / 2);
    // The shortest distance from which all corners are in the picture, halved until it is close enough.
    let near = 5;
    let far = 150;
    for (let i = 0; i < 24; i++) {
      const distance = (near + far) / 2;
      this.look(middle, distance);
      const all = CORNERS.every((c) => {
        const p = c.clone().project(this.camera);
        return Math.max(Math.abs(p.x), Math.abs(p.y)) <= 1 - MARGIN;
      });
      if (all) far = distance;
      else near = distance;
    }
    this.look(this.target, far / this.zoom);
  }

  private look(at: Vector3, distance: number): void {
    const tilt = rad(this.tilt);
    const turn = rad(this.turn);
    this.camera.position.set(
      at.x + Math.sin(turn) * Math.cos(tilt) * distance,
      Math.sin(tilt) * distance,
      at.z + Math.cos(turn) * Math.cos(tilt) * distance,
    );
    this.camera.lookAt(at);
    this.camera.updateMatrixWorld();
  }
}
