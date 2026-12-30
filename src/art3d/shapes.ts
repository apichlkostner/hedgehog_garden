// The shapes and materials of the garden's models. They live as long as the page.
import {
  BoxGeometry, BufferGeometry, CircleGeometry, CylinderGeometry, DoubleSide, Float32BufferAttribute, IcosahedronGeometry, LatheGeometry, MeshLambertMaterial,
  type MeshLambertMaterialParameters, Vector2,
} from 'three';
import type { Shape } from './batch';

export type Point = [number, number, number];

/** How much snow or frost lies on everything that faces the sky, 0 to 1. One value for all materials of the garden. */
export const snowCover = { value: 0 };

/**
 * A material on which snow can lie. So no model needs a winter version. `upright`: the light falls on both sides as the normals say,
 * while three.js turns them round for the back of a surface.
 */
function snowy(parameters: MeshLambertMaterialParameters = {}, upright = false): MeshLambertMaterial {
  const material = new MeshLambertMaterial(parameters);
  material.onBeforeCompile = (shader) => {
    shader.uniforms.snowCover = snowCover;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float vFacesUp;')
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
        vec3 facing = objectNormal;
        #ifdef USE_INSTANCING
          facing = mat3(instanceMatrix) * facing;
        #endif
        vFacesUp = normalize(mat3(modelMatrix) * facing).y;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vFacesUp;\nuniform float snowCover;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.88, 0.92, 0.98), smoothstep(0.3, 0.75, abs(vFacesUp)) * snowCover);`);
    if (upright) shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>', `
        float faceDirection = 1.0;
        vec3 normal = normalize(vNormal);
        vec3 nonPerturbedNormal = normal;`);
  };
  material.customProgramCacheKey = () => `snowy ${upright}`;
  return material;
}

/** Triangles, three points each, with a normal for each triangle. */
export function triangles(...points: Point[]): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(points.flat(), 3));
  geometry.computeVertexNormals();
  return geometry;
}

const plain = snowy(), twoSided = snowy({ side: DoubleSide }), blades = snowy({ side: DoubleSide }, true);
/** For what lies in a pit, out of the snow. */
const sheltered = new MeshLambertMaterial();

/** One tile wide, with its middle at the origin. */
export const BOX: Shape = { geometry: new BoxGeometry(1, 1, 1), material: plain };
export const PIT_BOX: Shape = { geometry: BOX.geometry, material: sheltered };
/** Too small for a shadow worth its price. */
export const CHIP: Shape = { geometry: BOX.geometry, material: plain, castShadow: false };
/** Radius 1. */
export const LUMP: Shape = { geometry: new IcosahedronGeometry(1, 2), material: plain };
/** Under leaves, so it can be coarse: a full garden has hundreds. */
export const CORE: Shape = { geometry: new IcosahedronGeometry(1, 1), material: plain };
export const BALL: Shape = { geometry: CORE.geometry, material: plain, castShadow: false };
/** Lies along x: radius 1 and 1 long. */
export const LOG: Shape = { geometry: new CylinderGeometry(1, 1, 1, 14).rotateZ(Math.PI / 2), material: plain };
export const STEM: Shape = { geometry: new CylinderGeometry(1, 1, 1, 4).translate(0, 0.5, 0), material: plain, castShadow: false };
/** Lies on the ground, radius 1. */
export const DISC: Shape = { geometry: new CircleGeometry(1, 24).rotateX(-Math.PI / 2), material: plain, castShadow: false };
/** The upright half disc of a doorway, facing forwards. */
export const ARCH: Shape = { geometry: new CircleGeometry(1, 16, 0, Math.PI), material: plain, castShadow: false };
/** A round dish, radius 1 and 1 high, open at the top. */
export const DISH: Shape = {
  geometry: new LatheGeometry([[0, 0], [0.72, 0], [0.96, 0.85], [1, 1], [0.86, 1], [0.66, 0.3], [0, 0.25]].map(([r, h]) => new Vector2(r, h)), 24),
  material: twoSided,
};
/** The wall under a gable, with its foot at the origin: 1 wide, 1 high and 1 deep. */
export const GABLE: Shape = {
  geometry: triangles([-0.5, 0, 0.5], [0.5, 0, 0.5], [0, 1, 0.5], [0.5, 0, -0.5], [-0.5, 0, -0.5], [0, 1, -0.5]), material: plain,
};
/** A leaf with its stem end at the origin and a fold along the middle, pointing up. */
export const LEAF: Shape = {
  geometry: triangles([0, 0, 0], [0.32, 0.5, 0.12], [0, 1, 0], [0, 0, 0], [0, 1, 0], [-0.32, 0.5, 0.12]), material: twoSided, castShadow: false,
};
/** Three blades. Their normals point up, so that a tuft is as bright as the lawn around it. */
export const TUFT: Shape = {
  geometry: triangles(
    [-0.05, 0, 0], [0.05, 0, 0], [0.04, 1, 0.1], [-0.12, 0, 0.05], [-0.03, 0, 0.05], [-0.25, 0.75, 0.1], [0.03, 0, 0.05], [0.12, 0, 0.05], [0.3, 0.8, 0],
  ), material: blades, castShadow: false,
};
TUFT.geometry.setAttribute('normal', new Float32BufferAttribute(Array.from({ length: 9 }, () => [0, 1, 0]).flat(), 3));

/** `n` petals around the origin, radius 1, bent up by `cup` at their tips. */
function petals(n: number, width: number, cup: number): BufferGeometry {
  const points: Point[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, at = (turn: number, d: number, h: number): Point => [Math.cos(a + turn) * d, h, Math.sin(a + turn) * d];
    const middle: Point = [0, 0, 0], left = at(-width, 0.7, cup * 0.6), right = at(width, 0.7, cup * 0.6), tip = at(0, 1, cup);
    points.push(middle, right, left, left, right, tip);
  }
  return triangles(...points);
}
export const RAYS: Shape = { geometry: petals(9, 0.3, 0.12), material: twoSided, castShadow: false };
export const CUP: Shape = { geometry: petals(5, 0.6, 0.75), material: twoSided, castShadow: false };
