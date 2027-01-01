// The tooltips of the garden: what a tile, a hedgehog, a passing animal or a mower is and does. Both views use them.
import {
  FOOD_PORTIONS,
  def,
  insectCapacity,
  insectsLeft,
  isFixable,
  isHedgehogFriendly,
  isSafe,
  key,
  poisonedTiles,
  tileAt,
} from '../model/garden';
import type { Actor } from '../sim/actor';
import type { FixableType, GameState, Tile } from '../model/types';
import type { Winter, WinterHog } from '../sim/winter';
import type { Guest, GuestAct, GuestState } from '../sim/guest';
import type { Mower } from '../sim/mower';
import type { Night } from '../sim/night';
import type { SickHog } from '../sim/illness';
import { icon } from '../art/icons';
import { isDirty } from '../model/health';
import { statusTonight } from './hog-list';
import { tr } from '../lang/i18n';

/** The tooltip of a passing animal. */
export function describeGuest(a: Guest): string {
  const { name, states } = tr().guests[a.kind];
  const { guestActs } = tr();
  const isAct = (state: GuestState): state is GuestAct => Object.hasOwn(guestActs, state);
  return `<b>${name}</b><br>${isAct(a.state) ? guestActs[a.state] : states[a.state]}`;
}

/** The tooltip of a hedgehog at night. `actors`: all of this night. */
export function describeHedgehog(actor: Actor, actors: readonly Actor[]): string {
  const { rec } = actor;
  return `<b>${rec.name}</b> (${rec.weight} g)<br>${statusTonight(rec, actor, actors)}`;
}

/** The tooltip of a hedgehog that lies ill in the garden by day. */
export function describeSick({ rec }: SickHog): string {
  return `<b>${rec.name}</b> (${rec.weight} g)<br>${icon('warning')} ${tr().hogs.callCentre}`;
}

/** The tooltip of a mower on its way. */
export function describeMower(game: GameState, { station }: Mower): string {
  return `<b>${tr().tiles.mower.name}</b><br>${dangerText('mower', isSafe(game.garden, station.x, station.y))}`;
}

const dangerText = (type: FixableType, safe: boolean): string =>
  safe ? tr().tooltip.safe[type] : `${icon('warning')} ${tr().tooltip.unsafe[type]}`;

/** The tooltip of a hedgehog in winter. Under the drone it is also the one of the drone. */
export function describeWinterHog({ rec, state }: WinterHog): string {
  const m = tr().winter;
  return `<b>${rec.name || m.stranger}</b><br>${m.states[state]}`;
}

/** The tooltip of a tile in winter: who sleeps there, or what the cold does to it. */
export function describeWinterTile(game: GameState, x: number, y: number, winter: Winter): string {
  const { type } = tileAt(game.garden, x, y)!;
  const m = tr();
  const names = winter.asleepIn(key(x, y)).map((s) => s.name);
  const text = names.length ? m.winter.asleep({ names: names.join(', ') }) : m.winter.tiles[type];
  return `<b>${m.tiles[type].name}</b>${text ? `<br>${text}` : ''}`;
}

/** Short, human readable description of a tile, used in the tooltip. */
export function describeTile(game: GameState, x: number, y: number, night: Night | null): string {
  const t: Tile | null = tileAt(game.garden, x, y);
  if (!t) return '';
  const m = tr();
  const text = m.tiles[t.type];
  let s = `<b>${text.name}</b><br>${text.desc}`;
  if (def(t.type).nest) {
    const k = `${x},${y}`;
    const who = game.hedgehogs
      .filter((r) => r.nest === k)
      .map((r) => r.name + (r.hoglet ? ` ${m.tooltip.hoglet}` : ''));
    s += `<br><i>${who.length ? m.tooltip.homeOf({ names: who.join(', ') }) : m.tooltip.emptyNest}</i>`;
  }
  if (t.type === 'food') {
    s += `<br><i>${m.tooltip.portions({ left: night ? (t.portions ?? 0) : FOOD_PORTIONS, total: FOOD_PORTIONS })}</i>`;
    if (isDirty(t)) s += `<br><i>${icon('warning')} ${m.tooltip.dirty}${night ? '' : ` ${m.tooltip.clickToClean}`}</i>`;
  }
  if (t.type === 'wall' && isHedgehogFriendly(game.garden)) s += `<br><i>${icon('plaque')} ${m.tooltip.plaque}</i>`;
  if (isFixable(t.type)) s += `<br><i>${dangerText(t.type, isSafe(game.garden, x, y))}</i>`;
  const capacity = insectCapacity(t.type);
  if (capacity) {
    // The saved population changes only in the morning, so take off what was eaten tonight.
    const left = insectsLeft(t, night?.eaten.get(key(x, y)));
    const fill = left / capacity;
    const level = fill < 0.3 ? 'scarce' : fill < 2 / 3 ? 'some' : 'plenty';
    s += `<br><i>${m.tooltip.insects({ level, left: Math.round(left), total: Math.round(capacity) })}</i>`;
    if (poisonedTiles(game.garden).has(key(x, y))) s += `<br><i>${icon('warning')} ${m.tooltip.poisoned}</i>`;
  }
  return s;
}
