// The icons of the header, the panels and the log that have no counterpart in the garden. Each is painted in a square of
// 24 by 24, like the tools in tools-art.ts, and shown at 16 to 20 pixels: a few large shapes, no fine detail.
import { type Ctx, blob, circle, hair } from './draw';

const TAU = Math.PI * 2;

export function drawCoin(ctx: Ctx): void {
  blob(ctx, 12, 12, 10.5, 10.5, '#9a6716');
  blob(ctx, 12, 11.6, 9.6, 9.6, '#f0bb45');
  ctx.strokeStyle = '#b97f1e';
  ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.arc(12, 11.6, 6.8, 0, TAU); ctx.stroke();
  blob(ctx, 12, 14, 3, 2.5, '#a06a14');                       // a paw print
  for (const [x, y] of [[8.4, 11.2], [10.6, 8.9], [13.4, 8.9], [15.6, 11.2]]) blob(ctx, x, y, 1.15, 1.4, '#a06a14');
  ctx.strokeStyle = 'rgba(255,246,206,0.9)';
  ctx.beginPath(); ctx.arc(12, 11.6, 8.6, Math.PI * 1.05, Math.PI * 1.45); ctx.stroke();
}

export function drawSun(ctx: Ctx): void {
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU;
    hair(ctx, 12 + Math.cos(a) * 8.2, 12 + Math.sin(a) * 8.2, a, 2.4, 2.4, '#f5b52e');
  }
  blob(ctx, 12, 12, 5.9, 5.9, '#ffd04a');
  blob(ctx, 10.4, 10.2, 2.2, 1.7, 'rgba(255,255,255,0.45)', -0.7);
}

export function drawMoon(ctx: Ctx): void {
  ctx.fillStyle = '#f6e3a1';
  ctx.beginPath();
  ctx.arc(11.5, 12, 9.5, -Math.PI * 0.36, Math.PI * 0.36, true);
  ctx.quadraticCurveTo(9.2, 12, 15.5, 3.4);
  ctx.fill();
  blob(ctx, 5.6, 11, 1.2, 1.5, '#dcc27a');
  blob(ctx, 8.2, 16.6, 1, 0.9, '#dcc27a');
}

export function drawSnowflake(ctx: Ctx): void {
  for (let i = 0; i < 6; i++) {
    ctx.save();
    ctx.translate(12, 12);
    ctx.rotate((i / 6) * TAU);
    hair(ctx, 0, 0, -Math.PI / 2, 9.8, 2, '#bfe2fa');
    for (const side of [-1, 1]) hair(ctx, 0, -5.4, -Math.PI / 2 + side * 0.85, 3.8, 1.6, '#bfe2fa');
    ctx.restore();
  }
}

export function drawSprout(ctx: Ctx): void {
  blob(ctx, 12, 20.5, 8, 2.6, '#8a5d36');
  ctx.strokeStyle = '#6fae48';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(12, 20); ctx.quadraticCurveTo(12.6, 15, 12, 10.5); ctx.stroke();
  for (const [side, fill] of [[-1, '#8ccf5c'], [1, '#6fb845']] as const) {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.moveTo(12, 12);
    ctx.bezierCurveTo(12 + side * 1, 5.5, 12 + side * 5, 3, 12 + side * 10.4, 3.2);
    ctx.bezierCurveTo(12 + side * 10, 9.5, 12 + side * 6, 12.6, 12, 12);
    ctx.fill();
  }
}

export function drawThermometer(ctx: Ctx): void {
  ctx.lineCap = 'round';
  for (const [width, bulb, color] of [[7.6, 5.4, '#f4f1e6'], [3, 3.5, '#e2503f']] as const) {
    ctx.strokeStyle = ctx.fillStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath(); ctx.moveTo(12, color === '#f4f1e6' ? 5 : 9.5); ctx.lineTo(12, 17); ctx.stroke();
    circle(ctx, 12, 17.6, bulb);
  }
}

export function drawRainCloud(ctx: Ctx): void {
  for (const [x, y, r] of [[7, 10.5, 4.6], [12.6, 7.8, 5.8], [17.6, 10.8, 4.3]]) blob(ctx, x, y, r, r, '#d5dde4');
  ctx.fillStyle = '#d5dde4';
  ctx.fillRect(7, 10, 10.6, 5.1);
  for (const x of [8, 13, 18]) hair(ctx, x, 17.6, Math.PI * 0.6, 4, 2, '#5fb6ee');
}

/** Cracked earth under a hot sun. */
export function drawDryGround(ctx: Ctx): void {
  for (let i = 0; i <= 4; i++) { // half a sun behind the ground, with rays
    const a = Math.PI + (i / 4) * Math.PI;
    hair(ctx, 12 + Math.cos(a) * 8, 12 + Math.sin(a) * 8, a, 2, 2, '#f5b52e');
  }
  blob(ctx, 12, 12, 5.8, 5.8, '#ffd04a');
  ctx.fillStyle = '#d9a35c';
  ctx.beginPath(); ctx.roundRect(1.5, 13, 21, 9.5, 2.5); ctx.fill();
  ctx.strokeStyle = '#7d4f22';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(7, 13); ctx.lineTo(9, 16.6); ctx.lineTo(6, 22.5);
  ctx.moveTo(9, 16.6); ctx.lineTo(15, 18); ctx.lineTo(16.6, 13);
  ctx.moveTo(15, 18); ctx.lineTo(17, 22.5);
  ctx.stroke();
}

export function drawForward(ctx: Ctx): void {
  ctx.fillStyle = ctx.strokeStyle = '#e8b04a';
  ctx.lineWidth = 1.6;
  ctx.lineJoin = 'round';
  for (const x of [3, 12]) {
    ctx.beginPath(); ctx.moveTo(x, 5.5); ctx.lineTo(x + 9, 12); ctx.lineTo(x, 18.5); ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
}

export function drawHeart(ctx: Ctx): void {
  ctx.fillStyle = '#7cc95e';
  ctx.beginPath();
  ctx.moveTo(12, 21.5);
  ctx.bezierCurveTo(-3, 11, 3, 2, 8, 2.8);
  ctx.quadraticCurveTo(10.8, 3.2, 12, 6);
  ctx.quadraticCurveTo(13.2, 3.2, 16, 2.8);
  ctx.bezierCurveTo(21, 2, 27, 11, 12, 21.5);
  ctx.fill();
  blob(ctx, 7.2, 7.4, 1.9, 1.3, 'rgba(255,255,255,0.55)', -0.7);
}

export function drawBulb(ctx: Ctx): void {
  blob(ctx, 12, 9.2, 7.6, 7.6, '#ffdc62');
  ctx.fillStyle = '#ffdc62';
  ctx.beginPath(); ctx.moveTo(6, 13.5); ctx.lineTo(18, 13.5); ctx.lineTo(15.2, 18); ctx.lineTo(8.8, 18); ctx.fill();
  blob(ctx, 9.4, 6.6, 2.2, 1.5, 'rgba(255,255,255,0.8)', -0.7);
  ctx.fillStyle = '#a9b0b0';
  ctx.beginPath(); ctx.roundRect(8.6, 18, 6.8, 4.6, 1.5); ctx.fill();
  hair(ctx, 9, 20.3, 0, 6, 0.9, '#6d7676');
}

/** Simpler than the one in the garden, whose arms and blades would be too thin here. */
export function drawDroneIcon(ctx: Ctx): void {
  for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    hair(ctx, 12, 12, Math.atan2(sy, sx), 9, 2.2, '#8b979d');
    blob(ctx, 12 + sx * 6.6, 12 + sy * 6.6, 4.6, 4.6, 'rgba(206,224,234,0.6)');
    blob(ctx, 12 + sx * 6.6, 12 + sy * 6.6, 1.4, 1.4, '#49545a');
  }
  blob(ctx, 12, 12, 4.9, 4.9, '#f1f2ec');
  blob(ctx, 12, 12.4, 3, 2, '#e07b39');
}
