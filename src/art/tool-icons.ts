// The pictures on the tool buttons. An item shows the same drawing as in the garden, so that the button
// looks like what it builds; the drawings of the other tools are in tools-art.ts.
import type { Ctx } from './draw';
import { FOOD_PORTIONS, TILE as T } from '../model/garden';
import { drawGround, drawObject, drawPellets, drawPonds } from './items-art';
import { MONTH_LOOKS } from './season-art';
import { drawHammer, drawMagnifier, drawTrowel } from './tools-art';
import type { Garden, ItemType, Tile } from '../model/types';

/** What the player can choose. A fix is not an item: it makes a danger safe. */
export type Tool = ItemType | 'inspect' | 'remove' | 'fix';

/** Side of the picture in CSS pixels. style.css shows it smaller on phones held sideways. */
const SIZE = 28;

/** June in every month, so that a button always looks the same. */
const LOOK = MONTH_LOOKS[2];
const SEED = 0.3;

/** The part of the garden that fills the picture: its side, and how far its middle lies above that of the tile. */
const VIEWS: Record<ItemType, { side: number; up?: number }> = {
  flowers: { side: 31, up: 4 }, // they rise above the tile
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

export function toolIcon(tool: Tool): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE * Math.max(2, Math.ceil(devicePixelRatio));
  const ctx = canvas.getContext('2d')!;
  if (tool === 'inspect' || tool === 'remove' || tool === 'fix') {
    ctx.scale(canvas.width / T, canvas.width / T);
    DRAWINGS[tool](ctx);
  } else drawItem(ctx, tool, canvas.width);
  return canvas;
}

/** Fills a square of `px` by `px` with an item, in the middle of a tiny garden, without the lawn around it: at the edge, the fence hole would be turned. */
export function drawItem(ctx: Ctx, type: ItemType, px: number): void {
  const tiles = Array.from({ length: 9 }, (): Tile => ({ type: 'grass', seed: SEED }));
  tiles[4] = { type, seed: SEED };
  const g: Garden = { w: 3, h: 3, tiles };
  const { side, up = 0 } = VIEWS[type];
  ctx.scale(px / side, px / side);
  ctx.translate(side / 2 - 1.5 * T, side / 2 - 1.5 * T + up);
  if (type === 'pond' || type === 'hole') drawGround(ctx, g, 1, 1, LOOK);
  drawPonds(ctx, g, LOOK);
  drawObject(ctx, g, 1, 1, LOOK);
  if (type === 'food') drawPellets(ctx, 1, 1, FOOD_PORTIONS, SEED);
}
