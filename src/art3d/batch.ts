// Many copies of a few shapes. The graphics card draws all copies of a shape at once, so thousands of leaves and boards cost little.
import {
  type BufferGeometry,
  Color,
  Euler,
  Group,
  InstancedBufferAttribute,
  InstancedMesh,
  type Material,
  Matrix4,
  Quaternion,
  Vector3,
} from 'three';
import type { Rgb } from '../art/draw';

/** Something to be copied. The shapes live as long as the page, so they are never disposed of.
 * `order`: for transparent ones, when they are drawn; see `renderOrder` of Three.js. */
export interface Shape {
  geometry: BufferGeometry;
  material: Material;
  castShadow?: boolean;
  order?: number;
  /** What is drawn at the simple quality in its place: the same shape without relief and shine. */
  simple?: Shape;
}

/** Where a copy stands, in tiles, and how it is turned and scaled. */
export interface Place {
  at: [number, number, number];
  size?: [number, number, number] | number;
  turn?: [number, number, number];
}

/** A colour of the 2D drawings, made lighter or darker by the factor `f`. */
export const colour = ([r, g, b]: Rgb, f = 1): Color => {
  const part = (c: number): number => Math.min(255, Math.max(0, c * f)) / 255;
  return new Color().setRGB(part(r), part(g), part(b), 'srgb');
};

export function matrixOf({ at, size = 1, turn = [0, 0, 0] }: Place): Matrix4 {
  const scale = typeof size === 'number' ? new Vector3(size, size, size) : new Vector3(...size);
  return new Matrix4().compose(new Vector3(...at), new Quaternion().setFromEuler(new Euler(...turn, 'YXZ')), scale);
}

/** The copies of one shape, 16 numbers for each matrix and 3 for each colour. */
interface Copies {
  matrices: number[];
  colours: number[];
}

export class Batch {
  private copies = new Map<Shape, Copies[]>();

  add(shape: Shape, place: Place, rgb: Rgb, light = 1): void {
    let lists = this.copies.get(shape);
    if (!lists) this.copies.set(shape, (lists = [{ matrices: [], colours: [] }]));
    const c = colour(rgb, light);
    lists[0].matrices.push(...matrixOf(place).elements);
    lists[0].colours.push(c.r, c.g, c.b);
  }

  /** Takes over all copies of another batch, which must not change any more. */
  append(other: Batch): void {
    for (const [shape, lists] of other.copies) {
      const own = this.copies.get(shape);
      if (own) own.push(...lists);
      else this.copies.set(shape, [{ matrices: [], colours: [] }, ...lists]);
    }
  }

  /** `fine`: with relief and shine. Without, shapes that then look the same become one, which saves the graphics card work. */
  build(fine: boolean): Group {
    const group = new Group();
    const drawn = new Map<Shape, Copies[]>();
    for (const [shape, lists] of this.copies) {
      const as = fine ? shape : (shape.simple ?? shape);
      drawn.set(as, [...(drawn.get(as) ?? []), ...lists]);
    }
    for (const [shape, lists] of drawn) {
      const count = lists.reduce((sum, l) => sum + l.colours.length / 3, 0);
      const mesh = new InstancedMesh(shape.geometry, shape.material, count);
      const colours = new Float32Array(count * 3);
      let at = 0;
      for (const l of lists) {
        mesh.instanceMatrix.array.set(l.matrices, at * 16);
        colours.set(l.colours, at * 3);
        at += l.colours.length / 3;
      }
      mesh.instanceColor = new InstancedBufferAttribute(colours, 3);
      mesh.castShadow = shape.castShadow ?? true;
      mesh.receiveShadow = true;
      mesh.renderOrder = shape.order ?? 0;
      group.add(mesh);
    }
    return group;
  }
}

/** Frees the memory of the copies, but not of their shapes. */
export function disposeBatch(group: Group): void {
  for (const mesh of group.children) if (mesh instanceof InstancedMesh) mesh.dispose();
}
