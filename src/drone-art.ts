// Paints the rescue drone in code. Pure drawing: the simulation only knows how long the flight
// takes (night.ts), and render.ts works out from that where the drone is.
import { type Ctx, blob, hair } from './draw';

/** How far above its spot on the ground the drone is drawn, in garden pixels. */
const ALTITUDE = 24;
const ARM = 9;
const ROTOR = 5.2;

/** The drone above the point (x, y), with an empty sling or one around the hedgehog at (x, y). */
export function drawDrone(ctx: Ctx, x: number, y: number, time: number, loaded: boolean): void {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.translate(x, y - ALTITUDE + Math.sin(time * 3) * 0.7);
  drawSling(ctx, loaded);
  drawBody(ctx, time);
  ctx.restore();
}

/** The drone's pool of warm light on the ground at (x, y). Drawn before the hedgehog it falls on. */
export function drawSearchlight(ctx: Ctx, x: number, y: number): void {
  const reach = 30;
  const light = ctx.createRadialGradient(x, y, 0, x, y, reach);
  light.addColorStop(0, 'rgba(255,240,190,0.3)');
  light.addColorStop(0.6, 'rgba(255,240,190,0.14)');
  light.addColorStop(1, 'rgba(255,240,190,0)');
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  blob(ctx, x, y, reach, reach, light);
  ctx.restore();
}

/** Two ropes to a band of cloth: under the hedgehog's belly, or hanging loose. */
function drawSling(ctx: Ctx, loaded: boolean): void {
  const half = loaded ? 9 : 4, drop = loaded ? ALTITUDE - 2 : 13;
  ctx.strokeStyle = '#d8d2c0';
  ctx.lineWidth = 0.7;
  ctx.beginPath();
  for (const side of [-1, 1]) {
    ctx.moveTo(side * 2.5, 2);
    ctx.lineTo(side * half, drop);
  }
  ctx.stroke();
  // The band passes in front of the hedgehog's lower edge.
  ctx.beginPath();
  ctx.moveTo(-half, drop);
  ctx.quadraticCurveTo(0, drop + (loaded ? 17 : 6), half, drop);
  ctx.strokeStyle = '#8a3f1c';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.strokeStyle = '#e07b39';
  ctx.lineWidth = 2;
  ctx.stroke();
}

function drawBody(ctx: Ctx, time: number): void {
  const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sy]) => [sx * ARM, sy * ARM * 0.75]);
  for (const [cx, cy] of corners) {
    const ang = Math.atan2(cy, cx), len = Math.hypot(cx, cy);
    hair(ctx, 0, 0, ang, len, 2.4, '#23282c');
    hair(ctx, 0, 0, ang, len, 1.3, '#5d676e');
  }
  blob(ctx, 0, 0, 5.4, 4.2, '#23282c');
  blob(ctx, 0, -0.2, 4.7, 3.5, '#e9ebe6');
  blob(ctx, 0, 0.9, 4.1, 1.3, '#e07b39');
  blob(ctx, -1.2, -1.6, 1.8, 0.7, 'rgba(255,255,255,0.9)');
  corners.forEach(([cx, cy], i) => {
    // Spinning rotors: a faint disc with two blades that flicker round.
    blob(ctx, cx, cy, ROTOR, ROTOR * 0.8, 'rgba(210,225,235,0.22)');
    const spin = time * (i % 2 ? 37 : -37) + i;
    for (const a of [spin, spin + Math.PI]) hair(ctx, cx, cy, a, ROTOR * 0.8, 0.8, 'rgba(235,242,246,0.65)');
    blob(ctx, cx, cy, 1.1, 1.1, '#23282c');
  });
  // Position lights as on aircraft: red on the left, green on the right (it flies up the screen).
  if (Math.sin(time * 6) > -0.3) {
    blob(ctx, -5.2, -0.4, 0.9, 0.9, '#ff5a4a');
    blob(ctx, 5.2, -0.4, 0.9, 0.9, '#59e07a');
  }
}
