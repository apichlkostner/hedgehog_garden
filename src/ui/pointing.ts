// What the mouse, pen or finger points at: the marked tile and the tooltip beside it.
import { $ } from './dom';
import { type Actor, isVisible } from '../sim/actor';
import type { GardenView, Hover } from '../art/view';
import { type SickHog, sickByDay } from '../sim/illness';
import { type Toolbox, costOf } from './toolbox';
import type { Winter, WinterHog } from '../sim/winter';
import {
  describeGuest,
  describeHedgehog,
  describeMower,
  describeSick,
  describeTile,
  describeWinterHog,
  describeWinterTile,
} from './tooltips';
import type { Session } from './session';
import type { TilePos, TileRef } from '../model/types';
import { canRemove } from './gardening';
import { isDirty } from '../model/health';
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

/** Whether a click does something, or null if there is nothing to do. `reason`: why not, as text. */
interface Verdict {
  ok: boolean | null;
  reason?: string;
}

/** Distance between the mouse and its tooltip, and between a finger and its tooltip, in pixels. */
const MOUSE_GAP = 14;
const FINGER_GAP = 28;
/** Beside the mouse, the tooltip stays this far away from the right edge of the garden, in pixels. */
const TOOLTIP_ROOM = 250;
/** How far from its middle something can be pointed at, in tiles. In winter there are few hedgehogs, and they are easy to miss. */
const HEDGEHOG_REACH = 0.8;
const WINTER_HEDGEHOG_REACH = 0.9;
const MOWER_REACH = 0.6;

const tooltip = $('tooltip');

/** The tile of a position in the garden. */
export const tileOf = ({ x, y }: Pick<Pointer, 'x' | 'y'>): TilePos => ({ x: Math.floor(x), y: Math.floor(y) });

export class Pointing {
  pointer: Pointer | null = null;
  gesture: Gesture | null = null;
  /** The marked tile. */
  hover: Hover | null = null;

  constructor(
    private readonly session: Session,
    private readonly toolbox: Toolbox,
    private readonly view: GardenView,
  ) {}

  setPointer(e: PointerEvent): Pointer {
    const { left, top } = $('view').getBoundingClientRect();
    this.pointer = {
      ...this.view.toTile(e.clientX, e.clientY, this.gesture?.building),
      vx: e.clientX - left,
      vy: e.clientY - top,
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

  /** Brings the marker and the tooltip up to date, after the pointer, the garden or an animal has moved. */
  update(): void {
    const { pointer } = this;
    const target = pointer && this.tileUnder(pointer);
    if (!target) {
      this.hover = null;
      tooltip.hidden = true;
      return;
    }
    const sick = this.sickAt(pointer.x, pointer.y);
    const { ok, reason } = this.judge(target, sick);
    this.hover = { x: sick?.x ?? target.x, y: sick?.y ?? target.y, ok };

    const lines: string[] = [];
    // While a finger builds, the tooltip would hide much of a small garden. It only says what is wrong.
    if (!this.fingerBuilds()) lines.push(this.describe(pointer, target, sick));
    if (reason) lines.push(`<span style="color:var(--bad)">${reason}</span>`);
    tooltip.hidden = !lines.length;
    if (!lines.length) return;
    tooltip.innerHTML = lines.join('<br>');
    placeTooltip(pointer);
  }

  /** The tile there, or null outside the garden. Also corrects the pointer's position in the garden: the camera may have moved. */
  private tileUnder(pointer: Pointer): TileRef | null {
    const { left, top } = $('view').getBoundingClientRect();
    Object.assign(pointer, this.view.toTile(pointer.vx + left, pointer.vy + top, this.gesture?.building));
    const { x, y } = tileOf(pointer);
    const tile = tileAt(this.session.game.garden, x, y);
    return tile && { x, y, tile };
  }

  private fingerBuilds(): boolean {
    return !!this.pointer?.touch && !!this.gesture?.building;
  }

  /** Whether a click does something here, and if not, why. */
  private judge({ x, y, tile }: TileRef, sick: SickHog | null): Verdict {
    const { session, toolbox } = this;
    const { tool } = toolbox;
    const fingerHasBuilt = this.fingerBuilds() && this.gesture?.built;
    if (sick || fingerHasBuilt) return { ok: true };
    if (!session.isDay()) return { ok: null };
    if (tool === 'inspect') return { ok: tile.type === 'food' && isDirty(tile) ? true : null };
    if (tool === 'remove') return { ok: canRemove(tile.type) };
    const { reason } = toolbox.checkPlace(tool, x, y);
    if (reason) return { ok: false, reason: tr().place[reason] };
    if (session.game.coins < costOf(tool)) return { ok: false, reason: tr().notEnoughCoins };
    return { ok: true };
  }

  /** The text of the tooltip: an animal or a mower, or else the tile. */
  private describe({ x, y }: Pointer, target: TileRef, sick: SickHog | null): string {
    const { game, night, winter, guests } = this.session;
    const awake = winter && winterHogAt(winter, x, y);
    if (awake) return describeWinterHog(awake);
    const hedgehog = this.actorAt(x, y);
    if (night && hedgehog) return describeHedgehog(hedgehog, night.actors);
    if (sick) return describeSick(sick);
    const guest = guests.at(x, y);
    if (guest) return describeGuest(guest);
    const mower = this.session.mowersOut().find((m) => Math.hypot(m.x - x, m.y - y) < MOWER_REACH);
    if (mower) return describeMower(game, mower);
    return winter
      ? describeWinterTile(game, target.x, target.y, winter)
      : describeTile(game, target.x, target.y, night);
  }

  /** The nearest hedgehog there that can be seen, at night. */
  actorAt(x: number, y: number): Actor | null {
    let nearest: Actor | null = null;
    let least = HEDGEHOG_REACH;
    for (const actor of this.session.night?.actors ?? []) {
      const distance = Math.hypot(actor.x - x, actor.y - y);
      if (distance >= least || !isVisible(actor)) continue;
      least = distance;
      nearest = actor;
    }
    return nearest;
  }

  /** The sick hedgehog that lies there by day. */
  sickAt(x: number, y: number): SickHog | null {
    const { session } = this;
    if (!session.isDay()) return null;
    // It lies in the middle of its tile.
    const isThere = (sick: SickHog): boolean => Math.hypot(sick.x + 0.5 - x, sick.y + 0.5 - y) < HEDGEHOG_REACH;
    return sickByDay(session.game).find(isThere) ?? null;
  }
}

/** Beside the mouse, but above a finger, which would cover it. */
function placeTooltip(pointer: Pointer): void {
  const view = $('view');
  let left = pointer.vx + MOUSE_GAP;
  let top = pointer.vy + MOUSE_GAP;
  let room = TOOLTIP_ROOM;
  if (pointer.touch) {
    tooltip.style.left = '0'; // measure it at its full width, not squeezed against the edge
    const { width, height } = tooltip.getBoundingClientRect();
    left = pointer.vx - width / 2;
    room = width;
    const above = pointer.vy - height - FINGER_GAP;
    const fitsAbove = view.getBoundingClientRect().top + above >= 0;
    top = fitsAbove ? above : pointer.vy + FINGER_GAP;
  }
  tooltip.style.left = `${Math.max(0, Math.min(left, view.clientWidth - room))}px`;
  tooltip.style.top = `${top}px`;
}

/** The hedgehog there, or the one whose drone is there: it is drawn a tile above. */
function winterHogAt({ hogs }: Winter, x: number, y: number): WinterHog | undefined {
  return hogs.find((hedgehog) => {
    const isAt = (top: number): boolean => Math.hypot(hedgehog.x - x, top - y) < WINTER_HEDGEHOG_REACH;
    return isAt(hedgehog.y) || (hedgehog.state === 'airlift' && isAt(hedgehog.y - 1));
  });
}
