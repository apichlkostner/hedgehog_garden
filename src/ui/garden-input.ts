// Mouse, pen and finger on the garden, one path for all three: building, helping, and marking a hedgehog at night.
// A gesture is known by its pointerId, not by isPrimary: that is the first finger on the whole page, which may be the thumb that holds the phone.
import type { Gardening } from './gardening';
import type { Gesture, Pointing } from './pointing';
import type { Session } from './session';
import type { SidePanel } from './side-panel';
import type { TilePos } from '../model/types';
import type { Toolbox } from './toolbox';
import type { ViewSwitch } from './view-switch';
import { tilesBetween } from '../model/garden';

/** How far a finger may slip in a tap, in pixels. On a phone that can be more than a tile. */
const TAP_SLIP = 10;

const pointerTile = (p: { x: number; y: number }): TilePos => ({ x: Math.floor(p.x), y: Math.floor(p.y) });

export class GardenInput {
  /** The fingers on the garden, also those that belong to no gesture. */
  private readonly fingers = new Set<number>();

  constructor(
    private readonly session: Session,
    private readonly toolbox: Toolbox,
    private readonly gardening: Gardening,
    private readonly pointing: Pointing,
    private readonly panel: SidePanel,
    view: ViewSwitch,
  ) {
    // The browser took over the gesture, to scroll or to zoom.
    window.addEventListener('pointercancel', (e) => {
      this.fingers.delete(e.pointerId);
      if (pointing.gesture?.id === e.pointerId) pointing.clear();
    });
    window.addEventListener('pointerup', (e) => this.lift(e));
    // A tap anywhere else closes a tooltip that a finger left open.
    window.addEventListener('pointerdown', (e) => {
      if (pointing.pointer?.touch && !pointing.gesture && e.target !== view.canvas) pointing.clear();
    });
  }

  /** Each view has a canvas of its own: see ViewSwitch. */
  listenTo(canvas: HTMLCanvasElement): void {
    canvas.addEventListener('pointerdown', (e) => this.press(e));
    canvas.addEventListener('pointermove', (e) => this.move(e));
    // A finger always "leaves" when it is lifted; what remains visible then is decided in lift().
    canvas.addEventListener('pointerleave', (e) => {
      if (e.pointerType !== 'touch') this.pointing.clear();
    });
  }

  private press(e: PointerEvent): void {
    const { pointing } = this;
    if (e.button !== 0) return;
    if (e.pointerType === 'touch') {
      this.fingers.add(e.pointerId);
      // Two fingers on the garden zoom.
      if (this.fingers.size > 1) {
        pointing.clear();
        return;
      }
    }
    pointing.gesture = null;
    const pointer = pointing.setPointer(e); // a finger sends no move before it touches
    pointing.gesture = {
      id: e.pointerId,
      building: this.session.isDay() && this.toolbox.tool !== 'inspect',
      tile: pointerTile(pointer),
      from: pointer,
      waiting: true,
      built: false,
      hog: pointing.actorAt(pointer.x, pointer.y),
      sick: pointing.sickAt(pointer.x, pointer.y),
    };
    if (!pointer.touch) this.buildFirst(pointing.gesture);
    pointing.update();
  }

  private move(e: PointerEvent): void {
    const { pointing } = this;
    // Without a gesture, a mouse or pen still points at things; a finger doesn't.
    if (pointing.gesture ? pointing.gesture.id !== e.pointerId : e.pointerType === 'touch') return;
    const pointer = pointing.setPointer(e);
    // While another mouse button is held, releasing the left one sends no pointerup.
    if (pointing.gesture && !(e.buttons & 1)) pointing.gesture = null;
    const { gesture } = pointing;
    if (gesture && !gesture.building) {
      const { vx, vy } = gesture.from;
      if (Math.hypot(pointer.vx - vx, pointer.vy - vy) > TAP_SLIP) gesture.waiting = false; // no longer a tap
    } else if (gesture) {
      const to = pointerTile(pointer);
      const path = tilesBetween(gesture.tile, to);
      if (path.length) this.buildFirst(gesture);
      if (gesture.building) for (const t of path) gesture.built = this.gardening.applyTool(t.x, t.y);
      gesture.tile = to;
    }
    pointing.update();
  }

  private lift(e: PointerEvent): void {
    const { pointing, panel } = this;
    const { gesture } = pointing;
    this.fingers.delete(e.pointerId);
    if (gesture?.id !== e.pointerId) return;
    this.buildFirst(gesture);
    // Chosen on release, so that scrolling the page across the garden doesn't change who is followed.
    if (this.session.night) {
      const id = gesture.hog?.rec.id;
      panel.select(id === undefined ? [] : [id]);
      if (id !== undefined) panel.reveal(id);
    }
    // After building, the marked tile goes with the finger. After a tap to look, the tooltip stays.
    if (pointing.pointer?.touch && gesture.building) pointing.clear();
    pointing.gesture = null;
  }

  /** Helps a hedgehog or uses the tool on the first tile, if that is still to be done. */
  private buildFirst(g: Gesture): void {
    if (!g.waiting) return;
    g.waiting = false;
    if (this.gardening.careFor(g.sick, g.tile)) g.building = false; // and it builds nothing on the way
    else g.built = this.gardening.applyTool(g.tile.x, g.tile.y);
  }
}
