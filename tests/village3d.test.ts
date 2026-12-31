// The village around the garden in the 3D view: that it can be built, stays cheap and never hides the garden.
import { Box3, type Group, type InstancedMesh, Matrix4 } from 'three';
import { DRY_LOOKS, MONTH_LOOKS, THAW_LOOK, WINTER_LOOK } from '../src/art/season-art';
import { H, W } from '../src/model/garden';
import { buildVillage, disposeVillage } from '../src/art3d/village3d';
import { describe, expect, it, vi } from 'vitest';

// The dark patches are painted on a canvas. Here nobody looks at them, so anything can be called on it.
const anything: unknown = new Proxy(() => {}, { get: () => anything, apply: () => anything, set: () => true });
vi.stubGlobal('document', { createElement: () => ({ getContext: () => anything }) });

/** The roofs of the houses, ours too, reach this far to the front. */
const EAVES = 1.4;
const LOOKS = [...MONTH_LOOKS, ...DRY_LOOKS, WINTER_LOOK, THAW_LOOK];
const meshes = (group: Group): InstancedMesh[] => group.children as InstancedMesh[];

/** The space that each copy of each shape takes up. */
function* boxes(group: Group): Generator<Box3> {
  const m = new Matrix4();
  for (const mesh of meshes(group)) {
    mesh.geometry.computeBoundingBox();
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, m);
      yield mesh.geometry.boundingBox!.clone().applyMatrix4(m);
    }
  }
}

describe('the village around the garden', () => {
  it('stays low beside the garden and in front of it, and out of the garden, in every month', () => {
    for (const look of LOOKS) {
      const group = buildVillage(look, true);
      let highest = 0;
      let inside = 0;
      let wrong = 0;
      for (const { min, max } of boxes(group)) {
        if (![...min.toArray(), ...max.toArray()].every(Number.isFinite)) wrong++;
        if (max.z > EAVES) highest = Math.max(highest, max.y);
        if (max.x > 1 && min.x < W - 1 && max.z > 1 && min.z < H - 1) inside++;
      }
      expect(wrong).toBe(0);
      expect(highest).toBeLessThan(1.2);
      expect(inside).toBe(0);
      disposeVillage(group);
    }
  });

  it('is cheap to draw and casts no shadows', () => {
    for (const look of LOOKS)
      for (const fine of [true, false]) {
        const all = meshes(buildVillage(look, fine));
        const triangles = all.reduce(
          (sum, m) => sum + (m.count * (m.geometry.index ?? m.geometry.getAttribute('position')).count) / 3,
          0,
        );
        // One for each shape and surface; three of them are windows: dark, and lit early or late.
        expect(all.length).toBeLessThanOrEqual(fine ? 25 : 15);
        expect(triangles).toBeLessThanOrEqual(45_000);
        expect(all.some((m) => m.castShadow)).toBe(false);
      }
  });

  it('looks the same every time', () => {
    const numbers = (): number[][] =>
      meshes(buildVillage(MONTH_LOOKS[0], true)).map((m) => [...m.instanceMatrix.array, ...m.instanceColor!.array]);
    expect(numbers()).toEqual(numbers());
  });
});
