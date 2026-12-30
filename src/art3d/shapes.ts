// The shapes and materials of the garden's models. They live as long as the page.
import {
  BoxGeometry, BufferGeometry, CircleGeometry, CylinderGeometry, DoubleSide, Float32BufferAttribute, IcosahedronGeometry, LatheGeometry, Mesh, MeshBasicMaterial,
  MeshLambertMaterial, MeshStandardMaterial, PlaneGeometry, type Texture, Vector2,
} from 'three';
import type { Batch, Shape } from './batch';

/** What lies in this layer is seen by the camera, but not mirrored in the water: see water3d.ts. */
export const NO_MIRROR_LAYER = 1;

/**
 * What is transparent is drawn in this order, and all else after it. A dark patch at the bank reaches over the water: drawn first, it is covered
 * by it.
 */
const SHADE_ORDER = -2;
export const WATER_ORDER = -1;

export type Point = [number, number, number];

/** How much snow or frost lies on everything that faces the sky, 0 to 1. One value for all materials of the garden. */
export const snowCover = { value: 0 };

/**
 * A material on which snow can lie. So no model needs a winter version. `upright`: the light falls on both sides as the normals say,
 * while three.js turns them round for the back of a surface.
 */
function snowy<M extends MeshLambertMaterial | MeshStandardMaterial>(material: M, upright = false): M {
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
        float covered = smoothstep(0.3, 0.75, abs(vFacesUp)) * snowCover;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.88, 0.92, 0.98), covered);`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
        metalnessFactor *= 1.0 - covered;
        roughnessFactor = mix(roughnessFactor, 0.9, covered);`);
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

// Leaves, wood, plaster and lawn are matt. A material that can shine would look the same on them, but take the graphics card much longer.
const plain = snowy(new MeshLambertMaterial()), twoSided = snowy(new MeshLambertMaterial({ side: DoubleSide }));
const blades = snowy(new MeshLambertMaterial({ side: DoubleSide }), true);
/** For what lies in a pit, out of the snow. */
const sheltered = new MeshLambertMaterial();

// What shines, and mirrors the sky.
const wet = snowy(new MeshStandardMaterial({ roughness: 0.28 })), steel = snowy(new MeshStandardMaterial({ roughness: 0.35, metalness: 0.85 }));
const pane = (): MeshStandardMaterial => snowy(new MeshStandardMaterial({ roughness: 0.1, metalness: 0.7, emissive: '#ffa64d', emissiveIntensity: 0 }));
/** The glass of windows: dark all night, or with a light behind it that goes out early or late. */
const glass = { dark: pane(), early: pane(), late: pane() };
export type Window = keyof typeof glass;
export const ice = new MeshStandardMaterial({ roughness: 0.3, metalness: 0.15, transparent: true, opacity: 0.95 });

/** The sky that is mirrored in glass, steel, ice and wet stones. */
export function mirrorSky(sky: Texture): void {
  for (const material of [wet, steel, ice, ...Object.values(glass)]) {
    if (!material.envMap) material.needsUpdate = true;
    material.envMap = sky;
  }
}

/** How bright the light behind a window is, 0 to 1. */
export function lightWindow(window: Window, light: number): void { glass[window].emissiveIntensity = light * 2.2; }

/** One tile wide, with its middle at the origin. */
export const BOX: Shape = { geometry: new BoxGeometry(1, 1, 1), material: plain };
export const PIT_BOX: Shape = { geometry: BOX.geometry, material: sheltered };
/** Too small for a shadow worth its price. */
export const CHIP: Shape = { geometry: BOX.geometry, material: plain, castShadow: false };
export const STEEL_BOX: Shape = { geometry: BOX.geometry, material: steel };
const panes = (geometry: BufferGeometry): Record<Window, Shape> => {
  const shape = (window: Window): Shape => ({ geometry, material: glass[window], castShadow: false });
  return { dark: shape('dark'), early: shape('early'), late: shape('late') };
};
/** Window panes: one as thick as a box, and a flat one that faces forwards, for the many windows of the village. */
export const PANE = panes(BOX.geometry);
export const FLAT_PANE = panes(new PlaneGeometry(1, 1));
/** Radius 1. */
export const LUMP: Shape = { geometry: new IcosahedronGeometry(1, 2), material: plain };
/** Under leaves, so it can be coarse: a full garden has hundreds. */
export const CORE: Shape = { geometry: new IcosahedronGeometry(1, 1), material: plain };
/** A stone at the water. */
export const WET_STONE: Shape = { geometry: CORE.geometry, material: wet };
export const BALL: Shape = { geometry: CORE.geometry, material: plain, castShadow: false };
/** Lies along x: radius 1 and 1 long. */
export const LOG: Shape = { geometry: new CylinderGeometry(1, 1, 1, 14).rotateZ(Math.PI / 2), material: plain };
export const STEM: Shape = { geometry: new CylinderGeometry(1, 1, 1, 4).translate(0, 0.5, 0), material: plain, castShadow: false };
/** Lies on the ground, radius 1. */
export const DISC: Shape = { geometry: new CircleGeometry(1, 24).rotateX(-Math.PI / 2), material: plain, castShadow: false };
/** The water in a bowl. */
export const POOL: Shape = { geometry: DISC.geometry, material: glass.dark, castShadow: false };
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

/** A soft dark patch, radius 1: `[radius, opacity]` from the middle to the rim. */
const SOFT = [[0, 0.5], [0.42, 0.34], [0.74, 0.1], [1, 0]] as const;
function patch(): BufferGeometry {
  const points: number[] = [], colours: number[] = [], around = 9;
  for (let ring = 1; ring < SOFT.length; ring++) for (let i = 0; i < around; i++) {
    const at = (k: number, turn: number): void => {
      const [r, dark] = SOFT[k], a = (turn / around) * Math.PI * 2;
      points.push(Math.cos(a) * r, 0, -Math.sin(a) * r);
      colours.push(0.004, 0.009, 0.006, dark);
    };
    at(ring - 1, i); at(ring, i); at(ring, i + 1);
    if (ring > 1) { at(ring - 1, i); at(ring, i + 1); at(ring - 1, i + 1); }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(points, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(colours, 4));
  return geometry;
}
/** Where something touches the ground, little light gets in. The shadow of the sun alone would let it float. */
export const SHADE: Shape = { geometry: patch(), material: new MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false }), castShadow: false, order: SHADE_ORDER };
/** A single patch, for something that moves. */
export function shadeMesh(): Mesh {
  const mesh = new Mesh(SHADE.geometry, SHADE.material);
  mesh.renderOrder = SHADE_ORDER;
  return mesh;
}
/** Low enough to lie on the lawn, high enough not to flicker with it. */
export const SHADE_HEIGHT = 0.014;

/** The dark patch below something that is `width` by `depth` tiles large. */
export function shade(batch: Batch, x: number, z: number, width: number, depth: number, h = SHADE_HEIGHT): void {
  batch.add(SHADE, { at: [x, h, z], size: [width / 2, 1, depth / 2] }, [255, 255, 255]);
}
