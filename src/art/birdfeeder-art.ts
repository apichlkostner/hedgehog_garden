// Paints the bird feeder: a board with grains on a post, and a roof. Called by items-art.ts. Positions are garden pixels.
// The roof is at the back, so that the guests on the seats at the front edge (FEEDER_SEATS) are seen.
import { type Ctx, type Rgb, blob, hair, mix, rng, shade } from './draw';

export const FEEDER_WOOD: Rgb = [176, 130, 82];
export const FEEDER_ROOF: Rgb = [134, 74, 52];
export const GRAINS: Rgb[] = [
  [222, 184, 104],
  [70, 58, 50], // sunflower seeds
  [188, 138, 70],
];

/** Width of the roof at its eaves. */
const EAVES = 22;

export function drawBirdfeeder(ctx: Ctx, px: number, py: number, r: () => number): void {
  ctx.save();
  ctx.translate(px, py);
  paintPost(ctx);
  paintBoard(ctx, r);
  paintRoof(ctx, r);
  ctx.restore();
}

function paintPost(ctx: Ctx): void {
  ctx.fillStyle = shade(FEEDER_WOOD, 0.5);
  ctx.fillRect(10.6, 19, 2.8, 4.6);
  ctx.fillStyle = shade(FEEDER_WOOD, 0.75);
  ctx.fillRect(10.6, 19, 1.3, 4.6);
}

function paintBoard(ctx: Ctx, r: () => number): void {
  ctx.fillStyle = shade(FEEDER_WOOD, 0.55); // the front edge of the board
  ctx.beginPath();
  ctx.roundRect(2, 9, 20, 12, 1);
  ctx.fill();
  ctx.fillStyle = shade(FEEDER_WOOD, 1.12);
  ctx.beginPath();
  ctx.roundRect(2, 9, 20, 10.5, 1);
  ctx.fill();
  ctx.fillStyle = shade(FEEDER_WOOD, 0.88);
  ctx.fillRect(3.3, 10, 17.4, 8.2);
  for (let i = 0; i < 70; i++) {
    const colour = GRAINS[Math.floor(r() * GRAINS.length)];
    blob(ctx, 4.2 + r() * 15.6, 11 + r() * 6.2, 0.55, 0.35, shade(colour, 0.85 + r() * 0.3), r() * 3);
  }
  ctx.fillStyle = 'rgba(30,16,6,0.35)'; // the shade of the roof
  ctx.fillRect(3.3, 10, 17.4, 2.6);
}

function paintRoof(ctx: Ctx, r: () => number): void {
  const grain = rng(r());
  const rows = 4;
  for (let row = 0; row < rows; row++) {
    const y = 0.8 + row * 2.4;
    const inset = 2.4 - row * 0.8; // narrower at the ridge
    const count = 6;
    const width = (EAVES - inset * 2) / count;
    for (let i = 0; i < count; i++) {
      ctx.fillStyle = shade(mix(FEEDER_ROOF, FEEDER_WOOD, grain() * 0.25), 0.85 + row * 0.06 + grain() * 0.16);
      ctx.beginPath();
      ctx.roundRect(1 + inset + i * width, y, width, 3, [0, 0, 1, 1]);
      ctx.fill();
    }
  }
  hair(ctx, 3.2, 1, 0, 17.6, 1, shade(FEEDER_ROOF, 1.3)); // the ridge in the light
}
