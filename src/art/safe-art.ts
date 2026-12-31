// The moment in which a danger is dealt with: a ring that spreads and a few sparks. Called by render.ts, over everything else.
import { TILE as T } from '../model/garden';
import { type Ctx, circle } from './draw';

/** How long it takes, in seconds. */
export const SPARKLE_TIME = 1.1;
const SPARKS = 9;

/** `age` in seconds since the player did it, around the tile's middle. `reach` is how far the ring spreads, in tiles. */
export function drawSparkle(ctx: Ctx, x: number, y: number, age: number, reach: number): void {
  const f = age / SPARKLE_TIME;
  if (f < 0 || f >= 1) return;
  const px = (x + 0.5) * T;
  const py = (y + 0.5) * T;
  const out = 1 - (1 - f) ** 3;
  const left = 1 - f;
  ctx.save();
  ctx.strokeStyle = `rgba(226,255,190,${0.85 * left})`;
  ctx.fillStyle = `rgba(190,240,130,${0.22 * left})`;
  ctx.lineWidth = 0.5 + 2.5 * left;
  ctx.beginPath();
  ctx.arc(px, py, T * (0.4 + (reach - 0.4) * out), 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = `rgba(255,240,170,${left})`;
  for (let i = 0; i < SPARKS; i++) {
    const a = (i / SPARKS) * Math.PI * 2 + 0.3;
    const d = T * (0.5 + (0.7 + (i % 3) * 0.25) * out);
    circle(ctx, px + Math.cos(a) * d, py + Math.sin(a) * d - T * 0.3 * out, 0.6 + 1.6 * left);
  }
  ctx.restore();
}
