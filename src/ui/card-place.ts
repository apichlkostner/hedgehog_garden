// Where a card of the tour goes on the screen. Knows no DOM, so it also runs in Node.
import { clamp } from '../model/numbers';

/** A place on the screen, in pixels. */
export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}
export type Size = Pick<Box, 'width' | 'height'>;

/** Pixels between the card and what it is about, and around the card at the edge of the screen. */
const GAP = 12;
/**
 * Where the card goes: on the side of the target where the most room is left beside it, and always within the screen. Where no side
 * has enough, it covers a part of the target.
 */
export function cardPlace(target: Box, card: Size, screen: Size): { left: number; top: number } {
  const right = target.left + target.width;
  const bottom = target.top + target.height;
  const inLine = centredOn(target, card);
  const sides = [
    { room: screen.height - bottom - card.height, left: inLine.left, top: bottom + GAP },
    { room: target.top - card.height, left: inLine.left, top: target.top - GAP - card.height },
    { room: target.left - card.width, left: target.left - GAP - card.width, top: inLine.top },
    { room: screen.width - right - card.width, left: right + GAP, top: inLine.top },
  ];
  const best = sides.reduce((one, other) => (other.room > one.room ? other : one));
  return {
    left: within(best.left, screen.width - card.width),
    top: within(best.top, screen.height - card.height),
  };
}

/** Where the card goes so that both have the same middle. */
export const centredOn = (target: Box, card: Size): { left: number; top: number } => ({
  left: target.left + (target.width - card.width) / 2,
  top: target.top + (target.height - card.height) / 2,
});

/** Keeps the gap to both edges of the screen, `most` being the last place where the card still fits. */
const within = (place: number, most: number): number => clamp(place, GAP, most - GAP);
