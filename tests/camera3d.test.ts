// The camera of the 3D view: what lies under the mouse, and what can be seen.
import { describe, expect, it } from 'vitest';
import { H, W } from '../src/model/garden';
import { GardenCamera } from '../src/art3d/camera';
import { Vector3 } from 'three';

/** Where a place on the ground is in the picture, from -1 to 1. */
const seenAt = (c: GardenCamera, x: number, z: number): Vector3 => new Vector3(x, 0, z).project(c.camera);
const corners = [[0, 0], [W, 0], [0, H], [W, H]];

describe('the camera of the 3D view', () => {
  it('finds the tile that is seen under a point, however it is turned and zoomed', () => {
    const c = new GardenCamera();
    for (const change of [() => {}, () => c.orbit(30, 0), () => c.orbit(-70, 20), () => c.zoomAt(2.5, 0.3, -0.4)]) {
      change();
      for (const [x, z] of [[0.5, 0.5], [16, 10], [31.5, 19.5], [4.25, 17.75]]) {
        const p = seenAt(c, x, z), ground = c.groundAt(p.x, p.y)!;
        expect(ground.x).toBeCloseTo(x, 4);
        expect(ground.z).toBeCloseTo(z, 4);
      }
    }
  });

  it('shows the whole garden at first, and from every side', () => {
    const c = new GardenCamera();
    for (const [turn, tilt] of [[0, 0], [50, -40], [-100, 0], [50, 90]]) {
      c.orbit(turn, tilt);
      for (const [x, z] of corners) {
        const p = seenAt(c, x, z);
        expect(Math.max(Math.abs(p.x), Math.abs(p.y))).toBeLessThanOrEqual(1);
      }
    }
  });

  it('keeps the place under the mouse when it zooms in', () => {
    const c = new GardenCamera(), before = c.groundAt(0.4, 0.2)!;
    c.zoomAt(2, 0.4, 0.2);
    const after = c.groundAt(0.4, 0.2)!;
    expect(after.distanceTo(before)).toBeLessThan(0.3);
  });

  it('shows the whole garden again when it is zoomed out', () => {
    const c = new GardenCamera(), before = seenAt(c, 0, 0);
    c.zoomAt(4, -0.8, 0.7);
    c.zoomAt(0.01, 0.5, -0.5);
    expect(seenAt(c, 0, 0).distanceTo(before)).toBeLessThan(1e-6);
  });
});
