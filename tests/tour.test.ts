// Where the cards of the tour lie on the screen.
import { expect, it } from 'vitest';
import { type Box, cardPlace } from '../src/ui/card-place';

const CARD = { width: 340, height: 200 };
const DESKTOP = { width: 1400, height: 850 };
const PHONE = { width: 390, height: 800 };

const overlap = (one: Box, other: Box): boolean =>
  one.left < other.left + other.width &&
  other.left < one.left + one.width &&
  one.top < other.top + other.height &&
  other.top < one.top + one.height;

it.each([
  ['the tools at the right', { left: 1080, top: 100, width: 280, height: 260 }, DESKTOP],
  ['a button in the header', { left: 1300, top: 8, width: 30, height: 30 }, DESKTOP],
  ['a button at the bottom', { left: 1080, top: 780, width: 280, height: 40 }, DESKTOP],
  ['a garden above the panel', { left: 0, top: 80, width: 390, height: 250 }, PHONE],
  ['a row in the middle', { left: 10, top: 375, width: 370, height: 50 }, PHONE],
])('puts the card beside %s', (_what, target, screen) => {
  const card = { ...CARD, ...cardPlace(target, CARD, screen) };
  expect(overlap(card, target)).toBe(false);
  expect(card.left).toBeGreaterThanOrEqual(0);
  expect(card.top).toBeGreaterThanOrEqual(0);
  expect(card.left + card.width).toBeLessThanOrEqual(screen.width);
  expect(card.top + card.height).toBeLessThanOrEqual(screen.height);
});

it('stays on the screen when the target fills it', () => {
  const { left, top } = cardPlace({ left: 0, top: 0, ...DESKTOP }, CARD, DESKTOP);
  expect(left).toBeGreaterThanOrEqual(0);
  expect(top).toBeGreaterThanOrEqual(0);
  expect(left + CARD.width).toBeLessThanOrEqual(DESKTOP.width);
  expect(top + CARD.height).toBeLessThanOrEqual(DESKTOP.height);
});
