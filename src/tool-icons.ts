// The pictures on the tool buttons. An item shows the same drawing as in the garden, so that the button
// looks like what it builds; the other tools have drawings of their own here.
import { type Ctx, blob, shade } from './draw';
import { FOOD_PORTIONS, TILE as T } from './garden';
import { drawGround, drawObject, drawPellets, drawPonds } from './items-art';
import { MONTH_LOOKS } from './season-art';
import type { Garden, ItemType, Tile } from './types';

export type ToolIcon = ItemType | 'inspect' | 'remove' | 'fix';

/** Side of the picture in CSS pixels. style.css shows it smaller on phones held sideways. */
const SIZE = 28;

/** June in every month, so that a button always looks the same. */
const LOOK = MONTH_LOOKS[2];
const SEED = 0.3;

/** The part of the garden that fills the picture: its side, and how far its middle lies above that of the tile. */
const VIEWS: Record<ItemType, { side: number; up?: number }> = {
  flowers: { side: 28 },
  shrub: { side: 30 },
  logs: { side: 26 },
  leaves: { side: 29 },
  compost: { side: 28 },
  pond: { side: 28 },
  water: { side: 17 }, // small in the garden, so closer up
  food: { side: 22 },
  house: { side: 29, up: 3 }, // its roof rises above the tile
  hole: { side: T }, // no more than the fence, or the earth in front of it is cut off
};

const DRAWINGS = { inspect: drawMagnifier, remove: drawTrowel, fix: drawHammer };

export function toolIcon(tool: ToolIcon): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE * Math.max(2, Math.ceil(devicePixelRatio));
  const ctx = canvas.getContext('2d')!;
  if (tool === 'inspect' || tool === 'remove' || tool === 'fix') {
    ctx.scale(canvas.width / T, canvas.width / T);
    DRAWINGS[tool](ctx);
  } else drawItem(ctx, tool, canvas.width);
  return canvas;
}

/** The item in the middle of a tiny garden, without the lawn around it. */
function drawItem(ctx: Ctx, type: ItemType, px: number): void {
  const tiles = Array.from({ length: 9 }, (): Tile => ({ type: 'grass', seed: SEED }));
  tiles[4] = { type, seed: SEED };
  const g: Garden = { w: 3, h: 3, tiles };
  const { side, up = 0 } = VIEWS[type];
  ctx.scale(px / side, px / side);
  ctx.translate(side / 2 - 1.5 * T, side / 2 - 1.5 * T + up);
  if (type === 'flowers' || type === 'pond' || type === 'hole') drawGround(ctx, g, 1, 1, LOOK);
  drawPonds(ctx, g, LOOK);
  drawObject(ctx, g, 1, 1, LOOK);
  if (type === 'food') drawPellets(ctx, 1, 1, FOOD_PORTIONS, SEED);
}

// The tools lie diagonally in a square of 24 by 24, like the items lit from the top left. Each is drawn
// upright around the middle and then turned.

/** A wooden handle from y0 down to y1. */
function drawHandle(ctx: Ctx, y0: number, y1: number, width: number): void {
  const wood = ctx.createLinearGradient(-width / 2, 0, width / 2, 0);
  wood.addColorStop(0, '#d9a566');
  wood.addColorStop(0.5, '#b57d43');
  wood.addColorStop(1, '#7d5029');
  ctx.fillStyle = wood;
  ctx.beginPath();
  ctx.roundRect(-width / 2, y0, width, y1 - y0, width * 0.45);
  ctx.fill();
}

function steel(ctx: Ctx, x0: number, x1: number): CanvasGradient {
  const g = ctx.createLinearGradient(x0, 0, x1, 0);
  g.addColorStop(0, '#eef1ee');
  g.addColorStop(0.5, '#b4bcbb');
  g.addColorStop(1, '#7c8686');
  return g;
}

function drawMagnifier(ctx: Ctx): void {
  ctx.translate(9.8, 9.8);
  ctx.rotate(-Math.PI / 4);
  drawHandle(ctx, 8.5, 18, 3.6);
  ctx.fillStyle = steel(ctx, -1.2, 1.2);
  ctx.fillRect(-1.2, 7, 2.4, 2.6);
  blob(ctx, 0, 0, 6.6, 6.6, 'rgba(176,214,226,0.4)');
  ctx.strokeStyle = '#8a6420';
  ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.arc(0, 0, 7.1, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = '#e3b856';
  ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.arc(0, 0, 7.2, 0, Math.PI * 2); ctx.stroke();
  blob(ctx, 0, -3.8, 2.6, 1.1, 'rgba(255,255,255,0.8)'); // turned to the top left
}

function drawTrowel(ctx: Ctx): void {
  ctx.translate(12, 12);
  ctx.rotate(Math.PI / 4);
  drawHandle(ctx, -14, -4.5, 3.8);
  ctx.fillStyle = steel(ctx, -1.1, 1.1);
  ctx.fillRect(-1.1, -5, 2.2, 5);
  ctx.fillStyle = steel(ctx, -4.6, 4.6);
  ctx.beginPath();
  ctx.moveTo(-4.4, -0.5);
  ctx.quadraticCurveTo(0, -2.6, 4.4, -0.5);
  ctx.bezierCurveTo(5, 6, 3.2, 10.5, 0, 14);
  ctx.bezierCurveTo(-3.2, 10.5, -5, 6, -4.4, -0.5);
  ctx.fill();
  ctx.strokeStyle = 'rgba(70,82,82,0.55)'; // the fold along the blade
  ctx.lineWidth = 0.8;
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, 10); ctx.stroke();
  ctx.fillStyle = shade([104, 74, 46]); // earth on the tip
  ctx.beginPath();
  ctx.moveTo(-3.3, 9);
  ctx.quadraticCurveTo(-1, 7.6, 0.4, 9.2);
  ctx.quadraticCurveTo(2, 10, 3.3, 9);
  ctx.quadraticCurveTo(2, 12, 0, 14);
  ctx.quadraticCurveTo(-2, 12, -3.3, 9);
  ctx.fill();
}

function drawHammer(ctx: Ctx): void {
  ctx.translate(12, 12);
  ctx.rotate(Math.PI / 4);
  drawHandle(ctx, -8, 14, 3.4);
  const metal = ctx.createLinearGradient(0, -11, 0, -4);
  metal.addColorStop(0, '#dfe5e4');
  metal.addColorStop(0.5, '#98a3a4');
  metal.addColorStop(1, '#5d686a');
  ctx.fillStyle = metal;
  ctx.beginPath(); // the striking face on the left, the thin end on the right
  ctx.moveTo(-8, -11); ctx.lineTo(-4.8, -11); ctx.lineTo(-4.2, -10); ctx.lineTo(2.6, -10);
  ctx.quadraticCurveTo(6, -9.8, 8.4, -6.2);
  ctx.quadraticCurveTo(5, -6.2, 2.6, -5); ctx.lineTo(-4.2, -5); ctx.lineTo(-4.8, -4); ctx.lineTo(-8, -4);
  ctx.closePath();
  ctx.fill();
}
