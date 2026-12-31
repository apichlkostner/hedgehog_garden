// Small signs of life: letters over sleepers, notes over a singing bird, rings on the water, glows. All are placed anew in every frame.
import {
  AdditiveBlending,
  Color,
  Group,
  Mesh,
  MeshBasicMaterial,
  NormalBlending,
  RingGeometry,
  Sprite,
  SpriteMaterial,
  type Texture,
} from 'three';
import { NO_MIRROR_LAYER } from './shapes';
import { paintTexture, spot } from './textures';
import type { Ctx } from '../art/draw';

type Mark = 'z' | 'note' | 'flag' | 'cloud' | 'glow';

const letter = (ctx: Ctx): void => {
  ctx.font = 'bold 60px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('z', 32, 32);
};
/** Painted white; `flagged`: with a flag at the stem. */
const note =
  (flagged: boolean) =>
  (ctx: Ctx): void => {
    ctx.beginPath();
    ctx.ellipse(22, 48, 13, 9, -0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(33, 45);
    ctx.lineTo(33, 8);
    if (flagged) ctx.quadraticCurveTo(37, 20, 50, 25);
    ctx.stroke();
  };
const white = (paint: (ctx: Ctx) => void): Texture =>
  paintTexture(64, 64, (ctx) => {
    ctx.fillStyle = ctx.strokeStyle = '#fff';
    paint(ctx);
  });
const PICTURES: Record<Mark, () => Texture> = {
  z: () => white(letter),
  note: () => white(note(false)),
  flag: () => white(note(true)),
  cloud: () =>
    spot([
      [0, 'rgba(255,255,255,0.95)'],
      [0.5, 'rgba(255,255,255,0.7)'],
      [1, 'rgba(255,255,255,0)'],
    ]),
  glow: () =>
    spot([
      [0, 'rgba(255,255,255,1)'],
      [0.12, 'rgba(255,255,255,0.8)'],
      [0.35, 'rgba(255,255,255,0.22)'],
      [1, 'rgba(255,255,255,0)'],
    ]),
};

const RING = new RingGeometry(0.93, 1, 40).rotateX(-Math.PI / 2);

export class Effects {
  readonly group = new Group();
  private sprites: Sprite[] = [];
  private rings: Mesh<RingGeometry, MeshBasicMaterial>[] = [];
  private pictures = new Map<Mark, Texture>();
  private usedSprites = 0;
  private usedRings = 0;

  begin(): void {
    this.usedSprites = this.usedRings = 0;
  }

  /** A picture that always faces the viewer. `size` in tiles. */
  mark(kind: Mark, x: number, h: number, z: number, size: number, colour: string | Color, opacity: number): void {
    if (opacity <= 0.01) return;
    let sprite = this.sprites[this.usedSprites];
    if (!sprite) {
      this.sprites.push((sprite = new Sprite(new SpriteMaterial({ transparent: true, depthWrite: false }))));
      this.group.add(sprite);
    }
    this.usedSprites++;
    let map = this.pictures.get(kind);
    if (!map) this.pictures.set(kind, (map = PICTURES[kind]()));
    const { material } = sprite;
    if (!material.map) material.needsUpdate = true;
    material.map = map;
    material.blending = kind === 'glow' ? AdditiveBlending : NormalBlending;
    material.color.set(colour);
    material.opacity = Math.min(1, opacity);
    sprite.position.set(x, h, z);
    sprite.scale.setScalar(size);
    sprite.layers.set(kind === 'glow' ? 0 : NO_MIRROR_LAYER);
    sprite.visible = true;
  }

  /** A ring that lies flat. */
  ring(x: number, h: number, z: number, radius: number, colour: string, opacity: number): void {
    let ring = this.rings[this.usedRings];
    if (!ring) {
      this.rings.push((ring = new Mesh(RING, new MeshBasicMaterial({ transparent: true, depthWrite: false }))));
      this.group.add(ring);
    }
    this.usedRings++;
    ring.material.color.set(colour);
    ring.material.opacity = opacity;
    ring.position.set(x, h, z);
    ring.scale.set(radius, 1, radius);
    ring.visible = true;
  }

  end(): void {
    this.sprites.forEach((s, i) => {
      s.visible = i < this.usedSprites;
    });
    this.rings.forEach((r, i) => {
      r.visible = i < this.usedRings;
    });
  }

  /** Letters rising from a sleeper's nest at (x, z). */
  sleep(x: number, h: number, z: number, time: number, colour: string | Color = '#e6f0ff'): void {
    const f = (time * 0.5) % 1;
    this.mark('z', x + 0.17 + f * 0.17, h + f * 0.35, z, 0.36, colour, 0.9 - f * 0.8);
    this.mark('z', x + 0.04 + f * 0.12, h - 0.14 + f * 0.25, z, 0.25, colour, 0.9 - f * 0.8);
  }
}
