// The garden in three dimensions: a prototype, opened with ?3d on the dev server. It takes the place of Renderer (render.ts) and, like it,
// only looks at the simulation. Not shown yet: guests, insects, drones, driving mowers, weather and winter.
import {
  CanvasTexture, type Group, Mesh, MeshBasicMaterial, MeshLambertMaterial, PCFShadowMap, PlaneGeometry, RingGeometry, SRGBColorSpace, Scene, Sprite, SpriteMaterial,
  WebGLRenderer,
} from 'three';
import { FIREFLY_HOMES, type Flier, STATE_SIGN, type Walker, fliersNear, hogSize, lawnTexture, monthLook } from '../art/render';
import { type GardenView, type Hover, fitScale } from '../art/view';
import { H, TILE as T, W } from '../model/garden';
import { Fireflies, Lights, lightAt } from './light3d';
import { type Night, isVisible } from '../sim/night';
import { buildGarden } from './garden3d';
import { colour, disposeBatch } from './batch';
import { GardenCamera } from './camera';
import type { GameState } from '../model/types';
import type { Guest } from '../sim/guests';
import { HedgehogModel } from './hedgehog3d';
import type { Mower } from '../sim/mower';
import type { SeasonLook } from '../art/season-art';
import type { SickHog } from '../sim/illness';
import type { Winter } from '../sim/winter';
import { drawSign } from '../art/signs-art';
import { mix } from '../art/draw';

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
  private garden: Group | null = null;
  private look: SeasonLook | null = null;
  private lawn = new Mesh(new PlaneGeometry(W, H).rotateX(-Math.PI / 2), new MeshLambertMaterial());
  private around = new Mesh(new PlaneGeometry(240, 240).rotateX(-Math.PI / 2), new MeshLambertMaterial());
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
    this.lawn.position.set(W / 2, 0, H / 2);
    this.around.position.set(W / 2, -0.03, H / 2);
    this.lawn.receiveShadow = this.around.receiveShadow = true;
    this.marker.renderOrder = 1;
    this.scene.add(this.lawn, this.around, this.marker, this.lights.group, this.fireflies.points);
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
    game: GameState, night: Night | null, _winter: Winter | null, _guests: Guest[], _mowers: readonly Mower[], sick: readonly SickHog[], hover: Hover | null,
    selected: ReadonlySet<number>, time: number,
  ): void {
    const start = performance.now();
    const look = monthLook(game), rebuilt = this.dirty || look !== this.look;
    if (rebuilt) this.build(game, look);
    const phase = night?.phase ?? null;
    this.lights.update(lightAt(phase));
    this.fireflies.update(this.flies, time, phase);
    this.scene.background = colour(look.lawn[0], phase === null ? 0.72 : 0.12);

    const walkers: Walker[] = night
      ? night.actors.filter(isVisible)
      : sick.map(({ rec, x, y, facing }) => ({ rec, x: x + 0.5, y: y + 0.5, facing, moving: false, path: [], timer: 0, state: 'sick', rescued: null }));
    this.pose(walkers, selected, time);

    this.marker.visible = !!hover && hover.ok !== null;
    if (hover) {
      this.marker.position.set(hover.x + 0.5, 0.03, hover.y + 0.5);
      this.marker.material.color.set(hover.ok ? '#ffffff' : '#ff3c3c');
    }
    // The shadows are half of the work. By day nothing moves, so those of the last frame are still right.
    if (rebuilt || walkers.length || this.walkers) this.gl.shadowMap.needsUpdate = true;
    this.walkers = walkers.length > 0;
    this.gl.render(this.scene, this.view.camera);
    this.meter.count(start, this.gl);
  }

  private build(game: GameState, look: SeasonLook): void {
    if (this.garden) { this.scene.remove(this.garden); disposeBatch(this.garden); }
    this.garden = buildGarden(game.garden, look);
    this.scene.add(this.garden);
    if (look !== this.look) {
      this.lawn.material.map?.dispose();
      const texture = new CanvasTexture(lawnTexture(look));
      texture.colorSpace = SRGBColorSpace;
      this.lawn.material.map = texture;
      this.lawn.material.needsUpdate = true;
      this.around.material.color.copy(colour(mix(...look.lawn, 0.35)));
    }
    this.flies = fliersNear(game.garden, FIREFLY_HOMES, 0.5, look.fireflies);
    this.look = look;
    this.dirty = false;
  }

  /** Puts a figure on the stage for each hedgehog, and takes away those that are gone. */
  private pose(walkers: readonly Walker[], selected: ReadonlySet<number>, time: number): void {
    const here = new Set(walkers.map((a) => a.rec.id));
    for (const [id, f] of this.figures) if (!here.has(id)) this.remove(id, f);
    for (const a of walkers) {
      const f = this.figures.get(a.rec.id) ?? this.addFigure(a.rec.id);
      const size = hogSize(a.rec), height = a.state === 'airlift' ? CARRIED : 0;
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
