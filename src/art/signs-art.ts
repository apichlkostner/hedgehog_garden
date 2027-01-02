// The small signs above the hedgehogs, which say what one is doing. Things look as in the garden and in the log; the two
// marks are plain and bright, because they should stand out. A dark edge makes them all readable on grass and snow.
import { type Ctx, blob } from './draw';
import { drawDrop, drawFoodBowl } from './icons-art';
import { drawBeetleUp } from './insects-art';
import { drawItem } from './tool-icons';

type Thing = 'beetle' | 'bowl' | 'drop' | 'house';
export type Mark = 'warning' | 'exclamation' | 'heart' | 'heartSmall';
export type Sign = Thing | Mark;

const RIM = '#1c2118';
/** The side of a square that every drawing of a thing fills, and how large that is in the garden, in garden pixels. */
const SIDE = 24;
const SIZE = 12.5;
/** The width of the dark edge around a thing, in garden pixels. */
const EDGE = 0.6;
/** Painted larger than shown, so that a sign stays smooth between two pixels. */
const OVERSAMPLE = 2;

/** Fills a shape and puts the dark rim around it. */
function rimmed(ctx: Ctx, fill: string, path: () => void): void {
  ctx.beginPath();
  path();
  ctx.strokeStyle = RIM;
  ctx.lineWidth = 1.3;
  ctx.stroke();
  ctx.fillStyle = fill;
  ctx.fill();
}

/** About 9 pixels high at size 1. */
function paintHeart(ctx: Ctx, size: number): void {
  ctx.save();
  ctx.scale(size, size);
  rimmed(ctx, '#f0567a', () => {
    ctx.moveTo(0, 4.4);
    ctx.bezierCurveTo(-6.6, -0.2, -5.2, -4.8, -2.6, -4.6);
    ctx.bezierCurveTo(-1.1, -4.5, -0.3, -3.5, 0, -2.6);
    ctx.bezierCurveTo(0.3, -3.5, 1.1, -4.5, 2.6, -4.6);
    ctx.bezierCurveTo(5.2, -4.8, 6.6, -0.2, 0, 4.4);
    ctx.closePath();
  });
  blob(ctx, -2.5, -2.4, 1, 0.75, 'rgba(255,255,255,0.7)', -0.5);
  ctx.restore();
}

/** How large the hearts are: while he courts her, and when she lets him. */
const SMALL_HEART = 0.6;
const LARGE_HEART = 1.25;

const MARKS: Record<Mark, (ctx: Ctx) => void> = {
  heart: (ctx) => paintHeart(ctx, LARGE_HEART),
  heartSmall: (ctx) => paintHeart(ctx, SMALL_HEART),
  warning(ctx) {
    rimmed(ctx, '#e8473a', () => {
      ctx.moveTo(0, -4.4);
      ctx.lineTo(4.9, 3.8);
      ctx.lineTo(-4.9, 3.8);
      ctx.closePath();
    });
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.moveTo(-0.8, -1.7);
    ctx.lineTo(0.8, -1.7);
    ctx.lineTo(0.45, 1.4);
    ctx.lineTo(-0.45, 1.4);
    ctx.fill();
    blob(ctx, 0, 2.5, 0.75, 0.75, '#fff');
  },
  exclamation(ctx) {
    rimmed(ctx, '#ffd23e', () => {
      ctx.moveTo(-1.5, -4.4);
      ctx.lineTo(1.5, -4.4);
      ctx.lineTo(0.8, 1.2);
      ctx.lineTo(-0.8, 1.2);
      ctx.closePath();
    });
    rimmed(ctx, '#ffd23e', () => ctx.arc(0, 3.4, 1.15, 0, Math.PI * 2));
  },
};

const isMark = (sign: Sign): sign is Mark => sign in MARKS;

/** Paints a mark with its middle at (x, y), about 9 pixels high. */
export function drawMark(ctx: Ctx, mark: Mark, x: number, y: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.lineCap = ctx.lineJoin = 'round';
  MARKS[mark](ctx);
  ctx.restore();
}

/** Each fills a square of 24 by 24. */
const THINGS: Record<Thing, (ctx: Ctx) => void> = {
  beetle: drawBeetleUp,
  bowl: drawFoodBowl,
  drop: drawDrop,
  house: (ctx) => drawItem(ctx, 'house', SIDE),
};

/** How much brighter than in the garden: wood and clay would be too dark at night. */
const BRIGHTER: Record<Thing, number> = { beetle: 0.2, bowl: 0.1, drop: 0.05, house: 0.35 };

const pictures = new Map<Thing, HTMLCanvasElement>();
let pictureScale = 0;

/** A thing with its dark edge. Painted once for each screen scale: the house has too many strokes for every frame. */
function thingPicture(thing: Thing, pxScale: number): HTMLCanvasElement {
  if (pxScale !== pictureScale) {
    pictures.clear();
    pictureScale = pxScale;
  }
  let picture = pictures.get(thing);
  if (picture) return picture;
  const scale = pxScale * OVERSAMPLE;
  const side = Math.ceil((SIZE + 2 * EDGE) * scale);
  const paint = (then?: (ctx: Ctx) => void): HTMLCanvasElement => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = side;
    const ctx = canvas.getContext('2d')!;
    ctx.save();
    ctx.translate(EDGE * scale, EDGE * scale);
    ctx.scale((SIZE * scale) / SIDE, (SIZE * scale) / SIDE);
    ctx.lineCap = 'round';
    THINGS[thing](ctx);
    ctx.restore();
    then?.(ctx);
    return canvas;
  };
  const shape = paint((ctx) => {
    ctx.globalCompositeOperation = 'source-in';
    ctx.fillStyle = RIM;
    ctx.fillRect(0, 0, side, side);
  });
  const plain = paint();
  picture = paint((ctx) => {
    ctx.globalCompositeOperation = 'lighter'; // the picture added to itself
    ctx.globalAlpha = BRIGHTER[thing];
    ctx.drawImage(plain, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'destination-over';
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      ctx.drawImage(shape, Math.cos(a) * EDGE * scale, Math.sin(a) * EDGE * scale);
    }
  });
  pictures.set(thing, picture);
  return picture;
}

/** Paints a sign that stands on (x, y). `pxScale` is the number of screen pixels per garden pixel. */
export function drawSign(ctx: Ctx, sign: Sign, x: number, y: number, pxScale: number): void {
  if (isMark(sign)) {
    drawMark(ctx, sign, x, y - 4.5);
    return;
  }
  const side = SIZE + 2 * EDGE;
  ctx.save();
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(thingPicture(sign, pxScale), x - side / 2, y - side + EDGE, side, side);
  ctx.restore();
}
