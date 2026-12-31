// The shapes and materials of the garden's models. They live as long as the page.
import {
  BoxGeometry,
  BufferGeometry,
  CircleGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  Float32BufferAttribute,
  IcosahedronGeometry,
  LatheGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  type Texture,
  Vector2,
} from 'three';
import { addClouds } from './clouds3d';
import { addWind } from './wind3d';
import type { Batch, Shape } from './batch';
import { SURFACES, type SurfaceKind, addRelief, freeRelief } from './relief';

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

/** How wet everything is that soaks in the rain, 0 to 1, and the colours of the sky that it mirrors then. */
const wetness = { value: 0 };
const wetHorizon = { value: new Color() };
const wetZenith = { value: new Color() };
export function soak(amount: number, horizon: Color, zenith: Color): void {
  wetness.value = amount;
  wetHorizon.value.copy(horizon);
  wetZenith.value.copy(zenith);
}

/**
 * `upright`: the light falls on both sides as the normals say, while three.js turns them round for the back of a surface.
 * `rain`: what it does to the surface. A matt one only gets darker, one with relief also shines where water stays.
 */
interface Dress {
  upright?: boolean;
  relief?: SurfaceKind;
  rain?: 'darkens' | 'shines';
  wind?: boolean;
}

/**
 * Rain on a surface: most of it on what faces up. It goes into the shader before the snow, which covers it.
 * - All get darker. A surface with relief gets deeper colours too, the darker the more, as wood and stone do.
 * - Only there water also stays as a film that shines: in patches and in the hollows of the relief, never all over, or it would look like plastic.
 *   The film mirrors the sky, which is computed instead of taken from its picture, as in water3d.ts: that costs little, and the material stays the
 *   same in all weathers. The patches are those of the picture of the clouds, only much smaller: see `addClouds()`, which every material here has.
 */
function wettable(
  shader: { fragmentShader: string; uniforms: Record<string, { value: unknown }> },
  rain: 'darkens' | 'shines',
  relief?: SurfaceKind,
): void {
  Object.assign(shader.uniforms, {
    wetness,
    wetHorizon,
    wetZenith,
    wetFilm: { value: relief ? SURFACES[relief].wet : 0 },
  });
  shader.fragmentShader = shader.fragmentShader
    .replace(
      '#include <common>',
      '#include <common>\nuniform float wetness;\nuniform float wetFilm;\nuniform vec3 wetHorizon, wetZenith;',
    )
    .replace(
      '#include <color_fragment>',
      `float soaked = wetness * mix(0.35, 1.0, smoothstep(0.0, 0.6, vFacesUp)) * (1.0 - covered);
      #include <color_fragment>
      ${rain === 'darkens' ? 'diffuseColor.rgb *= 1.0 - 0.18 * soaked;' : 'diffuseColor.rgb = pow(max(diffuseColor.rgb, vec3(0.0)), vec3(1.0 + 0.32 * soaked)) * (1.0 - 0.1 * soaked);'}`,
    );
  if (rain === 'darkens') return;
  shader.fragmentShader = shader.fragmentShader
    .replace(
      '#include <metalnessmap_fragment>',
      `#include <metalnessmap_fragment>
      float patches = texture2D(clouds, vBelowClouds * 0.13).r * 0.6 + texture2D(clouds, vBelowClouds.yx * 0.031).r * 0.4;
      float film = soaked * wetFilm * smoothstep(0.44, 0.6, patches + (0.5 - surface.b) * 0.25);
      roughnessFactor = mix(roughnessFactor, 0.25, film);`,
    )
    .replace(
      '#include <opaque_fragment>',
      `vec3 toEye = normalize(vViewPosition), level = normalize(mix(normal, nonPerturbedNormal, 0.8)); // water lies level on the relief
      float wetUp = transformDirectionByInverseViewMatrix(reflect(-toEye, level), viewMatrix).y;
      float mirrored = 0.03 + 0.8 * pow(1.0 - max(dot(level, toEye), 0.0), 4.0);
      outgoingLight = mix(outgoingLight, mix(wetHorizon, wetZenith, pow(max(wetUp, 0.0), 0.6)), mirrored * film * smoothstep(-0.1, 0.2, wetUp));
      #include <opaque_fragment>`,
    );
}

/** A material on which snow can lie, with or without a relief. So no model needs a winter version. */
function snowy<M extends MeshLambertMaterial | MeshStandardMaterial>(
  material: M,
  { upright = false, relief, rain, wind = false }: Dress = {},
): M {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.snowCover = snowCover;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float vFacesUp;')
      .replace(
        '#include <beginnormal_vertex>',
        `#include <beginnormal_vertex>
        vec3 facing = objectNormal;
        #ifdef USE_INSTANCING
          facing = mat3(instanceMatrix) * facing;
        #endif
        vFacesUp = normalize(mat3(modelMatrix) * facing).y;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vFacesUp;\nuniform float snowCover;')
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        float covered = smoothstep(0.3, 0.75, abs(vFacesUp)) * snowCover;`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.88, 0.92, 0.98), covered);`,
      )
      .replace(
        '#include <metalnessmap_fragment>',
        `#include <metalnessmap_fragment>
        metalnessFactor *= 1.0 - covered;
        roughnessFactor = mix(roughnessFactor, 0.9, covered);`,
      );
    if (upright)
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <normal_fragment_begin>',
        `
        float faceDirection = 1.0;
        vec3 normal = normalize(vNormal);
        vec3 nonPerturbedNormal = normal;`,
      );
    // At last, so that their colours come before the snow, and the relief before the rain.
    if (rain) wettable(shader, rain, relief);
    if (relief) addRelief(shader, relief);
    addClouds(shader);
    if (wind) addWind(shader);
  };
  material.customProgramCacheKey = () => `snowy ${upright} ${!!relief} ${rain} ${wind}`;
  return material;
}

/** A surface with relief and a shine of its own, for the high quality. */
const surface = (relief: SurfaceKind, wind = false): MeshStandardMaterial =>
  snowy(new MeshStandardMaterial({ roughness: SURFACES[relief].rough }), { relief, rain: 'shines', wind });

/** A relief on what doesn't turn white by itself. `covered`: how much of it the snow fills, as a term of the shader. */
function carved<M extends MeshLambertMaterial | MeshStandardMaterial>(
  material: M,
  relief: SurfaceKind,
  covered: 'snowCover' | '0.0',
): M {
  material.onBeforeCompile = (shader) => {
    addRelief(shader, relief);
    addClouds(shader);
    shader.uniforms.snowCover = snowCover;
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <common>',
      `#include <common>\nuniform float snowCover;\n#define covered ${covered}`,
    );
  };
  material.customProgramCacheKey = () => `carved ${covered}`;
  return material;
}

/** The lawn. Its picture turns white in winter. It is the largest surface, so it stays matt, which is cheap. */
export function lawnMaterial(map: Texture, fine: boolean, color = 0xffffff): MeshLambertMaterial {
  const material = new MeshLambertMaterial({ map, color, side: DoubleSide });
  if (fine) return carved(material, 'lawn', 'snowCover');
  material.onBeforeCompile = addClouds;
  return material;
}

/** Triangles, three points each, with a normal for each triangle. */
export function triangles(...points: Point[]): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(points.flat(), 3));
  geometry.computeVertexNormals();
  return geometry;
}

// Matt: all of the simple quality, and at the high one what is too small or too far away for a relief. A material that can shine takes the
// graphics card much longer.
const plain = snowy(new MeshLambertMaterial(), { rain: 'darkens' });
const twoSided = snowy(new MeshLambertMaterial({ side: DoubleSide }));
const blades = snowy(new MeshLambertMaterial({ side: DoubleSide }), { upright: true });
/** For what lies in a pit, out of the snow. */
const sheltered = new MeshLambertMaterial();
sheltered.onBeforeCompile = addClouds;

// What shines, and mirrors the sky.
const wet = snowy(new MeshStandardMaterial({ roughness: 0.28 }));
const wetStone = snowy(new MeshStandardMaterial({ roughness: 0.28 }), { relief: 'stone' });
const steel = snowy(new MeshStandardMaterial({ roughness: 0.35, metalness: 0.85 }));
const pane = (): MeshStandardMaterial =>
  snowy(new MeshStandardMaterial({ roughness: 0.1, metalness: 0.7, emissive: '#ffa64d', emissiveIntensity: 0 }));
/** The glass of windows: dark all night, or with a light behind it that goes out early or late. */
const glass = { dark: pane(), early: pane(), late: pane() };
export type Window = keyof typeof glass;
export const ice = new MeshStandardMaterial({ roughness: 0.3, metalness: 0.15, transparent: true, opacity: 0.95 });

/** The sky that is mirrored in glass, steel, ice and wet stones. */
export function mirrorSky(sky: Texture): void {
  for (const material of [wet, wetStone, steel, ice, ...Object.values(glass)]) {
    if (!material.envMap) material.needsUpdate = true;
    material.envMap = sky;
  }
}

/** How bright the light behind a window is, 0 to 1. */
export function lightWindow(window: Window, light: number): void {
  glass[window].emissiveIntensity = light * 2.2;
}

/** The materials that only the high quality needs. */
const fineOnly = new Set<MeshStandardMaterial>();
/** A shape of another surface, which is matt again at the simple quality. */
function made(simple: Shape, material: MeshStandardMaterial): Shape {
  fineOnly.add(material);
  return { ...simple, material, simple };
}
/** Frees what the graphics card keeps for the high quality, once nothing is drawn with it any more. */
export function freeSurfaces(): void {
  for (const material of fineOnly) material.dispose();
  freeRelief();
}
const [wood, shingle, bark, rings, plaster, concrete, stone, roof, clay, earth, gravel] = (
  ['wood', 'shingle', 'bark', 'rings', 'plaster', 'concrete', 'stone', 'roof', 'clay', 'earth', 'gravel'] as const
).map((kind) => surface(kind));
shingle.color.setScalar(2.2); // bleached by the weather: in the shade, their grain would be lost in the dark
/** The skin of a fresh leaf: a slight shine, as of wax. */
const waxy = snowy(new MeshStandardMaterial({ side: DoubleSide, roughness: 0.55 }));

/** One tile wide, with its middle at the origin. */
export const BOX: Shape = { geometry: new BoxGeometry(1, 1, 1), material: plain };
export const PIT_BOX: Shape = { geometry: BOX.geometry, material: sheltered };
/** Too small for a shadow worth its price. */
export const CHIP: Shape = { geometry: BOX.geometry, material: plain, castShadow: false };
export const WOOD_BOX = made(BOX, wood);
export const SHINGLE_BOX = made(BOX, shingle);
export const WOOD_CHIP = made(CHIP, wood);
export const PLASTER_BOX = made(BOX, plaster);
export const CONCRETE_BOX = made(BOX, concrete);
export const CONCRETE_CHIP = made(CHIP, concrete);
export const CONCRETE_PIT = made(
  PIT_BOX,
  carved(new MeshStandardMaterial({ roughness: SURFACES.concrete.rough }), 'concrete', '0.0'),
);
export const STONE_BOX = made(BOX, stone);
export const CLAY_BOX = made(BOX, clay);
export const ROOF_BOX = made(BOX, roof);
export const EARTH_BOX = made(BOX, earth);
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
export const EARTH_LUMP = made(LUMP, earth);
/** Coarse, for small things, and under the leaves of shrubs, of which a full garden has hundreds. */
export const CORE: Shape = { geometry: new IcosahedronGeometry(1, 1), material: plain };
/** A stone at the water. */
export const WET_STONE = made({ geometry: CORE.geometry, material: wet }, wetStone);
export const BALL: Shape = { geometry: CORE.geometry, material: plain, castShadow: false };
/** Lies along x: radius 1 and 1 long. */
export const LOG: Shape = { geometry: new CylinderGeometry(1, 1, 1, 14).rotateZ(Math.PI / 2), material: plain };
export const BARK_LOG = made(LOG, bark);
/** Shows the rings of the tree at its ends. */
export const CUT_LOG = made(LOG, rings);
export const STEM: Shape = {
  geometry: new CylinderGeometry(1, 1, 1, 4).translate(0, 0.5, 0),
  material: plain,
  castShadow: false,
};
/** Lies on the ground, radius 1. */
export const DISC: Shape = {
  geometry: new CircleGeometry(1, 24).rotateX(-Math.PI / 2),
  material: plain,
  castShadow: false,
};
export const EARTH_DISC = made(DISC, earth);
export const GRAVEL_DISC = made(DISC, gravel);
/** One tile of flat ground, or a strip of a roof. */
export const FLAT: Shape = { geometry: new PlaneGeometry(1, 1).rotateX(-Math.PI / 2), material: plain };
export const CONCRETE_FLAT = made(FLAT, concrete);
export const EARTH_FLAT = made(FLAT, earth);
export const GRAVEL_FLAT = made(FLAT, gravel);
export const ROOF_FLAT = made(FLAT, roof);
/** The frozen water in a dish. */
export const ICE_DISC: Shape = { geometry: DISC.geometry, material: ice, castShadow: false };
/** The upright half disc of a doorway, facing forwards. */
export const ARCH: Shape = { geometry: new CircleGeometry(1, 16, 0, Math.PI), material: plain, castShadow: false };
/** A round dish, radius 1 and 1 high, open at the top. */
export const DISH: Shape = {
  geometry: new LatheGeometry(
    [
      [0, 0],
      [0.72, 0],
      [0.96, 0.85],
      [1, 1],
      [0.86, 1],
      [0.66, 0.3],
      [0, 0.25],
    ].map(([r, h]) => new Vector2(r, h)),
    24,
  ),
  material: twoSided,
};
/** The wall under a gable, with its foot at the origin: 1 wide, 1 high and 1 deep. */
export const GABLE: Shape = {
  geometry: triangles([-0.5, 0, 0.5], [0.5, 0, 0.5], [0, 1, 0.5], [0.5, 0, -0.5], [-0.5, 0, -0.5], [0, 1, -0.5]),
  material: plain,
};
export const WOOD_GABLE = made(GABLE, wood);
export const PLASTER_GABLE = made(GABLE, plaster);
/** A leaf with its stem end at the origin and a fold along the middle, pointing up. This one is dry, or the petal of a flower. */
export const DRY_LEAF: Shape = {
  geometry: triangles([0, 0, 0], [0.32, 0.5, 0.12], [0, 1, 0], [0, 0, 0], [0, 1, 0], [-0.32, 0.5, 0.12]),
  material: twoSided,
  castShadow: false,
};
export const LEAF = made(DRY_LEAF, waxy);
/**
 * A bunch of oval leaves around the end of a twig, which points up: radius about 1. Darker inside than at the tips, and with normals that mostly
 * follow the twig, so that a shrub is shaded softly as a whole and not each leaf on its own. `round`: with four triangles per leaf instead of two.
 */
function bunch(round: boolean): BufferGeometry {
  const points: Point[] = [];
  const normals: number[] = [];
  const colours: number[] = [];
  const leaf = (yaw: number, lean: number, long: number, wide: number): void => {
    const [dx, dz] = [Math.cos(yaw), Math.sin(yaw)];
    const [out, up] = [Math.sin(lean), Math.cos(lean)];
    // `f`: how far along the leaf, `side`: how far beside its middle, which is a little lower, as a fold.
    const at = (f: number, side: number): void => {
      const bent = Math.abs(side) * 0.35 - f * f * 0.22; // the tip hangs
      points.push([dx * out * long * f - dz * side, up * long * f + bent * long, dz * out * long * f + dx * side]);
      const n = [dx * f * 0.55 - dz * side * 0.5, 1, dz * f * 0.55 + dx * side * 0.5];
      const length = Math.hypot(...n);
      normals.push(...n.map((v) => v / length));
      const light = 0.5 + 0.75 * f;
      colours.push(light, light, light);
    };
    for (const side of [-wide, wide]) {
      if (round) {
        at(0, 0);
        at(0.35, side);
        at(0.72, side * 0.85);
        at(0, 0);
        at(0.72, side * 0.85);
        at(1, 0);
      } else {
        at(0, 0);
        at(0.5, side);
        at(1, 0);
      }
    }
  };
  for (let i = 0; i < 5; i++) leaf(i * 1.2566 + (i % 2) * 0.25, 1.15 + (i % 3) * 0.14, 0.92 + (i % 2) * 0.16, 0.27);
  leaf(0.7, 0.45, 0.7, 0.24);
  const geometry = triangles(...points);
  geometry.setAttribute('normal', new Float32BufferAttribute(normals, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(colours, 3));
  return geometry;
}
/** What else moves with the leaves: the core of a shrub, its blossom and berries, and the trunks and branches of trees. */
const twigs = snowy(new MeshLambertMaterial(), { rain: 'darkens', wind: true });
export const LEAFY_CORE: Shape = { geometry: CORE.geometry, material: twigs };
export const BERRY: Shape = { geometry: BALL.geometry, material: twigs, castShadow: false };
export const TRUNK = made({ ...STEM, material: twigs }, surface('bark', true));
/** For the village, and at the simple quality everywhere. */
export const FAR_BUNCH: Shape = {
  geometry: bunch(false),
  castShadow: false,
  material: snowy(new MeshLambertMaterial({ side: DoubleSide, vertexColors: true }), { upright: true, wind: true }),
};
export const BUNCH: Shape = {
  geometry: bunch(true),
  castShadow: false,
  material: snowy(new MeshStandardMaterial({ side: DoubleSide, roughness: 0.6, vertexColors: true }), {
    upright: true,
    wind: true,
  }),
  simple: FAR_BUNCH,
};
fineOnly.add(BUNCH.material as MeshStandardMaterial);
/** Three blades. Their normals point up, so that a tuft is as bright as the lawn around it. */
export const TUFT: Shape = {
  geometry: triangles(
    [-0.05, 0, 0],
    [0.05, 0, 0],
    [0.04, 1, 0.1],
    [-0.12, 0, 0.05],
    [-0.03, 0, 0.05],
    [-0.25, 0.75, 0.1],
    [0.03, 0, 0.05],
    [0.12, 0, 0.05],
    [0.3, 0.8, 0],
  ),
  material: blades,
  castShadow: false,
};
TUFT.geometry.setAttribute('normal', new Float32BufferAttribute(Array.from({ length: 9 }, () => [0, 1, 0]).flat(), 3));

/** `n` petals around the origin, radius 1, bent up by `cup` at their tips. */
function petals(n: number, width: number, cup: number): BufferGeometry {
  const points: Point[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const at = (turn: number, d: number, h: number): Point => [Math.cos(a + turn) * d, h, Math.sin(a + turn) * d];
    const middle: Point = [0, 0, 0];
    const left = at(-width, 0.7, cup * 0.6);
    const right = at(width, 0.7, cup * 0.6);
    const tip = at(0, 1, cup);
    points.push(middle, right, left, left, right, tip);
  }
  return triangles(...points);
}
export const RAYS: Shape = { geometry: petals(9, 0.3, 0.12), material: twoSided, castShadow: false };
export const CUP: Shape = { geometry: petals(5, 0.6, 0.75), material: twoSided, castShadow: false };

/** A soft dark patch, radius 1: `[radius, opacity]` from the middle to the rim. */
const SOFT = [
  [0, 0.5],
  [0.42, 0.34],
  [0.74, 0.1],
  [1, 0],
] as const;
function patch(): BufferGeometry {
  const points: number[] = [];
  const colours: number[] = [];
  const around = 9;
  for (let ring = 1; ring < SOFT.length; ring++)
    for (let i = 0; i < around; i++) {
      const at = (k: number, turn: number): void => {
        const [r, dark] = SOFT[k];
        const a = (turn / around) * Math.PI * 2;
        points.push(Math.cos(a) * r, 0, -Math.sin(a) * r);
        colours.push(0.004, 0.009, 0.006, dark);
      };
      at(ring - 1, i);
      at(ring, i);
      at(ring, i + 1);
      if (ring > 1) {
        at(ring - 1, i);
        at(ring, i + 1);
        at(ring - 1, i + 1);
      }
    }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(points, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(colours, 4));
  return geometry;
}
/** Where something touches the ground, little light gets in. The shadow of the sun alone would let it float. */
export const SHADE: Shape = {
  geometry: patch(),
  material: new MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false }),
  castShadow: false,
  order: SHADE_ORDER,
};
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
