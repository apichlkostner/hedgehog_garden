// What a click or a drag does to the garden by day: the tools, help for a sick hedgehog, and cleaning a feeder.
import {
  PELLET_REACH,
  clearAway,
  fix,
  houseDangers,
  isClearable,
  isHedgehogFriendly,
  isItem,
  placeItem,
  plaquePlace,
  removeItem,
  removeRamp,
  tileAt,
} from '../model/garden';
import { RESCUE_NIGHTS, evictResidents, rewardSafeHouse } from '../sim/game';
import { finishFirstTasks } from '../sim/first-tasks';
import { type SickHog, callCentre, cleanFeeder } from '../sim/illness';
import type { ClearableType, TilePos, TileType } from '../model/types';
import { type Buildable, type Toolbox, costOf } from './toolbox';
import type { GameLog } from './game-log';
import type { GardenView } from '../art/view';
import type { Session } from './session';
import { type Msg, msg } from '../model/messages';
import { windowOpen } from './dom';

/** What it needs from the rest of the page. */
export interface GardeningHost {
  /** After every change, to save it and to show the coins. */
  changed(): void;
  /** The mouse button or the finger is still down. */
  stillBuilding(): boolean;
  /** Whether a report lies over the game. */
  reportOpen(): boolean;
  showPlaque(coins: number): void;
}

/** Milliseconds between the last danger dealt with and the window about the plaque: first the player sees the plaque go up. */
const PLAQUE_DELAY = 1300;
/** Milliseconds until it is tried again while the player is still building. */
const BUILDING_PAUSE = 200;
/** How far the sparkle spreads, in tiles: around a danger made safe or a sick hedgehog, a clean feeder, and the new plaque. */
const FIX_SPARKLE = 1.6;
const FEEDER_SPARKLE = 1.2;
const PLAQUE_SPARKLE = 3;

export const canRemove = (type: TileType): boolean => isItem(type) || isClearable(type);

/** What the log says once a danger is cleared away. */
const CLEARED: Record<ClearableType, Msg> = {
  pellets: msg('pelletsGone', {}),
  snaptrap: msg('trapGone', {}),
  ratpoison: msg('ratPoisonGone', {}),
};

export class Gardening {
  constructor(
    private readonly session: Session,
    private readonly toolbox: Toolbox,
    private readonly log: GameLog,
    private readonly view: GardenView,
    private readonly host: GardeningHost,
  ) {}

  /** Uses the tool on a tile. False if nothing could be done there. */
  applyTool(x: number, y: number): boolean {
    const { session, view, host } = this;
    const { garden } = session.game;
    const { tool } = this.toolbox;
    if (!session.isDay() || tool === 'inspect') return false;
    const dangers = houseDangers(garden);
    const hung = isHedgehogFriendly(garden);
    const done = tool === 'remove' ? this.remove(x, y) : this.place(tool, x, y);
    if (!done) return false;
    this.updatePlaque(dangers, hung);
    const tasksDone = finishFirstTasks(session.game);
    if (tasksDone) this.log.write(tasksDone);
    view.dirty = true;
    host.changed();
    return true;
  }

  /** Takes one thing off a tile: a ramp goes first, and the pond under it needs a second click. */
  private remove(x: number, y: number): boolean {
    const { log, view } = this;
    const { game } = this.session;
    const { garden } = game;
    const tile = tileAt(garden, x, y);
    if (!tile || !canRemove(tile.type)) return false;
    const rampRefund = removeRamp(garden, x, y);
    if (rampRefund !== null) {
      game.coins += rampRefund;
      return true;
    }
    const cleared = clearAway(garden, x, y);
    if (cleared) {
      log.write(CLEARED[cleared]);
      view.sparkle(x, y, cleared === 'pellets' ? PELLET_REACH : FIX_SPARKLE);
      return true;
    }
    const evicted = evictResidents(game, x, y);
    const { old: item, refund } = removeItem(garden, x, y)!; // canRemove(): it is an item
    game.coins += refund;
    for (const { name } of evicted) log.write(msg('evicted', { name, item }));
    return true;
  }

  /** Buys an item and puts it there, or makes a danger safe. */
  private place(tool: Buildable, x: number, y: number): boolean {
    const { game } = this.session;
    const cost = costOf(tool);
    if (game.coins < cost || !this.toolbox.checkPlace(tool, x, y).ok) return false;
    if (tool === 'fix') {
      fix(game.garden, x, y);
      this.view.sparkle(x, y, FIX_SPARKLE);
    } else placeItem(game.garden, x, y, tool);
    game.coins -= cost;
    return true;
  }

  /**
   * After every change of the garden: the reward for a safe house, and whether the plaque goes up or comes down. `dangers` and
   * `hung`, whether it was there, are from before the change.
   */
  private updatePlaque(dangers: ReturnType<typeof houseDangers>, hung: boolean): void {
    const { log, view } = this;
    const { game } = this.session;
    const reward = rewardSafeHouse(game, dangers);
    const hangs = isHedgehogFriendly(game.garden);
    if (reward) log.write(reward);
    else if (hangs !== hung) log.write(msg(hangs ? 'plaqueUp' : 'plaqueGone', {}));
    if (!hangs || hung) return;
    const { x, y } = plaquePlace(game.garden)!; // it hangs
    view.sparkle(x, y, PLAQUE_SPARKLE);
    if (reward?.key === 'houseSafe') this.presentPlaque(reward.params.coins);
  }

  /** Opens the window about the plaque, once the player has seen it go up and has stopped building. */
  private presentPlaque(coins: number): void {
    const { session, host } = this;
    const { garden } = session.game;
    /** Not over a night, another garden or a window that the player has opened in the meantime, nor if a new pond took the plaque. */
    const isTooLate = (): boolean =>
      !session.isDay() ||
      session.game.garden !== garden ||
      windowOpen() ||
      host.reportOpen() ||
      !isHedgehogFriendly(garden);
    const present = (): void => {
      if (isTooLate()) return;
      if (host.stillBuilding()) setTimeout(present, BUILDING_PAUSE); // the window would hide what the player does
      else host.showPlaque(coins);
    };
    setTimeout(present, PLAQUE_DELAY);
  }

  /** What a click by day does besides the tools: it calls the rescue centre for a sick hedgehog, or cleans a feeder. */
  careFor(sick: SickHog | null, { x, y }: TilePos): boolean {
    const { session, toolbox, log, view } = this;
    const { game } = session;
    if (!session.isDay()) return false;
    if (sick) {
      log.write(callCentre(game, sick.rec, RESCUE_NIGHTS));
      view.sparkle(sick.x, sick.y, FIX_SPARKLE);
    } else if (toolbox.tool === 'inspect' && cleanFeeder(game.garden, x, y)) {
      log.write(msg('feederCleaned', {}));
      view.sparkle(x, y, FEEDER_SPARKLE);
      view.dirty = true;
    } else return false;
    this.host.changed();
    return true;
  }
}
