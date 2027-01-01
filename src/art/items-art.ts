// How the tiles look: grass, fence and everything the player can place. Called by render.ts,
// which paints most of it only once into its cached layer. Positions are garden pixels.
import { TILE as T, banks, findTiles, tileAt } from '../model/garden';
import { drawFlowers, drawMeadow } from './flowers-art';
import { drawPellets as drawSlugPellets, drawWall } from './house-art';
import { drawBaitBox, drawSnapTrap } from './bait-art';
import { drawBirdfeeder } from './birdfeeder-art';
import { type Range, SNOW_COVER, type SeasonLook, whiten } from './season-art';
import { joins } from './joins';
import type { Garden, Tile, TileRef } from '../model/types';
import { type Ctx, type Rgb, blob, circle, hair, leaf, mix, rng, shade } from './draw';

/** Flat things, drawn first: grass blades, fences and holes, pond rims. */
export function drawGround(ctx: Ctx, g: Garden, x: number, y: number, look: SeasonLook): void {
  const t = tileAt(g, x, y)!;
  const px = x * T;
  const py = y * T;
  const r = rng(t.seed);
  if (t.type === 'fence' || t.type === 'hole') {
    drawFence(ctx, px, py, x === 0 || x === g.w - 1, r);
    if (t.type === 'hole') drawHole(ctx, px, py, x, y, g, r, look.white);
    return;
  }
  drawGrass(ctx, px, py, r, look, t.type === 'grass');
  if (t.type === 'grass') drawFallenLeaves(ctx, g, x, y, look);
  if (t.type === 'pond') drawPondRim(ctx, g, x, y);
  else if (t.type === 'pellets') drawSlugPellets(ctx, px, py, r);
  else if (t.type === 'snaptrap') drawSnapTrap(ctx, px, py, r);
}

/**
 * Things that stand on the ground and cast a shadow, drawn after the shadows. Some are bigger
 * than their tile; drawn row by row from the top, lower ones overlap those above them.
 */
export function drawObject(ctx: Ctx, g: Garden, x: number, y: number, look: SeasonLook): void {
  const t = tileAt(g, x, y)!;
  const px = x * T;
  const py = y * T;
  const r = rng((t.seed + 0.5) % 1); // its own sequence, independent of the ground's
  switch (t.type) {
    case 'flowers':
      drawFlowers(ctx, px, py, r, look);
      return drawMeadow(ctx, g, x, y, look);
    case 'shrub':
      drawHedge(ctx, g, x, y, look);
      return drawShrub(ctx, px, py, r, look, leavesOf(t, look));
    case 'logs':
      return drawLogs(ctx, px, py, r);
    case 'leaves':
      return drawLeaves(ctx, px, py, r);
    case 'compost':
      return drawCompost(ctx, px, py, r);
    case 'water':
      return drawDish(ctx, px, py);
    case 'food':
      return drawBowl(ctx, px, py, r);
    case 'house':
      return drawHouse(ctx, px, py, r);
    case 'birdfeeder':
      return drawBirdfeeder(ctx, px, py, r);
    case 'wall':
      return drawWall(ctx, g, x, y, r);
    case 'ratpoison':
      return drawBaitBox(ctx, px, py, r);
  }
}

/** Blades on top of the lawn texture, and the odd daisy where nothing stands on it. */
function drawGrass(ctx: Ctx, px: number, py: number, r: () => number, look: SeasonLook, daisies: boolean): void {
  ctx.lineWidth = 1;
  for (let i = 0; i < 6; i++) {
    const x = px + 2 + r() * (T - 4);
    const y = py + 4 + r() * (T - 5);
    ctx.strokeStyle = look.blades[r() < 0.5 ? 0 : 1];
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (r() - 0.5) * 3, y - 2.5 - r() * 2);
    ctx.stroke();
  }
  if (r() < look.daisies && daisies) {
    const x = px + 4 + r() * (T - 8);
    const y = py + 4 + r() * (T - 8);
    ctx.fillStyle = 'rgba(255,255,245,0.9)';
    for (let a = 0; a < 5; a++) circle(ctx, x + Math.cos(a * 1.257) * 1.3, y + Math.sin(a * 1.257) * 1.3, 0.9);
    ctx.fillStyle = '#f2c94c';
    circle(ctx, x, y, 0.8);
  }
}

/** Leaves the wind has spread over the lawn, most of them beside shrubs. */
function drawFallenLeaves(ctx: Ctx, g: Garden, x: number, y: number, look: SeasonLook): void {
  if (!look.fallen) return;
  const r = rng((tileAt(g, x, y)!.seed + 0.65) % 1);
  const besideShrub = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
  ].some(([dx, dy]) => tileAt(g, x + dx, y + dy)?.type === 'shrub');
  const n = Math.floor(look.fallen * (besideShrub ? 4 : 1) * r() * 2 + r());
  for (let i = 0; i < n; i++) fallenLeaf(ctx, x * T + r() * T, y * T + r() * T, 3 + r() * 1.2, 0.95, r);
}

/** The colours of a shrub's leaves: the same shrub keeps its place in the list all year. */
export const leavesOf = (shrub: Tile, look: SeasonLook): Range => look.shrubs[Math.floor(shrub.seed * 997) % 3];

/** Clumps where shrubs meet, below those of the shrub itself. Their leaves are of all these shrubs, so in autumn the colours blend. */
function drawHedge(ctx: Ctx, g: Garden, x: number, y: number, look: SeasonLook): void {
  const r = rng((tileAt(g, x, y)!.seed + 0.95) % 1);
  for (const j of joins(g, x, y, ['shrub'])) {
    const ranges = j.tiles.map((t) => leavesOf(t, look));
    const clumps = (j.dx || j.dy ? [-0.42, 0.42] : [0]).map((along) => ({
      x: j.x + along * j.dx + (r() - 0.5) * 1.6,
      y: j.y + along * j.dy + (r() - 0.5) * 1.6,
      s: 4.8 + r() * 0.9,
    }));
    drawClumps(ctx, clumps, ranges[0][0], () => ranges[Math.floor(r() * ranges.length)], r);
  }
}

interface Clump {
  x: number;
  y: number;
  s: number;
}

/** Balls of leaves. `leaves` gives the colours of the next leaf, and `dark` is for the depth between them. */
function drawClumps(ctx: Ctx, clumps: Clump[], dark: Rgb, leaves: () => Range, r: () => number): void {
  ctx.fillStyle = shade(dark, 0.85);
  for (const c of clumps) circle(ctx, c.x + 0.6, c.y + 1, c.s);
  const gap = shade(dark, 0.7);
  for (const c of clumps) {
    ctx.globalAlpha = 0.55;
    ctx.fillStyle = gap; // gap that sets a clump off from the one below
    circle(ctx, c.x, c.y, c.s);
    ctx.globalAlpha = 1;
    const tone = 0.92 + r() * 0.16;
    for (let i = 0; i < 34; i++) {
      // From the rim inwards, so that the upper leaves lie on the lower ones.
      const a = r() * Math.PI * 2;
      const d = Math.sqrt(1 - i / 34) * c.s * 0.85;
      const dx = Math.cos(a) * d;
      const dy = Math.sin(a) * d;
      const lit = 0.46 - (dx + dy) / (c.s * 2.1) - (d / c.s) * 0.08 + (r() - 0.5) * 0.25; // light from the top left
      const [low, high] = leaves();
      const color = shade(mix(low, high, Math.min(1, Math.max(0, lit))), tone);
      leaf(ctx, c.x + dx, c.y + dy, a + (r() - 0.5) * 1.2, 2.6 + r() * 0.8, 1.2, color);
    }
  }
}

function drawShrub(ctx: Ctx, px: number, py: number, r: () => number, look: SeasonLook, leaves: Range): void {
  // Overlapping clumps, up to about 4 px beyond the tile.
  const clumps = Array.from({ length: 8 }, () => ({ x: px + 5 + r() * 14, y: py + 4 + r() * 13, s: 4.6 + r() * 2.8 }));
  drawClumps(ctx, clumps, leaves[0], () => leaves, r);
  const bears = r() < 0.5; // these shrubs blossom in spring and have berries from late summer on
  if (bears && look.blossom) {
    for (let i = 0; i < 14; i++) {
      const x = px + 3 + r() * 18;
      const y = py + 3 + r() * 16;
      blob(ctx, x + 0.2, y + 0.3, 1, 0.9, 'rgba(40,70,30,0.4)');
      blob(ctx, x, y, 0.9, 0.85, '#f8eef0');
      blob(ctx, x, y, 0.3, 0.3, '#e2a8b4');
    }
  }
  if (bears && look.berries) {
    for (let i = 0; i < 4; i++) {
      const x = px + 5 + r() * 14;
      const y = py + 5 + r() * 13;
      blob(ctx, x + 0.2, y + 0.3, 1.1, 1.1, 'rgba(20,40,20,0.6)');
      blob(ctx, x, y, 0.95, 0.95, '#b8303a');
      blob(ctx, x - 0.3, y - 0.3, 0.3, 0.3, '#f0a8a0');
    }
  }
}

const BARK_DARK: Rgb = [74, 51, 34];
const BARK_LIGHT: Rgb = [176, 138, 98];

function drawLogs(ctx: Ctx, px: number, py: number, r: () => number): void {
  blob(ctx, px + 10, py + 12, 7.5, 7.5, '#2e2015'); // dark gaps between the logs
  // The upper log lies on the two others, so it comes last.
  for (const [ox, oy, rad] of [
    [2, 5.6, 3.2],
    [1, 18.2, 3.2],
    [0.4 + r() * 2, 11.8, 3.6],
  ]) {
    const len = 17.5 + r() * 4;
    const x = px + ox;
    const y = py + oy;
    blob(ctx, x + len / 2, y + 0.9, len / 2, rad + 0.5, 'rgba(26,16,10,0.55)'); // shadow on the logs below
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x, y - rad, len, rad * 2, [2, rad * 0.7, rad * 0.7, 2]);
    ctx.fillStyle = shade(BARK_DARK);
    ctx.fill();
    ctx.clip();
    // Bark: streaks along the log, lighter on its upper side where the light falls.
    for (let i = 0; i < 75; i++) {
      const v = r() * 2 - 1;
      const lit = Math.max(0, 0.8 - Math.abs(v + 0.35) * 0.8 + (r() - 0.5) * 0.45);
      hair(
        ctx,
        x - 1 + r() * len,
        y + v * rad,
        (r() - 0.5) * 0.12,
        1.5 + r() * 4,
        0.4,
        shade(mix(BARK_DARK, BARK_LIGHT, Math.min(1, lit))),
      );
    }
    if (r() < 0.6) {
      // a knot where a branch was
      const kx = x + 4 + r() * (len - 10);
      blob(ctx, kx, y - 0.4, 1.5, 1, shade(BARK_DARK, 0.75));
      blob(ctx, kx, y - 0.4, 0.8, 0.5, shade(BARK_LIGHT, 0.8));
    }
    ctx.restore();
    // Cut end with rings
    const ex = x + len - 0.8;
    blob(ctx, ex, y, 1.9, rad, shade(BARK_DARK, 0.8));
    blob(ctx, ex + 0.15, y, 1.55, rad - 0.5, '#c8a272');
    ctx.strokeStyle = 'rgba(120,82,48,0.75)';
    ctx.lineWidth = 0.3;
    for (const k of [0.7, 0.42, 0.16]) {
      ctx.beginPath();
      ctx.ellipse(ex + 0.15, y, 1.55 * k, (rad - 0.5) * k, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  // Moss cushions of many small dots
  for (let i = 0; i < 3; i++) {
    const mx = px + 4 + r() * 13;
    const my = py + 5 + r() * 12;
    for (let j = 0; j < 22; j++) {
      const a = r() * Math.PI * 2;
      const d = Math.sqrt(r());
      const lit = 0.75 + r() * 0.35 - Math.sin(a) * d * 0.15;
      blob(ctx, mx + Math.cos(a) * d * 2.6, my + Math.sin(a) * d * 1.4, 0.5, 0.45, shade([110, 142, 66], lit));
    }
  }
  if (r() < 0.6) {
    // small mushrooms
    const mx = px + 4 + r() * 13;
    const my = py + 5 + r() * 13;
    for (const [dx, dy, s] of [
      [0, 0, 1.4],
      [2, 0.9, 1],
      [-1.4, 1.2, 0.8],
    ]) {
      blob(ctx, mx + dx + 0.3, my + dy + 0.5, s, s * 0.85, 'rgba(30,18,10,0.6)');
      blob(ctx, mx + dx, my + dy, s, s * 0.85, '#c98a52');
      blob(ctx, mx + dx - s * 0.25, my + dy - s * 0.25, s * 0.45, s * 0.35, '#ecc394');
    }
  }
}

export const AUTUMN: Rgb[] = [
  [176, 104, 52],
  [200, 140, 66],
  [134, 80, 46],
  [190, 158, 82],
  [152, 74, 46],
  [112, 78, 52],
];

/** An autumn leaf lying with its middle at (x, y). */
function fallenLeaf(ctx: Ctx, x: number, y: number, len: number, light: number, r: () => number): void {
  const ang = r() * Math.PI * 2;
  const width = len * (0.4 + r() * 0.15);
  const color = AUTUMN[Math.floor(r() * AUTUMN.length)];
  const c = Math.cos(ang);
  const s = Math.sin(ang);
  const x0 = x - (c * len) / 2;
  const y0 = y - (s * len) / 2;
  leaf(ctx, x0 + 0.35, y0 + 0.5, ang, len, width, 'rgba(45,26,14,0.6)'); // shadow on what lies below
  leaf(ctx, x0, y0, ang, len, width, shade(color, light));
  hair(ctx, x0 - c * 0.6, y0 - s * 0.6, ang, len * 0.8, 0.25, shade(color, light * 0.62)); // stalk and midrib
}

function drawLeaves(ctx: Ctx, px: number, py: number, r: () => number): void {
  // A few leaves blown away from the pile onto the lawn.
  for (let i = 0; i < 5; i++) {
    const a = r() * Math.PI * 2;
    const d = 11 + r() * 3.5;
    fallenLeaf(ctx, px + 12 + Math.cos(a) * d, py + 12 + Math.sin(a) * d * 0.85, 4, 0.9, r);
  }
  blob(ctx, px + 12, py + 12.3, 9.8, 8.4, '#4f3420');
  // From the rim to the middle, getting lighter: the pile is highest there.
  const n = 70;
  for (let i = 0; i < n; i++) {
    const a = r() * Math.PI * 2;
    const d = Math.sqrt(1 - i / n) * 9.6;
    const dx = Math.cos(a) * d;
    const dy = Math.sin(a) * d * 0.85;
    fallenLeaf(ctx, px + 12 + dx, py + 12 + dy, 4.4 + r() * 1.6, 0.95 - (dx + dy) * 0.014 + (r() - 0.5) * 0.12, r);
  }
}

/** A wooden board with grain along its longer side, lit at the top or left edge. */
function board(ctx: Ctx, x: number, y: number, w: number, h: number, color: Rgb, r: () => number): void {
  const across = w >= h; // grain runs horizontally
  const long = across ? w : h;
  const wide = across ? h : w;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.fillStyle = shade(color);
  ctx.fill();
  ctx.clip();
  const streaks = Math.round((long * wide) / 7);
  for (let i = 0; i < streaks; i++) {
    const a = r() * long - 2;
    const b = r() * wide;
    hair(
      ctx,
      x + (across ? a : b),
      y + (across ? b : a),
      across ? 0 : Math.PI / 2,
      3 + r() * 6,
      0.35,
      shade(color, 0.78 + r() * 0.42),
    );
  }
  ctx.fillStyle = 'rgba(255,235,200,0.22)';
  if (across) ctx.fillRect(x, y, w, 0.6);
  else ctx.fillRect(x, y, 0.6, h);
  ctx.fillStyle = 'rgba(30,16,6,0.45)';
  if (across) ctx.fillRect(x, y + h - 0.6, w, 0.6);
  else ctx.fillRect(x + w - 0.6, y, 0.6, h);
  ctx.restore();
}

function drawCompost(ctx: Ctx, px: number, py: number, r: () => number): void {
  const wood: Rgb = [146, 110, 74];
  ctx.fillStyle = '#3a281a';
  ctx.fillRect(px + 3, py + 3, 18, 18);
  // Crumbs of earth, lighter towards the top of the heap
  for (let i = 0; i < 130; i++) {
    const x = px + 4.5 + r() * 15;
    const y = py + 4.5 + r() * 15;
    const height = 1 - Math.hypot(x - px - 12, y - py - 12) / 11;
    blob(ctx, x, y, 0.5 + r() * 0.7, 0.4 + r() * 0.5, shade([98, 70, 46], 0.55 + height * 0.5 + r() * 0.3), r() * 3);
  }
  // Kitchen and garden scraps
  const scraps: Rgb[] = [
    [122, 150, 70],
    [94, 124, 56],
    [190, 146, 76],
    [170, 92, 48],
  ];
  for (let i = 0; i < 13; i++) {
    const color = scraps[Math.floor(r() * scraps.length)];
    leaf(ctx, px + 6 + r() * 11, py + 6 + r() * 11, r() * 6.3, 2.5 + r() * 1.8, 1.1, shade(color, 0.8 + r() * 0.3));
  }
  for (let i = 0; i < 5; i++) hair(ctx, px + 6 + r() * 11, py + 6 + r() * 11, r() * 3, 3, 0.35, '#c9ab6a'); // straw
  for (let i = 0; i < 2; i++) blob(ctx, px + 7 + r() * 10, py + 7 + r() * 10, 0.9, 0.7, '#e9e0cf', r() * 3); // eggshell
  // The box: its inner shadow, four boards and the corner posts
  ctx.fillStyle = 'rgba(15,8,4,0.45)';
  ctx.fillRect(px + 4, py + 4, 16, 1.6);
  ctx.fillRect(px + 4, py + 4, 1.6, 16);
  board(ctx, px + 2, py + 1.5, 2.6, 21, wood, r);
  board(ctx, px + 19.4, py + 1.5, 2.6, 21, wood, r);
  board(ctx, px + 1.5, py + 2, 21, 2.6, wood, r);
  board(ctx, px + 1.5, py + 19.4, 21, 2.6, wood, r);
  for (const [cx, cy] of [
    [1.3, 1.3],
    [19.1, 1.3],
    [1.3, 19.1],
    [19.1, 19.1],
  ]) {
    board(ctx, px + cx, py + cy, 3.6, 3.6, [168, 130, 90], r);
    blob(ctx, px + cx + 1.8, py + cy + 1.8, 0.45, 0.45, '#4a3a2c');
  }
}

/** How far the water stays from each side of a pond tile: 0 where the pond continues. */
function pondInset(g: Garden, x: number, y: number) {
  const open = (dx: number, dy: number) => (tileAt(g, x + dx, y + dy)?.type === 'pond' ? 0 : 3);
  const l = open(-1, 0);
  const r = open(1, 0);
  const t = open(0, -1);
  const b = open(0, 1);
  // Round only the outer corners, where two sides face the lawn.
  const corner = (a: number, c: number, rad: number) => (a && c ? rad : 0);
  return {
    l,
    r,
    t,
    b,
    radii: (rad: number) => [corner(l, t, rad), corner(r, t, rad), corner(r, b, rad), corner(l, b, rad)],
  };
}

/** Damp earth around the pond, in the ground pass. Water and stones follow in drawPonds(). */
function drawPondRim(ctx: Ctx, g: Garden, x: number, y: number): void {
  const { l, r, t, b, radii } = pondInset(g, x, y);
  ctx.fillStyle = 'rgba(70,62,34,0.35)';
  ctx.beginPath();
  ctx.roundRect(x * T + l - 3, y * T + t - 3, T - l - r + 6, T - t - b + 6, radii(9));
  ctx.fill();
}

const POND_CORNER = 6; // radius of the water's outer corners

/**
 * All ponds in passes, water, stones, plants and ramps, each over all tiles: so the parts
 * can cross tile borders without the next tile cutting them off.
 */
export function drawPonds(ctx: Ctx, g: Garden, look: SeasonLook): void {
  const ponds = findTiles(g, (t) => t.type === 'pond');
  if (!ponds.length) return;
  const surface = new Path2D();
  for (const { x, y } of ponds) {
    const { l, r, t, b, radii } = pondInset(g, x, y);
    // Half a pixel into the next pond tile, so that no seam shows.
    const x0 = x * T + (l || -0.5);
    const y0 = y * T + (t || -0.5);
    const x1 = (x + 1) * T - (r || -0.5);
    const y1 = (y + 1) * T - (b || -0.5);
    surface.roundRect(x0, y0, x1 - x0, y1 - y0, radii(POND_CORNER));
  }
  ctx.save();
  ctx.lineCap = 'round';
  ctx.clip(surface);
  ctx.fillStyle = '#3f7186';
  ctx.fillRect(0, 0, g.w * T, g.h * T);
  for (const { x, y, tile: t } of ponds) drawWater(ctx, x, y, rng((t.seed + 0.25) % 1));
  drawPondEdges(ctx, g, ponds);
  if (look.ice) {
    ctx.fillStyle = 'rgba(206,226,236,0.72)'; // all at once, or seams would show between the tiles
    ctx.fillRect(0, 0, g.w * T, g.h * T);
    for (const { x, y, tile: t } of ponds) drawIceMarks(ctx, x, y, rng((t.seed + 0.85) % 1));
  }
  ctx.restore();
  for (const { x, y, tile: t } of ponds) drawPondStones(ctx, g, x, y, rng((t.seed + 0.35) % 1), look.white);
  for (const { x, y, tile: t } of ponds) drawPondPlants(ctx, g, x, y, rng((t.seed + 0.45) % 1), look);
  for (const { x, y } of ponds.filter((p) => p.tile.fixed)) drawRamp(ctx, g, x, y, look);
}

const RAMP_WOOD: Rgb = [176, 134, 86];

/** A board with cross-slats from the bank into the water. Without a bank it just floats there. */
function drawRamp(ctx: Ctx, g: Garden, x: number, y: number, look: SeasonLook): void {
  const [bank] = banks(g, x, y);
  const r = rng((tileAt(g, x, y)!.seed + 0.55) % 1);
  const long = 17;
  const wide = 8;
  ctx.save();
  ctx.translate((x + 0.5) * T, (y + 0.5) * T);
  // From here on, the board starts at the left on the bank and leads to the right into the water.
  if (bank) ctx.rotate(Math.atan2(y - bank.y, x - bank.x));
  ctx.translate(bank ? -T / 2 - 1.5 : -long / 2, -wide / 2);
  ctx.fillStyle = 'rgba(12,24,20,0.4)';
  ctx.fillRect(0.8, 1, long, wide);
  board(ctx, 0, 0, long, wide, RAMP_WOOD, r);
  for (let sx = 2; sx < long; sx += 3) board(ctx, sx, 0.3, 1.2, wide - 0.6, [122, 84, 48], r);
  ctx.fillStyle = `rgba(243,247,253,${look.white * 0.7})`;
  ctx.fillRect(0, 0, long, wide);
  if (look.ice) return ctx.restore(); // it lies on the ice
  // The lower end is under water.
  const depth = ctx.createLinearGradient(long * 0.45, 0, long, 0);
  depth.addColorStop(0, 'rgba(52,100,122,0)');
  depth.addColorStop(1, 'rgba(52,100,122,0.85)');
  ctx.fillStyle = depth;
  ctx.fillRect(0, 0, long + 0.5, wide);
  ctx.restore();
}

/**
 * The water's edges fade towards the middle: shaded by the stones at the top and left, shallow
 * at the bottom and right. All edges of a kind are stroked as one path, wide to narrow, so the
 * strokes add up towards the edge but don't show where two tiles meet.
 */
function drawPondEdges(ctx: Ctx, g: Garden, ponds: TileRef[]): void {
  const shaded = new Path2D();
  const shallow = new Path2D();
  const line = (p: Path2D, x0: number, y0: number, x1: number, y1: number): void => {
    p.moveTo(x0, y0);
    p.lineTo(x1, y1);
  };
  for (const { x, y } of ponds) {
    const { l, r, t, b } = pondInset(g, x, y);
    const x0 = x * T + l;
    const y0 = y * T + t;
    const x1 = (x + 1) * T - r;
    const y1 = (y + 1) * T - b;
    if (t) line(shaded, x0, y0, x1, y0);
    if (l) line(shaded, x0, y0, x0, y1);
    if (b) line(shallow, x0, y1, x1, y1);
    if (r) line(shallow, x1, y0, x1, y1);
  }
  for (const [path, color, reach] of [
    [shallow, 'rgba(130,172,154,0.13)', 7],
    [shaded, 'rgba(14,38,52,0.16)', 5],
  ] as const) {
    ctx.strokeStyle = color;
    for (let d = reach; d > 0; d -= 1) {
      ctx.lineWidth = d * 2;
      ctx.stroke(path);
    }
  }
}

/** Depth in the middle of a tile and the light on its surface. */
function drawWater(ctx: Ctx, x: number, y: number, r: () => number): void {
  const px = x * T;
  const py = y * T;
  const deep = ctx.createRadialGradient(px + 12, py + 12, 2, px + 12, py + 12, 17);
  deep.addColorStop(0, 'rgba(28,66,92,0.75)');
  deep.addColorStop(1, 'rgba(28,66,92,0)');
  ctx.fillStyle = deep;
  ctx.fillRect(px - 5, py - 5, T + 10, T + 10);
  // Sky reflected in short, flat glints
  for (let i = 0; i < 7; i++) {
    const gx = px + r() * T;
    const gy = py + r() * T;
    hair(ctx, gx, gy, (r() - 0.5) * 0.2, 2 + r() * 4, 0.45, `rgba(214,236,242,${0.12 + r() * 0.25})`);
  }
}

/** Cracks in the ice and a little drifted snow. */
function drawIceMarks(ctx: Ctx, x: number, y: number, r: () => number): void {
  const px = x * T;
  const py = y * T;
  for (let i = 0; i < 4; i++)
    hair(ctx, px + r() * T, py + r() * T, r() * 6.3, 4 + r() * 7, 0.35, 'rgba(255,255,255,0.8)');
  for (let i = 0; i < 3; i++)
    blob(ctx, px + r() * T, py + r() * T, 2 + r() * 4, 1 + r() * 1.6, 'rgba(250,252,255,0.75)');
}

/** A row of stones along the sides that face the lawn, and one in each inner corner. */
function drawPondStones(ctx: Ctx, g: Garden, x: number, y: number, r: () => number, white: number): void {
  const { l, r: rr, t, b } = pondInset(g, x, y);
  const px = x * T;
  const py = y * T;
  const stone = (cx: number, cy: number, ang: number): void => {
    const long = 2.7 + r() * 0.7;
    const wide = 1.7 + r() * 0.5;
    const rot = ang + (r() - 0.5) * 0.4;
    const tint: Rgb = r() < 0.3 ? [168, 154, 130] : [150, 150, 142];
    const tone = 0.85 + r() * 0.25;
    blob(ctx, cx + 0.4, cy + 0.6, long + 0.2, wide + 0.2, 'rgba(24,26,20,0.6)', rot);
    blob(ctx, cx, cy, long, wide, shade(tint, tone * 0.8), rot);
    blob(ctx, cx - 0.35, cy - 0.4, long * 0.78, wide * 0.7, shade(whiten(tint, white), tone * 1.08), rot);
    if (r() < 0.25) blob(ctx, cx + (r() - 0.5) * 2, cy + 0.3, 1.1, 0.7, 'rgba(104,132,66,0.8)', rot); // moss
  };
  // Five stones per side, about 1.5 px outside the water. An outer corner cuts the row short.
  const e = 1.8;
  const cut = POND_CORNER;
  const row = (from: number, to: number, at: (s: number) => [number, number], ang: number): void => {
    const n = Math.max(1, Math.round((to - from) / 5));
    for (let i = 0; i < n; i++) {
      const [sx, sy] = at(from + ((i + 0.5) / n) * (to - from));
      stone(sx + (r() - 0.5) * 0.6, sy + (r() - 0.5) * 0.6, ang);
    }
  };
  if (t) row(l && l + cut - 1, T - (rr && rr + cut - 1), (s) => [px + s, py + e], 0);
  if (b) row(l && l + cut - 1, T - (rr && rr + cut - 1), (s) => [px + s, py + T - e], 0);
  if (l) row(t && t + cut - 1, T - (b && b + cut - 1), (s) => [px + e, py + s], Math.PI / 2);
  if (rr) row(t && t + cut - 1, T - (b && b + cut - 1), (s) => [px + T - e, py + s], Math.PI / 2);
  for (const [sx, sy] of [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ]) {
    const side = sx < 0 ? l : rr;
    const end = sy < 0 ? t : b;
    const cx = px + 12 + sx * 12;
    const cy = py + 12 + sy * 12; // the tile's corner
    if (side && end) {
      // Outer corner: two stones on the arc
      const mx = cx - sx * (3 + cut);
      const my = cy - sy * (3 + cut);
      const rad = cut + 3 - e;
      for (const a of [Math.PI * 0.14, Math.PI * 0.36]) {
        stone(
          mx + sx * Math.cos(a) * rad,
          my + sy * Math.sin(a) * rad,
          Math.atan2(sx * Math.cos(a), -sy * Math.sin(a)),
        );
      }
    } else if (!side && !end && tileAt(g, x + sx, y + sy)?.type !== 'pond') {
      stone(cx + sx * 0.8, cy + sy * 0.8, (sx * sy * -Math.PI) / 4); // inner corner
    }
  }
}

/** Lily pads on the water and grass growing between the stones. */
function drawPondPlants(ctx: Ctx, g: Garden, x: number, y: number, r: () => number, look: SeasonLook): void {
  const { l, r: rr, t, b } = pondInset(g, x, y);
  const px = x * T;
  const py = y * T;
  // The grass first: the water plants use a different number of random numbers in each month.
  const tuft = (bx: number, by: number, ang: number): void => {
    for (let i = 0; i < 7; i++) {
      hair(
        ctx,
        bx + (r() - 0.5) * 2.4,
        by + (r() - 0.5) * 2,
        ang + (r() - 0.5) * 1.5,
        2.5 + r() * 2.8,
        0.5,
        shade(look.reeds, 0.75 + r() * 0.5),
      );
    }
  };
  const along = (): number => 5 + r() * 14;
  if (t && r() < 0.6) tuft(px + along(), py + 1, -Math.PI / 2);
  if (b && r() < 0.6) tuft(px + along(), py + T - 0.5, -Math.PI / 2);
  if (l && r() < 0.6) tuft(px + 1, py + along(), -Math.PI * 0.6);
  if (rr && r() < 0.6) tuft(px + T - 1, py + along(), -Math.PI * 0.4);
  if (look.lilyPads && r() < 0.45) {
    const cx = px + 9 + r() * 6;
    const cy = py + 9 + r() * 6;
    const pads = 1 + Math.floor(r() * 3);
    for (let i = 0; i < pads; i++) {
      const x0 = cx + (i ? (i === 1 ? 4 : -2) : 0);
      const y0 = cy + (i ? (i === 1 ? 1.5 : 3.8) : 0);
      const rad = 2.9 - i * 0.5;
      const notch = r() * 6.3;
      const pad = (ox: number, oy: number, s: number, fill: string): void => {
        ctx.fillStyle = fill;
        ctx.beginPath();
        ctx.arc(x0 + ox, y0 + oy, s, notch + 0.3, notch + Math.PI * 2 - 0.3);
        ctx.lineTo(x0 + ox, y0 + oy);
        ctx.fill();
      };
      pad(0.4, 0.6, rad, 'rgba(12,34,44,0.5)');
      pad(0, 0, rad, '#4f8442');
      pad(-0.2, -0.25, rad * 0.8, '#74a556');
      for (let v = 1; v < 7; v++)
        hair(ctx, x0, y0, notch + (v / 7) * Math.PI * 2, rad * 0.85, 0.25, 'rgba(48,90,44,0.7)');
    }
    if (look.waterLilies && r() < 0.6) {
      // water lily
      for (const [n, len, light] of [
        [8, 2.6, 0.92],
        [6, 1.7, 1.04],
      ]) {
        for (let p = 0; p < n; p++)
          leaf(ctx, cx, cy, (p / n) * Math.PI * 2 + n, len, 0.9, shade([240, 206, 220], light));
      }
      blob(ctx, cx, cy, 0.7, 0.7, '#ecc04c');
    }
  }
}

function drawDish(ctx: Ctx, px: number, py: number): void {
  // A shallow glazed clay dish
  const cx = px + 12;
  const cy = py + 12;
  const glaze = ctx.createLinearGradient(cx - 6, cy - 6, cx + 6, cy + 6);
  glaze.addColorStop(0, '#d9d2c2');
  glaze.addColorStop(1, '#8f877a');
  blob(ctx, cx, cy, 7.4, 7.4, '#6f675b');
  blob(ctx, cx - 0.15, cy - 0.15, 7.1, 7.1, glaze);
  blob(ctx, cx, cy, 5.7, 5.7, '#5c5a52'); // inner wall, in the shade at the top left
  const water = ctx.createRadialGradient(cx + 1.2, cy + 1.4, 0.5, cx, cy, 5.6);
  water.addColorStop(0, '#8dbccb');
  water.addColorStop(0.7, '#4f8aa6');
  water.addColorStop(1, '#386a86');
  blob(ctx, cx + 0.3, cy + 0.35, 5.2, 5.2, water);
  blob(ctx, cx - 1.7, cy - 1.9, 1.9, 0.8, 'rgba(255,255,255,0.65)', -0.7);
  ctx.strokeStyle = 'rgba(225,242,248,0.4)';
  ctx.lineWidth = 0.35;
  ctx.beginPath();
  ctx.arc(cx + 0.6, cy + 0.8, 2.8, 0.1, 2.2);
  ctx.stroke();
}

function drawBowl(ctx: Ctx, px: number, py: number, r: () => number): void {
  const cx = px + 12;
  const cy = py + 12;
  // A stone slab with worn corners
  ctx.fillStyle = '#6d675c';
  ctx.beginPath();
  ctx.roundRect(px + 2, py + 2, 20, 20, 2.5);
  ctx.fill();
  ctx.fillStyle = '#a39c8c';
  ctx.beginPath();
  ctx.roundRect(px + 2.2, py + 2.2, 19, 19, 2.3);
  ctx.fill();
  for (let i = 0; i < 90; i++) {
    blob(
      ctx,
      px + 3 + r() * 17.5,
      py + 3 + r() * 17.5,
      0.3 + r() * 0.5,
      0.3 + r() * 0.3,
      shade([163, 156, 140], 0.8 + r() * 0.35),
      r() * 3,
    );
  }
  // Terracotta bowl
  blob(ctx, cx + 1, cy + 1.4, 7.4, 7.2, 'rgba(30,22,14,0.4)');
  const clay = ctx.createLinearGradient(cx - 6, cy - 6, cx + 6, cy + 6);
  clay.addColorStop(0, '#dc9468');
  clay.addColorStop(1, '#9a5232');
  blob(ctx, cx, cy, 7, 7, clay);
  blob(ctx, cx, cy, 5.6, 5.6, '#5f3020');
  blob(ctx, cx + 0.4, cy + 0.5, 5, 5, '#83472e');
}

/** Leftovers and droppings around a bowl, or on the lawn where one stood. `dirt` runs from 0 to 1. */
export function drawDirt(ctx: Ctx, x: number, y: number, dirt: number, seed: number): void {
  const r = rng((seed * 0.53 + 0.21) % 1);
  const px = x * T + 12;
  const py = y * T + 12;
  ctx.save();
  ctx.globalAlpha = Math.min(1, 0.35 + dirt);
  for (let i = 0; i < dirt * 46; i++) {
    const a = r() * Math.PI * 2;
    const d = 7.4 + r() * 5.2;
    const turn = r() * 3;
    const size = 0.9 + r() * 1.1;
    const fx = px + Math.cos(a) * d;
    const fy = py + Math.sin(a) * d;
    if (i % 4 === 0) {
      // droppings
      blob(ctx, fx + 0.3, fy + 0.4, 1.9, 1, 'rgba(20,16,8,0.45)', turn);
      blob(ctx, fx, fy, 1.8, 0.9, '#3a3a1c', turn);
      blob(ctx, fx - 0.3, fy - 0.2, 0.8, 0.35, '#6a6a38', turn);
    } else blob(ctx, fx, fy, size, size * 0.7, i % 2 ? 'rgba(84,58,30,0.75)' : 'rgba(112,96,44,0.6)', turn); // smeared food
  }
  ctx.restore();
}

export function drawPellets(ctx: Ctx, x: number, y: number, n: number, seed: number): void {
  const r = rng(seed * 0.77);
  const cx = x * T + 12;
  const cy = y * T + 12;
  for (let i = 0; i < n * 5; i++) {
    const a = r() * Math.PI * 2;
    const d = r() * (1 + n * 0.75);
    const turn = r() * 3;
    const tone = 0.85 + r() * 0.35;
    const fx = cx + Math.cos(a) * d;
    const fy = cy + Math.sin(a) * d;
    blob(ctx, fx + 0.2, fy + 0.3, 1.15, 0.85, '#4a2c1a', turn);
    blob(ctx, fx, fy, 1.05, 0.75, shade([166, 116, 70], tone), turn);
  }
}

function drawHouse(ctx: Ctx, px: number, py: number, r: () => number): void {
  // The walls stand on the lower part of the tile; the roof rises above the tile.
  const wall: Rgb = [168, 126, 84];
  const shingle: Rgb = [122, 84, 58];
  for (let i = 0; i < 4; i++) board(ctx, px + 3, py + 7 + i * 4, 18, 4.05, wall, r);
  ctx.fillStyle = 'rgba(25,12,4,0.3)';
  ctx.fillRect(px + 3, py + 10, 18, 2.4); // shade under the eaves
  ctx.fillStyle = 'rgba(25,12,4,0.18)';
  ctx.fillRect(px + 17, py + 7, 4, 16); // right side away from the light
  // Entrance: a frame, the dark inside, some leaves the hedgehog carried in
  const door = (rad: number, fill: string): void => {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.arc(px + 12, py + 18.5, rad, Math.PI, 0);
    ctx.lineTo(px + 12 + rad, py + 23);
    ctx.lineTo(px + 12 - rad, py + 23);
    ctx.fill();
  };
  door(5, '#7a5434');
  door(4.1, '#1b110a');
  for (let i = 0; i < 7; i++) {
    leaf(
      ctx,
      px + 8.5 + r() * 6,
      py + 22 + r() * 1.2,
      -r() * 3,
      2.4,
      0.9,
      shade(AUTUMN[Math.floor(r() * AUTUMN.length)], 0.85),
    );
  }
  // Roof: rows of single shingles, from the eaves up, so that each row covers the one below
  const apex = py - 5;
  const eaves = py + 11;
  const rows = 5;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(px + 12, apex);
  ctx.lineTo(px + 24.6, eaves - 1.6);
  ctx.lineTo(px + 24.6, eaves);
  ctx.lineTo(px - 0.6, eaves);
  ctx.lineTo(px - 0.6, eaves - 1.6);
  ctx.fillStyle = shade(shingle, 0.5);
  ctx.fill();
  ctx.clip();
  for (let row = 0; row < rows; row++) {
    const y = eaves - 3.4 - row * 3.2;
    for (let i = 0; i < 9; i++) {
      const x = px - 2 + i * 3.2 - (row % 2) * 1.6;
      const side = x + 1.6 < px + 12 ? 1.12 : 0.82; // the left slope lies in the light
      ctx.fillStyle = 'rgba(30,16,8,0.55)';
      ctx.beginPath();
      ctx.roundRect(x, y, 3.1, 3.9, [0, 0, 1.2, 1.2]);
      ctx.fill();
      ctx.fillStyle = shade(shingle, side * (0.86 + r() * 0.28));
      ctx.beginPath();
      ctx.roundRect(x + 0.1, y - 0.3, 2.8, 3.7, [0, 0, 1.1, 1.1]);
      ctx.fill();
    }
  }
  for (let i = 0; i < 45; i++) {
    // moss creeping up from the eaves
    const x = px + r() * 24;
    blob(ctx, x, eaves - 0.5 - r() * r() * 7, 0.7, 0.5, shade([112, 138, 66], 0.8 + r() * 0.35));
  }
  ctx.restore();
  ctx.strokeStyle = shade(shingle, 1.25); // ridge and edges
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.moveTo(px - 0.4, eaves - 1.8);
  ctx.lineTo(px + 12, apex);
  ctx.stroke();
  ctx.strokeStyle = shade(shingle, 0.7);
  ctx.beginPath();
  ctx.moveTo(px + 12, apex);
  ctx.lineTo(px + 24.4, eaves - 1.8);
  ctx.stroke();
}

function drawFence(ctx: Ctx, px: number, py: number, vertical: boolean, r: () => number): void {
  // Four boards per tile, across the fence's direction, all a little different.
  for (let i = 0; i < 4; i++) {
    const color = mix([120, 86, 57], [142, 104, 70], r());
    if (vertical) board(ctx, px, py + i * 6, T + 0.3, 6.1, color, r);
    else board(ctx, px + i * 6, py, 6.1, T + 0.3, color, r);
    for (const s of [4, 20]) {
      // nails
      if (vertical) blob(ctx, px + s, py + i * 6 + 3, 0.45, 0.45, '#4b3a2c');
      else blob(ctx, px + i * 6 + 3, py + s, 0.45, 0.45, '#4b3a2c');
    }
  }
}

/**
 * A gap for hedgehogs, sawn into the fence at its foot and framed with planed wood. Told as if the garden lay below (+y, from the
 * middle of the tile). Only the places are turned, not the drawing, so that the light comes from the top left on every side.
 */
function drawHole(
  ctx: Ctx,
  px: number,
  py: number,
  x: number,
  y: number,
  g: Garden,
  r: () => number,
  white: number,
): void {
  const [sin, cos] = x === 0 ? [-1, 0] : x === g.w - 1 ? [1, 0] : y === g.h - 1 ? [0, -1] : [0, 1];
  const at = (u: number, v: number): [number, number] => [px + 12 + u * cos - v * sin, py + 12 + u * sin + v * cos];
  const box = (u: number, v: number, w: number, h: number): [number, number, number, number] => {
    const [ax, ay] = at(u, v);
    const [bx, by] = at(u + w, v + h);
    return [Math.min(ax, bx), Math.min(ay, by), Math.abs(ax - bx), Math.abs(ay - by)];
  };
  const snow = white > 0.5;
  if (snow) {
    // on the boards painted so far, as drawSnow() does it on the fence
    ctx.save();
    ctx.globalCompositeOperation = 'source-atop';
    ctx.fillStyle = SNOW_COVER;
    ctx.fillRect(px - 1, py - 1, T + 3, T + 3);
    ctx.restore();
  }
  // A small trodden path into the garden
  const [ex, ey] = at(0, 12);
  const path = ctx.createRadialGradient(ex, ey, 3, ex, ey, 9.5);
  path.addColorStop(0, 'rgba(98,74,48,0.9)');
  path.addColorStop(1, 'rgba(98,74,48,0)');
  ctx.save();
  ctx.beginPath();
  ctx.rect(...box(-12, 12, 24, 10));
  ctx.clip();
  blob(ctx, ex, ey, 9.5, 9.5, path);
  ctx.restore();
  // The passage: dark outside, earth where the garden begins
  const dark = ctx.createLinearGradient(...at(0, -1), ...at(0, 12));
  dark.addColorStop(0, '#120b06');
  dark.addColorStop(0.55, '#24170d');
  dark.addColorStop(1, '#5f472d');
  ctx.fillStyle = dark;
  ctx.fillRect(...box(-6.4, -1, 12.8, 13.2));
  for (let i = 0; i < 16; i++) {
    // crumbs of earth
    const [cx, cy] = at((r() - 0.5) * 11, 9 + r() * 8);
    blob(ctx, cx, cy, 0.4 + r() * 0.5, 0.4 + r() * 0.3, shade([120, 92, 60], 0.75 + r() * 0.5));
  }
  // The frame: two posts and a beam across them, a screw at each end
  const beams = [box(-8.8, -1.2, 2.6, 13.2), box(6.2, -1.2, 2.6, 13.2), box(-9.6, -3.8, 19.2, 2.8)];
  for (const [bx, by, w, h] of beams) {
    ctx.fillStyle = 'rgba(25,12,4,0.4)'; // its shadow on the boards and in the passage
    ctx.fillRect(bx + 0.8, by + 0.9, w, h);
  }
  for (const beam of beams) {
    board(ctx, ...beam, [204, 164, 112], r);
    if (snow) {
      ctx.fillStyle = SNOW_COVER;
      ctx.fillRect(...beam);
    }
  }
  for (const [u, v] of [
    [-7.5, -2.4],
    [7.5, -2.4],
    [-7.5, 10.2],
    [7.5, 10.2],
  ]) {
    const [sx, sy] = at(u, v);
    blob(ctx, sx, sy, 0.6, 0.6, '#5d5448');
    blob(ctx, sx - 0.15, sy - 0.15, 0.28, 0.28, '#b9b2a4');
  }
}
