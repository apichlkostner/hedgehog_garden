// Debug view, on the dev server only: the inner values of every hedgehog, and at night what each is up to, where it is
// heading, and for a family each hoglet's leash. The texts are for developers: state names as in the code.
import { type Ctx, circle } from '../art/draw';
import { type HogletFigures, OVERLAP, familiesOut } from './family';
import { TILE as T, W } from '../model/garden';
import { dehydration, hibernationWeight, hogGroups } from '../model/hedgehog';
import { health } from '../model/health';
import { fitness } from '../sim/illness';
import { type Actor, isOut } from '../sim/actor';
import type { Night } from '../sim/night';
import type { GameState, HedgehogRecord } from '../model/types';

/** One colour per hoglet of a family; the mother and all others are white. */
const COLOURS = ['#ff9f43', '#4dd2ff', '#b3ff66', '#ff7eb6'];
const OTHERS = '#ffffff';
const WARNING = '#ff4d4d';
const AWAY = '#a8b0b8';

/** Over the garden: goals, states and leashes. */
export function drawDebug(ctx: Ctx, night: Night): void {
  ctx.save();
  ctx.font = '8px monospace';
  ctx.textBaseline = 'middle';
  const families = familiesOut(night);
  const inFamily = new Set(families.flatMap(([mother, young]) => [mother, ...young.map((f) => f.hoglet)]));
  for (const a of night.actors) {
    if (inFamily.has(a) || !isOut(a)) continue;
    drawPath(ctx, a, OTHERS);
    const label = `${a.rec.name} ${a.state}`;
    text(ctx, label, Math.min(a.x * T + 10, W * T - ctx.measureText(label).width - 4), a.y * T - 10, OTHERS);
  }
  for (const [mother, young] of families) {
    drawPath(ctx, mother, OTHERS);
    young.forEach((f, i) => drawHoglet(ctx, mother, f, i, COLOURS[i % COLOURS.length]));
  }
  ctx.restore();
}

/** In its own window, if that is open: the inner values of all hedgehogs, and the distances within a family. */
export function updateDebugTable(game: GameState, night: Night | null): void {
  if (!tableWindow || tableWindow.closed) return;
  const lines: [string, string][] = [];
  if (night) lines.push([`t ${night.t.toFixed(2)} s (${(night.phase * 100).toFixed(1)} %)`, OTHERS]);
  lines.push([HOG_HEADER, OTHERS]);
  const hogs = hogGroups(game.hedgehogs)
    .flat()
    .map((r) => {
      const a = night?.actors.find((o) => o.rec === r);
      return { r, a, out: !!a && isOut(a) };
    });
  for (const { r, a, out } of [...hogs.filter((h) => h.out), ...hogs.filter((h) => !h.out)]) {
    const bad = health(r) === 'sick' || dehydration(a ? { thirst: a.thirst } : r) > 0;
    lines.push([hogLine(r, a), bad ? WARNING : night && !out ? AWAY : OTHERS]);
  }
  for (const [mother, young] of night ? familiesOut(night) : []) {
    lines.push([`${mother.rec.name}: ${mother.state}`, OTHERS]);
    young.forEach((f, i) => {
      const colour = COLOURS[i % COLOURS.length];
      lines.push([hogletLine(f, i), f.toSiblings.some((d) => d < OVERLAP) ? WARNING : colour]);
    });
  }
  showTable(tableWindow.document.body, lines);
}

const HOG_HEADER =
  'name       age  weight/goal  frame  hung thir  worm germ pois  fit   ate wormy bowls  leaves  state';

/**
 * The raw numbers, with hunger and thirst growing with the need. During a night they are the actor's, else those saved in the
 * record, which has no hunger. `fit` is how well it fights off illness, `leaves` the second of the night when it moves on.
 */
function hogLine(r: HedgehogRecord, a: Actor | undefined): string {
  const two = (v: number | undefined): string => (v === undefined ? '-' : v.toFixed(2)).padStart(4);
  const count = (v: number | undefined, width: number): string => String(v ?? '-').padStart(width);
  const leaves = a && Number.isFinite(a.leaveAt) ? a.leaveAt.toFixed(0) : '-';
  const state = r.awayNights ? `centre, ${r.awayNights} nights` : (a?.state ?? (r.nest ? `nest ${r.nest}` : '-'));
  return (
    `${r.name.slice(0, 10).padEnd(10)} ${r.sex}${count(r.winters, 2)}  ${`${r.weight}/${hibernationWeight(r)}`.padStart(11)}  ` +
    ` ${two(r.frame)}  ${two(a?.hunger)} ${two(a?.thirst ?? r.thirst)}  ${two(r.worms)} ${two(r.germs)} ${two(r.poison)}  ${two(fitness(r))}  ` +
    `${count(a?.ate, 3)} ${count(a?.wormy, 5)} ${count(a?.bowls, 5)}  ${leaves.padStart(6)}  ${state}`
  );
}

/** "1 Pip  follow    3.2/3.0  1.1": state, distance to the mother / where it follows, nearest sibling. */
function hogletLine({ hoglet, toMother, followFrom, toSiblings }: HogletFigures, i: number): string {
  const sibling = toSiblings.length ? Math.min(...toSiblings).toFixed(1) : '-';
  return (
    `${i + 1} ${hoglet.rec.name.slice(0, 8).padEnd(8)} ${hoglet.state.padEnd(8)} ` +
    `mum ${toMother.toFixed(1)}/${followFrom.toFixed(1)}  sib ${sibling}`
  );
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

/** The window with the table, so that it neither hides nor shrinks the garden. */
let tableWindow: Window | null = null;

/** Opens or closes it. Browsers only allow this right after a key press or a click. */
export function toggleDebugTable(): void {
  if (tableWindow && !tableWindow.closed) {
    tableWindow.close();
    return;
  }
  // With a name, a window that is left over from before a reload is used again.
  tableWindow = window.open('', 'hedgehog-debug', 'popup,width=780,height=420');
  if (!tableWindow) {
    alert('The browser blocked the window with the debug table. Allow pop-ups for this page.');
    return;
  }
  const { document: doc } = tableWindow;
  doc.title = 'Hedgehogs';
  doc.body.replaceChildren();
  doc.body.style.cssText = 'margin: 8px; background: #111a10; font: 12px/1.3 monospace; white-space: pre';
  // The keys work there too: a click into the window would otherwise take them from the game.
  tableWindow.onkeydown = ({ key, ctrlKey, metaKey, altKey }) => {
    window.dispatchEvent(new KeyboardEvent('keydown', { key, ctrlKey, metaKey, altKey }));
  };
}
window.addEventListener('pagehide', () => tableWindow?.close());

function showTable(body: HTMLElement, lines: [string, string][]): void {
  while (body.children.length > lines.length) body.lastChild!.remove();
  lines.forEach(([s, colour], i) => {
    const row = (body.children[i] ?? body.appendChild(body.ownerDocument.createElement('div'))) as HTMLElement;
    if (row.textContent !== s) row.textContent = s; // names are not trusted: never as HTML
    row.style.color = colour;
  });
}
