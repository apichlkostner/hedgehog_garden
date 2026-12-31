// The order of the hedgehogs in the list, who belongs to a family, and what the list says about each.
import { describe, expect, it, vi } from 'vitest';
import { RESCUE_NIGHTS } from '../src/sim/game';
import { hogGroups } from '../src/model/hedgehog';
import { needsHtml, outInOrder, statusTonight } from '../src/ui/hog-list';
import { en } from '../src/lang/en';
import type { Actor } from '../src/sim/night';
import { hog } from './helpers';

vi.mock('../src/lang/i18n', async () => {
  const { en } = await import('../src/lang/en');
  return { tr: () => en };
});

const ids = (hogs: Parameters<typeof hogGroups>[0]): number[][] => hogGroups(hogs).map((g) => g.map((r) => r.id));
const nest = '8,14';

describe('hogGroups', () => {
  it('puts residents before visitors, each in the order they came', () => {
    expect(ids([hog({ id: 4, nest }), hog({ id: 1 }), hog({ id: 3 }), hog({ id: 2, nest })])).toEqual([
      [2],
      [4],
      [1],
      [3],
    ]);
  });

  it('puts hoglets right after their own mother', () => {
    const hogs = [
      hog({ id: 1, nest }),
      hog({ id: 2, nest }),
      hog({ id: 3, nest }),
      hog({ id: 6, nest, hoglet: true, mother: 1 }),
      hog({ id: 5, nest, hoglet: true, mother: 2 }),
      hog({ id: 4, nest, hoglet: true, mother: 1 }),
    ];
    expect(ids(hogs)).toEqual([[1, 4, 6], [2, 5], [3]]);
  });

  it('keeps grown young and hoglets without a mother on their own', () => {
    expect(
      ids([hog({ id: 1, nest }), hog({ id: 2, mother: 1 }), hog({ id: 3, nest, hoglet: true, mother: 99 })]),
    ).toEqual([[1], [3], [2]]);
  });

  it('lists everyone once, even if an imported file names a hoglet as the mother', () => {
    const hogs = [
      hog({ id: 1, nest }),
      hog({ id: 2, nest, hoglet: true, mother: 1 }),
      hog({ id: 3, nest, hoglet: true, mother: 2 }),
      hog({ id: 4, nest, hoglet: true, mother: 4 }),
    ];
    expect(ids(hogs)).toEqual([[1, 2], [3], [4]]);
  });

  it('leaves the given list as it is', () => {
    const hogs = [hog({ id: 2 }), hog({ id: 1 })];
    hogGroups(hogs);
    expect(hogs.map((r) => r.id)).toEqual([2, 1]);
  });
});

describe('needsHtml', () => {
  it('shows full bars for a hedgehog that needs nothing, and empty ones for great need', () => {
    expect(needsHtml(0, 0)).toMatch(/need0" style="width:100%".*full.*need0" style="width:100%".*fine/s);
    expect(needsHtml(0.9, 1)).toMatch(/need2" style="width:10%".*very hungry.*need2" style="width:0%".*very thirsty/s);
  });

  it('leaves out the food by day', () => {
    expect(needsHtml(null, 0.7)).not.toMatch(/full|hungry/);
  });
});

describe('outInOrder', () => {
  const order = (out: string[], before: string[]) => outInOrder(['a', 'b', 'c', 'd'], (b) => out.includes(b), before);

  it('adds newcomers at the end and closes the gap of those who left', () => {
    expect(order(['c'], [])).toEqual(['c']);
    expect(order(['a', 'c'], ['c'])).toEqual(['c', 'a']);
    expect(order(['a', 'b', 'd'], ['c', 'a'])).toEqual(['a', 'b', 'd']);
  });

  it('puts one that comes back at the end again', () => {
    expect(order(['a', 'c'], order(['a'], ['c', 'a']))).toEqual(['a', 'c']);
  });
});

describe('statusTonight', () => {
  const actor = (over: Partial<Actor>): Actor => ({ rec: hog(), state: 'eat', rescued: null, ...over }) as Actor;

  it('tells what a hedgehog does, or where it is instead', () => {
    const m = en.hogs;
    expect(statusTonight(hog(), actor({}), [])).toBe(en.states.eat);
    expect(statusTonight(hog(), undefined, [])).toBe(m.elsewhere);
    expect(statusTonight(hog({ awayNights: 2 }), undefined, [])).toBe(m.atCentre({ nights: 2 }));
    expect(statusTonight(hog(), actor({ state: 'gone', rescued: 'pond' }), [])).toBe(
      m.atCentre({ nights: RESCUE_NIGHTS }),
    );
    expect(statusTonight(hog(), actor({ state: 'gone', rescued: 'sick' }), [])).toBe(
      m.atCentre({ nights: 2 * RESCUE_NIGHTS }),
    );
  });
});
