// Paints what people put out against rats: a snap trap and a bait box with poison. Called by items-art.ts. Positions are
// garden pixels. The models of the 3D view share the colours.
import { type Ctx, type Rgb, blob, hair, shade } from './draw';

export const TRAP_WOOD: Rgb = [206, 164, 108];
export const TRAP_BAIT: Rgb = [240, 196, 72];
export const BOX_PLASTIC: Rgb = [52, 54, 60];
export const BOX_LABEL: Rgb = [236, 196, 48];
export const POISON_BLUE: Rgb = [58, 132, 208];

const METAL = '#d4dade';
const METAL_SHADE = '#7d858c';

/** A set trap: a wooden board with a spring across it, a wire bow on one half and the bait on the other. */
export function drawSnapTrap(ctx: Ctx, px: number, py: number, r: () => number): void {
  ctx.save();
  ctx.translate(px + 12, py + 12);
  ctx.rotate((r() - 0.5) * 0.6);
  ctx.fillStyle = 'rgba(10,24,10,0.4)';
  ctx.fillRect(-7.8, -4, 17, 10);
  ctx.fillStyle = shade(TRAP_WOOD);
  ctx.fillRect(-8.5, -5, 17, 10);
  for (let i = 0; i < 4; i++) hair(ctx, -8, -3.8 + i * 2.4 + r(), 0, 16, 0.35, 'rgba(110,74,36,0.45)');
  drawBow(ctx);
  hair(ctx, 0.6, 0, 0, 5, 0.7, METAL_SHADE); // the catch that holds the bow
  blob(ctx, 4.6, 0, 2.2, 2, shade(TRAP_BAIT, 0.75));
  blob(ctx, 4.4, -0.3, 1.8, 1.5, shade(TRAP_BAIT));
  ctx.restore();
}

/** The wire bow, drawn back, and the spring in the middle of the board. */
function drawBow(ctx: Ctx): void {
  ctx.strokeStyle = METAL;
  ctx.lineWidth = 1;
  ctx.strokeRect(-7.2, -3.9, 7.2, 7.8);
  for (let i = 0; i < 7; i++) hair(ctx, -0.9, -3.9 + i * 1.3, 0.25, 1.9, 0.8, i % 2 ? METAL : METAL_SHADE);
}

/** A black plastic box with a hole at the front, a warning label on its lid, and crumbs of the blue bait. */
export function drawBaitBox(ctx: Ctx, px: number, py: number, r: () => number): void {
  ctx.fillStyle = shade(BOX_PLASTIC, 0.6);
  ctx.beginPath();
  ctx.roundRect(px + 3, py + 5, 18, 15, 2);
  ctx.fill();
  ctx.fillStyle = shade(BOX_PLASTIC, 1.35);
  ctx.beginPath();
  ctx.roundRect(px + 3, py + 4, 18, 9.5, 2);
  ctx.fill();
  hair(ctx, px + 4.5, py + 4.8, 0, 15, 0.6, 'rgba(255,255,255,0.35)');
  blob(ctx, px + 8, py + 17, 2.5, 2.4, '#08080a');
  drawWarning(ctx, px + 12, py + 5.4);
  for (let i = 0; i < 5; i++) {
    blob(ctx, px + 5 + r() * 7, py + 20 + r() * 2, 0.8, 0.6, shade(POISON_BLUE, 0.85 + r() * 0.4));
  }
}

/** A yellow triangle with an exclamation mark. (x, y) is its tip. */
function drawWarning(ctx: Ctx, x: number, y: number): void {
  ctx.fillStyle = shade(BOX_LABEL);
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + 4, y + 6.8);
  ctx.lineTo(x - 4, y + 6.8);
  ctx.closePath();
  ctx.fill();
  hair(ctx, x, y + 2.3, Math.PI / 2, 2.4, 0.9, '#1c1a16');
  blob(ctx, x, y + 5.7, 0.5, 0.5, '#1c1a16');
}
