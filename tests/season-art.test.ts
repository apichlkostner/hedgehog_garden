// The look of the garden through the year.
import { describe, expect, it } from 'vitest';
import { SEASON_MONTHS } from '../src/sim/calendar';
import { type Ctx, rng } from '../src/art/draw';
import { drawFlowers } from '../src/art/flowers-art';
import { MONTH_LOOKS, type SeasonLook, THAW_LOOK, WINTER_LOOK } from '../src/art/season-art';

describe('the looks of the seasons', () => {
  it('has one for every month', () => {
    expect(MONTH_LOOKS).toHaveLength(SEASON_MONTHS);
  });

  it('has flowers and butterflies in summer, and neither in November or winter', () => {
    const [july, november] = [MONTH_LOOKS[3], MONTH_LOOKS[7]];
    expect(july.plants).not.toContain(null);
    expect(july.butterflies).toBeGreaterThan(0);
    for (const cold of [november, WINTER_LOOK]) {
      expect(cold.plants.every((p) => !p || p.endsWith('Seeds'))).toBe(true);
      expect([cold.butterflies, cold.fireflies]).toEqual([0, 0]);
    }
  });

  it('has other flowers in every month, and dry stems from summer through the winter', () => {
    const beds = [THAW_LOOK, ...MONTH_LOOKS].map((l) => l.plants);
    expect(new Set(beds.map((b) => b.join())).size).toBe(beds.length);
    expect(beds.map((b) => b.some((p) => p?.endsWith('Seeds')))).toEqual([
      false,
      false,
      false,
      false,
      true,
      true,
      true,
      true,
      true,
    ]);
    expect(WINTER_LOOK.plants.some((p) => p?.endsWith('Seeds'))).toBe(true);
    expect(beds.flat()).not.toContain(undefined); // a line of the table that is too short
  });

  it('keeps the dry stems in their place when the snow falls', () => {
    const stems = (look: SeasonLook): number[][] => {
      const lines: number[][] = [];
      const ctx: Record<string, unknown> = { createRadialGradient: () => ({ addColorStop: () => {} }) };
      for (const name of ['beginPath', 'ellipse', 'fill', 'stroke', 'quadraticCurveTo']) ctx[name] = () => {};
      ctx.moveTo = ctx.lineTo = (x: number, y: number) => {
        if (ctx.lineWidth === 0.7) lines.push([x, y]);
      };
      drawFlowers(ctx as unknown as Ctx, 0, 0, rng(0.37), look);
      return lines;
    };
    const november = stems(MONTH_LOOKS[7]);
    expect(november.length).toBeGreaterThan(0);
    expect(stems(WINTER_LOOK)).toEqual(november);
  });

  it('has fallen leaves only in autumn, and snow only in winter', () => {
    expect(MONTH_LOOKS.map((l) => l.fallen > 0)).toEqual([false, false, false, false, false, true, true, true]);
    expect(MONTH_LOOKS.every((l) => l.white < 0.5 && !l.ice)).toBe(true);
    expect(WINTER_LOOK.white).toBe(1);
  });
});
