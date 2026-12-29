// The hedgehog as a model. Units are the garden's pixels (TILE = 24), as in hedgehog-art.ts; it stands on y = 0 and looks along +x.
// Its spines are one shape for each step of rolling up, made when it is first needed and shared by all hedgehogs.
import {
  BufferGeometry, Float32BufferAttribute, Group, IcosahedronGeometry, LatheGeometry, Mesh, MeshBasicMaterial, MeshLambertMaterial, Vector2, Vector3,
} from 'three';
import { type Rgb, mix, rng } from '../art/draw';
import { TILE as T } from '../model/garden';
import { type Walker, hogSize, sinking } from '../art/render';
import { colour } from './batch';

const SPINES = 420;
const HAIRS = 260;
/** Steps from the usual look to the spines over the face, and as many again to the ball. */
const CURL_STEPS = 8;
/** A light well's shaft lies at the wall, not in the middle of its tile. */
const SHAFT_OFFSET = 0.17;
const SEED = 0.137;

const material = new MeshLambertMaterial({ vertexColors: true });
const paint = (rgb: Rgb): MeshLambertMaterial => new MeshLambertMaterial({ color: colour(rgb) });
const FUR = paint([201, 165, 124]), MASK = paint([128, 89, 63]), LEG = paint([109, 79, 60]), EAR = paint([128, 92, 70]), INNER = paint([194, 150, 128]);
const BLACK = paint([22, 15, 12]);
/** Not lit, so that the eyes stay alive at night. */
const GLINT = new MeshBasicMaterial({ color: '#ffffff' });
const ROUND = new IcosahedronGeometry(1, 3);
/** The face from the neck to the nose, along +x. */
const FACE = new LatheGeometry([[0, -2.5], [3.1, -2], [4, -0.4], [3.6, 1.4], [2.4, 3.2], [1.5, 4.8], [1, 6.1], [0, 6.9]].map(([r, h]) => new Vector2(r, h)), 18)
  .rotateZ(-Math.PI / 2);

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
    const rim = (f: number): Vector3[] => [0, 1, 2].map((i) => {
      const w = width * (1 - f * 0.9), at = (i / 3) * Math.PI * 2;
      return root.clone().addScaledVector(along, f).addScaledVector(a, Math.cos(at) * w).addScaledVector(b, Math.sin(at) * w);
    });
    bands.forEach(([from, rgb], n) => {
      const low = rim(from), high = rim(bands[n + 1]?.[0] ?? 1), c = colour(rgb, light);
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

const BANDS: [number, Rgb][] = [[0, [120, 92, 64]], [0.5, [66, 45, 32]], [0.76, [240, 220, 186]]];
/** The middle of the body and how far it reaches along, up and to the side: as usual, and as a ball. */
const BODY = { at: new Vector3(-1.8, 6, 0), size: new Vector3(8.2, 5.6, 6) };
const ROLLED = { at: new Vector3(-0.5, 6.6, 0), size: new Vector3(6.8, 6.6, 6.8) };

const bodyAt = (ball: number): typeof BODY => ({ at: BODY.at.clone().lerp(ROLLED.at, ball), size: BODY.size.clone().lerp(ROLLED.size, ball) });

/** Spines and fur. `hood` and `ball`, 0 to 1: how far it is on the way there. */
function makeCoat(hoglet: boolean, hood: number, ball: number): BufferGeometry {
  const r = rng(SEED), out = new Bristles(), { at, size } = bodyAt(ball);
  const surface = (n: Vector3): { root: Vector3; normal: Vector3 } => ({
    root: n.clone().multiply(size).add(at), normal: n.clone().divide(size).normalize(),
  });
  for (let i = 0; i < SPINES; i++) {
    // Evenly from the top of the back down to the sides; as a ball, all around.
    const f = (i + 0.5) / SPINES, a = i * 2.39996 + (r() - 0.5) * 0.5;
    const up = 1 - f * (1.02 + ball * 0.93), flat = Math.sqrt(Math.max(0, 1 - up * up));
    const n = new Vector3(Math.cos(a) * flat, up, Math.sin(a) * flat);
    // The face stays free, until the spines are pulled over it.
    if (n.x > 0.55 + hood * 0.4 && n.y < 0.75 - hood * 0.75 && ball < 0.5) { r(); r(); r(); continue; }
    const { root, normal } = surface(n);
    if (hood && !ball && n.x > 0.3) root.x += hood * 2.6 * n.x;
    // They lie backwards, and stand up when it is frightened.
    const raised = Math.max(hood * 0.6, ball);
    const along = normal.clone().addScaledVector(new Vector3(-1, 0.1, 0), 1.25 * (1 - raised));
    along.add(new Vector3(r() - 0.5, r() - 0.5, r() - 0.5).multiplyScalar(0.4)).normalize();
    along.multiplyScalar((hoglet ? 3 : 3.8) + (i % 5) * 0.16);
    out.add(root, along, 0.36, BANDS, normal, 0.85 + ((i * 7) % 10) * 0.035);
  }
  if (ball < 1) for (let i = 0; i < HAIRS; i++) { // the fringe of fur below the spines
    const a = (i / HAIRS) * Math.PI * 2 + r() * 0.05, up = -0.05 - r() * 0.5, flat = Math.sqrt(1 - up * up);
    const { root, normal } = surface(new Vector3(Math.cos(a) * flat, up, Math.sin(a) * flat));
    const along = normal.clone().add(new Vector3(-0.5, -1.1, 0)).normalize().multiplyScalar((1.7 + r() * 0.9) * (1 - ball));
    out.add(root, along, 0.32, [[0, mix([104, 76, 53], [186, 152, 112], r())]], normal, 1);
  }
  return out.build();
}

const coats = new Map<string, BufferGeometry>();

function coat(hoglet: boolean, curl: number): BufferGeometry {
  const step = Math.round(curl * CURL_STEPS), id = `${hoglet},${step}`;
  let geometry = coats.get(id);
  if (!geometry) {
    const curled = step / CURL_STEPS;
    geometry = makeCoat(hoglet, Math.min(1, curled), Math.max(0, curled - 1));
    coats.set(id, geometry);
  }
  return geometry;
}

const SKIN: [Rgb, Rgb] = [[93, 71, 53], [140, 108, 78]];

/** One hedgehog on the stage. It is kept from frame to frame, and `pose()` moves it. */
export class HedgehogModel {
  readonly group = new Group();
  private body = new Mesh(ROUND, paint(SKIN[0]));
  private coat = new Mesh<BufferGeometry, MeshLambertMaterial>(undefined, material);
  private head = new Group();
  private legs: { mesh: Group; x: number; swing: number }[] = [];

  constructor() {
    const part = (parent: Group, geometry: BufferGeometry, m: MeshLambertMaterial | MeshBasicMaterial, at: [number, number, number], size: [number, number, number] = [1, 1, 1]): Mesh => {
      const mesh = new Mesh(geometry, m);
      mesh.position.set(...at);
      mesh.scale.set(...size);
      parent.add(mesh);
      return mesh;
    };
    part(this.head, FACE, FUR, [0, 0, 0]);
    part(this.head, ROUND, MASK, [3.9, 0.35, 0], [2.4, 1.35, 1.35]); // the darker bridge of the nose
    part(this.head, ROUND, BLACK, [7, 0.25, 0], [0.95, 0.85, 0.95]);
    part(this.head, ROUND, GLINT, [7.4, 0.85, 0.25], [0.22, 0.2, 0.24]);
    for (const side of [-1, 1]) {
      part(this.head, ROUND, BLACK, [2.7, 1.35, side * 2.05], [0.85, 0.95, 0.75]);
      part(this.head, ROUND, GLINT, [3.05, 1.8, side * 2.5], [0.27, 0.27, 0.24]);
      part(this.head, ROUND, EAR, [-0.2, 2.8, side * 3], [0.7, 1.6, 1.4]);
      part(this.head, ROUND, INNER, [0.25, 2.8, side * 3.05], [0.45, 1.1, 0.95]);
    }
    for (const [x, z, swing] of [[3.4, 3.3, 1], [3.4, -3.3, -1], [-5.4, 3.4, -1], [-5.4, -3.4, 1]]) {
      const mesh = new Group();
      part(mesh, ROUND, LEG, [0, 1.8, 0], [1.25, 1.9, 1.2]);
      part(mesh, ROUND, LEG, [0.7, 0.55, 0], [1.75, 0.6, 1.2]);
      mesh.position.set(x, 0, z);
      this.legs.push({ mesh, x, swing });
      this.group.add(mesh);
    }
    this.group.add(this.body, this.coat, this.head);
    this.group.traverse((o) => { if (o instanceof Mesh) o.castShadow = o.material !== GLINT; });
    this.coat.receiveShadow = true;
  }

  /** `height`: how far above the ground it is carried, in tiles. */
  pose(a: Walker, time: number, height: number): void {
    const { rec } = a, curl = a.curl ?? 0, hood = Math.min(1, curl), ball = Math.max(0, curl - 1);
    const size = hogSize(rec) / T, step = a.moving ? Math.sin(time * 20 + rec.id) : 0;
    this.group.position.set(a.x, height, a.y - (a.rescued === 'lightwell' ? SHAFT_OFFSET * sinking(a) : 0));
    this.group.rotation.y = -a.facing; // the garden's y points towards the viewer
    this.group.scale.setScalar(size);
    this.coat.geometry = coat(rec.hoglet, curl);
    const { at, size: reach } = bodyAt(ball);
    // It rocks a little with every step.
    const bob = Math.abs(step) * 0.35;
    this.body.position.copy(at).y += bob;
    this.body.scale.copy(reach).multiplyScalar(0.98);
    this.coat.position.y = bob;
    const lying = a.state === 'sick' || a.state === 'hurt' || a.state === 'weak' ? 1 : 0;
    const nose = a.state === 'sniff' || a.state === 'avoid' ? 0.22 + Math.sin(time * 14) * 0.1
      : a.state === 'eat' || a.state === 'feed' || a.state === 'drink' ? -0.5 + Math.sin(time * 14) * 0.06 : -0.12 - lying * 0.2;
    // The head is larger than in nature, for hoglets even more, as in the 2D drawing.
    this.head.visible = ball < 0.8;
    this.head.scale.setScalar((rec.hoglet ? 1.4 : 1.15) * (1 - ball * 0.5));
    this.head.position.set(5 - hood * 1.6 - ball * 5, 4.6 + bob, 0);
    this.head.rotation.set(0, step * 0.07, nose);
    for (const { mesh, x, swing } of this.legs) {
      mesh.visible = ball < 0.5 && !lying;
      mesh.position.set(x + step * swing * 1.7, Math.max(0, step * swing) * 0.7, mesh.position.z);
    }
    if (lying) { this.body.position.y -= 1.6; this.coat.position.y -= 1.6; this.head.position.y -= 1.6; }
  }

  dispose(): void { this.body.material.dispose(); }
}
