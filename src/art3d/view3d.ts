// The garden in three dimensions: a prototype, opened with ?3d on the dev server. It takes the place of Renderer (render.ts) and, like it,
// only looks at the simulation. Not shown yet: guests, insects, drones, driving mowers, weather and winter.
import {
  BufferGeometry, CanvasTexture, Float32BufferAttribute, Group, Mesh, MeshBasicMaterial, MeshLambertMaterial, PCFShadowMap, PlaneGeometry, RingGeometry, SRGBColorSpace, Scene, Sprite, SpriteMaterial,
  WebGLRenderer,
} from 'three';
import { FIREFLY_HOMES, type Flier, STATE_SIGN, type Walker, fliersNear, hogSize, lawnTexture, monthLook, sinking } from '../art/render';
import { type GardenView, type Hover, fitScale } from '../art/view';
import { FOOD_PORTIONS, H, TILE as T, W, findTiles } from '../model/garden';
import { Fireflies, Lights, lightAt } from './light3d';
import { type Night, isVisible } from '../sim/night';
import { GardenModel } from './garden3d';
import { Batch, colour, disposeBatch } from './batch';
import { GardenCamera } from './camera';
import type { GameState, Garden } from '../model/types';
import type { Guest } from '../sim/guests';
import { HedgehogModel } from './hedgehog3d';
import type { Mower } from '../sim/mower';
import type { SeasonLook } from '../art/season-art';
import type { SickHog } from '../sim/illness';
import type { Winter } from '../sim/winter';
import { drawSign } from '../art/signs-art';
import { BALL, snowCover } from './shapes';
import { mix, rng } from '../art/draw';
import { dimPoison, pitDepth } from './ground3d';

/** Degrees that the view turns per pixel of dragging. */
const DRAG = 0.25;
/** How high a hedgehog hangs under the drone, in tiles. */
const CARRIED = 1.2;
/** Garden pixels around a sign, and picture pixels for each of them. */
const SIGN_SIDE = 16;
const SIGN_SCALE = 8;

/** Signs, names and rings are seen through everything: they say where a hedgehog is, also behind a shrub. */
const OVERLAY = { depthTest: false, depthWrite: false, transparent: true };

/** A hedgehog on the stage with all that belongs to it. */
interface Figure { model: HedgehogModel; sign: Sprite; ring: Mesh; name: Sprite; shownName: string }

export class View3d implements GardenView {
  dirty = true;
  snowed = false;
  debug: GardenView['debug'] = null;
  private gl: WebGLRenderer;
  private scene = new Scene();
  private view = new GardenCamera();
  private lights = new Lights();
  private fireflies = new Fireflies();
  private flies: Flier[] = [];
  private garden: GardenModel | null = null;
  private pellets = new Pellets();
  private look: SeasonLook | null = null;
  private lawn: CanvasTexture | null = null;
  private around = new Mesh(surroundings(), new MeshLambertMaterial());
  private marker = new Mesh(new PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new MeshBasicMaterial({ ...OVERLAY, opacity: 0.35 }));
  private figures = new Map<number, Figure>();
  private signs = new Map<string, SpriteMaterial>();
  private meter = new Meter();
  /** Whether the shadows of the last frame included hedgehogs. */
  private walkers = false;

  constructor(private canvas: HTMLCanvasElement) {
    this.gl = new WebGLRenderer({ canvas, antialias: true });
    this.gl.shadowMap.enabled = true;
    this.gl.shadowMap.type = PCFShadowMap;
    this.gl.shadowMap.autoUpdate = false; // see draw()
    this.around.receiveShadow = true;
    this.marker.renderOrder = 1;
    this.scene.add(this.around, this.pellets.group, this.marker, this.lights.group, this.fireflies.points);
    this.resize();
    window.addEventListener('resize', () => this.resize());
    this.listen();
    canvas.parentElement!.append(this.meter.element);
  }

  private resize(): void {
    const s = fitScale(this.canvas);
    this.gl.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    this.gl.setSize(Math.round(W * T * s), Math.round(H * T * s));
    this.dirty = true;
  }

  /** The wheel zooms, and the right mouse button turns. main.ts uses the left one only. */
  private listen(): void {
    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    this.canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      const { x, y } = this.inPicture(e.clientX, e.clientY);
      this.view.zoomAt(Math.exp(-e.deltaY * 0.0015), x, y);
    }, { passive: false });
    this.canvas.addEventListener('pointerdown', (e) => { if (e.button === 2) this.canvas.setPointerCapture(e.pointerId); });
    this.canvas.addEventListener('pointermove', (e) => { if (e.buttons & 2) this.view.orbit(-e.movementX * DRAG, e.movementY * DRAG); });
  }

  /** From -1 to 1, with y up. */
  private inPicture(clientX: number, clientY: number): { x: number; y: number } {
    const r = this.canvas.getBoundingClientRect();
    return { x: ((clientX - r.left) / r.width) * 2 - 1, y: 1 - ((clientY - r.top) / r.height) * 2 };
  }

  toTile(clientX: number, clientY: number): { x: number; y: number } {
    const { x, y } = this.inPicture(clientX, clientY), at = this.view.groundAt(x, y);
    return at ? { x: at.x, y: at.z } : { x: -1, y: -1 };
  }

  // Not in the prototype.
  sparkle(): void {}
  clearSparkles(): void {}

  draw(
    game: GameState, night: Night | null, winter: Winter | null, _guests: Guest[], _mowers: readonly Mower[], sick: readonly SickHog[], hover: Hover | null,
    selected: ReadonlySet<number>, time: number,
  ): void {
    const start = performance.now();
    const look = monthLook(game), rebuilt = this.dirty || look !== this.look;
    if (rebuilt) this.build(game, look);
    const phase = night?.phase ?? null;
    this.lights.update(lightAt(phase));
    this.fireflies.update(this.flies, time, phase);
    dimPoison(phase === null ? 1 : 0.3);
    this.scene.background = colour(look.lawn[0], phase === null ? 0.72 : 0.12);

    const walkers: Walker[] = night
      ? night.actors.filter(isVisible)
      : sick.map(({ rec, x, y, facing }) => ({ rec, x: x + 0.5, y: y + 0.5, facing, moving: false, path: [], timer: 0, state: 'sick', rescued: null }));
    this.pose(game.garden, walkers, selected, time);
    const refilled = this.pellets.update(game.garden, night, winter, rebuilt);

    this.marker.visible = !!hover && hover.ok !== null;
    if (hover) {
      this.marker.position.set(hover.x + 0.5, 0.03, hover.y + 0.5);
      this.marker.material.color.set(hover.ok ? '#ffffff' : '#ff3c3c');
    }
    // The shadows are half of the work. By day nothing moves, so those of the last frame are still right.
    if (rebuilt || refilled || walkers.length || this.walkers) this.gl.shadowMap.needsUpdate = true;
    this.walkers = walkers.length > 0;
    this.gl.render(this.scene, this.view.camera);
    this.meter.count(start, this.gl);
  }

  private build(game: GameState, look: SeasonLook): void {
    if (look !== this.look || !this.lawn) {
      this.lawn?.dispose();
      this.lawn = new CanvasTexture(lawnTexture(look));
      this.lawn.colorSpace = SRGBColorSpace;
      snowCover.value = look.white;
      this.around.material.color.copy(colour(mix(...look.lawn, 0.35)));
    }
    if (this.garden) { this.scene.remove(this.garden.group); this.garden.dispose(); }
    this.garden = new GardenModel(game.garden, look, this.lawn);
    this.scene.add(this.garden.group);
    this.flies = fliersNear(game.garden, FIREFLY_HOMES, 0.5, look.fireflies);
    this.look = look;
    this.dirty = false;
  }

  /** Puts a figure on the stage for each hedgehog, and takes away those that are gone. */
  private pose(g: Garden, walkers: readonly Walker[], selected: ReadonlySet<number>, time: number): void {
    const here = new Set(walkers.map((a) => a.rec.id));
    for (const [id, f] of this.figures) if (!here.has(id)) this.remove(id, f);
    for (const a of walkers) {
      const f = this.figures.get(a.rec.id) ?? this.addFigure(a.rec.id);
      const size = hogSize(a.rec), sunk = sinking(a);
      const height = a.state === 'airlift' ? CARRIED : -sunk * pitDepth(g, Math.floor(a.x), Math.floor(a.y));
      f.model.pose(a, time, height);
      const sign = STATE_SIGN[a.state];
      f.sign.visible = !!sign;
      if (sign) f.sign.material = this.signMaterial(sign);
      f.sign.position.set(a.x, height + size * 0.62, a.y);
      const marked = selected.has(a.rec.id);
      f.ring.visible = f.name.visible = marked;
      f.ring.position.set(a.x, height + 0.03, a.y);
      f.ring.scale.setScalar(size);
      if (!marked) continue;
      if (f.shownName !== a.rec.name) {
        f.name.material.map?.dispose();
        f.name.material.map = nameTexture(a.rec.name);
        f.name.material.needsUpdate = true;
        f.shownName = a.rec.name;
      }
      f.name.position.set(a.x, height, a.y);
    }
  }

  private addFigure(id: number): Figure {
    const sign = new Sprite(), name = new Sprite(new SpriteMaterial(OVERLAY));
    sign.scale.setScalar(SIGN_SIDE / T);
    sign.center.set(0.5, 0); // it stands on its place
    name.scale.set(NAME_WIDTH, NAME_WIDTH / 4, 1);
    name.center.set(0.5, 2.6); // below the hedgehog
    const ring = new Mesh(new RingGeometry(0.6, 0.66, 40).rotateX(-Math.PI / 2), new MeshBasicMaterial({ ...OVERLAY, color: '#ffe066' }));
    ring.renderOrder = 1;
    sign.renderOrder = name.renderOrder = 2;
    const figure: Figure = { model: new HedgehogModel(), sign, ring, name, shownName: '' };
    this.scene.add(figure.model.group, sign, ring, name);
    this.figures.set(id, figure);
    return figure;
  }

  private remove(id: number, { model, sign, ring, name }: Figure): void {
    this.scene.remove(model.group, sign, ring, name);
    model.dispose();
    ring.geometry.dispose();
    (ring.material as MeshBasicMaterial).dispose();
    name.material.map?.dispose();
    name.material.dispose();
    this.figures.delete(id);
  }

  private signMaterial(sign: Parameters<typeof drawSign>[1]): SpriteMaterial {
    let material = this.signs.get(sign);
    if (!material) {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = SIGN_SIDE * SIGN_SCALE;
      const ctx = canvas.getContext('2d')!;
      ctx.scale(SIGN_SCALE, SIGN_SCALE);
      drawSign(ctx, sign, SIGN_SIDE / 2, SIGN_SIDE - 1, SIGN_SCALE);
      material = new SpriteMaterial({ ...OVERLAY, map: spriteTexture(canvas) });
      this.signs.set(sign, material);
    }
    return material;
  }
}

/** The ground outside the garden: a frame, because the garden has pits. */
function surroundings(): BufferGeometry {
  const far = 100, points: number[] = [];
  for (const [x0, z0, x1, z1] of [[-far, -far, W + far, 0], [-far, H, W + far, H + far], [-far, 0, 0, H], [W, 0, W + far, H]]) {
    points.push(x0, 0, z0, x0, 0, z1, x1, 0, z1, x0, 0, z0, x1, 0, z1, x1, 0, z0);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(points, 3));
  geometry.computeVertexNormals();
  return geometry;
}

/** The food in the bowls. It gets less in the course of the night, so it is kept apart from the garden. */
class Pellets {
  readonly group = new Group();
  private shows = '';

  /** Whether it changed. */
  update(g: Garden, night: Night | null, winter: Winter | null, moved: boolean): boolean {
    const bowls = findTiles(g, (t) => t.type === 'food').map(({ x, y, t }) => ({ x, y, seed: t.seed, n: winter ? 0 : night ? t.portions ?? 0 : FOOD_PORTIONS }));
    const now = bowls.map((b) => b.n).join();
    if (now === this.shows && !moved) return false;
    this.shows = now;
    const batch = new Batch();
    for (const { x, y, seed, n } of bowls) {
      const r = rng(seed * 0.77);
      for (let i = 0; i < n * 7; i++) {
        const a = r() * Math.PI * 2, d = Math.sqrt(r()) * 0.2;
        batch.add(BALL, { at: [x + 0.5 + Math.cos(a) * d, 0.09 + (0.03 + n * 0.012) * (1 - d * 4) + r() * 0.02, y + 0.5 + Math.sin(a) * d], size: [0.036, 0.024, 0.026], turn: [0, r() * 3, 0] }, [178, 128, 80], 0.85 + r() * 0.35);
      }
    }
    for (const part of [...this.group.children]) { this.group.remove(part); disposeBatch(part as Group); }
    this.group.add(batch.build());
    return true;
  }
}

function spriteTexture(canvas: HTMLCanvasElement): CanvasTexture {
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

/** In tiles; a quarter of it is the height. */
const NAME_WIDTH = 2.4;

function nameTexture(name: string): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 384;
  canvas.height = 96;
  const ctx = canvas.getContext('2d')!;
  ctx.font = 'bold 50px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 8;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#000a';
  ctx.strokeText(name, 192, 48, 370);
  ctx.fillStyle = '#ffe066';
  ctx.fillText(name, 192, 48, 370);
  return spriteTexture(canvas);
}

/**
 * How fast the view is, in the corner of the garden. The page draws at most about 30 frames per second (pace.ts), so 30 is the best value.
 * The milliseconds are the work of the processor only, without the graphics card.
 */
class Meter {
  readonly element = document.createElement('div');
  private frames = 0;
  private work = 0;
  private since = performance.now();

  constructor() {
    this.element.style.cssText = 'position:absolute;left:24px;top:8px;padding:2px 8px;border-radius:6px;background:#0008;color:#fff;font:12px monospace;pointer-events:none';
  }

  /** `start`: when the work on this frame began. */
  count(start: number, gl: WebGLRenderer): void {
    const now = performance.now(), seconds = (now - this.since) / 1000;
    this.frames++;
    this.work += now - start;
    if (seconds < 1) return;
    const { calls, triangles } = gl.info.render;
    this.element.textContent = `${Math.round(this.frames / seconds)} fps · ${(this.work / this.frames).toFixed(1)} ms · ${calls} calls · ${Math.round(triangles / 1000)}k triangles`;
    this.frames = this.work = 0;
    this.since = now;
  }
}
