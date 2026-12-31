// What the mouse, pen or finger points at: the marked tile and the tooltip beside it.
import { $ } from './dom';
import { type Actor, isVisible } from '../sim/actor';
import type { GardenView, Hover } from '../art/view';
import { type SickHog, sickByDay } from '../sim/illness';
import { type Toolbox, costOf, isFree } from './toolbox';
import type { Winter, WinterHog } from '../sim/winter';
import {
  describeGuest,
  describeMower,
  describeSick,
  describeTile,
  describeWinterHog,
  describeWinterTile,
} from './tooltips';
import type { Session } from './session';
import type { TilePos } from '../model/types';
import { canRemove } from './gardening';
import { isDirty } from '../model/health';
import { statusTonight } from './hog-list';
import { tileAt } from '../model/garden';
import { tr } from '../lang/i18n';

/** Where the mouse, pen or finger is: in tiles, and in pixels within #view, which scrolls with the page. */
export interface Pointer {
  x: number;
  y: number;
  vx: number;
  vy: number;
  touch: boolean;
}

/** A press on the garden, from pointerdown until it is lifted or cancelled. Only one at a time. */
export interface Gesture {
  /** The mouse, pen or finger it belongs to. */
  id: number;
  /** Whether a tool was active when it began. The tool may change on the way, when the coins run out. False once it helped a hedgehog. */
  building: boolean;
  /** The last tile it reached, or without a tool the one where it began. */
  tile: TilePos;
  /** Where it began, in pixels. */
  from: Pick<Pointer, 'vx' | 'vy'>;
  /** A finger's first tile waits until the finger moves on or lifts: it could be the start of a zoom. */
  waiting: boolean;
  /** Whether the tool did its work on the last tile. */
  built: boolean;
  /** The hedgehog that was pressed, at night. It may have walked on by the time of the release. */
  hog: Actor | null;
  /** The sick one that was pressed, by day. */
  sick: SickHog | null;
}

/** Distance between a finger and its tooltip, in pixels. */
const FINGER = 28;

const tooltip = $('tooltip');

export class Pointing {
  pointer: Pointer | null = null;
  gesture: Gesture | null = null;
  hover: Hover | null = null;

  constructor(
    private readonly session: Session,
    private readonly toolbox: Toolbox,
    private readonly view: GardenView,
  ) {}

  setPointer(e: PointerEvent): Pointer {
    const view = $('view').getBoundingClientRect();
    this.pointer = {
      ...this.view.toTile(e.clientX, e.clientY, this.gesture?.building),
      vx: e.clientX - view.left,
      vy: e.clientY - view.top,
      touch: e.pointerType === 'touch',
    };
    return this.pointer;
  }

  /** Ends the gesture without a result, and hides marker and tooltip. */
  clear(): void {
    this.pointer = null;
    this.gesture = null;
    this.update();
  }

  // oxlint-disable-next-line complexity
  update(): void {
    const { pointer, gesture, session } = this;
    const { game, night, winter } = session;
    const { tool } = this.toolbox;
    if (!pointer) {
      this.hover = null;
      tooltip.hidden = true;
      return;
    }
    const view = $('view').getBoundingClientRect();
    Object.assign(pointer, this.view.toTile(pointer.vx + view.left, pointer.vy + view.top, gesture?.building)); // the camera may have moved
    const tx = Math.floor(pointer.x);
    const ty = Math.floor(pointer.y);
    const tile = tileAt(game.garden, tx, ty);
    if (!tile) {
      this.hover = null;
      tooltip.hidden = true;
      return;
    }

    let ok: boolean | null = null;
    let reason = '';
    if (session.isDay() && tool === 'remove') ok = canRemove(tile.type);
    else if (session.isDay() && !isFree(tool)) {
      const res = this.toolbox.checkPlace(tool, tx, ty);
      ok = res.ok && game.coins >= costOf(tool);
      reason = res.reason ? tr().place[res.reason] : ok ? '' : tr().notEnoughCoins;
    }
    const sick = this.sickAt(pointer.x, pointer.y);
    if (sick || (session.isDay() && tool === 'inspect' && tile.type === 'food' && isDirty(tile))) {
      ok = true;
      reason = '';
    } // a click helps here
    // While a finger builds, the tooltip would hide much of a small garden. It only says what is wrong.
    const fingerBuilds = pointer.touch && gesture?.building;
    if (fingerBuilds && gesture?.built) {
      ok = true;
      reason = '';
    }
    this.hover = { x: sick?.x ?? tx, y: sick?.y ?? ty, ok };
    if (fingerBuilds && !reason) {
      tooltip.hidden = true;
      return;
    }

    let html = winter ? describeWinterTile(game, tx, ty, winter) : describeTile(game, tx, ty, night);
    const awake = winter && winterHogAt(winter, pointer.x, pointer.y);
    const hog = night ? this.actorAt(pointer.x, pointer.y) : null;
    const guest = session.guests.at(pointer.x, pointer.y);
    const mower = session.mowersOut().find((m) => Math.hypot(m.x - pointer.x, m.y - pointer.y) < 0.6);
    if (awake) html = describeWinterHog(awake);
    else if (hog)
      html = `<b>${hog.rec.name}</b> (${hog.rec.weight} g)<br>${statusTonight(hog.rec, hog, night!.actors)}`;
    else if (sick) html = describeSick(sick);
    else if (guest) html = describeGuest(guest);
    else if (mower) html = describeMower(game, mower);
    const problem = `<span style="color:var(--bad)">${reason}</span>`;
    if (fingerBuilds) html = problem;
    else if (reason) html += `<br>${problem}`;
    tooltip.innerHTML = html;
    tooltip.hidden = false;
    placeTooltip(pointer);
  }

  actorAt(x: number, y: number): Actor | null {
    const { night } = this.session;
    if (!night) return null;
    let best: Actor | null = null;
    let bd = 0.8 * 0.8;
    for (const a of night.actors) {
      if (!isVisible(a)) continue;
      const d = (a.x - x) ** 2 + (a.y - y) ** 2;
      if (d < bd) {
        bd = d;
        best = a;
      }
    }
    return best;
  }

  /** The sick hedgehog that lies there by day. */
  sickAt(x: number, y: number): SickHog | null {
    if (!this.session.isDay()) return null;
    return sickByDay(this.session.game).find((s) => Math.hypot(s.x + 0.5 - x, s.y + 0.5 - y) < 0.8) ?? null;
  }
}

/** Beside the mouse, but above a finger, which would cover it. */
function placeTooltip(p: Pointer): void {
  const view = $('view');
  let left = p.vx + 14;
  let top = p.vy + 14;
  let room = 250;
  if (p.touch) {
    tooltip.style.left = '0'; // measure it at its full width, not squeezed against the edge
    const { width, height } = tooltip.getBoundingClientRect();
    left = p.vx - width / 2;
    room = width;
    const above = p.vy - height - FINGER;
    top = view.getBoundingClientRect().top + above >= 0 ? above : p.vy + FINGER;
  }
  tooltip.style.left = `${Math.max(0, Math.min(left, view.clientWidth - room))}px`;
  tooltip.style.top = `${top}px`;
}

/** The hedgehog there, or the one whose drone is there: it is drawn a tile above. */
const winterHogAt = ({ hogs }: Winter, x: number, y: number): WinterHog | undefined =>
  hogs.find(
    (h) => Math.hypot(h.x - x, h.y - y) < 0.9 || (h.state === 'airlift' && Math.hypot(h.x - x, h.y - 1 - y) < 0.9),
  );
