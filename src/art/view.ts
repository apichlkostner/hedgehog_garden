// What the page needs from a view of the garden. Renderer (render.ts) draws it flat, View3d (art3d/) in three dimensions.
import { H, TILE as T, W } from '../model/garden';
import type { Ctx } from './draw';
import type { GameState } from '../model/types';
import type { Guest } from '../sim/guest';
import type { Mower } from '../sim/mower';
import type { Night } from '../sim/night';
import type { SickHog } from '../sim/illness';
import type { Winter } from '../sim/winter';

/** The marked tile. `ok`: whether the tool can be used there, or null without a tool. */
export interface Hover {
  x: number;
  y: number;
  ok: boolean | null;
}

/** What one frame shows. */
export interface Moment {
  game: GameState;
  /** Null by day. */
  night: Night | null;
  /** The winter between two seasons, or null. */
  winter: Winter | null;
  guests: readonly Guest[];
  /** Those on the lawn. */
  mowers: readonly Mower[];
  /** Those that lie ill in the garden by day. */
  sick: readonly SickHog[];
  hover: Hover | null;
  /** The ids of the marked hedgehogs. */
  selected: ReadonlySet<number>;
  /** For all that is animated, in seconds. */
  time: number;
}

export interface GardenView {
  /** Set after every change to the garden: what stands still is then drawn anew. */
  dirty: boolean;
  /** Shows the garden in the snow, whatever the month. Only for the demo. */
  snowed: boolean;
  /** Draws over everything else at night. Only set on the dev server; see debug.ts. */
  debug: ((ctx: Ctx, night: Night) => void) | null;
  draw(moment: Moment): void;
  /**
   * Converts a screen position (mouse or finger) to tile coordinates (floats), which may lie outside the garden. `dragging`: a tool is
   * being dragged since the last call without it. What it has built or taken away on the way must then not change what is pointed at.
   */
  toTile(clientX: number, clientY: number, dragging?: boolean): { x: number; y: number };
  /** Shows that the danger on this tile is dealt with. `reach` is how far around it that matters, in tiles. */
  sparkle(x: number, y: number, reach: number): void;
  /** For another garden. */
  clearSparkles(): void;
}

/** CSS pixels per garden pixel, so that the garden fills the room that the page has for it. */
export function fitScale(canvas: HTMLCanvasElement): number {
  const parent = canvas.parentElement!;
  const maxW = parent.clientWidth - 8;
  // Depends on the layout, so style.css knows it.
  const reserved = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--reserved'));
  // Unlike innerHeight, this stays the same while a phone's address bar slides in and out.
  const maxH = document.documentElement.clientHeight - reserved;
  return Math.max(0.1, Math.min(maxW / (W * T), maxH / (H * T)));
}
