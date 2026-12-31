// The garden in three dimensions, the other view beside Renderer (render.ts). Like it, it only looks at the simulation, and it is only
// loaded when the player wants it: see ViewSwitch. This file holds the stage together: garden, light, camera, all that moves, and the weather.
import {
  BufferGeometry,
  CanvasTexture,
  Float32BufferAttribute,
  Fog,
  type Group,
  Mesh,
  MeshBasicMaterial,
  MirroredRepeatWrapping,
  PCFShadowMap,
  PlaneGeometry,
  SRGBColorSpace,
  Scene,
  WebGLRenderer,
} from 'three';
import { FIREFLY_HOMES, type Flier, LOOK_FADE, fliersNear, lookOf, rainOf } from '../art/looks';
import { Fireflies, Lights, type Sky, lightOf } from './light3d';
import { lawnTexture } from '../art/lawn-art';
import { type GardenView, type Hover, type Moment, fitScale } from '../art/view';
import { H, TILE as T, W } from '../model/garden';
import { GardenCamera } from './camera';
import { GardenModel, TileModels } from './garden3d';
import type { GameState, Garden } from '../model/types';
import { Lamps } from './lamps3d';
import { Life } from './life3d';
import { isVisible } from '../sim/actor';
import type { Night } from '../sim/night';
import type { SeasonLook } from '../art/season-art';
import { Rain, Snowfall } from './weather3d';
import { Pace, Picture } from './picture3d';
import { Rockets } from './rockets3d';
import { SkyDome } from './sky3d';
import { Water } from './water3d';
import { blow } from './wind3d';
import { driftClouds } from './clouds3d';
import { colour } from './batch';
import { RIM, dimPoison } from './ground3d';
import { buildVillage, disposeVillage } from './village3d';
import { hedgehogGlow } from './sculpt';
import { SEASON_MONTHS, monthIndex } from '../sim/calendar';
import { prepareCoats } from './hedgehog3d';
import { NO_MIRROR_LAYER, freeSurfaces, lawnMaterial, snowCover, soak } from './shapes';
import { prepareRelief } from './relief';
import { standingAt } from './heights';

/** How far behind the garden everything is lost in the haze, in tiles. */
const HAZE = 60;
/** How much the hedgehogs shine by themselves in the middle of the night, as a part of their colour. */
const HEDGEHOG_GLOW = 0.16;
/** How strong the wind is by day, in the rain, and in the night or in winter. */
const WIND = { day: 1, rain: 1.3, calm: 0.6 } as const;
/** How dark the shadows of clouds are on a usual day, and in a dry spell with its few thin clouds. */
const CLOUD_SHADOW = { mild: 0.5, dry: 0.3 } as const;
/** How thick the clouds are in the rain, and while it snows at its strongest, 0 to 1. */
const RAIN_CLOUDS = { day: 0.75, night: 1 } as const;
const SNOW_CLOUDS = 0.6;
/** How much darker the poisoned ground is at night, as a part of its colour. */
const POISON_DIMMED = 0.7;
/** The lawn outside the garden is a little darker. */
const AROUND = 0xeaeaea;
/** Degrees that the view turns per pixel of dragging. */
const DRAG = 0.25;
/** Degrees for each press of an arrow key, and what it does: the same as dragging in its direction. */
const KEY_STEP = 4;
const KEYS: Readonly<Record<string, readonly [turn: number, tilt: number]>> = {
  ArrowLeft: [KEY_STEP, 0],
  ArrowRight: [-KEY_STEP, 0],
  ArrowUp: [0, -KEY_STEP],
  ArrowDown: [0, KEY_STEP],
};

export class View3d implements GardenView {
  /** The garden has changed, and all models are made anew. */
  private changed = true;
  /** With relief and shine on the models. */
  private fine = true;
  /** Only the picture must be drawn again. */
  private resized = false;
  get dirty(): boolean {
    return this.changed || this.resized;
  }
  set dirty(value: boolean) {
    this.changed = value;
  }
  snowed = false;
  /** Only shows the frame rate in this view. */
  debug: GardenView['debug'] = null;
  private size = '';
  private gl: WebGLRenderer;
  private picture: Picture;
  /** Null once it is known whether the device is fast enough. */
  private pace: Pace | null = new Pace();
  private scene = new Scene();
  private view = new GardenCamera();
  private lights = new Lights();
  private lamps = new Lamps();
  private sky: SkyDome;
  private water = new Water();
  private life = new Life();
  private fireflies = new Fireflies();
  private flies: Flier[] = [];
  private butterflies: Flier[] = [];
  private garden: GardenModel | null = null;
  private village: Group | null = null;
  private haze = new Fog(0xffffff);
  private tiles = new TileModels();
  private look: SeasonLook | null = null;
  private rain = new Rain();
  private snowfall = new Snowfall();
  private rockets = new Rockets();
  private lawn = new Lawn();
  private around = new Mesh(surroundings(), lawnMaterial(this.lawn.texture, true, AROUND));
  private turf = lawnMaterial(this.lawn.texture, true);
  private marker = new Mesh(
    new PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    new MeshBasicMaterial({ transparent: true, depthTest: false, depthWrite: false, opacity: 0.35 }),
  );
  /** Only on the dev server. */
  private meter = import.meta.env.DEV ? new Meter() : null;
  /** The garden that is shown. */
  private shown: Garden | null = null;
  /** Two fingers on the garden: the middle between them, their distance and direction. */
  private fingers: { x: number; y: number; apart: number; angle: number } | null = null;
  /** The hedgehog that the view follows, and one that it follows no more, because the garden was moved by hand. */
  private followed: number | null = null;
  private leftAlone: number | null = null;
  private lastTime = 0;
  /** For players who don't want everything to move, plants and clouds stand still. */
  private still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  /** How high the thing is that was pointed at last, in tiles. */
  private grabbed = 0;

  constructor(private canvas: HTMLCanvasElement) {
    this.gl = new WebGLRenderer({ canvas, antialias: true });
    this.gl.shadowMap.enabled = true;
    this.gl.shadowMap.type = PCFShadowMap;
    this.gl.shadowMap.autoUpdate = false; // see draw()
    this.gl.info.autoReset = false; // a frame is drawn in several steps: see Picture
    this.sky = new SkyDome(this.gl);
    this.picture = new Picture(this.gl, this.scene, this.view.camera);
    this.view.camera.layers.enable(NO_MIRROR_LAYER);
    for (const o of [this.around, this.marker]) o.layers.set(NO_MIRROR_LAYER);
    this.around.receiveShadow = true;
    this.marker.renderOrder = 2;
    this.scene.fog = this.haze;
    this.scene.add(
      this.around,
      this.marker,
      this.lights.group,
      this.fireflies.points,
      this.life.group,
      this.rain.group,
      this.snowfall.points,
      this.rockets.group,
      this.lamps.group,
      this.sky.mesh,
      this.water.group,
    );
    // For looking at it, and for screenshots: ?quality=high or ?quality=low instead of finding out what the device can do.
    const quality = new URLSearchParams(location.search).get('quality');
    if (quality) this.pace = null;
    if (quality === 'low') this.simplify();
    this.resize();
    window.addEventListener('resize', () => this.resize());
    this.listen();
    if (this.meter) canvas.after(this.meter.element);
    prepareCoats();
  }

  /** What takes long and can be done before the view is shown, while the page goes on. */
  async prepare(): Promise<void> {
    if (this.fine) await prepareRelief();
  }

  private resize(): void {
    const s = fitScale(this.canvas);
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    const size = `${s} ${ratio}`;
    if (size === this.size) return;
    this.size = size;
    const width = Math.round(W * T * s);
    const height = Math.round(H * T * s);
    this.picture.resize(width, height, ratio);
    this.water.resize(width * ratio, height * ratio);
    this.resized = true;
  }

  /** For slow devices: no relief, coarser shadows, only the sky is mirrored in the water, and light doesn't spread. It never goes back, or it would flicker. */
  private simplify(): void {
    this.pace = null;
    this.water.simplify();
    this.lights.soften(false);
    this.gl.shadowMap.needsUpdate = true;
    this.picture.simplify();
    this.fine = false;
    for (const material of [this.around.material, this.turf]) material.dispose();
    this.around.material = lawnMaterial(this.lawn.texture, false, AROUND);
    this.turf = lawnMaterial(this.lawn.texture, false);
    if (this.village) {
      this.scene.remove(this.village);
      disposeVillage(this.village);
      this.village = null;
    }
    if (this.garden) {
      this.scene.remove(this.garden.group);
      this.garden.dispose();
      this.garden = null;
    }
    freeSurfaces();
    this.changed = true; // all models are made anew
  }

  /**
   * The wheel zooms and the right mouse button turns. The middle one moves the garden, and so does the right one with the Ctrl key, for
   * those who have no middle one. Not with the shift key: Firefox then always opens its menu. GardenInput uses the left button only.
   * On a touchpad it is hard to drag with the right button. So moving the pointer with the shift key, without any button, turns too, and so
   * do the arrow keys. Not two fingers: which way they scroll is a setting of the system that a page can't find out.
   */
  private listen(): void {
    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    this.canvas.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        const { x, y } = this.inPicture(e.clientX, e.clientY);
        this.view.zoomAt(Math.exp(-e.deltaY * 0.0015), x, y);
      },
      { passive: false },
    );
    window.addEventListener('keydown', (e) => {
      const change = KEYS[e.key];
      const isShortcut = e.ctrlKey || e.metaKey || e.altKey;
      const isTyping = e.target instanceof HTMLSelectElement || e.target instanceof HTMLInputElement;
      const windowIsOpen = document.querySelector('dialog[open], #modal:not([hidden])') !== null;
      if (!change || isShortcut || isTyping || windowIsOpen || this.canvas.hidden) return;
      e.preventDefault(); // or the page would scroll
      this.view.orbit(...change);
    });
    this.canvas.addEventListener('mousedown', (e) => {
      if (e.button === 1) e.preventDefault();
    }); // or the page would scroll by itself
    let last = { x: 0, y: 0 }; // not movementX, whose unit differs between browsers
    this.canvas.addEventListener('pointerenter', (e) => {
      last = { x: e.clientX, y: e.clientY };
    });
    this.canvas.addEventListener('pointerdown', (e) => {
      last = { x: e.clientX, y: e.clientY };
      if (e.button) this.canvas.setPointerCapture(e.pointerId);
    });
    this.canvas.addEventListener('pointermove', (e) => {
      const { x, y } = last;
      const middle = !!(e.buttons & 4);
      last = { x: e.clientX, y: e.clientY };
      const turning = e.shiftKey && !e.buttons && e.pointerType === 'mouse'; // a touchpad is a mouse too
      if (middle || e.buttons & 2 || turning) this.drag(x, y, e.clientX, e.clientY, middle || e.ctrlKey);
    });
    this.canvas.classList.add('view3d'); // see style.css
    this.canvas.addEventListener('touchstart', (e) => this.twoFingers(e), { passive: false });
    this.canvas.addEventListener('touchmove', (e) => this.twoFingers(e), { passive: false });
    for (const end of ['touchend', 'touchcancel'] as const)
      this.canvas.addEventListener(end, () => {
        this.fingers = null;
      });
  }

  private drag(fromX: number, fromY: number, toX: number, toY: number, move: boolean): void {
    if (!move) {
      this.view.orbit((fromX - toX) * DRAG, (toY - fromY) * DRAG);
      return;
    }
    const from = this.inPicture(fromX, fromY);
    const to = this.inPicture(toX, toY);
    this.view.pan(from.x, from.y, to.x, to.y);
    if (this.view.close) this.leftAlone = this.followed; // who looks elsewhere doesn't want to be pulled back
  }

  /** Two fingers zoom, turn and move the garden; if all of it is seen, moving them tilts it. One finger belongs to GardenInput. */
  private twoFingers(e: TouchEvent): void {
    if (e.targetTouches.length !== 2) {
      this.fingers = null;
      return;
    }
    if (e.cancelable) e.preventDefault(); // the browser would scroll or zoom the page
    const [a, b] = e.targetTouches;
    const dx = b.clientX - a.clientX;
    const dy = b.clientY - a.clientY;
    const now = {
      x: (a.clientX + b.clientX) / 2,
      y: (a.clientY + b.clientY) / 2,
      apart: Math.max(20, Math.hypot(dx, dy)),
      angle: Math.atan2(dy, dx),
    };
    const before = this.fingers;
    this.fingers = now;
    if (!before) return;
    const { x, y } = this.inPicture(now.x, now.y);
    const twist = Math.atan2(Math.sin(now.angle - before.angle), Math.cos(now.angle - before.angle));
    this.view.orbit((twist * 180) / Math.PI, 0);
    this.view.zoomAt(now.apart / before.apart, x, y);
    if (this.view.close) this.drag(before.x, before.y, now.x, now.y, true);
    else this.view.orbit(0, (now.y - before.y) * DRAG);
  }

  /** Zoomed in, the view goes along with a hedgehog that is marked on its own. */
  private follow(night: Night | null, selected: ReadonlySet<number>, time: number): void {
    const [id] = selected;
    const seconds = Math.min(0.1, Math.max(0, time - this.lastTime));
    this.lastTime = time;
    this.followed = night && selected.size === 1 ? id : null;
    if (this.followed === null) this.leftAlone = null;
    if (this.followed === null || this.followed === this.leftAlone) return;
    const hog = night!.actors.find((a) => a.rec.id === id);
    if (hog && isVisible(hog)) this.view.follow(hog.x, hog.y, seconds);
  }

  /** From -1 to 1, with y up. */
  private inPicture(clientX: number, clientY: number): { x: number; y: number } {
    const r = this.canvas.getBoundingClientRect();
    return { x: ((clientX - r.left) / r.width) * 2 - 1, y: 1 - ((clientY - r.top) / r.height) * 2 };
  }

  toTile(clientX: number, clientY: number, dragging = false): { x: number; y: number } {
    const { x, y } = this.inPicture(clientX, clientY);
    // A tool stays at the height where it began: once a shrub is gone, the same point would show the tile behind it.
    const at = dragging
      ? this.view.groundAt(x, y, this.grabbed)
      : this.view.placeAt(x, y, (tx, tz) => (this.shown ? standingAt(this.shown, tx, tz) : 0));
    if (!dragging) this.grabbed = at?.y ?? 0;
    if (!at) return { x: -1, y: -1 };
    // The house goes on behind the garden, but all of it belongs to its tiles in the first row.
    const onRoof = !dragging && at.y > 0.1 && at.z < 0; // on the ground, y is only about 0
    return { x: at.x, y: onRoof ? 0.5 : at.z };
  }

  sparkle(x: number, y: number, reach: number): void {
    this.life.sparkle(x, y, reach);
  }
  clearSparkles(): void {
    this.life.clearSparkles();
  }

  draw(moment: Moment): void {
    const start = performance.now();
    if (this.pace?.tooSlow(start, document.hasFocus())) this.simplify();
    const look = lookOf(moment, this.snowed);
    const rebuilt = this.changed || look !== this.look;
    if (rebuilt) this.build(moment.game, look);
    this.resized = false;
    this.updateSurroundings(moment);
    const { night, winter, hover, selected, time } = moment;
    const flies = rainOf(moment, this.snowed) ? [] : this.butterflies;
    const moved = this.life.update({ ...moment, flies });
    this.mark(hover);
    this.follow(night, selected, time);
    // The shadows are half of the work. If nothing has moved, those of the last frame are still right.
    if (rebuilt || moved || night || winter) this.gl.shadowMap.needsUpdate = true;
    this.haze.near = this.view.depth;
    this.haze.far = this.haze.near + HAZE;
    this.picture.draw(this.scene, this.view.camera);
    if (this.meter) this.meter.element.hidden = !this.debug;
    this.meter?.count(start, this.gl);
  }

  /** Light, sky and weather, and what follows from them. */
  private updateSurroundings(moment: Moment): void {
    const { night, winter, time } = moment;
    const rain = rainOf(moment, this.snowed);
    // Snow comes and goes softly between two stages of the winter.
    const white = this.lawn.fade(winter ? winter.stageAge / LOOK_FADE : 1);
    snowCover.value = white;
    const sky = skyOf(moment, rain, white);
    const light = lightOf(sky);
    this.lights.update(light);
    hedgehogGlow.value = HEDGEHOG_GLOW * this.lamps.update(sky);
    this.sky.update(light, sky.clouds, time);
    soak(rain ? 1 : 0, colour(light.haze), colour(light.zenith));
    this.updateWind(moment, rain);
    this.water.update(light, rain, sky.clouds, time);
    this.rain.update(time, rain);
    this.snowfall.update(time, winter?.snowing ?? 0);
    this.rockets.update(winter?.rockets ?? null);
    this.fireflies.update(rain ? [] : this.flies, time, sky.phase);
    dimPoison(1 - POISON_DIMMED * (night ? 1 : (winter?.dark ?? 0)));
    this.scene.background = this.haze.color.copy(colour(light.haze));
  }

  /** The wind in the plants, and the clouds whose shadows pass over the garden. */
  private updateWind({ game, night, winter, time }: Moment, rain: number): void {
    const isSunny = !night && !winter && !this.snowed && !rain;
    blow(time, this.still ? 0 : windOf(isSunny, rain));
    driftClouds(this.still ? 0 : time, isSunny ? cloudShadow(game) : 0);
  }

  /** The tile that the pointer is on: light if the tool can be used there, red if not. */
  private mark(hover: Hover | null): void {
    this.marker.visible = !!hover && hover.ok !== null;
    if (!hover) return;
    this.marker.position.set(hover.x + 0.5, 0.03, hover.y + 0.5);
    this.marker.material.color.set(hover.ok ? '#ffffff' : '#ff3c3c');
  }

  private build(game: GameState, look: SeasonLook): void {
    if (look !== this.look) this.lawn.show(look);
    if (look !== this.look || !this.village) {
      if (this.village) {
        this.scene.remove(this.village);
        disposeVillage(this.village);
      }
      this.scene.add((this.village = buildVillage(look, this.fine)));
    }
    if (this.garden) {
      this.scene.remove(this.garden.group);
      this.garden.dispose();
    }
    this.garden = new GardenModel(game.garden, look, this.turf, this.fine, this.tiles);
    this.scene.add(this.garden.group);
    this.water.show(game.garden, look.ice);
    this.lamps.place(game.garden);
    this.shown = game.garden;
    this.flies = fliersNear(game.garden, FIREFLY_HOMES, 0.5, look.fireflies);
    this.butterflies = fliersNear(game.garden, ['flowers'], 0.6, look.butterflies);
    this.look = look;
    this.changed = false;
  }
}

/** What the light depends on. `white`: how white the ground is. */
function skyOf({ game, night, winter }: Moment, rain: number, white: number): Sky {
  // The new year is already counted in winter: until the thaw, which begins in the dark, the sun is as low as in November.
  const isOldYear = winter && winter.stage !== 'thaw';
  const rainClouds = night ? RAIN_CLOUDS.night : RAIN_CLOUDS.day;
  return {
    month: isOldYear ? SEASON_MONTHS - 1 : monthIndex(game),
    phase: night?.phase ?? null,
    dark: winter?.dark ?? null,
    white,
    clouds: rain ? rainClouds : (winter?.snowing ?? 0) * SNOW_CLOUDS,
  };
}

function windOf(isSunny: boolean, rain: number): number {
  if (rain) return WIND.rain;
  return isSunny ? WIND.day : WIND.calm;
}

const cloudShadow = ({ weather }: GameState): number => (weather === 'dry' ? CLOUD_SHADOW.dry : CLOUD_SHADOW.mild);

interface Lawned {
  look: SeasonLook;
  picture: HTMLCanvasElement;
}

/** The picture of the lawn, which fades from one look into the next. */
class Lawn {
  private canvas = document.createElement('canvas');
  readonly texture = new CanvasTexture(this.canvas);
  /** The looks with their pictures. `before` is only there while one fades into the other. */
  private before: Lawned | null = null;
  private now: Lawned | null = null;
  private shown = -1;

  constructor() {
    this.texture.colorSpace = SRGBColorSpace;
    this.texture.wrapS = this.texture.wrapT = MirroredRepeatWrapping; // the lawn goes on outside the garden
  }

  show(look: SeasonLook): void {
    this.before = this.now;
    this.now = { look, picture: lawnTexture(look) };
    this.shown = -1;
  }

  /** `f`: how far the new look has come, 1 for all of it. Returns how white it is. */
  fade(f: number): number {
    const { before, now, canvas } = this;
    const share = before ? Math.min(1, f) : 1;
    if (!now) return 0;
    if (share !== this.shown) {
      const { picture } = now;
      const ctx = canvas.getContext('2d')!;
      if (canvas.width !== picture.width || canvas.height !== picture.height) {
        canvas.width = picture.width;
        canvas.height = picture.height;
      }
      ctx.globalAlpha = 1;
      if (before && share < 1) ctx.drawImage(before.picture, 0, 0);
      ctx.globalAlpha = share;
      ctx.drawImage(picture, 0, 0);
      this.texture.needsUpdate = true;
      this.shown = share;
    }
    // Forgotten when it is over, or the next winter would begin with it.
    if (share === 1) this.before = null;
    const from = (before ?? now).look.white;
    return from + (now.look.white - from) * share;
  }
}

/** The ground outside the garden: a frame, because the garden has pits. */
function surroundings(): BufferGeometry {
  const far = 100;
  const points: number[] = [];
  for (const [x0, z0, x1, z1] of [
    [-far, -far, W + far, RIM],
    [-far, H - RIM, W + far, H + far],
    [-far, RIM, RIM, H - RIM],
    [W - RIM, RIM, W + far, H - RIM],
  ]) {
    points.push(x0, 0, z0, x0, 0, z1, x1, 0, z1, x0, 0, z0, x1, 0, z1, x1, 0, z0);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(points, 3));
  geometry.setAttribute(
    'uv',
    new Float32BufferAttribute(
      points.flatMap((value, i) => {
        const axis = i % 3; // x, y, z
        if (axis === 1) return [];
        return axis === 0 ? value / W : 1 - value / H;
      }),
      2,
    ),
  );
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
    this.element.hidden = true;
    this.element.className = 'meter'; // hidden with the canvas: see style.css
    this.element.style.cssText =
      'position:absolute;left:24px;top:8px;padding:2px 8px;border-radius:6px;background:#0008;color:#fff;font:12px monospace;pointer-events:none';
  }

  /** `start`: when the work on this frame began. */
  count(start: number, gl: WebGLRenderer): void {
    const now = performance.now();
    const seconds = (now - this.since) / 1000;
    this.frames++;
    this.work += now - start;
    if (seconds < 1) return;
    const { calls, triangles } = gl.info.render;
    this.element.textContent = `${Math.round(this.frames / seconds)} fps · ${(this.work / this.frames).toFixed(1)} ms · ${calls} calls · ${Math.round(triangles / 1000)}k triangles`;
    this.frames = this.work = 0;
    this.since = now;
  }
}
