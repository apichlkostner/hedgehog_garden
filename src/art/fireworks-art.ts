// Paints the rockets of New Year's Eve. Soft on purpose: small lights that glow and fade, no flashes over the picture.
import { TILE as T } from '../model/garden';
import { type Ctx, type Rgb, circle, mix, rng } from './draw';
import { ROCKET_GLOW, ROCKET_RISE, type Rocket } from '../sim/winter';

const COLORS: Rgb[] = [
  [255, 206, 120],
  [240, 134, 120],
  [150, 200, 255],
  [170, 226, 150],
  [214, 160, 240],
];
export const SPARKS = 26;
/** How far the sparks fly, in garden pixels. */
export const REACH = 46;

export const color = (r: Rocket): Rgb => COLORS[r.id % COLORS.length];
/** From 0 to 1 while the sparks glow; negative before. */
export const burst = (r: Rocket): number => (r.age - ROCKET_RISE) / ROCKET_GLOW;

/** The faint light they throw on the ground. Drawn below the hedgehogs. */
export function drawRocketGlow(ctx: Ctx, rockets: readonly Rocket[]): void {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const r of rockets) {
    const f = burst(r);
    if (f <= 0) continue;
    const x = r.x * T;
    const y = r.y * T;
    const reach = REACH * 2.6;
    const light = Math.min(1, f * 5) * (1 - f) ** 1.5 * 0.2;
    const glow = ctx.createRadialGradient(x, y, 0, x, y, reach);
    glow.addColorStop(0, `rgba(${color(r).join(',')},${light})`);
    glow.addColorStop(1, `rgba(${color(r).join(',')},0)`);
    ctx.fillStyle = glow;
    ctx.fillRect(x - reach, y - reach, 2 * reach, 2 * reach);
  }
  ctx.restore();
}

export function drawRockets(ctx: Ctx, rockets: readonly Rocket[]): void {
  ctx.save();
  ctx.lineCap = 'round';
  for (const r of rockets) {
    const f = burst(r);
    if (f <= 0) drawTrail(ctx, r);
    else drawSparks(ctx, r, f);
  }
  ctx.restore();
}

function drawTrail(ctx: Ctx, r: Rocket): void {
  const at = (f: number): [number, number] => {
    const e = 1 - (1 - Math.max(0, f)) ** 2; // slower towards the top
    return [(r.from.x + (r.x - r.from.x) * e) * T, (r.from.y + (r.y - r.from.y) * e) * T];
  };
  const f = r.age / ROCKET_RISE;
  for (let i = 0; i < 6; i++) {
    ctx.fillStyle = `rgba(255,220,160,${0.8 * (1 - i / 6)})`;
    circle(ctx, ...at(f - i * 0.045), 1.5 - i * 0.18);
  }
}

function drawSparks(ctx: Ctx, r: Rocket, f: number): void {
  const random = rng(r.seed);
  const rgb = color(r).join(',');
  const tip = mix([255, 250, 235], color(r), Math.min(1, 0.4 + f))
    .map(Math.round)
    .join(',');
  const far = 1 - (1 - f) ** 3;
  const alpha = Math.min(1, (1 - f) * 1.6);
  for (let i = 0; i < SPARKS; i++) {
    const angle = ((i + random() * 0.6) / SPARKS) * Math.PI * 2;
    const reach = REACH * (0.45 + random() * 0.55);
    const point = (d: number): [number, number] => [
      r.x * T + Math.cos(angle) * reach * d,
      r.y * T + Math.sin(angle) * reach * d + f * f * 9,
    ];
    ctx.strokeStyle = `rgba(${rgb},${alpha * 0.6})`;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(...point(far * 0.72));
    ctx.lineTo(...point(far));
    ctx.stroke();
    ctx.fillStyle = `rgba(${tip},${alpha})`;
    circle(ctx, ...point(far), 1.3);
  }
}
