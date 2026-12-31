// The two views of the garden, flat and in three dimensions, and the change between them. For the rest of the page they are one GardenView.
import type { GardenView } from '../art/view';
import { Renderer } from '../art/render';

/** A preference like the language, not game state. Only there while the garden is shown in three dimensions. */
const VIEW_KEY = 'hedgehog-garden-view';

interface Stage {
  canvas: HTMLCanvasElement;
  view: GardenView;
}

export class ViewSwitch implements GardenView {
  /** Each view needs a canvas of its own: once one is drawn on flat, the browser never gives it WebGL. */
  private flat: Stage;
  /** Made on the first change, since Three.js is larger than the rest of the game. Then it stays, hidden or not. */
  private solid: Stage | null = null;
  private active: Stage;
  /** The other view has just appeared, and its last picture is old. */
  private stale = false;

  /** `listen` gets every canvas once, to add the page's input. `remember`: whether the choice is saved. */
  constructor(
    canvas: HTMLCanvasElement,
    private listen: (canvas: HTMLCanvasElement) => void,
    private remember: boolean,
  ) {
    this.active = this.flat = { canvas, view: new Renderer(canvas) };
    listen(canvas);
  }

  /** The canvas that is seen. */
  get canvas(): HTMLCanvasElement {
    return this.active.canvas;
  }
  get is3d(): boolean {
    return this.active === this.solid;
  }

  /** Whether the player had the garden in three dimensions on the last visit. */
  wants3d(): boolean {
    try {
      return this.remember && localStorage.getItem(VIEW_KEY) === '3d';
    } catch {
      return false;
    }
  }

  /**
   * Shows the other view. The game goes on in the old one while the new one loads; until then it must not be called again. False if it can't be
   * shown: then the flat one stays.
   */
  async change(): Promise<boolean> {
    let next = this.flat;
    if (!this.is3d) {
      try {
        next = this.solid ??= await this.load();
      } catch (error) {
        console.warn(error);
        return false;
      }
    }
    this.active.view.clearSparkles();
    this.active.canvas.hidden = true;
    next.canvas.hidden = false;
    this.active = next;
    this.stale = true;
    this.save(this.is3d);
    return true;
  }

  private async load(): Promise<Stage> {
    // The one place that may load it.
    // oxlint-disable-next-line no-restricted-imports
    const { View3d } = await import('../art3d/view3d');
    const canvas = document.createElement('canvas');
    canvas.hidden = true;
    this.flat.canvas.after(canvas); // before the view is made, which measures the room around it
    try {
      const view = new View3d(canvas); // fails without WebGL
      await view.prepare();
      view.snowed = this.snowed;
      view.debug = this.debug;
      this.listen(canvas);
      return { canvas, view };
    } catch (error) {
      canvas.remove();
      this.save(false); // or it would fail again on every visit. Not if only the connection failed, above
      throw error;
    }
  }

  private save(is3d: boolean): void {
    if (!this.remember) return;
    try {
      if (is3d) localStorage.setItem(VIEW_KEY, '3d');
      else localStorage.removeItem(VIEW_KEY);
    } catch {
      /* storage disabled */
    }
  }

  // What both must know is told to both; the rest goes to the one that is seen.

  get dirty(): boolean {
    return this.stale || this.active.view.dirty;
  }
  set dirty(value: boolean) {
    this.flat.view.dirty = value;
    if (this.solid) this.solid.view.dirty = value;
  }
  get snowed(): boolean {
    return this.flat.view.snowed;
  }
  set snowed(value: boolean) {
    this.flat.view.snowed = value;
    if (this.solid) this.solid.view.snowed = value;
  }
  get debug(): GardenView['debug'] {
    return this.flat.view.debug;
  }
  set debug(value: GardenView['debug']) {
    this.flat.view.debug = value;
    if (this.solid) this.solid.view.debug = value;
  }

  draw(...what: Parameters<GardenView['draw']>): void {
    this.stale = false;
    this.active.view.draw(...what);
  }
  toTile(clientX: number, clientY: number, dragging?: boolean): { x: number; y: number } {
    return this.active.view.toTile(clientX, clientY, dragging);
  }
  sparkle(x: number, y: number, reach: number): void {
    this.active.view.sparkle(x, y, reach);
  }
  clearSparkles(): void {
    this.active.view.clearSparkles();
  }
}
