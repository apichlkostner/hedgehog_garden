// Photos of hedgehogs for the page. Painting one takes a moment, so they appear one after the other while the page stays usable.
import { PORTRAIT_HEIGHT, PORTRAIT_WIDTH, type Sitter, portraitOf } from '../art/portrait-art';

interface Order {
  canvas: HTMLCanvasElement;
  sitter: Sitter;
}
const waiting: Order[] = [];
let isPainting = false;

/** An empty photo that is filled soon. `width` in pixels of the picture; the styles decide how large it is shown. */
export function photoOf(sitter: Sitter, width: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = Math.round((width * PORTRAIT_HEIGHT) / PORTRAIT_WIDTH);
  waiting.push({ canvas, sitter });
  if (!isPainting) {
    isPainting = true;
    setTimeout(paintNext);
  }
  return canvas;
}

function paintNext(): void {
  const order = waiting.shift();
  isPainting = order !== undefined;
  if (!order) return;
  const { canvas, sitter } = order;
  // The player may have turned the page since.
  if (canvas.isConnected) canvas.getContext('2d')!.drawImage(portraitOf(sitter, canvas.width), 0, 0);
  setTimeout(paintNext);
}
