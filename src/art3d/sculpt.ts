// Models put together from simple shapes into one, with a colour for each part. One shape is one call to the graphics card, however
// many parts it has. Units and directions are those of hedgehog-art.ts: garden pixels, standing on y = 0 and looking along +x.
import {
  BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  Float32BufferAttribute,
  IcosahedronGeometry,
  InstancedMesh,
  type Material,
  MeshLambertMaterial,
  BoxGeometry,
} from 'three';
import { type Place, colour, matrixOf } from './batch';
import { addClouds } from './clouds3d';
import type { Rgb } from '../art/draw';
import type { Tone } from '../art/hedgehog-look';

/** Radius 1, or for the box 1 on each side. Cone and rod stand on the origin and are 1 high. */
const PARTS = {
  ball: new IcosahedronGeometry(1, 2),
  box: new BoxGeometry(1, 1, 1),
  cone: new ConeGeometry(1, 1, 10).translate(0, 0.5, 0),
  rod: new CylinderGeometry(1, 1, 1, 8).translate(0, 0.5, 0),
};

/** Its colours are in the shape. */
export const sculpted = new MeshLambertMaterial({ vertexColors: true, side: DoubleSide });
sculpted.onBeforeCompile = addClouds;

/** How much the hedgehogs shine by themselves, so that they are easy to see at night. */
export const hedgehogGlow = { value: 0 };
const glowing: Material['onBeforeCompile'] = (shader) => {
  addClouds(shader);
  shader.uniforms.hedgehogGlow = hedgehogGlow;
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nuniform float hedgehogGlow;')
    .replace(
      '#include <emissivemap_fragment>',
      '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * hedgehogGlow;',
    );
};

/** `tint` is multiplied with the colours in the shape: above 1 it makes them lighter, and black eyes stay black. */
function skin(...tint: Rgb): MeshLambertMaterial {
  const material = sculpted.clone();
  material.color.setRGB(...tint);
  material.onBeforeCompile = glowing;
  return material;
}
export const HEDGEHOG_SKINS: Record<Tone, MeshLambertMaterial> = {
  dark: skin(0.62, 0.56, 0.52),
  usual: skin(1, 1, 1),
  light: skin(1.35, 1.3, 1.2),
  blond: skin(2.6, 2.7, 2.7),
};

export class Sculpt {
  private positions: number[] = [];
  private normals: number[] = [];
  private colours: number[] = [];

  add(part: keyof typeof PARTS, place: Place, rgb: Rgb, light = 1): this {
    return this.shape(PARTS[part], place, rgb, light);
  }

  /** Any other shape. */
  shape(geometry: BufferGeometry, place: Place, rgb: Rgb, light = 1): this {
    const shape = geometry.index ? geometry.toNonIndexed() : geometry.clone();
    const c = colour(rgb, light);
    shape.applyMatrix4(matrixOf(place));
    const p = shape.getAttribute('position');
    const n = shape.getAttribute('normal');
    for (let i = 0; i < p.count; i++) {
      this.positions.push(p.getX(i), p.getY(i), p.getZ(i));
      this.normals.push(n.getX(i), n.getY(i), n.getZ(i));
      this.colours.push(c.r, c.g, c.b);
    }
    return this;
  }

  /** The same on the left and on the right (z and -z). */
  pair(part: keyof typeof PARTS, place: Place, rgb: Rgb, light = 1): this {
    const [x, y, z] = place.at;
    const [rx, ry, rz] = place.turn ?? [0, 0, 0];
    this.add(part, place, rgb, light);
    return this.add(part, { ...place, at: [x, y, -z], turn: [-rx, -ry, rz] }, rgb, light);
  }

  build(): BufferGeometry {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute('normal', new Float32BufferAttribute(this.normals, 3));
    geometry.setAttribute('color', new Float32BufferAttribute(this.colours, 3));
    return geometry;
  }
}

const WHITE = new Color(1, 1, 1);

/** Many copies of a small thing that are placed anew in every frame. */
export class Swarm {
  readonly mesh: InstancedMesh;

  constructor(
    geometry: BufferGeometry,
    private max: number,
    castShadow = false,
  ) {
    this.mesh = new InstancedMesh(geometry, sculpted, max);
    this.mesh.setColorAt(0, WHITE); // before the first picture, or its colours would never be used
    this.mesh.castShadow = castShadow;
    this.mesh.frustumCulled = false; // it would keep the bounds of the first frame
    this.clear();
  }

  clear(): void {
    this.mesh.count = 0;
    this.mesh.visible = false;
  }

  put(place: Place, tint = WHITE): void {
    const { mesh } = this;
    if (mesh.count >= this.max) return;
    mesh.setMatrixAt(mesh.count, matrixOf(place));
    mesh.setColorAt(mesh.count, tint);
    mesh.count++;
    mesh.visible = true;
    mesh.instanceMatrix.needsUpdate = mesh.instanceColor!.needsUpdate = true;
  }
}
