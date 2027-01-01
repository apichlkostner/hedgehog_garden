// Paints the bird feeder from the front, like the hedgehog house: a board with grains on a post, open on all sides, below a gable roof.
// Called by items-art.ts. Positions are garden pixels. Its guests are drawn later, on the seats at the front edge (FEEDER_SEATS).
import { type Ctx, type Rgb, blob, shade } from './draw';
import { drawGable } from './roof-art';

export const FEEDER_WOOD: Rgb = [176, 130, 82];
export const FEEDER_ROOF: Rgb = [134, 74, 52];
export const GRAINS: Rgb[] = [
  [222, 184, 104],
  [70, 58, 50], // sunflower seeds
  [188, 138, 70],
];

/** Lower edge of the roof, and the board: its back edge, its front edge, and the lower side of that. */
const EAVES = 8;
const BOARD = { back: 13.5, front: 19.5, below: 21 };

export function drawBirdfeeder(ctx: Ctx, px: number, py: number, r: () => number): void {
  ctx.save();
  ctx.translate(px, py);
  paintPost(ctx);
  ctx.fillStyle = 'rgba(28,20,8,0.45)'; // the shade below the roof, through which one sees the lawn
  ctx.fillRect(3, EAVES, 18, BOARD.back - EAVES);
  paintPillars(ctx, 4.2, BOARD.back + 0.5, 0.6);
  paintBoard(ctx, r);
  paintPillars(ctx, 2.2, BOARD.front, 0.95);
  drawGable(ctx, { px: 0, apex: -6, eaves: EAVES, shingle: FEEDER_ROOF, moss: 0 }, r);
  ctx.restore();
}

function paintPost(ctx: Ctx): void {
  ctx.fillStyle = shade(FEEDER_WOOD, 0.5);
  ctx.fillRect(10.6, BOARD.below, 2.8, 3);
  ctx.fillStyle = shade(FEEDER_WOOD, 0.75);
  ctx.fillRect(10.6, BOARD.below, 1.3, 3);
}

/** Two of them, `inset` from the sides of the tile, down to `foot`. */
function paintPillars(ctx: Ctx, inset: number, foot: number, light: number): void {
  const width = 1.5;
  for (const x of [inset, 24 - inset - width]) {
    ctx.fillStyle = shade(FEEDER_WOOD, light);
    ctx.fillRect(x, EAVES - 1, width, foot - EAVES + 1);
    ctx.fillStyle = 'rgba(30,16,6,0.3)';
    ctx.fillRect(x + width * 0.65, EAVES - 1, width * 0.35, foot - EAVES + 1);
  }
}

function paintBoard(ctx: Ctx, r: () => number): void {
  const { back, front, below } = BOARD;
  ctx.fillStyle = shade(FEEDER_WOOD, 0.95);
  ctx.fillRect(2, back, 20, front - back);
  for (let i = 0; i < 60; i++) {
    const colour = GRAINS[Math.floor(r() * GRAINS.length)];
    const y = back + 0.8 + r() * (front - back - 1.8);
    blob(ctx, 4.2 + r() * 15.6, y, 0.55, 0.35, shade(colour, 0.85 + r() * 0.3), r() * 3);
  }
  ctx.fillStyle = 'rgba(30,16,6,0.3)'; // the shade of the roof
  ctx.fillRect(2, back, 20, 2);
  ctx.fillStyle = shade(FEEDER_WOOD, 1.15); // a rim to perch on
  ctx.fillRect(1.6, front - 0.7, 20.8, 0.9);
  ctx.fillStyle = shade(FEEDER_WOOD, 0.6);
  ctx.fillRect(1.6, front + 0.2, 20.8, below - front);
}
