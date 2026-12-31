// Paints the robotic mower and its charging station. Pure drawing: render.ts says where the mower is.
import { TILE as T } from '../model/garden';
import { type Ctx, blob, hair, shade } from './draw';
import { whiten } from './season-art';

/** The station: a plate on the lawn and a post at the top. With a timer, a small clock stands beside it. */
export function drawStation(ctx: Ctx, px: number, py: number, timer: boolean, white: number): void {
  ctx.fillStyle = 'rgba(12,30,8,0.35)';
  ctx.beginPath();
  ctx.roundRect(px + 4, py + 3, 18, 21, 3);
  ctx.fill();
  ctx.fillStyle = shade(whiten([74, 80, 84], white));
  ctx.beginPath();
  ctx.roundRect(px + 3, py + 2, 18, 21, 3);
  ctx.fill();
  for (let i = 0; i < 4; i++) hair(ctx, px + 5, py + 8 + i * 4, 0, 14, 0.6, 'rgba(255,255,255,0.14)');
  ctx.fillStyle = shade(whiten([43, 47, 50], white * 0.6));
  ctx.beginPath();
  ctx.roundRect(px + 5, py, 14, 6, 2);
  ctx.fill();
  if (!timer) return;
  const cx = px + T - 1;
  const cy = py + 4;
  blob(ctx, cx + 0.5, cy + 0.8, 4.6, 4.6, 'rgba(12,30,8,0.4)');
  blob(ctx, cx, cy, 4.6, 4.6, '#3a3f42');
  blob(ctx, cx, cy, 3.7, 3.7, '#f6f2e4');
  hair(ctx, cx, cy, -Math.PI / 2, 2.7, 0.8, '#23282c');
  hair(ctx, cx, cy, 0.3, 2, 0.8, '#c8452f');
}

/** The mower around the point (x, y). It is about twice as long as a hedgehog. */
export function drawMower(ctx: Ctx, x: number, y: number, facing: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.save();
  ctx.translate(1.6, 2.2); // its shadow falls away from the light, whatever way it faces
  ctx.rotate(facing);
  ctx.fillStyle = 'rgba(12,30,8,0.4)';
  ctx.beginPath();
  ctx.roundRect(-12, -9, 24, 18, 6);
  ctx.fill();
  ctx.restore();
  ctx.rotate(facing);
  ctx.fillStyle = '#1d2022'; // the big wheels at the back
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.roundRect(-10, side * 8.4 - 1.8, 9, 3.6, 1.2);
    ctx.fill();
  }
  const body = ctx.createLinearGradient(0, -9, 0, 9);
  body.addColorStop(0, '#6d767b');
  body.addColorStop(1, '#434a4e');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.roundRect(-12, -8, 24, 16, [5, 8, 8, 5]);
  ctx.fill();
  ctx.fillStyle = '#e07b39';
  ctx.beginPath();
  ctx.roundRect(-9, -5.4, 15, 10.8, [3, 6, 6, 3]);
  ctx.fill();
  ctx.fillStyle = '#2b2f32';
  ctx.beginPath();
  ctx.roundRect(-6, -3, 8, 6, 2);
  ctx.fill();
  ctx.restore();
}

/** Its small lamp in front, which shows it in the dark. Drawn over the night. */
export function drawMowerLamp(ctx: Ctx, x: number, y: number, facing: number): void {
  const lx = x + Math.cos(facing) * 11;
  const ly = y + Math.sin(facing) * 11;
  const glow = ctx.createRadialGradient(lx, ly, 0, lx, ly, 10);
  glow.addColorStop(0, 'rgba(255,120,80,0.6)');
  glow.addColorStop(1, 'rgba(255,120,80,0)');
  blob(ctx, lx, ly, 10, 10, glow);
  blob(ctx, lx, ly, 1.2, 1.2, '#ffd0b8');
}
