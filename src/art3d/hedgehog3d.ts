// The hedgehog as a model. Units are the garden's pixels (TILE = 24), as in hedgehog-art.ts; it stands on y = 0 and looks along +x.
// Its spines are one shape for each step of rolling up, made before they are needed and shared by all hedgehogs.
import {
  BufferGeometry,
  CustomBlending,
  Float32BufferAttribute,
  GreaterDepth,
  Group,
  LatheGeometry,
  MaxEquation,
  Mesh,
  MeshBasicMaterial,
  Vector2,
  Vector3,
} from 'three';
import { HEDGEHOG_SKINS, Sculpt } from './sculpt';
import { type Rgb, mix, rng } from '../art/draw';
import { type Walker, isEating, toneOfHog } from '../art/looks';
import { NO_MIRROR_LAYER } from './shapes';
import { colour } from './batch';

const SPINES = 420;
const HAIRS = 260;
/** Steps from the usual look to the spines over the face, and as many again to the ball. */
const CURL_STEPS = 8;
const SEED = 0.137;

/** Not lit, so that the eyes stay alive at night. */
const GLINT = new MeshBasicMaterial({ color: '#ffffff' });
/** The face from the neck to the nose, along +x. */
const FACE = new LatheGeometry(
  [
    [0, -2.5],
    [3.1, -2],
    [4, -0.4],
    [3.6, 1.4],
    [2.4, 3.2],
    [1.5, 4.8],
    [1, 6.1],
    [0, 6.9],
  ].map(([r, h]) => new Vector2(r, h)),
  18,
).rotateZ(-Math.PI / 2);

/** Collects thin pointed pyramids, each a spine or a hair. */
class Bristles {
  private points: number[] = [];
  private normals: number[] = [];
  private colours: number[] = [];

  /** `bands`: where along it a colour begins, from 0 to 1. The last one ends at the tip. `normal`: how the light falls on it. */
  add(root: Vector3, along: Vector3, width: number, bands: [number, Rgb][], normal: Vector3, light: number): void {
    const a = new Vector3(0, 1, 0).cross(along);
    if (a.lengthSq() < 1e-6) a.set(1, 0, 0);
    a.normalize();
    const b = along.clone().normalize().cross(a);
    const rim = (f: number): Vector3[] =>
      [0, 1, 2].map((i) => {
        const w = width * (1 - f * 0.9);
        const at = (i / 3) * Math.PI * 2;
        return root
          .clone()
          .addScaledVector(along, f)
          .addScaledVector(a, Math.cos(at) * w)
          .addScaledVector(b, Math.sin(at) * w);
      });
    bands.forEach(([from, rgb], n) => {
      const low = rim(from);
      const high = rim(bands[n + 1]?.[0] ?? 1);
      const c = colour(rgb, light);
      for (let i = 0; i < 3; i++) {
        const j = (i + 1) % 3;
        for (const p of [low[i], low[j], high[j], low[i], high[j], high[i]]) {
          this.points.push(p.x, p.y, p.z);
          this.normals.push(normal.x, normal.y, normal.z);
          this.colours.push(c.r, c.g, c.b);
        }
      }
    });
  }

  build(): BufferGeometry {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(this.points, 3));
    geometry.setAttribute('normal', new Float32BufferAttribute(this.normals, 3));
    geometry.setAttribute('color', new Float32BufferAttribute(this.colours, 3));
    return geometry;
  }
}

const BANDS: [number, Rgb][] = [
  [0, [120, 92, 64]],
  [0.5, [66, 45, 32]],
  [0.76, [240, 220, 186]],
];
/** The middle of the body and how far it reaches along, up and to the side: as usual, and as a ball. */
const BODY = { at: new Vector3(-1.8, 6, 0), size: new Vector3(8.2, 5.6, 6) };
const ROLLED = { at: new Vector3(-0.5, 6.6, 0), size: new Vector3(6.8, 6.6, 6.8) };

const bodyAt = (ball: number): typeof BODY => ({
  at: BODY.at.clone().lerp(ROLLED.at, ball),
  size: BODY.size.clone().lerp(ROLLED.size, ball),
});

/** Spines and fur. `hood` and `ball`, 0 to 1: how far it is on the way there. */
function makeCoat(hoglet: boolean, hood: number, ball: number): BufferGeometry {
  const r = rng(SEED);
  const out = new Bristles();
  const { at, size } = bodyAt(ball);
  const surface = (n: Vector3): { root: Vector3; normal: Vector3 } => ({
    root: n.clone().multiply(size).add(at),
    normal: n.clone().divide(size).normalize(),
  });
  for (let i = 0; i < SPINES; i++) {
    // Evenly from the top of the back down to the sides; as a ball, all around.
    const f = (i + 0.5) / SPINES;
    const a = i * 2.39996 + (r() - 0.5) * 0.5;
    const up = 1 - f * (1.02 + ball * 0.93);
    const flat = Math.sqrt(Math.max(0, 1 - up * up));
    const n = new Vector3(Math.cos(a) * flat, up, Math.sin(a) * flat);
    // The face stays free, until the spines are pulled over it.
    if (n.x > 0.55 + hood * 0.4 && n.y < 0.75 - hood * 0.75 && ball < 0.5) {
      r();
      r();
      r();
      continue;
    }
    const { root, normal } = surface(n);
    if (hood && !ball && n.x > 0.3) root.x += hood * 2.6 * n.x;
    // They lie backwards, and stand up when it is frightened.
    const raised = Math.max(hood * 0.6, ball);
    const along = normal.clone().addScaledVector(new Vector3(-1, 0.1, 0), 1.25 * (1 - raised));
    along.add(new Vector3(r() - 0.5, r() - 0.5, r() - 0.5).multiplyScalar(0.4)).normalize();
    along.multiplyScalar((hoglet ? 3 : 3.8) + (i % 5) * 0.16);
    out.add(root, along, 0.36, BANDS, normal, 0.85 + ((i * 7) % 10) * 0.035);
  }
  if (ball < 1)
    for (let i = 0; i < HAIRS; i++) {
      // the fringe of fur below the spines
      const a = (i / HAIRS) * Math.PI * 2 + r() * 0.05;
      const up = -0.05 - r() * 0.5;
      const flat = Math.sqrt(1 - up * up);
      const { root, normal } = surface(new Vector3(Math.cos(a) * flat, up, Math.sin(a) * flat));
      const along = normal
        .clone()
        .add(new Vector3(-0.5, -1.1, 0))
        .normalize()
        .multiplyScalar((1.7 + r() * 0.9) * (1 - ball));
      out.add(root, along, 0.32, [[0, mix([104, 76, 53], [186, 152, 112], r())]], normal, 1);
    }
  return out.build();
}

const coats = new Map<string, BufferGeometry>();

function coat(hoglet: boolean, curl: number): BufferGeometry {
  const step = Math.round(curl * CURL_STEPS);
  const id = `${hoglet},${step}`;
  let geometry = coats.get(id);
  if (!geometry) {
    const curled = step / CURL_STEPS;
    geometry = makeCoat(hoglet, Math.min(1, curled), Math.max(0, curled - 1));
    coats.set(id, geometry);
  }
  return geometry;
}

/** Makes the spines for all steps in idle moments. One takes some milliseconds, too long while a hedgehog is rolling up. */
export function prepareCoats(): void {
  const steps = [false, true].flatMap((hoglet) =>
    Array.from({ length: 2 * CURL_STEPS + 1 }, (_, step) => () => coat(hoglet, step / CURL_STEPS)),
  );
  const next = (): void => {
    steps.shift()?.();
    if (steps.length) wait(next);
  };
  // Safari has no requestIdleCallback.
  const wait = (then: () => void): unknown =>
    window.requestIdleCallback ? window.requestIdleCallback(then) : setTimeout(then, 60);
  wait(next);
}

const FUR: Rgb = [201, 165, 124];
const LEG: Rgb = [109, 79, 60];
const BLACK: Rgb = [22, 15, 12];
const BELLY = new Sculpt().add('ball', { at: [0, 0, 0] }, [93, 71, 53]).build();
const HEAD = new Sculpt()
  .shape(FACE, { at: [0, 0, 0] }, FUR)
  .add('ball', { at: [3.9, 0.35, 0], size: [2.4, 1.35, 1.35] }, [128, 89, 63]) // the darker bridge of the nose
  .add('ball', { at: [7, 0.25, 0], size: [0.95, 0.85, 0.95] }, BLACK)
  .pair('ball', { at: [2.7, 1.35, 2.05], size: [0.85, 0.95, 0.75] }, BLACK)
  .pair('ball', { at: [-0.2, 2.8, 3], size: [0.7, 1.6, 1.4] }, [128, 92, 70])
  .pair('ball', { at: [0.25, 2.8, 3.05], size: [0.45, 1.1, 0.95] }, [194, 150, 128])
  .build();
/** The light in its eyes and on its nose. */
const GLINTS = new Sculpt()
  .add('ball', { at: [7.4, 0.85, 0.25], size: [0.22, 0.2, 0.24] }, BLACK)
  .pair('ball', { at: [3.05, 1.8, 2.5], size: [0.27, 0.27, 0.24] }, BLACK)
  .build();
/** Two legs that move together: a front one and the hind one across from it. `side`: that of the front one. */
const legs = (side: number): BufferGeometry => {
  const s = new Sculpt();
  for (const [x, z] of [
    [3.4, 3.3 * side],
    [-5.4, -3.4 * side],
  ])
    s.add('ball', { at: [x, 1.8, z], size: [1.25, 1.9, 1.2] }, LEG).add(
      'ball',
      { at: [x + 0.7, 0.55, z], size: [1.75, 0.6, 1.2] },
      LEG,
    );
  return s.build();
};
const LEGS = [legs(1), legs(-1)];

/**
 * Drawn only where something stands in front of it, before the hedgehog itself: so it can be made out in a shrub or behind a house. The
 * lighter of the two colours wins, so that overlapping spines don't add up.
 */
const ghost = new MeshBasicMaterial({
  color: '#54503f',
  depthFunc: GreaterDepth,
  depthWrite: false,
  blending: CustomBlending,
  blendEquation: MaxEquation,
});

/** One hedgehog. It is kept from frame to frame, and `pose()` moves its parts. Where it stands is up to figures3d.ts. */
export class HedgehogModel {
  readonly group = new Group();
  private body = new Mesh(BELLY, HEDGEHOG_SKINS.usual);
  private coat = new Mesh<BufferGeometry>(undefined, HEDGEHOG_SKINS.usual);
  private shadow = new Mesh<BufferGeometry>(undefined, ghost);
  private head = new Group();
  private face = new Mesh(HEAD, HEDGEHOG_SKINS.usual);
  private legs = LEGS.map((geometry) => new Mesh(geometry, HEDGEHOG_SKINS.usual));

  constructor() {
    this.head.add(this.face, new Mesh(GLINTS, GLINT));
    this.group.add(this.body, this.coat, this.head, ...this.legs, this.shadow);
    this.shadow.renderOrder = 1;
    this.shadow.layers.set(NO_MIRROR_LAYER);
    for (const mesh of [this.body, this.coat, this.face, ...this.legs]) {
      mesh.castShadow = true;
      mesh.renderOrder = 2;
    }
    this.head.children[1].renderOrder = 2;
    this.coat.receiveShadow = true;
  }

  /** `cough`: how far into a fit of coughing it is, 0 to 1, or null. */
  pose(a: Walker, time: number, cough: number | null): void {
    const { rec } = a;
    const skin = HEDGEHOG_SKINS[toneOfHog(rec)];
    for (const mesh of [this.body, this.coat, this.face, ...this.legs]) mesh.material = skin;
    const curl = a.curl ?? 0;
    const hood = Math.min(1, curl);
    const ball = Math.max(0, curl - 1);
    const step = a.moving ? Math.sin(time * 20 + rec.id) : 0;
    const jerk = cough === null ? 0 : -1.4 * Math.abs(Math.sin(cough * Math.PI * 2));
    this.group.rotation.y = -a.facing; // the garden's y points towards the viewer
    this.coat.geometry = this.shadow.geometry = coat(rec.hoglet, curl);
    const { at, size } = bodyAt(ball);
    const lying = a.state === 'sick' || a.state === 'hurt' || a.state === 'weak' ? 1.6 : 0;
    const bob = Math.abs(step) * 0.35 - lying; // it rocks a little with every step
    this.body.position.set(at.x + jerk * 0.4, at.y + bob, at.z);
    this.body.scale.copy(size).multiplyScalar(0.98);
    this.coat.position.set(jerk * 0.4, bob, 0);
    this.shadow.position.copy(this.coat.position);
    const nose =
      a.state === 'sniff' || a.state === 'avoid'
        ? 0.22 + Math.sin(time * 14) * 0.1
        : isEating(a.state) || a.state === 'drink'
          ? -0.5 + Math.sin(time * 14) * 0.06
          : lying
            ? -0.35
            : -0.12;
    // The head is larger than in nature, for hoglets even more, as in the 2D drawing.
    this.head.visible = ball < 0.8;
    this.head.scale.setScalar((rec.hoglet ? 1.4 : 1.15) * (1 - ball * 0.5));
    this.head.position.set(5 - hood * 1.6 - ball * 5 + jerk, 4.6 + bob, 0);
    this.head.rotation.set(0, step * 0.07, nose);
    this.legs.forEach((mesh, i) => {
      const swing = step * (i ? -1 : 1);
      mesh.visible = ball < 0.5 && !lying;
      mesh.position.set(swing * 1.7, Math.max(0, swing) * 0.7, 0);
    });
  }
}
