// Canvas rendering: a cached static layer for the garden tiles, plus a dynamic
// layer for food, insects, hedgehogs, the night overlay and the cursor.
import { DAWN, type Actor, type Insect, type Night, type PreyKind } from './night';
import { FOOD_PORTIONS, H, TILE as T, W, def, findTiles, insectCapacity, key, parseKey, tileAt } from './garden';
import type { GameState, Garden, ItemType, Tile, TileType } from './types';
import { tr } from './i18n';

type Ctx = CanvasRenderingContext2D;

export interface Hover { x: number; y: number; ok: boolean | null }

export class Renderer {
  private ctx: Ctx;
  private layer = document.createElement('canvas');
  private pxScale = 1;
  /** Where the decorative fireflies live; follows the garden, so set with the static layer. */
  private fireflies: Flier[] = [];
  private butterflies: Flier[] = [];
  dirty = true;

  constructor(private canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d')!;
    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  resize(): void {
    const parent = this.canvas.parentElement!;
    const maxW = parent.clientWidth - 8;
    const maxH = window.innerHeight - 190;
    const s = Math.max(0.5, Math.min(maxW / (W * T), maxH / (H * T)));
    const dpr = window.devicePixelRatio || 1;
    this.canvas.style.width = `${Math.round(W * T * s)}px`;
    this.canvas.style.height = `${Math.round(H * T * s)}px`;
    this.canvas.width = this.layer.width = Math.round(W * T * s * dpr);
    this.canvas.height = this.layer.height = Math.round(H * T * s * dpr);
    this.pxScale = s * dpr;
    this.dirty = true;
  }

  /** Converts a mouse position to tile coordinates (floats). */
  toTile(clientX: number, clientY: number): { x: number; y: number } {
    const r = this.canvas.getBoundingClientRect();
    return { x: ((clientX - r.left) / r.width) * W, y: ((clientY - r.top) / r.height) * H };
  }

  private drawStatic(g: Garden): void {
    const ctx = this.layer.getContext('2d')!;
    ctx.setTransform(this.pxScale, 0, 0, this.pxScale, 0, 0);
    ctx.clearRect(0, 0, W * T, H * T);
    ctx.imageSmoothingEnabled = true;
    // Three passes, so a shadow falls on the ground but never on another object.
    ctx.drawImage(lawnTexture(), 0, 0, W * T, H * T);
    for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) drawGround(ctx, g, x, y);
    // Water after all rims, so a rim never cuts into the water of the next pond tile.
    for (const { x, y } of findTiles(g, (t) => t.type === 'pond')) drawPondWater(ctx, g, x, y);
    ctx.globalAlpha = SHADOW_ALPHA;
    ctx.drawImage(shadowLayer(g), 0, 0, W * T, H * T);
    ctx.globalAlpha = 1;
    for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) drawObject(ctx, g, x, y);
    this.fireflies = fliersNear(g, FIREFLY_HOMES, 0.5, MAX_FIREFLIES);
    this.butterflies = fliersNear(g, ['flowers'], 0.6, MAX_BUTTERFLIES);
    this.dirty = false;
  }

  draw(game: GameState, night: Night | null, hover: Hover | null, selected: Actor | null, time: number): void {
    const g = game.garden;
    if (this.dirty) this.drawStatic(g);
    const ctx = this.ctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(this.layer, 0, 0);
    ctx.setTransform(this.pxScale, 0, 0, this.pxScale, 0, 0);

    for (const { x, y, t } of findTiles(g, (t) => t.type === 'food')) {
      drawPellets(ctx, x, y, night ? t.portions ?? 0 : FOOD_PORTIONS, t.seed);
    }

    if (night) {
      drawNightOverlay(ctx, night.phase);
      for (const ins of night.insects) drawInsect(ctx, ins, time);
      for (const a of night.actors) {
        if (a.state === 'sleeping') drawZzz(ctx, a.x, a.y, time + a.rec.id);
        else if (a.state !== 'waiting' && a.state !== 'gone') drawHedgehog(ctx, a, time, a === selected);
      }
      drawFireflies(ctx, this.fireflies, time, fireflyAlpha(night.phase));
    } else {
      const occupied = new Set(game.hedgehogs.filter((r) => r.nest).map((r) => r.nest!));
      for (const k of occupied) {
        const [x, y] = parseKey(k);
        drawZzz(ctx, x + 0.5, y + 0.5, time + x);
      }
      drawButterflies(ctx, this.butterflies, time);
    }

    if (hover && hover.ok !== null) {
      ctx.fillStyle = hover.ok ? 'rgba(255,255,255,0.25)' : 'rgba(255,60,60,0.3)';
      ctx.strokeStyle = hover.ok ? 'rgba(255,255,255,0.8)' : 'rgba(255,80,80,0.9)';
      ctx.lineWidth = 1.5;
      ctx.fillRect(hover.x * T, hover.y * T, T, T);
      ctx.strokeRect(hover.x * T + 0.75, hover.y * T + 0.75, T - 1.5, T - 1.5);
    }
  }
}

// ---------------------------------------------------------------- helpers

function rng(seed: number): () => number {
  let s = Math.floor(seed * 2147483646) + 1;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function ellipse(ctx: Ctx, x: number, y: number, rx: number, ry: number, rot = 0): void {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
  ctx.fill();
}

function circle(ctx: Ctx, x: number, y: number, r: number): void {
  ellipse(ctx, x, y, r, r);
}

function shade(rgb: [number, number, number], f: number): string {
  return `rgb(${rgb.map((c) => Math.round(Math.min(255, c * f))).join(',')})`;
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
const LAWN_DARK: [number, number, number] = [66, 122, 50];
const LAWN_LIGHT: [number, number, number] = [124, 172, 78];
let lawn: HTMLCanvasElement | null = null;

/**
 * The lawn under the whole garden: colour from layered noise in garden coordinates, so
 * light patches and darker clumps run across tile borders. It never changes, so it is
 * built once and scaled up smoothly.
 */
function lawnTexture(): HTMLCanvasElement {
  if (lawn) return lawn;
  const w = (W * T) / LAWN_CELL, h = (H * T) / LAWN_CELL;
  lawn = document.createElement('canvas');
  lawn.width = w;
  lawn.height = h;
  const lctx = lawn.getContext('2d')!;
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
      for (let c = 0; c < 3; c++) img.data[i + c] = LAWN_DARK[c] + (LAWN_LIGHT[c] - LAWN_DARK[c]) * v;
      img.data[i + 3] = 255;
    }
  }
  lctx.putImageData(img, 0, 0);
  return lawn;
}

// ---------------------------------------------------------------- shadows

const SHADOW_RES = 0.5;     // shadow layer pixels per garden pixel; lower is softer
const SHADOW_ALPHA = 0.32;
const LIGHT = [0.6, 0.8];   // shadow offset per pixel of height: light from the top left

/**
 * The ground an object covers and how high it is, in pixels within its tile. An ellipse
 * has centre (x, y) and radii (w, h); a rect has corner (x, y) and size (w, h).
 */
interface Footprint { kind: 'ellipse' | 'rect'; x: number; y: number; w: number; h: number; height: number }

const SHADOWS: Partial<Record<ItemType, Footprint>> = {
  shrub:   { kind: 'ellipse', x: 12, y: 13, w: 12, h: 10, height: 5 },
  logs:    { kind: 'ellipse', x: 12.5, y: 12, w: 11.5, h: 8, height: 3 },
  leaves:  { kind: 'ellipse', x: 12, y: 12.5, w: 11.5, h: 9, height: 1.5 },
  compost: { kind: 'rect', x: 2, y: 2, w: 20, h: 20, height: 2.5 },
  house:   { kind: 'rect', x: 3, y: 6, w: 18, h: 17, height: 7 },
  water:   { kind: 'ellipse', x: 12, y: 12, w: 7, h: 7, height: 1.5 },
  food:    { kind: 'rect', x: 2, y: 2, w: 20, h: 20, height: 1.5 },
};

let shadows: HTMLCanvasElement | null = null;

/**
 * All object shadows in one opaque, low-resolution layer. Drawn with one alpha, overlapping
 * shadows don't get darker, and scaling the layer up smoothly softens the edges.
 */
function shadowLayer(g: Garden): HTMLCanvasElement {
  shadows ??= document.createElement('canvas');
  shadows.width = W * T * SHADOW_RES;
  shadows.height = H * T * SHADOW_RES;
  const sctx = shadows.getContext('2d')!;
  sctx.setTransform(SHADOW_RES, 0, 0, SHADOW_RES, 0, 0);
  sctx.fillStyle = 'rgb(12,30,8)';
  for (const { x, y, t } of findTiles(g, (t) => t.type in SHADOWS)) {
    const f = SHADOWS[t.type as ItemType]!;
    const sx = x * T + f.x + f.height * LIGHT[0], sy = y * T + f.y + f.height * LIGHT[1];
    if (f.kind === 'ellipse') ellipse(sctx, sx, sy, f.w, f.h);
    else { sctx.beginPath(); sctx.roundRect(sx, sy, f.w, f.h, 2); sctx.fill(); }
  }
  return shadows;
}

// ---------------------------------------------------------------- tiles

/** Flat things, drawn first: grass blades, fences and holes, flower beds, pond rims. */
function drawGround(ctx: Ctx, g: Garden, x: number, y: number): void {
  const t = tileAt(g, x, y)!;
  const px = x * T, py = y * T;
  const r = rng(t.seed);
  if (t.type === 'fence' || t.type === 'hole') {
    drawFence(ctx, px, py, x === 0 || x === g.w - 1, r);
    if (t.type === 'hole') drawHole(ctx, px, py, x, y, g);
    return;
  }
  drawGrass(ctx, px, py, r);
  if (t.type === 'flowers') drawFlowers(ctx, px, py, r);
  else if (t.type === 'pond') drawPondRim(ctx, g, x, y);
}

/**
 * Things that stand on the ground and cast a shadow, drawn after the shadows. Some are bigger
 * than their tile; drawn row by row from the top, lower ones overlap those above them.
 */
function drawObject(ctx: Ctx, g: Garden, x: number, y: number): void {
  const t = tileAt(g, x, y)!;
  const px = x * T, py = y * T;
  const r = rng((t.seed + 0.5) % 1); // its own sequence, independent of the ground's
  switch (t.type) {
    case 'shrub': return drawShrub(ctx, px, py, r);
    case 'logs': return drawLogs(ctx, px, py, r);
    case 'leaves': return drawLeaves(ctx, px, py, r);
    case 'compost': return drawCompost(ctx, px, py, r);
    case 'water': return drawDish(ctx, px, py);
    case 'food': return drawBowl(ctx, px, py);
    case 'house': return drawHouse(ctx, px, py);
  }
}

/** Blades and the odd daisy on top of the lawn texture. */
function drawGrass(ctx: Ctx, px: number, py: number, r: () => number): void {
  ctx.lineWidth = 1;
  for (let i = 0; i < 6; i++) {
    const x = px + 2 + r() * (T - 4), y = py + 4 + r() * (T - 5);
    ctx.strokeStyle = r() < 0.5 ? 'rgba(40,90,30,0.45)' : 'rgba(150,200,110,0.4)';
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (r() - 0.5) * 3, y - 2.5 - r() * 2);
    ctx.stroke();
  }
  if (r() < 0.06) {
    const x = px + 4 + r() * (T - 8), y = py + 4 + r() * (T - 8);
    ctx.fillStyle = 'rgba(255,255,245,0.9)';
    for (let a = 0; a < 5; a++) circle(ctx, x + Math.cos(a * 1.257) * 1.3, y + Math.sin(a * 1.257) * 1.3, 0.9);
    ctx.fillStyle = '#f2c94c';
    circle(ctx, x, y, 0.8);
  }
}

function drawFlowers(ctx: Ctx, px: number, py: number, r: () => number): void {
  const colors = ['#fff7e8', '#f6d33c', '#b07de0', '#ef8fb6', '#6fa8ff'];
  // A soft patch of foliage, a little larger than the tile, so neighbouring beds merge.
  ctx.fillStyle = 'rgba(40,95,35,0.3)';
  for (let i = 0; i < 4; i++) circle(ctx, px + 6 + r() * 12, py + 6 + r() * 12, 6 + r() * 2.5);
  ctx.fillStyle = '#3f7d34';
  for (let i = 0; i < 7; i++) ellipse(ctx, px + 3 + r() * 18, py + 3 + r() * 18, 2.5, 1.3, r() * 3);
  for (let i = 0; i < 6; i++) {
    const x = px + 4 + r() * 16, y = py + 4 + r() * 16;
    ctx.fillStyle = colors[Math.floor(r() * colors.length)];
    for (let p = 0; p < 5; p++) {
      const a = (p / 5) * Math.PI * 2;
      circle(ctx, x + Math.cos(a) * 1.6, y + Math.sin(a) * 1.6, 1.3);
    }
    ctx.fillStyle = '#e0a020';
    circle(ctx, x, y, 0.9);
  }
}

function drawShrub(ctx: Ctx, px: number, py: number, r: () => number): void {
  // Overlapping leaf clumps, up to about 4 px beyond the tile, so neighbours grow into a hedge.
  const clumps = Array.from({ length: 8 }, () => ({ x: px + 5 + r() * 14, y: py + 4 + r() * 13, s: 5 + r() * 3.5 }));
  ctx.fillStyle = '#29572b';                       // shaded side, away from the light
  for (const c of clumps) circle(ctx, c.x + 0.8, c.y + 1.2, c.s);
  for (const c of clumps) {
    ctx.fillStyle = shade([52, 112, 48], 0.9 + r() * 0.2);
    circle(ctx, c.x, c.y, c.s * 0.9);
  }
  ctx.fillStyle = 'rgba(150,205,110,0.35)';        // lit side, towards the light
  for (const c of clumps) circle(ctx, c.x - c.s * 0.3, c.y - c.s * 0.35, c.s * 0.45);
  if (r() < 0.5) {
    ctx.fillStyle = '#c0283a';
    for (let i = 0; i < 3; i++) circle(ctx, px + 5 + r() * 14, py + 5 + r() * 13, 0.9);
  }
}

function drawLogs(ctx: Ctx, px: number, py: number, r: () => number): void {
  const rows = [[2, 15], [1, 9.5], [3, 4]];
  for (const [ox, oy] of rows) {
    const len = 17 + r() * 5;
    const x = px + ox, y = py + oy + 2;
    ctx.fillStyle = '#6b4526';
    ctx.beginPath();
    ctx.roundRect(x, y - 2.8, len, 5.6, 2.8);
    ctx.fill();
    ctx.strokeStyle = 'rgba(40,20,10,0.5)';
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    ctx.moveTo(x + 2, y - 1); ctx.lineTo(x + len - 3, y - 1.2);
    ctx.stroke();
    ctx.fillStyle = '#c99a62';
    ellipse(ctx, x + len - 1.5, y, 2, 2.8);
    ctx.strokeStyle = '#8a6036';
    ctx.beginPath(); ctx.ellipse(x + len - 1.5, y, 1, 1.5, 0, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.fillStyle = '#7fae4a';
  for (let i = 0; i < 3; i++) circle(ctx, px + 4 + r() * 16, py + 4 + r() * 16, 1);
}

function drawLeaves(ctx: Ctx, px: number, py: number, r: () => number): void {
  const colors = ['#b5652a', '#d48a34', '#8c4a22', '#c9a040', '#a23f22'];
  for (let i = 0; i < 22; i++) {
    const a = r() * Math.PI * 2, d = Math.sqrt(r()) * 10;
    ctx.fillStyle = colors[Math.floor(r() * colors.length)];
    ellipse(ctx, px + 12 + Math.cos(a) * d, py + 12 + Math.sin(a) * d * 0.85, 2.8, 1.5, r() * Math.PI);
  }
  // A few leaves blown away from the pile onto the lawn.
  for (let i = 0; i < 4; i++) {
    const a = r() * Math.PI * 2, d = 11 + r() * 4;
    ctx.fillStyle = colors[Math.floor(r() * colors.length)];
    ellipse(ctx, px + 12 + Math.cos(a) * d, py + 12 + Math.sin(a) * d * 0.85, 2.2, 1.2, r() * Math.PI);
  }
}

function drawCompost(ctx: Ctx, px: number, py: number, r: () => number): void {
  ctx.fillStyle = '#8a6239';
  ctx.fillRect(px + 2, py + 2, T - 4, T - 4);
  ctx.fillStyle = '#3e2a1a';
  ctx.fillRect(px + 4, py + 4, T - 8, T - 8);
  for (let i = 0; i < 14; i++) {
    ctx.fillStyle = ['#5a3d24', '#2c1d10', '#6d8a3a', '#a07a3a'][Math.floor(r() * 4)];
    circle(ctx, px + 5 + r() * 14, py + 5 + r() * 14, 0.8 + r() * 1.2);
  }
  ctx.strokeStyle = '#6a4826';
  ctx.lineWidth = 1;
  for (let i = 1; i < 4; i++) {
    ctx.beginPath(); ctx.moveTo(px + 2, py + 2 + i * 5); ctx.lineTo(px + 4, py + 2 + i * 5); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(px + T - 4, py + 2 + i * 5); ctx.lineTo(px + T - 2, py + 2 + i * 5); ctx.stroke();
  }
}

/** How far the water stays from each side of a pond tile: 0 where the pond continues. */
function pondInset(g: Garden, x: number, y: number) {
  const open = (dx: number, dy: number) => (tileAt(g, x + dx, y + dy)?.type === 'pond' ? 0 : 3);
  const l = open(-1, 0), r = open(1, 0), t = open(0, -1), b = open(0, 1);
  // Round only the outer corners, where two sides face the lawn.
  const corner = (a: number, c: number, rad: number) => (a && c ? rad : 0);
  return { l, r, t, b, radii: (rad: number) => [corner(l, t, rad), corner(r, t, rad), corner(r, b, rad), corner(l, b, rad)] };
}

/** Damp earth and the stone rim around the pond, in the ground pass. */
function drawPondRim(ctx: Ctx, g: Garden, x: number, y: number): void {
  const { l, r, t, b, radii } = pondInset(g, x, y);
  const px = x * T, py = y * T;
  ctx.fillStyle = 'rgba(55,45,25,0.22)';
  ctx.beginPath();
  ctx.roundRect(px + l - 3.5, py + t - 3.5, T - l - r + 7, T - t - b + 7, radii(9));
  ctx.fill();
  ctx.fillStyle = '#8f8a7e';
  ctx.beginPath();
  ctx.roundRect(px + l - 1.5, py + t - 1.5, T - l - r + 3, T - t - b + 3, radii(6));
  ctx.fill();
}

/** Water, the rim's shadow on it, ripples, lily pads and grass over the edge. */
function drawPondWater(ctx: Ctx, g: Garden, x: number, y: number): void {
  const { l, r: rr, t, b, radii } = pondInset(g, x, y);
  const px = x * T, py = y * T, w = T - l - rr, h = T - t - b;
  const r = rng((tileAt(g, x, y)!.seed + 0.25) % 1);
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(px + l, py + t, w, h, radii(5));
  ctx.fillStyle = '#2f6fa8';
  ctx.fill();
  ctx.clip();
  // The rim shades the water below its top and left edges (light from the top left).
  ctx.fillStyle = 'rgba(10,30,60,0.35)';
  if (t) ctx.fillRect(px, py + t, T, 2.5);
  if (l) ctx.fillRect(px + l, py, 2.5, T);
  ctx.restore();
  ctx.strokeStyle = 'rgba(200,230,255,0.4)';
  ctx.lineWidth = 0.8;
  for (let i = 0; i < 2; i++) {
    const cx = px + 6 + r() * 12, cy = py + 6 + r() * 12;
    ctx.beginPath(); ctx.arc(cx, cy, 2 + r() * 2, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke();
  }
  if (r() < 0.35) {
    ctx.fillStyle = '#4c9a44';
    ctx.beginPath();
    const cx = px + 7 + r() * 10, cy = py + 7 + r() * 10;
    ctx.arc(cx, cy, 3.2, 0.4, Math.PI * 2);
    ctx.lineTo(cx, cy);
    ctx.fill();
  }
  // Tufts of grass leaning over the rim on the sides that face the lawn.
  ctx.strokeStyle = 'rgba(60,115,45,0.85)';
  ctx.lineWidth = 0.9;
  const tuft = (bx: number, by: number, dx: number, dy: number): void => {
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath(); ctx.moveTo(bx + i, by); ctx.lineTo(bx + i * 1.5 + dx, by + dy); ctx.stroke();
    }
  };
  if (t && r() < 0.7) tuft(px + 4 + r() * 16, py + t - 2, 0, 3);
  if (b && r() < 0.7) tuft(px + 4 + r() * 16, py + T - b + 2, 0, -3);
  if (l && r() < 0.7) tuft(px + l - 2, py + 4 + r() * 16, 3, 0);
  if (rr && r() < 0.7) tuft(px + T - rr + 2, py + 4 + r() * 16, -3, 0);
}

function drawDish(ctx: Ctx, px: number, py: number): void {
  const cx = px + 12, cy = py + 12;
  ctx.fillStyle = '#b8bcc2'; circle(ctx, cx, cy, 7);
  ctx.fillStyle = '#4a90d0'; circle(ctx, cx, cy, 5);
  ctx.fillStyle = 'rgba(255,255,255,0.6)'; ellipse(ctx, cx - 1.8, cy - 1.8, 1.8, 1);
}

function drawBowl(ctx: Ctx, px: number, py: number): void {
  const cx = px + 12, cy = py + 12;
  ctx.fillStyle = '#7a6a55';
  ctx.fillRect(px + 2, py + 2, T - 4, T - 4);
  ctx.fillStyle = '#9b8a70';
  ctx.fillRect(px + 3, py + 3, T - 6, T - 6);
  ctx.fillStyle = 'rgba(0,0,0,0.25)'; circle(ctx, cx + 1, cy + 1.5, 7);
  ctx.fillStyle = '#c0453a'; circle(ctx, cx, cy, 7);
  ctx.fillStyle = '#7d2820'; circle(ctx, cx, cy, 5.2);
}

function drawPellets(ctx: Ctx, x: number, y: number, n: number, seed: number): void {
  const r = rng(seed * 0.77);
  const cx = x * T + 12, cy = y * T + 12;
  ctx.fillStyle = '#9a6a3a';
  for (let i = 0; i < n * 3; i++) {
    const a = r() * Math.PI * 2, d = r() * (1 + n * 0.8);
    circle(ctx, cx + Math.cos(a) * d, cy + Math.sin(a) * d, 1.2);
  }
}

function drawHouse(ctx: Ctx, px: number, py: number): void {
  // The walls stand on the lower part of the tile; the roof rises above the tile.
  ctx.fillStyle = '#9c6b3c';
  ctx.fillRect(px + 3, py + 6, T - 6, T - 7);
  ctx.fillStyle = 'rgba(0,0,0,0.15)';               // right wall in shade
  ctx.fillRect(px + T - 8, py + 6, 5, T - 7);
  const apex = py - 5, eaves = py + 11;
  ctx.fillStyle = '#6e4423';
  ctx.beginPath();
  ctx.moveTo(px, eaves - 2); ctx.lineTo(px + 12, apex); ctx.lineTo(px + T, eaves - 2);
  ctx.lineTo(px + T, eaves); ctx.lineTo(px, eaves);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,220,170,0.15)';         // left slope in the light
  ctx.beginPath();
  ctx.moveTo(px, eaves - 2); ctx.lineTo(px + 12, apex); ctx.lineTo(px + 12, eaves); ctx.lineTo(px, eaves);
  ctx.fill();
  ctx.strokeStyle = 'rgba(30,15,5,0.4)';            // shingle rows
  ctx.lineWidth = 0.6;
  for (let y = eaves - 4; y > apex + 3; y -= 4) {
    const half = (12 * (y - apex)) / (eaves - 2 - apex);
    ctx.beginPath(); ctx.moveTo(px + 12 - half + 1, y); ctx.lineTo(px + 12 + half - 1, y); ctx.stroke();
  }
  ctx.fillStyle = '#1e140c';
  ctx.beginPath();
  ctx.arc(px + 12, py + T - 1, 4.5, Math.PI, 0);
  ctx.fill();
}

function drawFence(ctx: Ctx, px: number, py: number, vertical: boolean, r: () => number): void {
  ctx.fillStyle = shade([122, 82, 48], 0.92 + r() * 0.12);
  ctx.fillRect(px, py, T + 0.5, T + 0.5);
  ctx.strokeStyle = 'rgba(50,30,15,0.55)';
  ctx.lineWidth = 1;
  for (let i = 1; i < 4; i++) {
    ctx.beginPath();
    if (vertical) { ctx.moveTo(px, py + i * 6); ctx.lineTo(px + T, py + i * 6); }
    else { ctx.moveTo(px + i * 6, py); ctx.lineTo(px + i * 6, py + T); }
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(255,230,190,0.12)';
  if (vertical) ctx.fillRect(px, py, T, 1.5); else ctx.fillRect(px, py, 1.5, T);
}

function drawHole(ctx: Ctx, px: number, py: number, x: number, y: number, g: Garden): void {
  // A dark arch opening towards the inside of the garden.
  const cx = px + 12, cy = py + 12;
  let rot = 0;
  if (x === 0) rot = Math.PI / 2;
  else if (x === g.w - 1) rot = -Math.PI / 2;
  else if (y === g.h - 1) rot = Math.PI;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rot);
  ctx.fillStyle = '#5a4630';
  ctx.fillRect(-8, -12, 16, 24);
  ctx.fillStyle = '#1a120a';
  ctx.beginPath();
  ctx.ellipse(0, 0, 7, 9, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// ---------------------------------------------------------------- night

// ---------------------------------------------------------------- ambient life
// Pure decoration, not part of the simulation: hedgehogs don't see these animals and
// nothing is saved. Each one is anchored to a tile and its position is a function of
// the time, so no state is kept between frames.

/** An animal's home tile and its own random seed. */
interface Flier { x: number; y: number; seed: number }

const FIREFLY_HOMES: TileType[] = ['shrub', 'flowers', 'pond', 'leaves', 'logs'];
const MAX_FIREFLIES = 30;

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

function drawFireflies(ctx: Ctx, flies: Flier[], time: number, alpha: number): void {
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
    const halo = ctx.createRadialGradient(x, y, 0, x, y, 7);
    halo.addColorStop(0, `rgba(210,255,120,${0.5 * glow})`);
    halo.addColorStop(1, 'rgba(210,255,120,0)');
    ctx.fillStyle = halo;
    ctx.fillRect(x - 7, y - 7, 14, 14);
    ctx.fillStyle = `rgba(250,255,200,${glow})`;
    circle(ctx, x, y, 0.9);
  }
  ctx.restore();
}

const MAX_BUTTERFLIES = 12;
const BUTTERFLY_SIZE = 1.3;
const BUTTERFLY_COLORS = ['#fbf4e2', '#f2d04a', '#e8833a', '#8db8ff'];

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
    ctx.fillStyle = color;
    for (const side of [-1, 1]) {
      ellipse(ctx, side * 1.9 * flap, -0.7, 1.9 * flap, 1.6); // fore wing
      ellipse(ctx, side * 1.4 * flap, 1.1, 1.3 * flap, 1.1);  // hind wing
    }
    ctx.fillStyle = '#2b2118';
    ellipse(ctx, 0, 0, 0.45, 1.9);
    ctx.restore();
  }
}

const DUSK = 0.08;                                    // fraction of the night that is dusk
const DUSK_TINT: [number, number, number] = [170, 95, 45];
const NIGHT_TINT: [number, number, number] = [10, 18, 48];
const DAWN_TINT: [number, number, number] = [80, 48, 68];

const mix = (a: [number, number, number], b: [number, number, number], f: number): [number, number, number] =>
  [0, 1, 2].map((i) => a[i] + (b[i] - a[i]) * f) as [number, number, number];

function drawNightOverlay(ctx: Ctx, phase: number): void {
  // Dusk fades from a rosy sunset into night blue; dawn warms up again.
  let a = 0.62;
  let tint = NIGHT_TINT;
  if (phase < DUSK) {
    const f = phase / DUSK;
    a = 0.25 + f * 0.37;
    tint = mix(DUSK_TINT, NIGHT_TINT, f);
  } else if (phase > DAWN) {
    const f = (phase - DAWN) / (1 - DAWN);
    a = 0.62 - f * 0.4;
    tint = mix(NIGHT_TINT, DAWN_TINT, f);
  }
  ctx.fillStyle = `rgba(${tint.map(Math.round).join(',')},${a})`;
  ctx.fillRect(0, 0, W * T, H * T);
  const grad = ctx.createRadialGradient(W * T * 0.5, H * T * 0.45, 40, W * T * 0.5, H * T * 0.5, W * T * 0.65);
  grad.addColorStop(0, 'rgba(0,0,0,0)');
  grad.addColorStop(1, `rgba(0,0,10,${a * 0.5})`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W * T, H * T);
}

const PREY_COLOR: Record<PreyKind, string> = {
  worm: '#e89a9a', beetle: '#9fd47a', caterpillar: '#d6e05a',
  slug: '#d8b480', woodlouse: '#b0b8c8', earwig: '#d08a50',
};

function drawInsect(ctx: Ctx, ins: Insect, time: number): void {
  const fade = Math.min(1, ins.age * 2, (ins.life - ins.age) / 3 + (ins.claimed ? 1 : 0));
  ctx.globalAlpha = Math.max(0.15, fade);
  const x = ins.x * T, y = ins.y * T;
  const wob = Math.sin(time * 3 + ins.phase);
  ctx.fillStyle = PREY_COLOR[ins.kind];
  if (ins.kind === 'worm' || ins.kind === 'caterpillar') {
    ctx.strokeStyle = PREY_COLOR[ins.kind];
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(x - 2.5, y + wob * 0.6);
    ctx.quadraticCurveTo(x, y - wob, x + 2.5, y + wob * 0.6);
    ctx.stroke();
  } else {
    ellipse(ctx, x + wob * 0.4, y, 1.4, 1.0, ins.phase);
  }
  ctx.globalAlpha = 1;
}

function drawZzz(ctx: Ctx, x: number, y: number, time: number): void {
  const f = (time * 0.5) % 1;
  ctx.font = 'bold 7px sans-serif';
  ctx.fillStyle = `rgba(230,240,255,${0.9 - f * 0.8})`;
  ctx.fillText('z', x * T + 4 + f * 4, y * T - 6 - f * 7);
  ctx.font = 'bold 5px sans-serif';
  ctx.fillText('z', x * T + 1 + f * 3, y * T - 3 - f * 5);
}

const STATE_ICON: Partial<Record<Actor['state'], string>> = {
  eat: '😋', feed: '🍽️', drink: '💧', toNest: '🏠',
};

export function drawHedgehog(ctx: Ctx, a: Actor, time: number, selected: boolean): void {
  const r = a.rec;
  const s = r.hoglet ? 0.45 + (r.weight - 150) / 900 : 0.8 + Math.min(0.35, Math.max(0, (r.weight - 300) / 1400));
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
  const bob = a.moving ? Math.sin(time * 20 + r.id) : 0;
  const sniff = a.state === 'sniff' || a.state === 'eat' || a.state === 'feed' ? Math.sin(time * 14) * 0.8 : 0;

  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ellipse(ctx, 1, 2, 11, 8);

  // Feet peeking out while walking.
  if (a.moving) {
    ctx.fillStyle = '#8a6448';
    for (const [fx, fy, ph] of [[4, 6, 0], [4, -6, Math.PI], [-5, 6, Math.PI], [-5, -6, 0]]) {
      circle(ctx, fx + Math.sin(time * 20 + r.id + ph) * 1.2, fy, 1.4);
    }
  }

  // Spiky body.
  ctx.fillStyle = '#5b4632';
  ctx.strokeStyle = '#3a2b1d';
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  const N = 30;
  for (let i = 0; i <= N; i++) {
    const ang = (i / N) * Math.PI * 2;
    const rr = i % 2 ? 1 : 1.2;
    const px = Math.cos(ang) * 8.5 * rr - 1.5;
    const py = Math.sin(ang) * 6.6 * rr + bob * 0.15;
    if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#7d634b';
  ellipse(ctx, -2, 0, 6.5, 4.6);
  ctx.strokeStyle = 'rgba(230,210,180,0.55)';
  ctx.lineWidth = 0.6;
  for (let i = 0; i < 9; i++) {
    const ang = (i / 9) * Math.PI * 2 + 0.3;
    ctx.beginPath();
    ctx.moveTo(Math.cos(ang) * 3 - 2, Math.sin(ang) * 2.2);
    ctx.lineTo(Math.cos(ang) * 6.5 - 2, Math.sin(ang) * 4.8);
    ctx.stroke();
  }

  // Face.
  const fx = 6.5 + sniff * 0.5;
  ctx.fillStyle = '#a57b55';
  circle(ctx, fx - 1, 3.2, 1.3);
  circle(ctx, fx - 1, -3.2, 1.3);
  ctx.fillStyle = '#caa47c';
  ellipse(ctx, fx, 0, 4.4, 3.5);
  ctx.fillStyle = '#b8906a';
  ellipse(ctx, fx + 3.2, 0, 2.3, 1.6);
  ctx.fillStyle = '#140d08';
  circle(ctx, fx + 5.2, 0, 1.05);
  circle(ctx, fx + 1, 1.8, 0.8);
  circle(ctx, fx + 1, -1.8, 0.8);
  ctx.fillStyle = 'rgba(255,255,230,0.8)';
  circle(ctx, fx + 1.2, 1.6, 0.3);
  circle(ctx, fx + 1.2, -2, 0.3);
  ctx.restore();

  const icon = STATE_ICON[a.state];
  if (icon) {
    ctx.font = '8px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(icon, x, y - 10 * s - 2);
    ctx.textAlign = 'start';
  }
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
  }
  const capacity = insectCapacity(t.type);
  if (capacity) {
    // The saved population changes only in the morning, so take off what was eaten tonight.
    const left = Math.max(0, (t.insects ?? 0) - (night?.eaten.get(key(x, y)) ?? 0));
    const fill = left / capacity;
    const level = fill < 0.3 ? 'scarce' : fill < 2 / 3 ? 'recovering' : 'plenty';
    s += `<br><i>${m.tooltip.insects({ level, left: Math.round(left), total: Math.round(capacity) })}</i>`;
  }
  return s;
}
