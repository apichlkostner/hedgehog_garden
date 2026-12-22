// The insect and pond lines in a tile's tooltip. The language is fixed to English.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { newGame } from '../src/game';
import { placeItem, placeRamp, tileAt } from '../src/garden';
import { de } from '../src/lang/de';
import { describeTile } from '../src/render';
import type { Night } from '../src/night';
import { fakeNight } from './helpers';

vi.mock('../src/i18n', async () => {
  const { en } = await import('../src/lang/en');
  return { tr: () => en };
});

describe('insect line in the tooltip', () => {
  let game = newGame();
  const show = (insects: number, night: Night | null = null) => {
    tileAt(game.garden, 5, 5)!.insects = insects;
    return describeTile(game, 5, 5, night);
  };

  beforeEach(() => {
    game = newGame();
    placeItem(game.garden, 5, 5, 'logs');
  });

  it('describes a new log pile, an eaten-out one and a full one', () => {
    expect(describeTile(game, 5, 5, null)).toContain('Insects: some (4 of 12)');
    expect(show(1)).toContain('Insects: scarce (1 of 12)');
    expect(show(12)).toContain('Insects: plenty (12 of 12)');
  });

  it('takes off what was eaten so far tonight', () => {
    expect(show(12, fakeNight([], { '5,5': 7 }))).toContain('(5 of 12)');
  });

  it('is not shown for the lawn', () => {
    expect(describeTile(game, 6, 5, null)).not.toContain('Insects');
  });

  it('exists in German', () => {
    expect(de.tooltip.insects({ level: 'some', left: 5, total: 12 })).toBe('Insekten: einige (5 von 12)');
  });
});

describe('pond line in the tooltip', () => {
  it('warns until a ramp is added', () => {
    const game = newGame();
    const { garden } = game;
    placeItem(garden, 5, 5, 'pond');
    expect(describeTile(game, 5, 5, null)).toContain('Steep sides');
    placeRamp(garden, 5, 5);
    expect(describeTile(game, 5, 5, null)).toContain('Safe: a ramp leads out');
  });
});
