// How the tiles look: grass, fence and everything the player can place. Called by render.ts,
// which paints most of it only once into its cached layer. Positions are garden pixels.
import { TILE as T, tileAt } from './garden';
import type { Garden } from './types';
import { type Ctx, type Rgb, blob, circle, ellipse, hair, mix, rng, shade } from './draw';

/** Flat things, drawn first: grass blades, fences and holes, flower beds, pond rims. */
export function drawGround(ctx: Ctx, g: Garden, x: number, y: number): void {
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
export function drawObject(ctx: Ctx, g: Garden, x: number, y: number): void {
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

/** A pointed leaf with its stem end at (x, y). */
function leaf(ctx: Ctx, x: number, y: number, ang: number, len: number, width: number, color: string): void {
  const c = Math.cos(ang), s = Math.sin(ang);
  const mx = x + c * len * 0.45, my = y + s * len * 0.45;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.quadraticCurveTo(mx - s * width, my + c * width, x + c * len, y + s * len);
  ctx.quadraticCurveTo(mx + s * width, my - c * width, x, y);
  ctx.fill();
}

const SHRUB_DARK: Rgb = [38, 84, 40];
const SHRUB_LIGHT: Rgb = [146, 192, 92];

function drawShrub(ctx: Ctx, px: number, py: number, r: () => number): void {
  // Overlapping clumps, up to about 4 px beyond the tile, so neighbours grow into a hedge.
  const clumps = Array.from({ length: 8 }, () => ({ x: px + 5 + r() * 14, y: py + 4 + r() * 13, s: 4.6 + r() * 2.8 }));
  ctx.fillStyle = shade(SHRUB_DARK, 0.85);
  for (const c of clumps) circle(ctx, c.x + 0.6, c.y + 1, c.s);
  for (const c of clumps) {
    ctx.fillStyle = 'rgba(24,58,30,0.55)';         // gap that sets a clump off from the one below
    circle(ctx, c.x, c.y, c.s);
    const tone = 0.92 + r() * 0.16;
    for (let i = 0; i < 34; i++) {
      // From the rim inwards, so that the upper leaves lie on the lower ones.
      const a = r() * Math.PI * 2, d = Math.sqrt(1 - i / 34) * c.s * 0.85;
      const dx = Math.cos(a) * d, dy = Math.sin(a) * d;
      const lit = 0.46 - (dx + dy) / (c.s * 2.1) - (d / c.s) * 0.08 + (r() - 0.5) * 0.25; // light from the top left
      const color = shade(mix(SHRUB_DARK, SHRUB_LIGHT, Math.min(1, Math.max(0, lit))), tone);
      leaf(ctx, c.x + dx, c.y + dy, a + (r() - 0.5) * 1.2, 2.6 + r() * 0.8, 1.2, color);
    }
  }
  if (r() < 0.5) {
    for (let i = 0; i < 4; i++) {
      const x = px + 5 + r() * 14, y = py + 5 + r() * 13;
      blob(ctx, x + 0.2, y + 0.3, 1.1, 1.1, 'rgba(20,40,20,0.6)');
      blob(ctx, x, y, 0.95, 0.95, '#b8303a');
      blob(ctx, x - 0.3, y - 0.3, 0.3, 0.3, '#f0a8a0');
    }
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

const AUTUMN: Rgb[] = [[176, 104, 52], [200, 140, 66], [134, 80, 46], [190, 158, 82], [152, 74, 46], [112, 78, 52]];

function drawLeaves(ctx: Ctx, px: number, py: number, r: () => number): void {
  const fallen = (x: number, y: number, len: number, light: number): void => {
    const ang = r() * Math.PI * 2, width = len * (0.4 + r() * 0.15);
    const color = AUTUMN[Math.floor(r() * AUTUMN.length)];
    const c = Math.cos(ang), s = Math.sin(ang);
    const x0 = x - (c * len) / 2, y0 = y - (s * len) / 2;
    leaf(ctx, x0 + 0.35, y0 + 0.5, ang, len, width, 'rgba(45,26,14,0.6)');  // shadow on the leaves below
    leaf(ctx, x0, y0, ang, len, width, shade(color, light));
    hair(ctx, x0 - c * 0.6, y0 - s * 0.6, ang, len * 0.8, 0.25, shade(color, light * 0.62)); // stalk and midrib
  };
  // A few leaves blown away from the pile onto the lawn.
  for (let i = 0; i < 5; i++) {
    const a = r() * Math.PI * 2, d = 11 + r() * 3.5;
    fallen(px + 12 + Math.cos(a) * d, py + 12 + Math.sin(a) * d * 0.85, 4, 0.9);
  }
  blob(ctx, px + 12, py + 12.3, 9.8, 8.4, '#4f3420');
  // From the rim to the middle, getting lighter: the pile is highest there.
  const n = 70;
  for (let i = 0; i < n; i++) {
    const a = r() * Math.PI * 2, d = Math.sqrt(1 - i / n) * 9.6;
    const dx = Math.cos(a) * d, dy = Math.sin(a) * d * 0.85;
    fallen(px + 12 + dx, py + 12 + dy, 4.4 + r() * 1.6, 0.95 - (dx + dy) * 0.014 + (r() - 0.5) * 0.12);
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
export function drawPondWater(ctx: Ctx, g: Garden, x: number, y: number): void {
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

export function drawPellets(ctx: Ctx, x: number, y: number, n: number, seed: number): void {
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
