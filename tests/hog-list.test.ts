// The order of the hedgehogs in the list, and who belongs to a family.
import { describe, expect, it } from 'vitest';
import { hogGroups } from '../src/hedgehog';
import { hog } from './helpers';

const ids = (hogs: Parameters<typeof hogGroups>[0]): number[][] => hogGroups(hogs).map((g) => g.map((r) => r.id));
const nest = '8,14';

describe('hogGroups', () => {
  it('puts residents before visitors, each in the order they came', () => {
    expect(ids([hog({ id: 4, nest }), hog({ id: 1 }), hog({ id: 3 }), hog({ id: 2, nest })])).toEqual([[2], [4], [1], [3]]);
  });

  it('puts hoglets right after their own mother', () => {
    const hogs = [
      hog({ id: 1, nest }), hog({ id: 2, nest }), hog({ id: 3, nest }),
      hog({ id: 6, nest, hoglet: true, mother: 1 }), hog({ id: 5, nest, hoglet: true, mother: 2 }),
      hog({ id: 4, nest, hoglet: true, mother: 1 }),
    ];
    expect(ids(hogs)).toEqual([[1, 4, 6], [2, 5], [3]]);
  });

  it('keeps grown young and hoglets without a mother on their own', () => {
    expect(ids([hog({ id: 1, nest }), hog({ id: 2, mother: 1 }), hog({ id: 3, nest, hoglet: true, mother: 99 })]))
      .toEqual([[1], [3], [2]]);
  });

  it('leaves the given list as it is', () => {
    const hogs = [hog({ id: 2 }), hog({ id: 1 })];
    hogGroups(hogs);
    expect(hogs.map((r) => r.id)).toEqual([2, 1]);
  });
});
