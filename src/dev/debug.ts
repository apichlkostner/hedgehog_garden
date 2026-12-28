// Debug view of a night, on the dev server only: what every hedgehog is up to and where it is heading,
// and for a family each hoglet's leash. The texts are for developers: state names as in the code.
import { type Ctx, circle } from '../art/draw';
import { type HogletFigures, OVERLAP, familiesOut } from './family';
import { TILE as T, W } from '../model/garden';
import { type Actor, type Night, isOut } from '../sim/night';

/** One colour per hoglet of a family; the mother and all others are white. */
const COLOURS = ['#ff9f43', '#4dd2ff', '#b3ff66', '#ff7eb6'];
const OTHERS = '#ffffff';
const WARNING = '#ff4d4d';
const LINE = 11; // height of a line of text, in garden pixels

export function drawDebug(ctx: Ctx, night: Night): void {
  ctx.save();
  ctx.font = '8px monospace';
  ctx.textBaseline = 'middle';
  const families = familiesOut(night);
  const inFamily = new Set(families.flatMap(([mother, young]) => [mother, ...young.map((f) => f.hoglet)]));
  for (const a of night.actors) {
    if (inFamily.has(a) || !isOut(a)) continue;
    drawPath(ctx, a, OTHERS);
    text(ctx, a.state, a.x * T + 10, a.y * T - 10, OTHERS);
  }
  const lines: [string, string][] = [[`t ${night.t.toFixed(2)} s (${(night.phase * 100).toFixed(1)} %)`, OTHERS]];
  for (const [mother, young] of families) {
    drawPath(ctx, mother, OTHERS);
    lines.push([`${mother.rec.name}: ${mother.state}`, OTHERS]);
    young.forEach((f, i) => {
      const colour = COLOURS[i % COLOURS.length];
      drawHoglet(ctx, mother, f, i, colour);
      lines.push([hogletLine(f, i), f.toSiblings.some((d) => d < OVERLAP) ? WARNING : colour]);
    });
  }
  // The table goes to the side where the first family isn't.
  drawTable(ctx, lines, families.length > 0 && families[0][0].x < W / 2);
  ctx.restore();
}

/** "1 Pip  follow    3.2/3.0  1.1": state, distance to the mother / where it follows, nearest sibling. */
function hogletLine({ hoglet, toMother, followFrom, toSiblings }: HogletFigures, i: number): string {
  const sibling = toSiblings.length ? Math.min(...toSiblings).toFixed(1) : '-';
  return `${i + 1} ${hoglet.rec.name.slice(0, 8).padEnd(8)} ${hoglet.state.padEnd(8)} `
    + `mum ${toMother.toFixed(1)}/${followFrom.toFixed(1)}  sib ${sibling}`;
}

function drawHoglet(ctx: Ctx, mother: Actor, f: HogletFigures, i: number, colour: string): void {
  drawPath(ctx, f.hoglet, colour);
  // The leash around the mother, and dashed where the hoglet follows while she walks.
  ctx.strokeStyle = f.toMother > f.leash ? WARNING : colour;
  ctx.lineWidth = 0.7;
  ring(ctx, mother, f.leash);
  if (f.followFrom < f.leash) {
    ctx.setLineDash([3, 3]);
    ring(ctx, mother, f.followFrom);
    ctx.setLineDash([]);
  }
  text(ctx, String(i + 1), f.hoglet.x * T + 6, f.hoglet.y * T - 7, colour);
}

function ring(ctx: Ctx, a: Actor, radius: number): void {
  ctx.beginPath();
  ctx.arc(a.x * T, a.y * T, radius * T, 0, Math.PI * 2);
  ctx.stroke();
}

/** The way it still has to go, with a dot at its goal. */
function drawPath(ctx: Ctx, a: Actor, colour: string): void {
  const goal = a.path.at(-1);
  if (!goal) return;
  ctx.strokeStyle = ctx.fillStyle = colour;
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(a.x * T, a.y * T);
  for (const [x, y] of a.path) ctx.lineTo(x * T, y * T);
  ctx.stroke();
  circle(ctx, goal[0] * T, goal[1] * T, 2);
}

function text(ctx: Ctx, s: string, x: number, y: number, colour: string): void {
  ctx.strokeStyle = 'rgba(0,0,0,0.8)';
  ctx.lineWidth = 2;
  ctx.strokeText(s, x, y);
  ctx.fillStyle = colour;
  ctx.fillText(s, x, y);
}

function drawTable(ctx: Ctx, lines: [string, string][], right: boolean): void {
  const width = Math.max(...lines.map(([s]) => ctx.measureText(s).width)) + 12;
  const left = right ? W * T - width - T : T;
  ctx.fillStyle = 'rgba(0,0,0,0.65)';
  ctx.fillRect(left, T, width, lines.length * LINE + 6);
  lines.forEach(([s, colour], i) => text(ctx, s, left + 6, T + 3 + (i + 0.5) * LINE, colour));
}
