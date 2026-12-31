// Mouse, pen and finger on the garden, one path for all three: building, helping, and marking a hedgehog at night.
// A gesture is known by its pointerId, not by isPrimary: that is the first finger on the whole page, which may be the thumb that holds the phone.
import type { Gardening } from './gardening';
import { type Gesture, type Pointer, type Pointing, tileOf } from './pointing';
import type { Session } from './session';
import type { SidePanel } from './side-panel';
import type { Toolbox } from './toolbox';
import type { ViewSwitch } from './view-switch';
import { tilesBetween } from '../model/garden';

/** How far a finger may slip in a tap, in pixels. On a phone that can be more than a tile. */
const TAP_SLIP = 10;

const hasSlipped = ({ vx, vy }: Pointer, { from }: Gesture): boolean =>
  Math.hypot(vx - from.vx, vy - from.vy) > TAP_SLIP;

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
      tile: tileOf(pointer),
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
    const counts = pointing.gesture ? pointing.gesture.id === e.pointerId : e.pointerType !== 'touch';
    if (!counts) return;
    const pointer = pointing.setPointer(e);
    // While another mouse button is held, releasing the left one sends no pointerup.
    const leftIsDown = e.buttons & 1;
    if (!leftIsDown) pointing.gesture = null;
    const { gesture } = pointing;
    if (gesture?.building) this.buildUpTo(pointer, gesture);
    else if (gesture && hasSlipped(pointer, gesture)) gesture.waiting = false; // no longer a tap
    pointing.update();
  }

  /** Uses the tool on all tiles since the last one: a fast pointer skips some. */
  private buildUpTo(pointer: Pointer, gesture: Gesture): void {
    const target = tileOf(pointer);
    const path = tilesBetween(gesture.tile, target);
    if (path.length) this.buildFirst(gesture);
    // The first tile may have ended the building.
    if (gesture.building) for (const { x, y } of path) gesture.built = this.gardening.applyTool(x, y);
    gesture.tile = target;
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
  private buildFirst(gesture: Gesture): void {
    if (!gesture.waiting) return;
    gesture.waiting = false;
    const { sick, tile } = gesture;
    if (this.gardening.careFor(sick, tile)) gesture.building = false; // and it builds nothing on the way
    else gesture.built = this.gardening.applyTool(tile.x, tile.y);
  }
}
