// Many copies of a few shapes. The graphics card draws all copies of a shape at once, so thousands of leaves and boards cost little.
import { type BufferGeometry, Color, Euler, Group, InstancedMesh, type Material, Matrix4, Quaternion, Vector3 } from 'three';
import type { Rgb } from '../art/draw';

/** Something to be copied. The shapes live as long as the page, so they are never disposed of. */
export interface Shape { geometry: BufferGeometry; material: Material; castShadow?: boolean }

/** Where a copy stands, in tiles, and how it is turned and scaled. */
export interface Place { at: [number, number, number]; size?: [number, number, number] | number; turn?: [number, number, number] }

/** A colour of the 2D drawings, made lighter or darker by the factor `f`. */
export const colour = ([r, g, b]: Rgb, f = 1): Color => {
  const part = (c: number): number => Math.min(255, Math.max(0, c * f)) / 255;
  return new Color().setRGB(part(r), part(g), part(b), 'srgb');
};

export function matrixOf({ at, size = 1, turn = [0, 0, 0] }: Place): Matrix4 {
  const scale = typeof size === 'number' ? new Vector3(size, size, size) : new Vector3(...size);
  return new Matrix4().compose(new Vector3(...at), new Quaternion().setFromEuler(new Euler(...turn, 'YXZ')), scale);
}

export class Batch {
  private copies = new Map<Shape, { matrix: Matrix4; colour: Color }[]>();

  add(shape: Shape, place: Place, rgb: Rgb, light = 1): void {
    const list = this.copies.get(shape) ?? [];
    if (!list.length) this.copies.set(shape, list);
    list.push({ matrix: matrixOf(place), colour: colour(rgb, light) });
  }

  build(): Group {
    const group = new Group();
    for (const [shape, list] of this.copies) {
      const mesh = new InstancedMesh(shape.geometry, shape.material, list.length);
      list.forEach((c, i) => { mesh.setMatrixAt(i, c.matrix); mesh.setColorAt(i, c.colour); });
      mesh.castShadow = shape.castShadow ?? true;
      mesh.receiveShadow = true;
      group.add(mesh);
    }
    return group;
  }
}

/** Frees the memory of the copies, but not of their shapes. */
export function disposeBatch(group: Group): void {
  for (const mesh of group.children) if (mesh instanceof InstancedMesh) mesh.dispose();
}
