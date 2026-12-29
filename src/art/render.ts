// Canvas rendering: a kept picture of everything that stands still, with the night over it, and on top of it
// what moves: insects, hedgehogs, guests, weather and the cursor.
import { DAWN, DRONE_SPEED, SEARCH_TIME, type Actor, type Night, type SearchDrone, hadAccident } from '../sim/night';
import { FOOD_PORTIONS, H, TILE as T, W, def, findTiles, insectCapacity, insectsLeft, isDanger, isHedgehogFriendly, isSafe, key, parseKey, plaquePlace, poisonedTiles, tileAt } from '../model/garden';
import { type Guest, type GuestKind, PHRASE_TIME, isResting } from '../sim/guests';
import { monthIndex } from '../sim/game';
import { DRY_LOOKS, MONTH_LOOKS, type SeasonLook, THAW_LOOK, WINTER_LOOK, drawWhite } from './season-art';
import type { DangerType, GameState, Garden, HedgehogRecord, Tile, TileRef, TileType } from '../model/types';
import type { Winter, WinterHog, WinterStage } from '../sim/winter';
import { MAX_WEIGHT } from '../model/hedgehog';
import { drawBlackbird } from './blackbird-art';
import { drawCat } from './cat-art';
import { HOG_SPRITE, hedgehogSprite } from './hedgehog-art';
import { type Ctx, type Rgb, blob, circle, ellipse, mix, rng } from './draw';
import { BASKET_SEATS, drawBasketDrone, drawBasketInside, drawDrone, drawSearchlight } from './drone-art';
import { drawCovers, drawGrating, drawPits, drawPlaque, drawPoisonedGround } from './house-art';
import { drawRocketGlow, drawRockets } from './fireworks-art';
import { SPARKLE_TIME, drawSparkle } from './safe-art';
import { drawInsect, paintButterfly } from './insects-art';
import { drawUndergrowth, hasUndergrowth } from './flowers-art';
import { joins, signature } from './joins';
import { drawDirt, drawGround, drawObject, drawPellets, drawPonds } from './items-art';
import { health, illnessOf, isDirty } from '../model/health';
import type { SickHog } from '../sim/illness';
import type { Mower } from '../sim/mower';
import { drawMower, drawMowerLamp, drawStation } from './mower-art';
import { icon } from './icons';
import { type Sign, drawSign } from './signs-art';
import { tr } from '../lang/i18n';

type TilePainter = typeof drawObject;

/** The finished picture of one tile, kept until its signature() changes. */
interface TilePicture { shows: string; canvas: HTMLCanvasElement }

/** How far a drawing may reach beyond its tile, in garden pixels. */
const TILE_MARGIN = 10;
/** Ground that is worth keeping. Grass is quick to draw, and a pond depends on all its neighbours. */
const KEPT_GROUND: TileType[] = ['fence', 'hole', 'pellets'];

/** Seconds in which snow comes or goes. */
const LOOK_FADE = 1.2;
const WINTER_LOOKS: Record<WinterStage, SeasonLook> = {
  frost: MONTH_LOOKS[MONTH_LOOKS.length - 1], snow: WINTER_LOOK, thaw: THAW_LOOK,
};

/** A hedgehog as far as it is drawn: one of the night, or one of the winter. */
interface Walker extends Pick<Actor, 'x' | 'y' | 'facing' | 'moving' | 'path' | 'timer'>, Partial<Pick<Actor, 'curl'>> {
  rec: Pick<HedgehogRecord, 'id' | 'name' | 'weight' | 'hoglet'> & Partial<Pick<HedgehogRecord, 'worms' | 'germs'>>;
  state: Actor['state'] | WinterHog['state'];
  rescued: Actor['rescued'] | WinterHog['rescued'];
}

export interface Hover { x: number; y: number; ok: boolean | null }

export class Renderer {
  private ctx: Ctx;
  /** The garden by day, without food and mowers. */
  private layer = document.createElement('canvas');
  /** `layer` with the food, the parked mowers and the night over it: what every frame starts from. */
  private still = document.createElement('canvas');
  /** What `still` shows; null if it must be drawn anew. */
  private stillKey: string | null = null;
  /** Found when the layer is drawn, so that not every frame has to search the garden. */
  private food: TileRef[] = [];
  private stations: TileRef[] = [];
  private pxScale = 1;
  /** Draws over everything else at night. Only set on the dev server; see debug.ts. */
  debug: ((ctx: Ctx, night: Night) => void) | null = null;
  /** Where the decorative fireflies live; follows the garden, so set with the static layer. */
  private fireflies: Flier[] = [];
  private butterflies: Flier[] = [];
  private groundPictures = new Map<string, TilePicture>();
  private undergrowthPictures = new Map<string, TilePicture>();
  private objectPictures = new Map<string, TilePicture>();
  dirty = true;
  /** Dangers that were dealt with a moment ago. `since` as in performance.now(), because the demo's animation time stands still. */
  private sparkles: { x: number; y: number; reach: number; since: number }[] = [];
  /** Shows the garden in the snow, whatever the month. Only for the demo. */
  snowed = false;
  /** The garden before the winter changed its look, while one fades into the other. */
  private before: HTMLCanvasElement | null = null;
  private look: SeasonLook = MONTH_LOOKS[0];

  constructor(private canvas: HTMLCanvasElement) {
    // The garden covers all of it. Told so, the browser needn't blend it with the page.
    this.ctx = canvas.getContext('2d', { alpha: false })!;
    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  resize(): void {
    const parent = this.canvas.parentElement!;
    const maxW = parent.clientWidth - 8;
    // Depends on the layout, so style.css knows it.
    const reserved = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--reserved'));
    // Unlike innerHeight, this stays the same while a phone's address bar slides in and out.
    const maxH = document.documentElement.clientHeight - reserved;
    const s = Math.max(0.1, Math.min(maxW / (W * T), maxH / (H * T)));
    const dpr = window.devicePixelRatio || 1;
    const width = Math.round(W * T * s * dpr), height = Math.round(H * T * s * dpr);
    if (this.pxScale === s * dpr && this.canvas.width === width && this.canvas.height === height) return;
    this.canvas.style.width = `${Math.round(W * T * s)}px`;
    this.canvas.style.height = `${Math.round(H * T * s)}px`;
    this.canvas.width = this.layer.width = this.still.width = width;
    this.canvas.height = this.layer.height = this.still.height = height;
    if (this.pxScale !== s * dpr) {
      this.pxScale = s * dpr;
      this.forgetAllTiles();
    }
    this.before = null;
    this.dirty = true;
  }

  /** Shows that the danger on this tile is dealt with. `reach` is how far around it that matters, in tiles. */
  sparkle(x: number, y: number, reach: number): void {
    this.sparkles.push({ x, y, reach, since: performance.now() });
  }

  /** For another garden. */
  clearSparkles(): void { this.sparkles = []; }

  /** Another month: every plant changes its colours, so no picture can be kept. */
  private setLook(look: SeasonLook): void {
    if (look === this.look) return;
    this.look = look;
    this.forgetAllTiles();
    this.dirty = true;
  }

  /** Converts a screen position (mouse or finger) to tile coordinates (floats). */
  toTile(clientX: number, clientY: number): { x: number; y: number } {
    const r = this.canvas.getBoundingClientRect();
    return { x: ((clientX - r.left) / r.width) * W, y: ((clientY - r.top) / r.height) * H };
  }

  /**
   * Draws a tile by copying its picture, which is painted first if there is none yet.
   * So placing one item doesn't repaint the thousands of leaves and boards of all the others.
   * The drawing may depend only on the look and on the type and seed of the tile and of those to its left, above it and in the
   * corner between them (see joins.ts), not on other neighbours, insects or `fixed`.
   */
  private stamp(ctx: Ctx, kept: Map<string, TilePicture>, paint: TilePainter, g: Garden, x: number, y: number): void {
    const tile = tileAt(g, x, y)!;
    const s = this.pxScale;
    // Whole screen pixels, so that copying doesn't blur the picture.
    const left = Math.floor((x * T - TILE_MARGIN) * s), top = Math.floor((y * T - TILE_MARGIN) * s);
    let pic = kept.get(key(x, y));
    if (!pic) {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = Math.ceil((T + 2 * TILE_MARGIN) * s) + 1;
      const pctx = canvas.getContext('2d')!;
      pctx.setTransform(s, 0, 0, s, -left, -top);
      paint(pctx, g, x, y, this.look);
      // Undergrowth is a flower bed, whatever stands on it.
      const covered: Tile = kept === this.undergrowthPictures ? { ...tile, type: 'flowers' } : tile;
      drawWhite(pctx, x * T, y * T, covered, this.look.white, joins(g, x, y, ['shrub']).some((j) => j.dx > 0));
      pic = { shows: signature(g, x, y), canvas };
      kept.set(key(x, y), pic);
    }
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(pic.canvas, left, top);
    ctx.restore();
  }

  private forgetAllTiles(): void {
    for (const kept of [this.groundPictures, this.undergrowthPictures, this.objectPictures]) kept.clear();
  }

  /** Drops the pictures of tiles that were changed or removed, and of those that join them. */
  private forgetChangedTiles(g: Garden): void {
    for (const kept of [this.groundPictures, this.undergrowthPictures, this.objectPictures]) {
      for (const [k, pic] of kept) if (signature(g, ...parseKey(k)) !== pic.shows) kept.delete(k);
    }
  }

  /** The winter's look. Snow comes and goes softly: the layer painted before is kept for a moment. */
  private setWinterLook(winter: Winter): void {
    const look = WINTER_LOOKS[winter.stage];
    if (look !== this.look && !this.dirty && winter.stageAge < LOOK_FADE) {
      this.before = document.createElement('canvas');
      this.before.width = this.layer.width;
      this.before.height = this.layer.height;
      this.before.getContext('2d')!.drawImage(this.layer, 0, 0);
    }
    this.setLook(look);
  }

  private drawStatic(g: Garden): void {
    this.forgetChangedTiles(g);
    const ctx = this.layer.getContext('2d')!;
    ctx.setTransform(this.pxScale, 0, 0, this.pxScale, 0, 0);
    ctx.clearRect(0, 0, W * T, H * T);
    ctx.imageSmoothingEnabled = true;
    // Three passes, so a shadow falls on the ground but never on another object.
    ctx.drawImage(lawnTexture(this.look), 0, 0, W * T, H * T);
    drawPoisonedGround(ctx, g, this.look.white);
    for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) {
      if (KEPT_GROUND.includes(tileAt(g, x, y)!.type)) this.stamp(ctx, this.groundPictures, drawGround, g, x, y);
      else drawGround(ctx, g, x, y, this.look);
    }
    for (const { x, y } of findTiles(g, () => true)) {
      if (hasUndergrowth(g, x, y)) this.stamp(ctx, this.undergrowthPictures, drawUndergrowth, g, x, y);
    }
    drawPonds(ctx, g, this.look);
    drawPits(ctx, g, this.look.white);
    this.food = findTiles(g, (t) => t.type === 'food');
    this.stations = findTiles(g, (t) => t.type === 'mower');
    for (const { x, y } of this.stations) drawStation(ctx, x * T, y * T, isSafe(g, x, y), this.look.white);
    ctx.globalAlpha = SHADOW_ALPHA;
    ctx.drawImage(shadowLayer(g, this.look.shadow), 0, 0, W * T, H * T);
    ctx.globalAlpha = 1;
    for (const { x, y } of findTiles(g, (t) => t.type in SHADOWS)) {
      this.stamp(ctx, this.objectPictures, drawObject, g, x, y);
    }
    drawCovers(ctx, g);
    for (const { x, y, t } of findTiles(g, (t) => !!t.dirt && (t.type === 'food' || t.type === 'grass'))) drawDirt(ctx, x, y, t.dirt!, t.seed);
    const plaque = isHedgehogFriendly(g) && plaquePlace(g);
    if (plaque) drawPlaque(ctx, (plaque.x + 0.5) * T, (plaque.y + 0.5) * T + 1.5, 1.3);
    this.fireflies = fliersNear(g, FIREFLY_HOMES, 0.5, this.look.fireflies);
    this.butterflies = fliersNear(g, ['flowers'], 0.6, this.look.butterflies);
    this.stillKey = null;
    this.dirty = false;
  }

  /**
   * Brings `still` up to date. The night over the whole garden is by far the most expensive thing to draw, so this
   * only does something when a part of the picture has changed.
   */
  private drawStill(night: Night | null, winter: Winter | null, out: readonly Mower[], colour: NightColour | null): void {
    const portions = this.food.map(({ t }) => (winter ? 0 : night ? t.portions ?? 0 : FOOD_PORTIONS));
    const parked = this.stations.filter(({ x, y }) => !out.some(({ station }) => station.x === x && station.y === y));
    const now = JSON.stringify([portions, parked.map(({ x, y }) => key(x, y)), colour]);
    if (now === this.stillKey && !this.before) return;
    this.stillKey = now;
    const ctx = this.still.getContext('2d')!;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(this.layer, 0, 0);
    if (this.before) {
      const left = winter ? 1 - winter.stageAge / LOOK_FADE : 0;
      if (left > 0) {
        ctx.globalAlpha = Math.min(1, left);
        ctx.drawImage(this.before, 0, 0);
        ctx.globalAlpha = 1;
      } else this.before = null;
    }
    ctx.setTransform(this.pxScale, 0, 0, this.pxScale, 0, 0);
    this.food.forEach(({ x, y, t }, i) => drawPellets(ctx, x, y, portions[i], t.seed));
    for (const { x, y } of parked) drawMower(ctx, (x + 0.5) * T, (y + 0.5) * T, -Math.PI / 2);
    if (colour) drawNightOverlay(ctx, colour);
  }

  draw(
    game: GameState, night: Night | null, winter: Winter | null, guests: Guest[], mowers: readonly Mower[], sick: readonly SickHog[], hover: Hover | null,
    selected: ReadonlySet<number>, time: number,
  ): void {
    const g = game.garden;
    const raining = !winter && !this.snowed && game.weather === 'rain';
    if (winter) this.setWinterLook(winter);
    else this.setLook(this.snowed ? WINTER_LOOK : (game.weather === 'dry' ? DRY_LOOKS : MONTH_LOOKS)[monthIndex(game)]);
    if (this.dirty) this.drawStatic(g);
    const colour = winter ? winterNight(winter.dark) : night && overlay(night.phase);
    this.drawStill(night, winter, mowers, colour);
    const ctx = this.ctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(this.still, 0, 0);
    ctx.setTransform(this.pxScale, 0, 0, this.pxScale, 0, 0);

    for (const m of mowers) {
      if (colour) drawMowerInTheDark(ctx, m, colour, this.pxScale);
      else drawMower(ctx, m.x * T, m.y * T, m.facing);
    }

    const lowestFirst = [...guests].sort((a, b) => a.up - b.up);
    if (winter) this.drawWinter(winter, time);
    else if (night) {
      for (const m of mowers) drawMowerLamp(ctx, m.x * T, m.y * T, m.facing);
      if (raining) drawRain(ctx, time, 1);
      drawDroppings(ctx, night.droppings);
      for (const ins of night.insects) drawInsect(ctx, ins, time);
      const drawSome = (flying: boolean): void => {
        for (const a of lowestFirst) {
          if (a.up > 0 === flying) drawGuest(ctx, a, time, overlay(night.phase).alpha / NIGHT_ALPHA, this.pxScale);
        }
      };
      drawSome(false); // on the ground, below the hedgehogs, so that these are never hidden
      for (const a of night.actors) {
        if (a.state === 'sleeping') drawZzz(ctx, a.x, a.y, time + a.rec.id);
        else if (a.state !== 'waiting' && a.state !== 'gone' && !a.rescued) drawHedgehog(ctx, a, time, selected.has(a.rec.id), this.pxScale);
      }
      drawSome(true);
      // Rescues last: the drone and what it carries fly above all others.
      for (const a of night.actors) {
        if (hadAccident(a) && a.state !== 'gone') drawRescue(ctx, a, time, night.phase, selected.has(a.rec.id), this.pxScale);
      }
      for (const d of night.drones) drawSearch(ctx, d, time, selected, this.pxScale);
      if (!raining) drawFireflies(ctx, this.fireflies, time, fireflyAlpha(night.phase), this.pxScale);
    } else {
      const lyingOut = new Set(sick.map((s) => s.rec));
      const occupied = new Set(game.hedgehogs.filter((r) => r.nest && !r.awayNights && !lyingOut.has(r)).map((r) => r.nest!));
      for (const k of occupied) {
        const [x, y] = parseKey(k);
        drawZzz(ctx, x + 0.5, y + 0.5, time + x);
      }
      for (const { rec, x, y, facing } of sick) {
        const lying: Walker = { rec, x: x + 0.5, y: y + 0.5, facing, moving: false, path: [], timer: 0, state: 'sick', rescued: null };
        drawHedgehog(ctx, lying, time, false, this.pxScale);
      }
      for (const a of lowestFirst) drawGuest(ctx, a, time, 0, this.pxScale);
      if (raining) drawRain(ctx, time, DAY_RAIN);
      else drawButterflies(ctx, this.butterflies, time);
    }

    this.sparkles = this.sparkles.filter((s) => performance.now() - s.since < SPARKLE_TIME * 1000);
    for (const s of this.sparkles) drawSparkle(ctx, s.x, s.y, (performance.now() - s.since) / 1000, s.reach);

    if (night) this.debug?.(ctx, night);

    if (hover && hover.ok !== null) {
      ctx.fillStyle = hover.ok ? 'rgba(255,255,255,0.25)' : 'rgba(255,60,60,0.3)';
      ctx.strokeStyle = hover.ok ? 'rgba(255,255,255,0.8)' : 'rgba(255,80,80,0.9)';
      ctx.lineWidth = 1.5;
      ctx.fillRect(hover.x * T, hover.y * T, T, T);
      ctx.strokeRect(hover.x * T + 0.75, hover.y * T + 0.75, T - 1.5, T - 1.5);
    }
  }

  private drawWinter(winter: Winter, time: number): void {
    const { ctx } = this, { dark, rockets } = winter;
    drawRocketGlow(ctx, rockets);
    for (const nest of new Set(winter.sleepers.map((s) => s.nest))) {
      if (!winter.asleepIn(nest).length) continue;
      const [x, y] = parseKey(nest);
      drawZzz(ctx, x + 0.5, y + 0.5, time + x, mix(ZZZ_ON_SNOW, ZZZ, dark));
    }
    for (const h of winter.hogs) if (!h.rescued) drawHedgehog(ctx, h, time, false, this.pxScale);
    drawSnowfall(ctx, time, winter.snowing);
    drawRockets(ctx, rockets);
    for (const h of winter.hogs) if (h.rescued) drawRescue(ctx, h, time, 0, false, this.pxScale);
  }
}

// ---------------------------------------------------------------- lawn

/** Smooth 2D value noise in [0, 1): random values on an integer lattice, blended with smoothstep. */
function valueNoise(seed: number): (x: number, y: number) => number {
  const hash = (ix: number, iy: number): number => {
    let h = (Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + seed) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  const smooth = (t: number): number => t * t * (3 - 2 * t);
  return (x, y) => {
    const ix = Math.floor(x), iy = Math.floor(y);
    const fx = smooth(x - ix), fy = smooth(y - iy);
    const top = hash(ix, iy) + (hash(ix + 1, iy) - hash(ix, iy)) * fx;
    const bottom = hash(ix, iy + 1) + (hash(ix + 1, iy + 1) - hash(ix, iy + 1)) * fx;
    return top + (bottom - top) * fy;
  };
}

const LAWN_CELL = 2;                     // texture pixel size in garden pixels
/** The last one built, and its look. */
let lawn: { look: SeasonLook; canvas: HTMLCanvasElement } | null = null;

/**
 * The lawn under the whole garden: colour from layered noise in garden coordinates, so
 * light patches and darker clumps run across tile borders. Built once per month and scaled
 * up smoothly.
 */
function lawnTexture(look: SeasonLook): HTMLCanvasElement {
  if (lawn?.look === look) return lawn.canvas;
  const [dark, light] = look.lawn;
  const w = (W * T) / LAWN_CELL, h = (H * T) / LAWN_CELL;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const lctx = canvas.getContext('2d')!;
  const img = lctx.createImageData(w, h);
  // Octaves in tiles: broad patches, clumps, fine grain.
  const octaves = [{ n: valueNoise(1), size: 7, weight: 0.55 },
                   { n: valueNoise(2), size: 2, weight: 0.3 },
                   { n: valueNoise(3), size: 0.6, weight: 0.15 }];
  for (let py = 0; py < h; py++) {
    for (let px = 0; px < w; px++) {
      const tx = (px * LAWN_CELL) / T, ty = (py * LAWN_CELL) / T;
      let v = 0;
      for (const o of octaves) v += o.n(tx / o.size, ty / o.size) * o.weight;
      v = Math.min(1, Math.max(0, (v - 0.5) * 1.6 + 0.5)); // more contrast
      const i = (py * w + px) * 4;
      for (let c = 0; c < 3; c++) img.data[i + c] = dark[c] + (light[c] - dark[c]) * v;
      img.data[i + 3] = 255;
    }
  }
  lctx.putImageData(img, 0, 0);
  lawn = { look, canvas };
  return canvas;
}

// ---------------------------------------------------------------- shadows

const SHADOW_RES = 0.5;     // shadow layer pixels per garden pixel; lower is softer
const SHADOW_ALPHA = 0.32;
const LIGHT = [0.6, 0.8];   // shadow offset per pixel of height: light from the top left

/**
 * The ground an object covers and how high it is, in pixels within its tile. An ellipse
 * has centre (x, y) and radii (w, h); a rect has corner (x, y) and size (w, h).
 * An object without an entry in SHADOWS is not drawn at all.
 */
interface Footprint { kind: 'ellipse' | 'rect'; x: number; y: number; w: number; h: number; height: number }

const SHADOWS: Partial<Record<TileType, Footprint>> = {
  flowers: { kind: 'ellipse', x: 12, y: 12, w: 10, h: 10, height: 1 },
  shrub:   { kind: 'ellipse', x: 12, y: 13, w: 12, h: 10, height: 5 },
  logs:    { kind: 'ellipse', x: 12.5, y: 12, w: 11.5, h: 8, height: 3 },
  leaves:  { kind: 'ellipse', x: 12, y: 12.5, w: 11.5, h: 9, height: 1.5 },
  compost: { kind: 'rect', x: 2, y: 2, w: 20, h: 20, height: 2.5 },
  house:   { kind: 'rect', x: 3, y: 6, w: 18, h: 17, height: 7 },
  water:   { kind: 'ellipse', x: 12, y: 12, w: 7, h: 7, height: 1.5 },
  food:    { kind: 'rect', x: 2, y: 2, w: 20, h: 20, height: 1.5 },
  wall:    { kind: 'rect', x: 0, y: 0, w: 24, h: 24, height: 6 },
};

let shadows: HTMLCanvasElement | null = null;

/**
 * All object shadows in one opaque, low-resolution layer. Drawn with one alpha, overlapping
 * shadows don't get darker, and scaling the layer up smoothly softens the edges.
 */
function shadowLayer(g: Garden, color: string): HTMLCanvasElement {
  shadows ??= document.createElement('canvas');
  shadows.width = W * T * SHADOW_RES;
  shadows.height = H * T * SHADOW_RES;
  const sctx = shadows.getContext('2d')!;
  sctx.setTransform(SHADOW_RES, 0, 0, SHADOW_RES, 0, 0);
  sctx.fillStyle = color;
  for (const { x, y, t } of findTiles(g, (t) => t.type in SHADOWS)) {
    const f = SHADOWS[t.type]!;
    const sx = x * T + f.x + f.height * LIGHT[0], sy = y * T + f.y + f.height * LIGHT[1];
    if (f.kind === 'ellipse') ellipse(sctx, sx, sy, f.w, f.h);
    else { sctx.beginPath(); sctx.roundRect(sx, sy, f.w, f.h, 2); sctx.fill(); }
    // Under a hedge it goes through.
    for (const j of joins(g, x, y, ['shrub'])) {
      ellipse(sctx, j.x + f.height * LIGHT[0], j.y + 1 + f.height * LIGHT[1], 6 + j.dx * 0.35, 6 + j.dy * 0.35);
    }
  }
  return shadows;
}

// ---------------------------------------------------------------- night

// ---------------------------------------------------------------- ambient life
// Pure decoration, not part of the simulation: hedgehogs don't see these animals and
// nothing is saved. Each one is anchored to a tile and its position is a function of
// the time, so no state is kept between frames.

/** An animal's home tile and its own random seed. */
interface Flier { x: number; y: number; seed: number }

const FIREFLY_HOMES: TileType[] = ['shrub', 'flowers', 'pond', 'leaves', 'logs'];

/** Anchors on tiles of the given types: on average `perTile` each, at most `max`. */
function fliersNear(g: Garden, types: TileType[], perTile: number, max: number): Flier[] {
  const out: Flier[] = [];
  for (const { x, y, t } of findTiles(g, (t) => types.includes(t.type))) {
    if (rng((t.seed + 0.75) % 1)() < perTile) out.push({ x, y, seed: (t.seed + 0.6) % 1 });
  }
  // Keep a random but stable subset: in row order the first `max` would all sit in the top rows.
  return out.sort((a, b) => a.seed - b.seed).slice(0, max);
}

/** Fireflies come out after dusk and are gone before dawn ends. */
function fireflyAlpha(phase: number): number {
  const rise = (phase - DUSK) / 0.08, fall = (DAWN + 0.06 - phase) / 0.06;
  return Math.max(0, Math.min(1, rise, fall));
}

/** How far the light around a firefly reaches, in garden pixels. */
const HALO = 7;
let halo: { pxScale: number; canvas: HTMLCanvasElement } | null = null;

/** The light around a firefly at its brightest. */
function haloPicture(pxScale: number): HTMLCanvasElement {
  if (halo?.pxScale === pxScale) return halo.canvas;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = Math.ceil(2 * HALO * pxScale);
  const ctx = canvas.getContext('2d')!, r = canvas.width / 2;
  const light = ctx.createRadialGradient(r, r, 0, r, r, r);
  light.addColorStop(0, 'rgba(210,255,120,0.5)');
  light.addColorStop(1, 'rgba(210,255,120,0)');
  ctx.fillStyle = light;
  ctx.fillRect(0, 0, 2 * r, 2 * r);
  halo = { pxScale, canvas };
  return canvas;
}

function drawFireflies(ctx: Ctx, flies: Flier[], time: number, alpha: number, pxScale: number): void {
  if (alpha <= 0) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter'; // light adds up, it doesn't cover
  for (const f of flies) {
    const r = rng(f.seed);
    const speed = 0.15 + r() * 0.2, ph = r() * 100, rate = 0.8 + r() * 0.6;
    // Mostly dark, with a short glow now and then.
    const glow = Math.max(0, Math.sin(time * rate + ph)) ** 6 * alpha;
    if (glow < 0.02) continue;
    const x = (f.x + 0.5 + Math.sin(time * speed + ph) * 1.2 + Math.sin(time * speed * 2.3 + ph * 2) * 0.4) * T;
    const y = (f.y + 0.5 + Math.cos(time * speed * 0.8 + ph) * 0.9) * T - 4;
    ctx.globalAlpha = glow;
    ctx.drawImage(haloPicture(pxScale), x - HALO, y - HALO, 2 * HALO, 2 * HALO);
    ctx.fillStyle = 'rgb(250,255,200)';
    circle(ctx, x, y, 0.9);
  }
  ctx.restore();
}

const BUTTERFLY_SIZE = 1.3;
const BUTTERFLY_COLORS: Rgb[] = [[246, 240, 224], [240, 208, 92], [222, 130, 66], [134, 168, 226]];

/** Butterflies flutter around flower beds by day; wing width follows the wing beat. */
function drawButterflies(ctx: Ctx, flies: Flier[], time: number): void {
  for (const f of flies) {
    const r = rng(f.seed);
    const speed = 0.25 + r() * 0.2, ph = r() * 100, beat = 9 + r() * 4;
    const color = BUTTERFLY_COLORS[Math.floor(r() * BUTTERFLY_COLORS.length)];
    const at = (t: number) => ({
      x: (f.x + 0.5 + Math.sin(t * speed + ph) * 1.6 + Math.sin(t * speed * 3.1 + ph) * 0.3) * T,
      y: (f.y + 0.5 + Math.cos(t * speed * 0.7 + ph) * 1.2 + Math.sin(t * speed * 2.3) * 0.3) * T,
    });
    const p = at(time), ahead = at(time + 0.1);
    const flap = 0.25 + 0.75 * Math.abs(Math.sin(time * beat + ph));
    // Its shadow on the ground, offset like all shadows, since it flies above the lawn.
    ctx.fillStyle = 'rgba(12,30,8,0.18)';
    ellipse(ctx, p.x + 4, p.y + 5, 2.4 * flap * BUTTERFLY_SIZE, 1.3 * BUTTERFLY_SIZE);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(Math.atan2(ahead.y - p.y, ahead.x - p.x) + Math.PI / 2); // head first
    ctx.scale(BUTTERFLY_SIZE, BUTTERFLY_SIZE);
    paintButterfly(ctx, color, flap);
    ctx.restore();
  }
}

const DUSK = 0.08;                                    // fraction of the night that is dusk
const DUSK_TINT: [number, number, number] = [170, 95, 45];
const NIGHT_TINT: [number, number, number] = [10, 18, 48];
const DAWN_TINT: [number, number, number] = [80, 48, 68];

const NIGHT_ALPHA = 0.62;                             // how much the overlay covers at its darkest
const SNOW_NIGHT_ALPHA = 0.74;                        // more, because snow is so much brighter than grass

/** What lies over the garden when it is dark. */
interface NightColour { alpha: number; tint: Rgb }

/** Twilight changes in so many steps, too small to be seen: each one draws the still picture anew. */
const TWILIGHT_STEPS = 60;
const inSteps = (f: number): number => Math.round(f * TWILIGHT_STEPS) / TWILIGHT_STEPS;

/** Dusk fades from a rosy sunset into night blue; dawn warms up again. */
function overlay(phase: number): NightColour {
  if (phase < DUSK) {
    const f = inSteps(phase / DUSK);
    return { alpha: 0.25 + f * (NIGHT_ALPHA - 0.25), tint: mix(DUSK_TINT, NIGHT_TINT, f) };
  }
  if (phase > DAWN) {
    const f = inSteps((phase - DAWN) / (1 - DAWN));
    return { alpha: NIGHT_ALPHA - f * 0.4, tint: mix(NIGHT_TINT, DAWN_TINT, f) };
  }
  return { alpha: NIGHT_ALPHA, tint: NIGHT_TINT };
}

/** The same between two seasons. `dark` is from 0 (day) to 1. */
function winterNight(dark: number): NightColour | null {
  const f = inSteps(dark);
  return f > 0 ? { alpha: SNOW_NIGHT_ALPHA * f, tint: mix(DUSK_TINT, NIGHT_TINT, f) } : null;
}

function drawNightOverlay(ctx: Ctx, { alpha: a, tint }: NightColour): void {
  ctx.fillStyle = `rgba(${tint.map(Math.round).join(',')},${a})`;
  ctx.fillRect(0, 0, W * T, H * T);
  const grad = ctx.createRadialGradient(W * T * 0.5, H * T * 0.45, 40, W * T * 0.5, H * T * 0.5, W * T * 0.65);
  grad.addColorStop(0, 'rgba(0,0,0,0)');
  grad.addColorStop(1, `rgba(0,0,10,${a * 0.5})`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W * T, H * T);
}

const ZZZ: Rgb = [230, 240, 255];
const ZZZ_ON_SNOW: Rgb = [52, 84, 132];

function drawZzz(ctx: Ctx, x: number, y: number, time: number, color = ZZZ): void {
  const f = (time * 0.5) % 1;
  ctx.font = 'bold 7px sans-serif';
  ctx.fillStyle = `rgba(${color.map(Math.round).join(',')},${0.9 - f * 0.8})`;
  ctx.fillText('z', x * T + 4 + f * 4, y * T - 6 - f * 7);
  ctx.font = 'bold 5px sans-serif';
  ctx.fillText('z', x * T + 1 + f * 3, y * T - 3 - f * 5);
}

/** Falling flakes, as a function of the time like the fireflies. `amount` is from 0 to 1. */
function drawSnowfall(ctx: Ctx, time: number, amount: number): void {
  if (amount <= 0) return;
  // A cold, dim light, so that the flakes stand out against the snow on the ground.
  ctx.fillStyle = `rgba(52,78,128,${0.16 * amount})`;
  ctx.fillRect(0, 0, W * T, H * T);
  const r = rng(0.4);
  for (let i = 0; i < FLAKES * amount; i++) {
    const size = 0.8 + r() * 1.5, speed = 22 + size * 14, x = r() * W * T, y = r() * H * T, sway = r() * 6;
    ctx.fillStyle = `rgba(255,255,255,${0.6 + r() * 0.4})`;
    circle(ctx, x + Math.sin(time * 0.9 + sway) * 7, (y + time * speed) % (H * T), size);
  }
}
const FLAKES = 220;

/**
 * Rain, as a function of the time like the snow: streaks, and rings where drops hit the ground. `amount` is from
 * 0 to 1. It is faint, and drawn below the insects and hedgehogs at night, so that these stay easy to see.
 */
function drawRain(ctx: Ctx, time: number, amount: number): void {
  ctx.save();
  ctx.fillStyle = `rgba(46,60,84,${RAIN_GLOOM})`;
  ctx.fillRect(0, 0, W * T, H * T);
  const r = rng(0.7);
  ctx.strokeStyle = 'rgba(206,222,240,0.34)';
  ctx.lineWidth = 0.7;
  ctx.beginPath();
  for (let i = 0; i < DROPS * amount; i++) {
    const length = 7 + r() * 7, speed = 260 + length * 14, height = H * T + length;
    const y = (r() * height + time * speed) % height, x = r() * (W * T + 40) - y * RAIN_SLANT;
    ctx.moveTo(x, y);
    ctx.lineTo(x + length * RAIN_SLANT, y - length);
  }
  ctx.stroke();
  ctx.lineWidth = 0.6;
  for (let i = 0; i < SPLASHES * amount; i++) {
    const turn = time / SPLASH_TIME + r(), age = turn % 1;
    const at = rng((Math.floor(turn) * 0.618034 + i * 0.0137) % 1); // another place for every drop
    ctx.strokeStyle = `rgba(214,228,244,${0.4 * (1 - age)})`;
    ctx.beginPath();
    ctx.ellipse(at() * W * T, at() * H * T, 0.6 + age * 3, 0.4 + age * 1.8, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}
const DROPS = 170;
const RAIN_SLANT = 0.12;
const RAIN_GLOOM = 0.14;
const SPLASHES = 110;
const SPLASH_TIME = 0.55; // seconds
/** By day it only drizzles, so that it doesn't get in the way of building. */
const DAY_RAIN = 0.4;

/** How far a mower reaches from its middle, with its shadow, in garden pixels. */
const MOWER_SIZE = 20;
let mowerPicture: HTMLCanvasElement | null = null;

/**
 * A driving mower lies above the still picture, which has the night in it already. So it gets the night's colour on
 * its own: painted beside the garden, and then coloured only where there is paint.
 */
function drawMowerInTheDark(ctx: Ctx, m: Mower, colour: NightColour, pxScale: number): void {
  const left = Math.floor((m.x * T - MOWER_SIZE) * pxScale), top = Math.floor((m.y * T - MOWER_SIZE) * pxScale);
  mowerPicture ??= document.createElement('canvas');
  mowerPicture.width = mowerPicture.height = Math.ceil(2 * MOWER_SIZE * pxScale) + 1; // also clears it
  const mctx = mowerPicture.getContext('2d')!;
  mctx.setTransform(pxScale, 0, 0, pxScale, -left, -top);
  drawMower(mctx, m.x * T, m.y * T, m.facing);
  mctx.globalCompositeOperation = 'source-atop';
  drawNightOverlay(mctx, colour);
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(mowerPicture, left, top);
  ctx.restore();
}

/** The line along which a sausage lies curled up. Stretched out, it looks like a grub at this size. */
const CURL = [[-3.4, 1.8], [0, 2.4], [3, 1], [1.8, -1.5], [-1.4, -1.2]];

/** Dark green and slimy: the sign of an upset stomach. Matt and lumpy, and each a little different. */
function drawDroppings(ctx: Ctx, droppings: Night['droppings']): void {
  for (const { x, y } of droppings) {
    const r = rng((x * 0.37 + y * 0.73) % 1), about = (spread: number): number => (r() - 0.5) * spread;
    ctx.save();
    ctx.translate(x * T, y * T);
    ctx.rotate(r() * Math.PI * 2);
    drawSlime(ctx, r);
    const lumps = CURL.slice(1).flatMap(([x1, y1], i) => [0, 0.34, 0.68].map((f) => {
      const [x0, y0] = CURL[i];
      return [x0 + (x1 - x0) * f + about(0.5), y0 + (y1 - y0) * f + about(0.5), 1.45 * (0.8 + r() * 0.4)];
    }));
    for (const [lx, ly, size] of lumps) blob(ctx, lx, ly + 0.35, size + 0.5, size + 0.45, '#10190f');
    for (const [lx, ly, size] of lumps) blob(ctx, lx, ly, size, size * 0.95, '#2a4025');
    for (const [lx, ly, size] of lumps) {
      blob(ctx, lx + about(size), ly - r() * size * 0.6, size * 0.45, size * 0.35, '#3c5230');
      if (r() < 0.4) blob(ctx, lx + about(size), ly + about(size), 0.35, 0.3, r() < 0.5 ? '#120f0a' : '#566b40'); // crumbs
    }
    ctx.restore();
  }
}

/** A flat, uneven stain. */
function drawSlime(ctx: Ctx, r: () => number): void {
  const rim = Array.from({ length: 8 }, (_, i) => {
    const angle = (i / 8) * Math.PI * 2, d = 4.8 * (0.7 + r() * 0.5);
    return { x: Math.cos(angle) * d * 1.25, y: 0.5 + Math.sin(angle) * d };
  });
  ctx.fillStyle = 'rgba(104,122,70,0.42)';
  ctx.beginPath();
  rim.forEach((p, i) => {
    const next = rim[(i + 1) % rim.length];
    ctx.quadraticCurveTo(p.x, p.y, (p.x + next.x) / 2, (p.y + next.y) / 2);
  });
  ctx.fill();
}

/** Seconds from one fit of coughing to the next, and how long one lasts: two coughs. */
const COUGH_EVERY = 4.5;
const COUGH_TIME = 1;

/** How far into a fit of coughing one with too many worms is: 0 to 1, or null between them. */
function coughing(r: Walker['rec'], time: number): number | null {
  if (r.worms === undefined || r.germs === undefined) return null;
  const load = { worms: r.worms, germs: r.germs };
  if (health(load) === 'fit' || illnessOf(load) !== 'worms') return null;
  const t = (time + r.id * 1.9) % COUGH_EVERY;
  return t < COUGH_TIME ? t / COUGH_TIME : null;
}

/** Two small clouds in front of the nose, one after the other. Painted in the hedgehog's own frame. */
function drawCough(ctx: Ctx, f: number): void {
  for (const from of [0, 0.4]) {
    const age = (f - from) / 0.6;
    if (age <= 0 || age >= 1) continue;
    ctx.fillStyle = `rgba(240,244,250,${0.75 * (1 - age)})`;
    for (const [dx, dy, r] of [[0, 0, 1.6], [2.4, -1.5, 1.2], [2.2, 1.7, 1]]) circle(ctx, 14 + age * 5 + dx, dy * (1 + age), r * (0.7 + age));
  }
}

/** What stands above a hedgehog. All that need the drone share a sign: the tooltip says what happened. */
const STATE_SIGN: Partial<Record<Walker['state'], Sign>> = {
  eat: 'beetle', feed: 'bowl', drink: 'drop', toNest: 'house',
  quarrel: 'exclamation', scared: 'exclamation',
  inPond: 'warning', trapped: 'warning', hurt: 'warning', sick: 'warning', weak: 'warning',
};

/** How deep a hedgehog is in the water or in a pit: 0 on the edge, 1 once it is in the middle of that tile. */
function sinking(a: Walker): number {
  if (a.state !== 'inPond' && a.state !== 'trapped') return 0;
  const [target] = a.path;
  return target ? 1 - Math.min(1, Math.hypot(target[0] - a.x, target[1] - a.y)) : 1;
}

/** How far the middle of a light well's shaft lies above the middle of its tile, in pixels. */
const SHAFT_OFFSET = 4.6;

/** A hedgehog that had an accident, and the drone: on its way for as long as the timer runs. */
function drawRescue(ctx: Ctx, a: Walker, time: number, phase: number, selected: boolean, pxScale: number): void {
  const carried = a.state === 'airlift';
  const x = a.x * T, droneY = (a.y - (carried ? 0 : a.timer * DRONE_SPEED)) * T;
  if (a.rescued !== 'winter') drawSearchlight(ctx, x, droneY); // in winter it comes by day
  if (a.state === 'inPond') drawRipples(ctx, x, a.y * T, time, sinking(a));
  ctx.save();
  // The shaft lies at the wall, not in the middle of its tile.
  if (a.rescued === 'lightwell') ctx.translate(0, -SHAFT_OFFSET * sinking(a));
  drawHedgehog(ctx, a, time, selected, pxScale);
  if (a.state === 'trapped') { // in the shadow of the walls
    ctx.fillStyle = `rgba(6,10,22,${0.5 * sinking(a)})`;
    circle(ctx, x, a.y * T, 7);
  }
  ctx.restore();
  if (a.rescued === 'lightwell' && sinking(a) === 1) { // once it is down there, the grating is above it
    const { alpha, tint } = overlay(phase);
    drawGrating(ctx, Math.floor(a.x) * T, Math.floor(a.y) * T, (c) => mix(c, tint, alpha));
  }
  drawDrone(ctx, x, droneY, time, carried);
}

/** The drone on its second flight, with the hoglets it has found so far in its basket. */
function drawSearch(ctx: Ctx, d: SearchDrone, time: number, selected: ReadonlySet<number>, pxScale: number): void {
  const x = d.x * T, y = d.y * T;
  // While it hovers over a house or a hoglet, the light circles over the spot.
  const looking = !d.leaving && d.target && d.hover < SEARCH_TIME;
  drawSearchlight(ctx, x + (looking ? Math.cos(time * 3) * 7 : 0), y + (looking ? Math.sin(time * 3) * 5 : 0));
  drawBasketInside(ctx, x, y, time);
  d.basket.forEach((a, i) => {
    const [dx, dy] = BASKET_SEATS[i % BASKET_SEATS.length];
    ctx.save();
    // A little smaller than on the ground: they huddle, and up to four must fit.
    ctx.translate(x + dx, y + dy);
    ctx.scale(0.8, 0.8);
    ctx.translate(-x, -y);
    drawHedgehog(ctx, a, time, selected.has(a.rec.id), pxScale);
    ctx.restore();
  });
  drawBasketDrone(ctx, x, y, time);
}

/** Rings spreading from a swimming hedgehog. They stay within its pond tile. */
function drawRipples(ctx: Ctx, x: number, y: number, time: number, strength: number): void {
  ctx.lineWidth = 0.7;
  for (let i = 0; i < 3; i++) {
    const f = (time * 0.7 + i / 3) % 1;
    ctx.strokeStyle = `rgba(200,228,240,${0.55 * (1 - f) * strength})`;
    ctx.beginPath();
    ctx.ellipse(x, y, 6 + f * 5, 5 + f * 4.5, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawHedgehog(ctx: Ctx, a: Walker, time: number, selected: boolean, pxScale: number): void {
  const r = a.rec;
  const size = r.hoglet ? 0.45 + (r.weight - 150) / 900 : 0.8 + 0.35 * Math.max(0, (r.weight - 300) / (MAX_WEIGHT - 300));
  const s = size * (1 - 0.3 * sinking(a)); // in the water, only its back shows; in a pit, it is further down
  const x = a.x * T, y = a.y * T;

  if (selected) {
    ctx.strokeStyle = '#ffe066';
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(x, y, 14 * s + 2, 0, Math.PI * 2); ctx.stroke();
  }

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(a.facing);
  ctx.scale(s, s);
  const step = a.moving ? Math.sin(time * 20 + r.id) : 0;
  const curl = a.curl ?? 0, ball = Math.max(0, curl - 1);
  const sniff = a.state === 'sniff' || a.state === 'avoid' || a.state === 'eat' || a.state === 'feed' ? Math.sin(time * 14) * 0.4 : 0;

  const cough = ball || a.state === 'airlift' ? null : coughing(r, time);
  const jerk = cough === null ? 0 : -1.4 * Math.abs(Math.sin(cough * Math.PI * 2)); // back, with every cough

  if (!a.rescued) {
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ellipse(ctx, 1, 2 - ball * 0.5, 11 - ball * 1.5, 8 + ball * 1.5);
  }
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(hedgehogSprite(r.hoglet, step, curl, pxScale), sniff + jerk - HOG_SPRITE / 2, -HOG_SPRITE / 2, HOG_SPRITE, HOG_SPRITE);
  if (cough !== null) drawCough(ctx, cough);
  ctx.restore();

  const sign = STATE_SIGN[a.state];
  if (sign) drawSign(ctx, sign, x, y - 10 * s - 0.5, pxScale);
  if (selected) {
    ctx.font = 'bold 7px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#000a';
    ctx.fillText(r.name, x + 0.5, y + 14 * s + 7.5);
    ctx.fillStyle = '#ffe066';
    ctx.fillText(r.name, x, y + 14 * s + 7);
    ctx.textAlign = 'start';
  }
}

type GuestPainter = (ctx: Ctx, a: Guest, time: number, dark: number, pxScale: number) => void;

interface GuestLook {
  /** Paints it at the origin, facing right. */
  paint: GuestPainter;
  /** How much larger than painted, shadow included. */
  size: number;
  /** Radii of its shadow, moving and at rest. */
  shadow: [number, number];
  restShadow: [number, number];
  /** At height 1: how far its shadow is away, in pixels, and how much larger it looks. */
  lift: number;
  grow: number;
  /** How high it hops while it walks, as part of that height. */
  hop: number;
}

const GUEST_LOOKS: Record<GuestKind, GuestLook> = {
  // The body of a cat is about twice as long as a hedgehog, as in nature; a blackbird with its tail is as long as one.
  cat: { paint: drawCat, size: 1.3, shadow: [17, 5.5], restShadow: [12, 8], lift: 9, grow: 0.15, hop: 0 },
  blackbird: { paint: drawBlackbird, size: 1, shadow: [10, 4], restShadow: [10, 4], lift: 32, grow: 0.3, hop: 0.12 },
};

/** On a mower it huddles at the back, or it would hide the mower: how much smaller, and how far back in pixels. */
const RIDER = { size: 0.72, back: 5 };

/** `dark` is 0 by day and 1 in the middle of the night. */
function drawGuest(ctx: Ctx, a: Guest, time: number, dark: number, pxScale: number): void {
  const look = GUEST_LOOKS[a.kind];
  const hopping = a.state === 'walk' && a.moving;
  const up = a.up + (hopping ? look.hop * Math.abs(Math.sin(time * 12)) : 0);
  const resting = isResting(a);
  const [rx, ry] = resting ? look.restShadow : look.shadow;
  ctx.save();
  ctx.translate(a.x * T, a.y * T);
  if (a.state === 'ride' && resting) {
    ctx.translate(-Math.cos(a.facing) * RIDER.back, -Math.sin(a.facing) * RIDER.back);
    ctx.scale(RIDER.size, RIDER.size);
  }
  ctx.fillStyle = `rgba(0,0,0,${0.3 - up * 0.12})`;
  ctx.save();
  ctx.translate((2 + up * look.lift) * LIGHT[0], (2 + up * look.lift) * LIGHT[1]); // away from the light, whatever way it faces
  ctx.rotate(a.facing);
  ctx.scale(look.size, look.size);
  ellipse(ctx, resting ? -1 : 1, 0, rx, ry);
  ctx.restore();
  ctx.rotate(a.facing);
  const size = look.size * (1 + up * look.grow);
  ctx.scale(size, size);
  look.paint(ctx, a, time, dark, pxScale);
  ctx.restore();
  if (a.phrase !== null) drawNotes(ctx, a.x * T, a.y * T, PHRASE_TIME - a.timer, a.phrase);
}

const NOTES = 4;
const NOTE_EVERY = 0.45;
const NOTE_LIFE = 0.95; // the last one is gone when the phrase ends
const NOTES_HEIGHT = 29; // how far they reach above the bird, in garden pixels

/** Small notes rising from a singer. `elapsed` is how long it has been singing this phrase, in seconds. */
function drawNotes(ctx: Ctx, x: number, y: number, elapsed: number, phrase: number): void {
  // On the top fence there is no room above the bird: they rise beside it instead.
  const low = Math.max(0, NOTES_HEIGHT - y);
  ctx.save();
  ctx.lineWidth = 0.9;
  ctx.lineCap = 'round';
  for (let i = 0; i < NOTES; i++) {
    const f = (elapsed - i * NOTE_EVERY) / NOTE_LIFE;
    if (f <= 0 || f >= 1) continue;
    const side = (i + phrase) % 2 ? 1 : -1;
    const nx = x + side * (low ? 13 : 3 + f * 4) + Math.sin(f * 5 + i) * 1.2, ny = y + low - 9 - f * 13;
    ctx.globalAlpha = Math.min(1, f * 6, (1 - f) * 2.5);
    ctx.fillStyle = ctx.strokeStyle = '#fff3c4';
    ellipse(ctx, nx, ny, 1.9, 1.4, -0.35);
    ctx.beginPath();
    ctx.moveTo(nx + 1.6, ny - 0.4);
    ctx.lineTo(nx + 1.6, ny - 6);
    if (i % 2) ctx.quadraticCurveTo(nx + 2.2, ny - 4.4, nx + 4, ny - 3.6); // a flag on every other one
    ctx.stroke();
  }
  ctx.restore();
}

/** The tooltip of a passing animal. */
export function describeGuest(a: Guest): string {
  const m = tr().guests[a.kind];
  return `<b>${m.name}</b><br>${a.state === 'sing' ? tr().singing : m.states[a.state]}`;
}

/** The tooltip of a hedgehog that lies ill in the garden by day. */
export function describeSick({ rec }: SickHog): string {
  return `<b>${rec.name}</b> (${rec.weight} g)<br>${icon('warning')} ${tr().hogs.callCentre}`;
}

/** The tooltip of a mower on its way. */
export function describeMower(game: GameState, { station }: Mower): string {
  return `<b>${tr().tiles.mower.name}</b><br>${dangerText('mower', isSafe(game.garden, station.x, station.y))}`;
}

const dangerText = (type: DangerType, safe: boolean): string =>
  safe ? tr().tooltip.safe[type] : `${icon('warning')} ${tr().tooltip.unsafe[type]}`;

/** The tooltip of a hedgehog in winter. Under the drone it is also the one of the drone. */
export function describeWinterHog({ rec, state }: WinterHog): string {
  const m = tr().winter;
  return `<b>${rec.name || m.stranger}</b><br>${m.states[state]}`;
}

/** The tooltip of a tile in winter: who sleeps there, or what the cold does to it. */
export function describeWinterTile(game: GameState, x: number, y: number, winter: Winter): string {
  const { type } = tileAt(game.garden, x, y)!, m = tr();
  const names = winter.asleepIn(key(x, y)).map((s) => s.name);
  const text = names.length ? m.winter.asleep({ names: names.join(', ') }) : m.winter.tiles[type];
  return `<b>${m.tiles[type].name}</b>${text ? `<br>${text}` : ''}`;
}

/** Short, human readable description of a tile, used in the tooltip. */
export function describeTile(game: GameState, x: number, y: number, night: Night | null): string {
  const t: Tile | null = tileAt(game.garden, x, y);
  if (!t) return '';
  const m = tr();
  const text = m.tiles[t.type];
  let s = `<b>${text.name}</b><br>${text.desc}`;
  if (def(t.type).nest) {
    const k = `${x},${y}`;
    const who = game.hedgehogs.filter((r) => r.nest === k).map((r) => r.name + (r.hoglet ? ` ${m.tooltip.hoglet}` : ''));
    s += `<br><i>${who.length ? m.tooltip.homeOf({ names: who.join(', ') }) : m.tooltip.emptyNest}</i>`;
  }
  if (t.type === 'food') {
    s += `<br><i>${m.tooltip.portions({ left: night ? t.portions ?? 0 : FOOD_PORTIONS, total: FOOD_PORTIONS })}</i>`;
    if (isDirty(t)) s += `<br><i>${icon('warning')} ${m.tooltip.dirty}${night ? '' : ` ${m.tooltip.clickToClean}`}</i>`;
  }
  if (t.type === 'wall' && isHedgehogFriendly(game.garden)) s += `<br><i>${icon('plaque')} ${m.tooltip.plaque}</i>`;
  if (isDanger(t.type)) s += `<br><i>${dangerText(t.type, isSafe(game.garden, x, y))}</i>`;
  const capacity = insectCapacity(t.type);
  if (capacity) {
    // The saved population changes only in the morning, so take off what was eaten tonight.
    const left = insectsLeft(t, night?.eaten.get(key(x, y)));
    const fill = left / capacity;
    const level = fill < 0.3 ? 'scarce' : fill < 2 / 3 ? 'some' : 'plenty';
    s += `<br><i>${m.tooltip.insects({ level, left: Math.round(left), total: Math.round(capacity) })}</i>`;
    if (poisonedTiles(game.garden).has(key(x, y))) s += `<br><i>${icon('warning')} ${m.tooltip.poisoned}</i>`;
  }
  return s;
}
