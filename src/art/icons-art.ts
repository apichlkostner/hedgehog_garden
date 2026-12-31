// The icons of the header, the panels and the log that have no counterpart in the garden, and the bowl above the
// hedgehogs. Each is painted in a square of 24 by 24, like the tools in tools-art.ts, and shown at 16 to 20 pixels: a few
// large shapes, lit from the top left in the colours of the garden, and no detail that would be lost.
import { type Ctx, blob, hair, rng, shade } from './draw';

const TAU = Math.PI * 2;

/** A fill for a round shape that is lit from the top left, like everything in the garden. */
function lit(ctx: Ctx, x: number, y: number, r: number, light: string, middle: string, dark: string): CanvasGradient {
  const g = ctx.createRadialGradient(x - r * 0.4, y - r * 0.45, 0, x, y, r * 1.1);
  g.addColorStop(0, light);
  g.addColorStop(0.5, middle);
  g.addColorStop(1, dark);
  return g;
}

export function drawCoin(ctx: Ctx): void {
  blob(ctx, 12, 12.4, 10.4, 10.4, '#7a5216');
  blob(ctx, 12, 12, 10.2, 10.2, lit(ctx, 12, 12, 10.2, '#fff3c0', '#f0bf52', '#c08a2e'));
  blob(ctx, 12, 12, 7.9, 7.9, '#a06c20'); // the edge of the raised middle
  blob(ctx, 12.4, 12.4, 7.2, 7.2, lit(ctx, 12, 12, 7.5, '#ffe08a', '#edb74a', '#d39a36'));
  blob(ctx, 12, 14, 3, 2.5, '#7f5418'); // a paw print
  for (const [x, y] of [
    [8.4, 11.2],
    [10.6, 8.9],
    [13.4, 8.9],
    [15.6, 11.2],
  ])
    blob(ctx, x, y, 1.15, 1.4, '#7f5418');
}

export function drawSun(ctx: Ctx): void {
  const r = rng(0.42);
  for (let i = 0; i < 16; i++) {
    // brushed rays, long and short in turn
    const a = (i / 16) * TAU + (r() - 0.5) * 0.12;
    const len = i % 2 ? 2.4 : 4.2;
    hair(ctx, 12 + Math.cos(a) * 7, 12 + Math.sin(a) * 7, a, len, i % 2 ? 1.3 : 1.9, i % 2 ? '#d98f2e' : '#e9ad3f');
  }
  blob(ctx, 12, 12, 6.3, 6.3, '#c9812a');
  blob(ctx, 12, 12, 5.8, 5.8, lit(ctx, 12, 12, 5.8, '#fff0b0', '#f2c14e', '#dc9634'));
}

export function drawMoon(ctx: Ctx): void {
  ctx.beginPath();
  ctx.arc(11.5, 12, 9.5, -Math.PI * 0.36, Math.PI * 0.36, true);
  ctx.quadraticCurveTo(9.2, 12, 15.5, 3.4);
  ctx.save();
  ctx.clip();
  ctx.fillStyle = lit(ctx, 9.5, 11.5, 10.5, '#fff9df', '#ecdba6', '#bfa468');
  ctx.fillRect(0, 0, 24, 24);
  for (const [x, y, r] of [
    [5.4, 10.6, 1.5],
    [8, 16.6, 1.2],
    [8.4, 6.2, 0.9],
    [4.6, 14.6, 0.7],
  ]) {
    blob(ctx, x, y, r, r, '#c9b079');
    blob(ctx, x + 0.3, y + 0.3, r * 0.75, r * 0.75, '#dcc78f'); // lit on the far wall of the crater
  }
  ctx.restore();
}

export function drawSnowflake(ctx: Ctx): void {
  for (const [width, color, shift] of [
    [2.2, '#7fa6c4', 0.4],
    [1.5, '#e4f1f9', 0],
  ] as const) {
    for (let i = 0; i < 6; i++) {
      ctx.save();
      ctx.translate(12 + shift, 12 + shift);
      ctx.rotate((i / 6) * TAU);
      hair(ctx, 0, 0, -Math.PI / 2, 9.8, width, color);
      for (const side of [-1, 1]) {
        hair(ctx, 0, -5.6, -Math.PI / 2 + side * 0.85, 3.6, width * 0.85, color);
      }
      ctx.restore();
    }
  }
}

export function drawSprout(ctx: Ctx): void {
  const r = rng(0.31);
  blob(ctx, 12, 20.4, 8.4, 2.9, '#4f3520');
  for (let i = 0; i < 26; i++) {
    // crumbs of earth
    const a = r() * TAU;
    const d = Math.sqrt(r()) * 0.9;
    blob(ctx, 12 + Math.cos(a) * 8 * d, 20 + Math.sin(a) * 2.6 * d, 0.9, 0.65, shade([122, 84, 52], 0.75 + r() * 0.6));
  }
  ctx.strokeStyle = '#6f9a45';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(12, 19.6);
  ctx.quadraticCurveTo(12.6, 15, 12, 10.5);
  ctx.stroke();
  for (const [side, light, dark] of [
    [-1, '#a9d56f', '#5f9638'],
    [1, '#86bb50', '#46782c'],
  ] as const) {
    const green = ctx.createLinearGradient(12, 3, 12 + side * 3, 13);
    green.addColorStop(0, light);
    green.addColorStop(1, dark);
    ctx.fillStyle = green;
    ctx.beginPath();
    ctx.moveTo(12, 12);
    ctx.bezierCurveTo(12 + side * 1, 5.5, 12 + side * 5, 3, 12 + side * 10.4, 3.2);
    ctx.bezierCurveTo(12 + side * 10, 9.5, 12 + side * 6, 12.6, 12, 12);
    ctx.fill();
    ctx.strokeStyle = 'rgba(226,242,180,0.6)'; // the midrib
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.moveTo(12, 12);
    ctx.quadraticCurveTo(12 + side * 4, 7, 12 + side * 8.6, 4.4);
    ctx.stroke();
  }
}

export function drawThermometer(ctx: Ctx): void {
  const glass = ctx.createLinearGradient(7, 0, 17, 0);
  glass.addColorStop(0, '#f7f8f3');
  glass.addColorStop(0.55, '#d3dcd9');
  glass.addColorStop(1, '#94a3a2');
  ctx.strokeStyle = glass;
  ctx.lineWidth = 7.4;
  ctx.beginPath();
  ctx.moveTo(12, 5);
  ctx.lineTo(12, 17);
  ctx.stroke();
  blob(ctx, 12, 17.6, 5.4, 5.4, glass);
  hair(ctx, 12, 17, -Math.PI / 2, 8, 2.8, '#b8402f');
  blob(ctx, 12, 17.6, 3.6, 3.6, lit(ctx, 12, 17.6, 3.6, '#f79a80', '#d0503b', '#96301f'));
}

export function drawRainCloud(ctx: Ctx): void {
  const puffs = [
    [17.6, 10.8, 4.4],
    [6.8, 10.8, 4.5],
    [12.4, 7.8, 5.8],
    [12, 11.4, 4],
  ];
  const grey = ctx.createLinearGradient(8, 2, 14, 16); // one light over the whole cloud, or it looks like bubbles
  grey.addColorStop(0, '#f1f4f4');
  grey.addColorStop(0.5, '#c6d0d5');
  grey.addColorStop(1, '#84939e');
  for (const [x, y, r] of puffs) blob(ctx, x, y, r, r, grey);
  blob(ctx, 6.4, 9.6, 2.6, 2, 'rgba(255,255,255,0.3)', -0.5); // two soft lights where it bulges
  blob(ctx, 10.6, 5.4, 3.2, 2, 'rgba(255,255,255,0.35)', -0.5);
  for (const [x, y] of [
    [7.6, 17.4],
    [12.6, 18.2],
    [17.6, 17.4],
  ])
    hair(ctx, x, y, Math.PI * 0.6, 4, 1.7, '#79b4d8');
}

/** Cracked earth under a hot sun. */
export function drawDryGround(ctx: Ctx): void {
  for (let i = 0; i <= 6; i++) {
    const a = Math.PI + (i / 6) * Math.PI;
    const long = i % 2 === 0;
    hair(
      ctx,
      12 + Math.cos(a) * 7,
      12 + Math.sin(a) * 7,
      a,
      long ? 3.4 : 1.8,
      long ? 1.8 : 1.3,
      long ? '#e9ad3f' : '#d98f2e',
    );
  }
  blob(ctx, 12, 12, 5.9, 5.9, lit(ctx, 12, 12, 5.9, '#fff0b0', '#f2c14e', '#dc9634'));
  const earth = ctx.createLinearGradient(0, 13, 0, 23);
  earth.addColorStop(0, '#d8ae74');
  earth.addColorStop(1, '#a2743f');
  ctx.fillStyle = earth;
  ctx.beginPath();
  ctx.roundRect(1.5, 13, 21, 9.5, 2.5);
  ctx.fill();
  for (const [dx, width, color] of [
    [0.5, 1.2, 'rgba(240,212,160,0.7)'],
    [0, 1.2, '#5f3f20'],
  ] as const) {
    // cracks with a lit edge
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(7 + dx, 13.6);
    ctx.lineTo(9 + dx, 16.8);
    ctx.lineTo(6 + dx, 22);
    ctx.moveTo(9 + dx, 16.8);
    ctx.lineTo(15 + dx, 18);
    ctx.lineTo(16.6 + dx, 13.6);
    ctx.moveTo(15 + dx, 18);
    ctx.lineTo(17 + dx, 22);
    ctx.stroke();
  }
}

export function drawForward(ctx: Ctx): void {
  const gold = ctx.createLinearGradient(0, 5, 0, 19);
  gold.addColorStop(0, '#f3cf82');
  gold.addColorStop(0.5, '#dfa945');
  gold.addColorStop(1, '#b67c2c');
  ctx.fillStyle = ctx.strokeStyle = gold;
  ctx.lineWidth = 1.6;
  ctx.lineJoin = 'round';
  for (const x of [3, 12]) {
    ctx.beginPath();
    ctx.moveTo(x, 5.5);
    ctx.lineTo(x + 9, 12);
    ctx.lineTo(x, 18.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
}

export function drawHeart(ctx: Ctx): void {
  ctx.fillStyle = lit(ctx, 12, 11, 10.5, '#c2e39a', '#7cb356', '#44772f');
  ctx.beginPath();
  ctx.moveTo(12, 21.5);
  ctx.bezierCurveTo(-3, 11, 3, 2, 8, 2.8);
  ctx.quadraticCurveTo(10.8, 3.2, 12, 6);
  ctx.quadraticCurveTo(13.2, 3.2, 16, 2.8);
  ctx.bezierCurveTo(21, 2, 27, 11, 12, 21.5);
  ctx.fill();
}

/** A round nest of straw, seen from above like the hoglet that lies in it. */
export function drawNest(ctx: Ctx): void {
  const r = rng(0.57);
  blob(ctx, 12, 12, 11, 10.4, '#5d4220');
  for (let i = 0; i < 90; i++) {
    // straw laid round, darker where it is deeper
    const a = r() * TAU;
    const d = 7.8 + r() * 2.6;
    const light = 0.7 + r() * 0.45;
    hair(
      ctx,
      12 + Math.cos(a) * d,
      12 + Math.sin(a) * d * 0.95,
      a + 1.75 + r() * 0.5,
      2.4 + r() * 2.4,
      0.6,
      shade([222, 184, 108], light),
    );
  }
  blob(ctx, 12, 12, 8.4, 7.9, lit(ctx, 12, 12, 8.4, '#cbb078', '#ddc48c', '#ecd9a6')); // a hollow: lit on the far side
}

export function drawBulb(ctx: Ctx): void {
  ctx.fillStyle = lit(ctx, 12, 9.6, 8.4, '#fffbe0', '#f5d878', '#c9973a');
  ctx.beginPath();
  ctx.arc(12, 9.2, 7.6, Math.PI * 0.8, Math.PI * 0.2);
  ctx.quadraticCurveTo(15.6, 15.8, 15.2, 18);
  ctx.lineTo(8.8, 18);
  ctx.quadraticCurveTo(8.4, 15.8, 5.9, 13.7);
  ctx.fill();
  ctx.strokeStyle = '#a56a22'; // the glowing wire
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.moveTo(10.4, 17.6);
  ctx.lineTo(9.4, 11);
  ctx.lineTo(12, 12.8);
  ctx.lineTo(14.6, 11);
  ctx.lineTo(13.6, 17.6);
  ctx.stroke();
  const metal = ctx.createLinearGradient(8.6, 0, 15.4, 0);
  metal.addColorStop(0, '#e2e6e4');
  metal.addColorStop(1, '#737d7e');
  ctx.fillStyle = metal;
  ctx.beginPath();
  ctx.roundRect(8.6, 18, 6.8, 4.6, 1.5);
  ctx.fill();
  hair(ctx, 9, 20.3, 0, 6, 0.8, '#5d6768');
}

export function drawDrop(ctx: Ctx): void {
  ctx.fillStyle = lit(ctx, 12, 14, 9, '#d6eefa', '#6fb0d6', '#2f6d9a');
  ctx.beginPath();
  ctx.moveTo(12, 1.4);
  ctx.bezierCurveTo(14, 6.4, 19.2, 10.4, 19.2, 15.4);
  ctx.arc(12, 15.4, 7.2, 0, Math.PI);
  ctx.bezierCurveTo(4.8, 10.4, 10, 6.4, 12, 1.4);
  ctx.fill();
  blob(ctx, 9.2, 14.2, 1.3, 2.7, 'rgba(255,255,255,0.75)', 0.35);
}

/** The drone of the garden in its colours, but with thicker arms and rotors, which would be lost at this size. */
export function drawDroneIcon(ctx: Ctx): void {
  const corners = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ].map(([sx, sy]) => [12 + sx * 7, 12 + sy * 6]);
  for (const [x, y] of corners) {
    const a = Math.atan2(y - 12, x - 12);
    const len = Math.hypot(x - 12, y - 12);
    hair(ctx, 12, 12, a, len, 2.6, '#4a5359');
    hair(ctx, 12, 11.6, a, len, 1.3, '#8b959a');
  }
  corners.forEach(([x, y], i) => {
    blob(ctx, x, y, 4.8, 3.9, 'rgba(196,212,220,0.34)');
    const spin = i % 2 ? 0.5 : -0.6;
    for (const a of [spin, spin + Math.PI]) hair(ctx, x, y, a, 4, 1.1, '#dde6ea');
    blob(ctx, x, y, 1.2, 1.2, '#4a5359');
  });
  blob(ctx, 12, 12.3, 5.9, 4.9, '#3c4449');
  blob(ctx, 12, 12, 5.4, 4.4, lit(ctx, 12, 12, 5.4, '#ffffff', '#e4e6df', '#a9b0ae'));
  blob(ctx, 12, 13.2, 4.5, 1.6, '#d9733a');
}

/** The clay bowl of the feeding station with a heap of food. From the side: from above it looks like a coin. */
export function drawFoodBowl(ctx: Ctx): void {
  const r = rng(0.23);
  blob(ctx, 12, 10.6, 11.2, 3, '#7a3f26'); // the rim at the back
  blob(ctx, 12, 10.8, 9.8, 2.2, '#4a2618');
  for (let row = 0; row < 4; row++) {
    // the heap, from the back and top to the front
    const y = 5.4 + row * 1.9;
    const half = 2.2 + row * 2.1;
    const count = 3 + row * 2;
    for (let i = 0; i < count; i++) {
      const x = 12 + ((i + 0.5) / count - 0.5) * 2 * half + (r() - 0.5) * 0.8;
      const turn = (r() - 0.5) * 1.4;
      const light = 1.15 - ((x - 12) / half) * 0.18 + (r() - 0.5) * 0.2;
      blob(ctx, x + 0.2, y + 0.4, 1.9, 1.5, '#5c381d', turn);
      blob(ctx, x, y, 1.75, 1.3, shade([205, 150, 88], light), turn);
    }
  }
  const clay = ctx.createLinearGradient(2, 9, 20, 22);
  clay.addColorStop(0, '#eba67a');
  clay.addColorStop(0.45, '#c97a50');
  clay.addColorStop(1, '#85432a');
  ctx.fillStyle = clay;
  ctx.beginPath();
  ctx.moveTo(0.8, 10.6);
  ctx.ellipse(12, 10.6, 11.2, 3, 0, Math.PI, 0, true); // the rim at the front
  ctx.bezierCurveTo(23, 16.5, 19, 20, 16.6, 21.6);
  ctx.lineTo(7.4, 21.6);
  ctx.bezierCurveTo(5, 20, 1, 16.5, 0.8, 10.6);
  ctx.fill();
  ctx.strokeStyle = '#f6c49c';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.ellipse(12, 10.9, 10.8, 2.9, 0, Math.PI * 0.97, Math.PI * 0.12, true);
  ctx.stroke();
}
