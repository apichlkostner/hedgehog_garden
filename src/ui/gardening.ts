// What a click or a drag does to the garden by day: the tools, help for a sick hedgehog, and cleaning a feeder.
import {
  PELLET_REACH,
  clearPellets,
  fix,
  houseDangers,
  isHedgehogFriendly,
  isItem,
  placeItem,
  plaquePlace,
  removeItem,
  removeRamp,
  tileAt,
} from '../model/garden';
import { RESCUE_NIGHTS, evictResidents, rewardSafeHouse } from '../sim/game';
import { type SickHog, callCentre, cleanFeeder } from '../sim/illness';
import type { TilePos, TileType } from '../model/types';
import { type Toolbox, costOf } from './toolbox';
import type { GameLog } from './game-log';
import type { GardenView } from '../art/view';
import type { Session } from './session';
import { msg } from '../model/messages';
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

/** Seconds between the last danger dealt with and the window about the plaque: first the player sees the plaque go up. */
const PLAQUE_DELAY = 1.3;

export const canRemove = (type: TileType): boolean => isItem(type) || type === 'pellets';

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
    const { session, toolbox, log, view } = this;
    const { game } = session;
    const { tool } = toolbox;
    if (!session.isDay() || tool === 'inspect') return false;
    const g = game.garden;
    const dangers = houseDangers(g);
    const hung = isHedgehogFriendly(g);
    if (tool === 'remove') {
      const t = tileAt(g, x, y);
      if (!t || !canRemove(t.type)) return false;
      // A ramp goes first; the pond under it needs a second click.
      const rampRefund = removeRamp(g, x, y);
      if (rampRefund !== null) game.coins += rampRefund;
      else if (clearPellets(g, x, y)) {
        log.write(msg('pelletsGone', {}));
        view.sparkle(x, y, PELLET_REACH);
      } else {
        const evicted = evictResidents(game, x, y);
        const res = removeItem(g, x, y)!;
        game.coins += res.refund;
        for (const r of evicted) log.write(msg('evicted', { name: r.name, item: res.old }));
      }
    } else {
      if (game.coins < costOf(tool) || !toolbox.checkPlace(tool, x, y).ok) return false;
      if (tool === 'fix') {
        fix(g, x, y);
        view.sparkle(x, y, 1.6);
      } else placeItem(g, x, y, tool);
      game.coins -= costOf(tool);
    }
    this.updatePlaque(dangers, hung);
    view.dirty = true;
    this.host.changed();
    return true;
  }

  /** After every change of the garden: the reward for a safe house, and whether the plaque goes up or comes down. */
  private updatePlaque(dangers: ReturnType<typeof houseDangers>, hung: boolean): void {
    const { session, log, view, host } = this;
    const { game } = session;
    const reward = rewardSafeHouse(game, dangers);
    const hangs = isHedgehogFriendly(game.garden);
    if (reward) log.write(reward);
    else if (hangs !== hung) log.write(msg(hangs ? 'plaqueUp' : 'plaqueGone', {}));
    if (!hangs || hung) return;
    const { x, y } = plaquePlace(game.garden)!;
    view.sparkle(x, y, 3);
    if (reward?.key !== 'houseSafe') return;
    const { coins } = reward.params;
    const { garden } = game;
    const present = (): void => {
      // Not over a night, another garden or a window that the player has opened in the meantime, nor if a new pond took the plaque.
      if (
        !session.isDay() ||
        session.game.garden !== garden ||
        windowOpen() ||
        host.reportOpen() ||
        !isHedgehogFriendly(garden)
      )
        return;
      if (host.stillBuilding()) setTimeout(present, 200); // the window would hide what the player does
      else host.showPlaque(coins);
    };
    setTimeout(present, PLAQUE_DELAY * 1000);
  }

  /** What a click by day does besides the tools: it calls the rescue centre for a sick hedgehog, or cleans a feeder. */
  careFor(sick: SickHog | null, { x, y }: TilePos): boolean {
    const { session, toolbox, log, view } = this;
    const { game } = session;
    if (!session.isDay()) return false;
    if (sick) {
      log.write(callCentre(game, sick.rec, RESCUE_NIGHTS));
      view.sparkle(sick.x, sick.y, 1.6);
    } else if (toolbox.tool === 'inspect' && cleanFeeder(game.garden, x, y)) {
      log.write(msg('feederCleaned', {}));
      view.sparkle(x, y, 1.2);
      view.dirty = true;
    } else return false;
    this.host.changed();
    return true;
  }
}
