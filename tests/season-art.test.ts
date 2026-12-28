// The look of the garden through the year.
import { describe, expect, it } from 'vitest';
import { SEASON_MONTHS } from '../src/sim/game';
import { MONTH_LOOKS, WINTER_LOOK } from '../src/art/season-art';

describe('the looks of the seasons', () => {
  it('has one for every month', () => {
    expect(MONTH_LOOKS).toHaveLength(SEASON_MONTHS);
  });

  it('has flowers and butterflies in summer, and neither in November or winter', () => {
    const [july, november] = [MONTH_LOOKS[3], MONTH_LOOKS[7]];
    expect(july.plants).not.toContain(null);
    expect(july.butterflies).toBeGreaterThan(0);
    for (const cold of [november, WINTER_LOOK]) {
      expect(cold.plants.every((p) => !p)).toBe(true);
      expect([cold.butterflies, cold.fireflies]).toEqual([0, 0]);
    }
  });

  it('has fallen leaves only in autumn, and snow only in winter', () => {
    expect(MONTH_LOOKS.map((l) => l.fallen > 0)).toEqual([false, false, false, false, false, true, true, true]);
    expect(MONTH_LOOKS.every((l) => l.white < 0.5 && !l.ice)).toBe(true);
    expect(WINTER_LOOK.white).toBe(1);
  });
});
