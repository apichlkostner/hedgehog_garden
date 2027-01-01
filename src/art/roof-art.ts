// The shingled gable roof of a hedgehog house and a bird feeder, seen from the front. Positions are garden pixels.
import { type Ctx, type Rgb, blob, shade } from './draw';

export interface Gable {
  /** The left side of its tile. The roof is a little wider than that. */
  px: number;
  /** Heights of its top and of its lower edge. */
  apex: number;
  eaves: number;
  shingle: Rgb;
  /** Number of moss cushions. */
  moss: number;
}

/** Height of one row of shingles. */
const ROW = 3.2;

export function drawGable(ctx: Ctx, { px, apex, eaves, shingle, moss }: Gable, r: () => number): void {
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(px + 12, apex);
  ctx.lineTo(px + 24.6, eaves - 1.6);
  ctx.lineTo(px + 24.6, eaves);
  ctx.lineTo(px - 0.6, eaves);
  ctx.lineTo(px - 0.6, eaves - 1.6);
  ctx.fillStyle = shade(shingle, 0.5);
  ctx.fill();
  ctx.clip();
  // Rows of single shingles, from the eaves up, so that each row covers the one below
  const rows = Math.ceil((eaves - apex) / ROW);
  for (let row = 0; row < rows; row++) {
    const y = eaves - 3.4 - row * ROW;
    for (let i = 0; i < 9; i++) {
      const x = px - 2 + i * 3.2 - (row % 2) * 1.6;
      const side = x + 1.6 < px + 12 ? 1.12 : 0.82; // the left slope lies in the light
      ctx.fillStyle = 'rgba(30,16,8,0.55)';
      ctx.beginPath();
      ctx.roundRect(x, y, 3.1, 3.9, [0, 0, 1.2, 1.2]);
      ctx.fill();
      ctx.fillStyle = shade(shingle, side * (0.86 + r() * 0.28));
      ctx.beginPath();
      ctx.roundRect(x + 0.1, y - 0.3, 2.8, 3.7, [0, 0, 1.1, 1.1]);
      ctx.fill();
    }
  }
  for (let i = 0; i < moss; i++) {
    // creeping up from the eaves
    const x = px + r() * 24;
    blob(ctx, x, eaves - 0.5 - r() * r() * 7, 0.7, 0.5, shade([112, 138, 66], 0.8 + r() * 0.35));
  }
  ctx.restore();
  ctx.strokeStyle = shade(shingle, 1.25); // ridge and edges
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.moveTo(px - 0.4, eaves - 1.8);
  ctx.lineTo(px + 12, apex);
  ctx.stroke();
  ctx.strokeStyle = shade(shingle, 0.7);
  ctx.beginPath();
  ctx.moveTo(px + 12, apex);
  ctx.lineTo(px + 24.4, eaves - 1.8);
  ctx.stroke();
}
