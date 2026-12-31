// The hedgehogs on the stage, each with its sign, and with ring and name if it is marked.
import { Group, Mesh, MeshBasicMaterial, RingGeometry, Sprite, SpriteMaterial, type Texture } from 'three';
import { STATE_SIGN, type Walker, coughing, hogSize } from '../art/looks';
import type { Effects } from './effects3d';
import { HedgehogModel } from './hedgehog3d';
import { TILE as T } from '../model/garden';
import { type Sign, drawSign } from '../art/signs-art';
import { NO_MIRROR_LAYER, SHADE_HEIGHT, shadeMesh } from './shapes';
import { paintTexture } from './textures';

/** Garden pixels around a sign, and picture pixels for each of them. */
const SIGN_SIDE = 16;
const SIGN_SCALE = 8;
/** In tiles; a quarter of it is the height. */
const NAME_WIDTH = 2.4;
/** Signs, names and rings are seen through everything: they say where a hedgehog is, also behind a shrub. */
const OVERLAY = { depthTest: false, depthWrite: false, transparent: true };

const signs = new Map<Sign, SpriteMaterial>();
function signMaterial(sign: Sign): SpriteMaterial {
  let material = signs.get(sign);
  if (!material) {
    const map = paintTexture(SIGN_SIDE * SIGN_SCALE, SIGN_SIDE * SIGN_SCALE, (ctx) => {
      ctx.scale(SIGN_SCALE, SIGN_SCALE);
      drawSign(ctx, sign, SIGN_SIDE / 2, SIGN_SIDE - 1, SIGN_SCALE);
    });
    signs.set(sign, (material = new SpriteMaterial({ ...OVERLAY, map })));
  }
  return material;
}

const nameTexture = (name: string): Texture =>
  paintTexture(384, 96, (ctx) => {
    ctx.font = 'bold 50px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 8;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#000a';
    ctx.strokeText(name, 192, 48, 370);
    ctx.fillStyle = '#ffe066';
    ctx.fillText(name, 192, 48, 370);
  });

const RING = new RingGeometry(0.6, 0.66, 40).rotateX(-Math.PI / 2);
const ringMaterial = new MeshBasicMaterial({ ...OVERLAY, color: '#ffe066' });

/** Where a hedgehog is. `height` is that of its feet, in tiles. */
export interface Standing {
  walker: Walker;
  x: number;
  z: number;
  height: number;
  scale?: number;
}

class Figure {
  readonly group = new Group();
  private model = new HedgehogModel();
  private sign = new Sprite();
  private name = new Sprite(new SpriteMaterial(OVERLAY));
  private ring = new Mesh(RING, ringMaterial);
  private shade = shadeMesh();
  private shownName = '';

  constructor() {
    for (const o of [this.sign, this.name, this.ring]) o.layers.set(NO_MIRROR_LAYER);
    this.sign.scale.setScalar(SIGN_SIDE / T);
    this.sign.center.set(0.5, 0); // it stands on its place
    this.name.scale.set(NAME_WIDTH, NAME_WIDTH / 4, 1);
    this.name.center.set(0.5, 2.6); // below the hedgehog
    this.ring.renderOrder = 3;
    this.sign.renderOrder = this.name.renderOrder = 4;
    this.group.add(this.model.group, this.sign, this.name, this.ring, this.shade);
  }

  pose({ walker: a, x, z, height, scale = 1 }: Standing, time: number, marked: boolean, effects: Effects): void {
    const size = hogSize(a.rec) * scale;
    const cough = (a.curl ?? 0) > 1 || a.state === 'airlift' ? null : coughing(a.rec, time);
    this.model.pose(a, time, cough);
    this.model.group.position.set(x, height, z);
    this.model.group.scale.setScalar(size / T);
    this.shade.visible = a.state !== 'airlift' && scale === 1;
    this.shade.position.set(x, height + SHADE_HEIGHT, z);
    this.shade.scale.setScalar(size * 0.5);
    const sign = STATE_SIGN[a.state];
    this.sign.visible = !!sign;
    if (sign) this.sign.material = signMaterial(sign);
    this.sign.position.set(x, height + size * 0.62, z);
    this.ring.visible = this.name.visible = marked;
    this.ring.position.set(x, height + 0.03, z);
    this.ring.scale.setScalar(size);
    this.name.position.set(x, height, z);
    if (marked && this.shownName !== a.rec.name) {
      this.name.material.map?.dispose();
      this.name.material.map = nameTexture(a.rec.name);
      this.name.material.needsUpdate = true;
      this.shownName = a.rec.name;
    }
    if (cough === null) return;
    for (const from of [0, 0.4]) {
      // two small clouds in front of the nose, one after the other
      const age = (cough - from) / 0.6;
      const far = (size * (14 + age * 5)) / T;
      if (age > 0 && age < 1)
        effects.mark(
          'cloud',
          x + Math.cos(a.facing) * far,
          height + size * 0.24,
          z + Math.sin(a.facing) * far,
          size * (0.2 + age * 0.25),
          '#f0f4fa',
          0.75 * (1 - age),
        );
    }
  }

  dispose(): void {
    this.name.material.map?.dispose();
    this.name.material.dispose();
  }
}

export class Figures {
  readonly group = new Group();
  private figures = new Map<number, Figure>();

  /** Puts a figure on the stage for each hedgehog, and takes away those that are gone. */
  update(standing: readonly Standing[], time: number, selected: ReadonlySet<number>, effects: Effects): void {
    const here = new Set(standing.map((s) => s.walker.rec.id));
    for (const [id, figure] of this.figures) {
      if (here.has(id)) continue;
      this.group.remove(figure.group);
      figure.dispose();
      this.figures.delete(id);
    }
    for (const s of standing) {
      const { id } = s.walker.rec;
      let figure = this.figures.get(id);
      if (!figure) {
        this.figures.set(id, (figure = new Figure()));
        this.group.add(figure.group);
      }
      figure.pose(s, time, selected.has(id), effects);
    }
  }
}
