// The garden in three dimensions, opened with ?3d on the dev server. It takes the place of Renderer (render.ts) and, like it, only looks
// at the simulation. This file holds the stage together: garden, light, camera and all that moves. Not shown yet: weather and winter.
import {
  BufferGeometry, CanvasTexture, Float32BufferAttribute, Mesh, MeshBasicMaterial, MeshLambertMaterial, PCFShadowMap, PlaneGeometry, SRGBColorSpace, Scene,
  WebGLRenderer,
} from 'three';
import { FIREFLY_HOMES, type Flier, fliersNear, lawnTexture, monthLook } from '../art/render';
import { Fireflies, Lights, lightAt } from './light3d';
import { type GardenView, type Hover, fitScale } from '../art/view';
import { H, TILE as T, W } from '../model/garden';
import { GardenCamera } from './camera';
import { GardenModel } from './garden3d';
import type { GameState } from '../model/types';
import type { Guest } from '../sim/guests';
import { Life } from './life3d';
import type { Mower } from '../sim/mower';
import type { Night } from '../sim/night';
import type { SeasonLook } from '../art/season-art';
import type { SickHog } from '../sim/illness';
import type { Winter } from '../sim/winter';
import { colour } from './batch';
import { dimPoison } from './ground3d';
import { mix } from '../art/draw';
import { snowCover } from './shapes';

/** Degrees that the view turns per pixel of dragging. */
const DRAG = 0.25;

export class View3d implements GardenView {
  dirty = true;
  snowed = false;
  debug: GardenView['debug'] = null;
  private gl: WebGLRenderer;
  private scene = new Scene();
  private view = new GardenCamera();
  private lights = new Lights();
  private life = new Life();
  private fireflies = new Fireflies();
  private flies: Flier[] = [];
  private butterflies: Flier[] = [];
  private garden: GardenModel | null = null;
  private look: SeasonLook | null = null;
  private lawn: CanvasTexture | null = null;
  private around = new Mesh(surroundings(), new MeshLambertMaterial());
  private marker = new Mesh(new PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new MeshBasicMaterial({ transparent: true, depthTest: false, depthWrite: false, opacity: 0.35 }));
  private meter = new Meter();

  constructor(private canvas: HTMLCanvasElement) {
    this.gl = new WebGLRenderer({ canvas, antialias: true });
    this.gl.shadowMap.enabled = true;
    this.gl.shadowMap.type = PCFShadowMap;
    this.gl.shadowMap.autoUpdate = false; // see draw()
    this.around.receiveShadow = true;
    this.marker.renderOrder = 2;
    this.scene.add(this.around, this.marker, this.lights.group, this.fireflies.points, this.life.group);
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

  sparkle(x: number, y: number, reach: number): void { this.life.sparkle(x, y, reach); }
  clearSparkles(): void { this.life.clearSparkles(); }

  draw(
    game: GameState, night: Night | null, winter: Winter | null, guests: Guest[], mowers: readonly Mower[], sick: readonly SickHog[], hover: Hover | null,
    selected: ReadonlySet<number>, time: number,
  ): void {
    const start = performance.now();
    const look = monthLook(game), rebuilt = this.dirty || look !== this.look;
    if (rebuilt) this.build(game, look);
    const phase = night?.phase ?? null, raining = !winter && game.weather === 'rain';
    this.lights.update(lightAt(phase));
    this.fireflies.update(raining ? [] : this.flies, time, phase);
    dimPoison(phase === null ? 1 : 0.3);
    this.scene.background = colour(look.lawn[0], phase === null ? 0.72 : 0.12);
    const moved = this.life.update({ game, night, winter, guests, mowers, sick, selected, time, flies: raining ? [] : this.butterflies });

    this.marker.visible = !!hover && hover.ok !== null;
    if (hover) {
      this.marker.position.set(hover.x + 0.5, 0.03, hover.y + 0.5);
      this.marker.material.color.set(hover.ok ? '#ffffff' : '#ff3c3c');
    }
    // The shadows are half of the work. If nothing has moved, those of the last frame are still right.
    if (rebuilt || moved || night) this.gl.shadowMap.needsUpdate = true;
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
    this.butterflies = fliersNear(game.garden, ['flowers'], 0.6, look.butterflies);
    this.look = look;
    this.dirty = false;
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
