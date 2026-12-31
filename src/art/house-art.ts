// Paints the player's house wall and what lies in front of it: light well and cellar stairs, each open or
// made safe, and slug pellets. Called by items-art.ts and render.ts. Positions are garden pixels.
import { PELLET_REACH, TILE as T, findTiles, isSafe, tileAt } from '../model/garden';
import { whiten } from './season-art';
import type { Garden } from '../model/types';
import { type Ctx, type Rgb, blob, hair, mix, rng, shade } from './draw';

export const PLASTER: Rgb = [226, 212, 184];
export const PLINTH: Rgb = [138, 134, 126];
export const ROOF: Rgb = [164, 84, 58];
export const CONCRETE: Rgb = [172, 170, 160];

/** One tile of the wall, seen from the front like the hedgehog house: eaves, plaster, and a stone plinth. */
export function drawWall(ctx: Ctx, g: Garden, x: number, y: number, r: () => number): void {
  const px = x * T;
  const py = y * T;
  ctx.fillStyle = shade(PLASTER);
  ctx.fillRect(px, py, T + 0.3, T);
  for (let i = 0; i < 26; i++) {
    // rough plaster
    blob(ctx, px + r() * T, py + 8 + r() * 11, 0.8, 0.5, `rgba(120,96,60,${0.05 + r() * 0.1})`);
  }
  ctx.fillStyle = shade(PLINTH);
  ctx.fillRect(px, py + 18.5, T + 0.3, 5.5);
  for (let i = 0; i < 3; i++) hair(ctx, px + i * 8 + 4, py + 18.5, Math.PI / 2, 5.5, 0.5, 'rgba(40,38,34,0.35)');
  hair(ctx, px, py + 18.5, 0, T + 0.3, 0.6, 'rgba(40,38,34,0.45)');
  if (tileAt(g, x, y + 1)?.type === 'lightwell') cellarWindow(ctx, px, py);
  else if (x % 3 === 0) window(ctx, px, py);
  // The roof's edge, with a row of tiles and its shade on the wall
  ctx.fillStyle = 'rgba(40,24,10,0.3)';
  ctx.fillRect(px, py + 7, T + 0.3, 2);
  for (let row = 0; row < 2; row++)
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = shade(ROOF, 0.8 + r() * 0.35);
      ctx.beginPath();
      ctx.roundRect(px + i * 6, py - 1 + row * 4, 6, 4.4, [0, 0, 2.6, 2.6]);
      ctx.fill();
    }
}

function window(ctx: Ctx, px: number, py: number): void {
  ctx.fillStyle = '#f4efe2';
  ctx.fillRect(px + 6, py + 9.5, 12, 8);
  const glass = ctx.createLinearGradient(px + 7, py + 10, px + 17, py + 17);
  glass.addColorStop(0, '#9fc0cc');
  glass.addColorStop(1, '#4c6f80');
  ctx.fillStyle = glass;
  ctx.fillRect(px + 7, py + 10.3, 4.5, 6.4);
  ctx.fillRect(px + 12.5, py + 10.3, 4.5, 6.4);
}

function cellarWindow(ctx: Ctx, px: number, py: number): void {
  ctx.fillStyle = '#e4e0d4';
  ctx.fillRect(px + 5, py + 18.6, 14, 5.4);
  ctx.fillStyle = '#5b7784';
  ctx.fillRect(px + 6, py + 19.4, 5.6, 2.6);
  ctx.fillRect(px + 12.4, py + 19.4, 5.6, 2.6);
}

/** Light wells and stairs. They depend on their fix and their neighbours, so render.ts keeps no picture of them. */
export function drawPits(ctx: Ctx, g: Garden, white: number): void {
  const rim = shade(whiten(CONCRETE, white));
  for (const { x, y } of findTiles(g, (t) => t.type === 'lightwell'))
    drawLightwell(ctx, x * T, y * T, isSafe(g, x, y), rim);
  // Stairs side by side are one flight, drawn from its left end.
  for (const { x, y, tile: t } of findTiles(g, (t) => t.type === 'stairs')) {
    if (tileAt(g, x - 1, y)?.type === 'stairs') continue;
    let n = 1;
    while (tileAt(g, x + n, y)?.type === 'stairs') n++;
    drawStairs(ctx, x * T, y * T, n, isSafe(g, x, y), rng(t.seed), rim);
  }
}

/** The opening of a light well within its tile. */
const SHAFT = { x: 4.2, y: 0, w: 15.6, h: 14.8 };

function drawLightwell(ctx: Ctx, px: number, py: number, safe: boolean, rim: string): void {
  ctx.fillStyle = rim;
  ctx.beginPath();
  ctx.roundRect(px + 2, py, 20, 17, [0, 0, 2, 2]);
  ctx.fill();
  const x = px + SHAFT.x;
  const y = py + SHAFT.y;
  const { w, h } = SHAFT;
  const shaft = ctx.createLinearGradient(0, y, 0, y + h);
  shaft.addColorStop(0, '#0c0e10');
  shaft.addColorStop(0.6, '#1d2022');
  shaft.addColorStop(1, '#54534d'); // the front wall of the shaft catches some light
  ctx.fillStyle = shaft;
  ctx.fillRect(x, y, w, h);
  if (!safe) drawGrating(ctx, px, py); // the cover of a safe one: drawCovers()
}

/**
 * The grating of an ordinary light well: made for people to walk on. It lies on the ground only, so it leaves a
 * gap at the wall, in front of the window, and that is where a hedgehog falls in. render.ts draws it again over
 * one that has, with a `tone` that makes it as dark as the night around it.
 */
export function drawGrating(ctx: Ctx, px: number, py: number, tone: (c: Rgb) => Rgb = (c) => c): void {
  const gap = 5.5;
  const x = px + SHAFT.x;
  const y = py + SHAFT.y + gap;
  const h = SHAFT.h - gap;
  for (let i = 0; i <= 6; i++) {
    hair(ctx, x + 0.4 + (i / 6) * (SHAFT.w - 0.8), y, Math.PI / 2, h, 0.8, shade(tone([154, 163, 166])));
  }
  for (const by of [y, y + h - 0.6]) hair(ctx, x, by, 0, SHAFT.w, 1.2, shade(tone([180, 188, 190])));
}

/**
 * The covers of the safe light wells: a grille that lies on the shaft and goes on up the wall over the window,
 * so that no gap is left between the two. Drawn after the walls, because it hangs on them.
 */
export function drawCovers(ctx: Ctx, g: Garden): void {
  for (const { x, y } of findTiles(g, (t) => t.type === 'lightwell')) if (isSafe(g, x, y)) drawCover(ctx, x * T, y * T);
}

function drawCover(ctx: Ctx, px: number, py: number): void {
  const x = px + SHAFT.x - 1;
  const w = SHAFT.w + 2;
  const up = 6.6;
  const down = SHAFT.h + 1;
  ctx.fillStyle = 'rgba(125,136,139,0.35)'; // on the wall, the window shows through
  ctx.fillRect(x, py - up, w, up);
  ctx.fillStyle = '#6f7a7d';
  ctx.fillRect(x, py, w, down);
  for (let i = 1; i < 9; i++) hair(ctx, x + (i / 9) * w, py - up, Math.PI / 2, up + down, 0.55, '#c3cbcd');
  for (let ly = -up + 2.2; ly < down; ly += 2.2) hair(ctx, x, py + ly, 0, w, 0.55, '#c3cbcd');
  ctx.strokeStyle = '#dde2e3';
  ctx.lineWidth = 1.2;
  ctx.strokeRect(x + 0.6, py - up + 0.6, w - 1.2, up + down - 1.2);
  hair(ctx, x, py, 0, w, 1, '#eef1f1'); // the bend at the foot of the wall
}

/** The plaque of a hedgehog-friendly garden: green enamel with a hedgehog on it. It is 19 wide and 13 high, times `size`. */
export function drawPlaque(ctx: Ctx, x: number, y: number, size: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size, size);
  ctx.fillStyle = 'rgba(30,20,8,0.4)';
  ctx.beginPath();
  ctx.roundRect(-9, -5.6, 19, 12.6, 3); // its shade on the wall
  ctx.fill();
  ctx.fillStyle = '#f3ead0';
  ctx.beginPath();
  ctx.roundRect(-9.6, -6.4, 19.2, 12.6, 3);
  ctx.fill();
  ctx.fillStyle = '#2f7a3f';
  ctx.beginPath();
  ctx.roundRect(-8.5, -5.3, 17, 10.4, 2.2);
  ctx.fill();
  ctx.fillStyle = '#f3ead0'; // the hedgehog: a spiny back, and a face to the right
  ctx.beginPath();
  ctx.moveTo(-6.4, 3);
  for (let i = 0; i <= 12; i++) {
    const a = Math.PI + (i / 12) * Math.PI * 0.72;
    const d = i % 2 ? 6.6 : 5.3;
    ctx.lineTo(-1.2 + Math.cos(a) * d, 2.2 + Math.sin(a) * d);
  }
  ctx.quadraticCurveTo(4.6, -0.9, 5.6, 1); // forehead, then the pointed snout
  ctx.quadraticCurveTo(6.4, 1.8, 7.5, 2);
  ctx.quadraticCurveTo(7.2, 3.2, 5, 3.3);
  ctx.lineTo(-5.4, 3.3);
  ctx.closePath();
  ctx.fill();
  for (const foot of [-3.4, 2.6]) blob(ctx, foot, 3.4, 1.2, 0.7, '#f3ead0');
  blob(ctx, 4.1, 1, 0.55, 0.6, '#2f7a3f'); // eye and nose
  blob(ctx, 7.3, 2.1, 0.6, 0.55, '#24331f');
  ctx.restore();
}

/** Steps that lead down from right to left, into the dark. */
function drawStairs(
  ctx: Ctx,
  px: number,
  py: number,
  tiles: number,
  safe: boolean,
  r: () => number,
  rimColor: string,
): void {
  const left = px + 1.5;
  const w = tiles * T - 3;
  const h = 19;
  const rim = 2;
  ctx.fillStyle = rimColor;
  ctx.fillRect(left, py, w, h);
  const steps = tiles * 4;
  const inner = w - rim;
  const step = inner / steps;
  for (let i = 0; i < steps; i++) {
    const depth = 1 - i / steps; // the leftmost step is the deepest
    const x = left + rim + i * step;
    ctx.fillStyle = shade(mix([166, 162, 150], [16, 17, 18], Math.min(1, depth * 1.1)));
    ctx.fillRect(x, py, step + 0.3, h - rim);
    hair(ctx, x + step, py, Math.PI / 2, h - rim, 1.1, `rgba(0,0,0,${0.55 - depth * 0.2})`); // the drop to this step
    hair(ctx, x + 0.5, py, Math.PI / 2, h - rim, 0.5, `rgba(255,255,255,${0.32 * (1 - depth)})`);
    if (safe && i > 0) brick(ctx, x + 0.9, py + h - rim - 7, step - 1.6, 6, 1 - depth * 0.45, r);
  }
}

function brick(ctx: Ctx, x: number, y: number, w: number, h: number, light: number, r: () => number): void {
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.fillRect(x + 0.6, y + 0.7, w, h);
  ctx.fillStyle = shade([196, 98, 66], light * (0.9 + r() * 0.2));
  ctx.fillRect(x, y, w, h);
  hair(ctx, x, y + 0.4, 0, w, 0.7, `rgba(255,214,180,${0.45 * light})`);
}

/** Pale, sickly ground as far as slug pellets reach. Drawn on the lawn, below the grass and everything else. Snow hides it. */
export function drawPoisonedGround(ctx: Ctx, g: Garden, white: number): void {
  if (white > 0.5) return;
  for (const { x, y, tile: t } of findTiles(g, (t) => t.type === 'pellets')) {
    const r = rng(t.seed);
    const px = (x + 0.5) * T;
    const py = (y + 0.5) * T;
    const reach = (PELLET_REACH + 0.5) * T;
    const pale = ctx.createRadialGradient(px, py, 0, px, py, reach);
    pale.addColorStop(0, 'rgba(206,190,140,0.75)');
    pale.addColorStop(0.55, 'rgba(204,192,138,0.5)');
    pale.addColorStop(1, 'rgba(204,192,138,0)');
    ctx.fillStyle = pale;
    ctx.fillRect(px - reach, py - reach, 2 * reach, 2 * reach);
    for (let i = 0; i < 70; i++) {
      // patches of bare earth, fewer towards the edge
      const a = r() * Math.PI * 2;
      const d = r() * reach * 0.85;
      const size = 2 + r() * 4;
      blob(
        ctx,
        px + Math.cos(a) * d,
        py + Math.sin(a) * d,
        size,
        size * 0.6,
        `rgba(134,108,66,${0.22 * (1 - d / reach)})`,
        r() * 3,
      );
    }
  }
}

/** Blue grains strewn over the grass, and the packet they came from. */
export function drawPellets(ctx: Ctx, px: number, py: number, r: () => number): void {
  for (let i = 0; i < 34; i++) {
    const a = r() * Math.PI * 2;
    const d = Math.sqrt(r()) * 11.5;
    const x = px + 12 + Math.cos(a) * d;
    const y = py + 12 + Math.sin(a) * d;
    blob(ctx, x + 0.3, y + 0.4, 1, 0.8, 'rgba(10,24,10,0.45)');
    blob(ctx, x, y, 0.95, 0.75, shade([70, 136, 206], 0.85 + r() * 0.4), r() * 3);
  }
  ctx.save();
  ctx.translate(px + 9, py + 9);
  ctx.rotate(-0.5 + r() * 0.3);
  ctx.fillStyle = 'rgba(10,24,10,0.35)';
  ctx.fillRect(-4.2, -5, 9.5, 12.5);
  ctx.fillStyle = '#e9c63f';
  ctx.fillRect(-5, -6, 9.5, 12.5);
  ctx.fillStyle = '#3f7d3c';
  ctx.fillRect(-5, -6, 9.5, 3);
  blob(ctx, -0.6, 1.8, 2.3, 2.1, '#8a4f2c'); // a snail on the label
  blob(ctx, -0.6, 1.8, 1.1, 1, '#c98a56');
  hair(ctx, -3.4, 4.1, 0, 6, 1.1, '#5d3a22');
  ctx.restore();
}
