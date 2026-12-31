// Paints the rescue drone in code. Pure drawing: render.ts says where the drone is.
import { type Ctx, blob, hair } from './draw';

/** How far above its spot on the ground the drone is drawn, in garden pixels. */
const ALTITUDE = 24;
const ARM = 9;
const ROTOR = 5.2;

/** The drone above the point (x, y), with an empty sling or one around the hedgehog at (x, y). */
export function drawDrone(ctx: Ctx, x: number, y: number, time: number, loaded: boolean): void {
  hanging(ctx, x, y, time, () => {
    drawSling(ctx, loaded);
    drawBody(ctx, time);
  });
}

/** Where hoglets sit in the basket, relative to the point below the drone; the rear ones first. */
export const BASKET_SEATS = [
  [-4.5, -4.5],
  [4.5, -4.5],
  [-4, -1.5],
  [4.5, -1],
];
const BASKET_RX = 12.5;
const BASKET_RY = 7.5;
const BASKET_Y = ALTITUDE - 1; // its rim, below the drone

/** The basket for hoglets, in two parts: draw the inside, then the hoglets, then the rest. */
export function drawBasketInside(ctx: Ctx, x: number, y: number, time: number): void {
  hanging(ctx, x, y, time, () => {
    blob(ctx, 0, BASKET_Y, BASKET_RX, BASKET_RY, '#4a2f17');
    blob(ctx, 0, BASKET_Y + 1, BASKET_RX - 1.6, BASKET_RY - 1.6, '#8c6a42');
  });
}

export function drawBasketDrone(ctx: Ctx, x: number, y: number, time: number): void {
  hanging(ctx, x, y, time, () => {
    drawBasketFront(ctx);
    ropes(ctx, BASKET_RX - 0.8, BASKET_Y);
    drawBody(ctx, time);
  });
}

/** Draws with the drone's body as the origin. It bobs a little, and so does all that hangs from it. */
function hanging(ctx: Ctx, x: number, y: number, time: number, paint: () => void): void {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.translate(x, y - ALTITUDE + Math.sin(time * 3) * 0.7);
  paint();
  ctx.restore();
}

/** The woven front, which hides the hoglets' lower halves. */
function drawBasketFront(ctx: Ctx): void {
  const depth = 6;
  ctx.save();
  ctx.fillStyle = '#a9783f';
  // The lower half of the rim down to a slightly smaller bottom.
  ctx.beginPath();
  ctx.moveTo(-BASKET_RX, BASKET_Y);
  ctx.bezierCurveTo(
    -BASKET_RX * 0.9,
    BASKET_Y + BASKET_RY + depth,
    BASKET_RX * 0.9,
    BASKET_Y + BASKET_RY + depth,
    BASKET_RX,
    BASKET_Y,
  );
  ctx.ellipse(0, BASKET_Y, BASKET_RX, BASKET_RY, 0, 0, Math.PI);
  ctx.fill('evenodd');
  ctx.clip('evenodd');
  for (let i = -6; i <= 6; i++) hair(ctx, i * 2.1, BASKET_Y, Math.PI / 2 - i * 0.05, 16, 0.6, 'rgba(70,40,14,0.55)');
  for (let i = 0; i < 4; i++) {
    ctx.strokeStyle = i % 2 ? 'rgba(70,40,14,0.4)' : 'rgba(240,205,140,0.45)';
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.ellipse(0, BASKET_Y + 1.5 + i * 1.5, BASKET_RX, BASKET_RY, 0, 0, Math.PI);
    ctx.stroke();
  }
  ctx.restore();
  ctx.strokeStyle = '#d2a261';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.ellipse(0, BASKET_Y, BASKET_RX, BASKET_RY, 0, 0, Math.PI);
  ctx.stroke();
}

/** Two ropes from the body to points `half` to the left and right, `drop` below it. */
function ropes(ctx: Ctx, half: number, drop: number): void {
  ctx.strokeStyle = '#d8d2c0';
  ctx.lineWidth = 0.7;
  ctx.beginPath();
  for (const side of [-1, 1]) {
    ctx.moveTo(side * 2.5, 2);
    ctx.lineTo(side * half, drop);
  }
  ctx.stroke();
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
  const half = loaded ? 9 : 4;
  const drop = loaded ? ALTITUDE - 2 : 13;
  ropes(ctx, half, drop);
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
  const corners = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ].map(([sx, sy]) => [sx * ARM, sy * ARM * 0.75]);
  for (const [cx, cy] of corners) {
    const ang = Math.atan2(cy, cx);
    const len = Math.hypot(cx, cy);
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
