// The light of the 3D view, as a function of time and weather.
import { type Sky, lightOf } from '../src/art3d/light3d';
import { describe, expect, it, vi } from 'vitest';
import { DAWN } from '../src/sim/night';
import { SEASON_MONTHS } from '../src/sim/calendar';
import { DUSK } from '../src/art/looks';

vi.stubGlobal('document', { createElement: () => ({ getContext: () => null }) });

const sky = (options: Partial<Sky> = {}): Sky => ({
  month: 0,
  phase: null,
  dark: null,
  white: 0,
  clouds: 0,
  ...options,
});

describe('the light', () => {
  it('has no sun or moon at the moment when one takes the place of the other', () => {
    expect(lightOf(sky({ phase: DUSK / 2 })).strength).toBeCloseTo(0);
    expect(lightOf(sky({ phase: DAWN + (1 - DAWN) / 2 })).strength).toBeCloseTo(0);
    expect(lightOf(sky({ dark: 0.5 })).strength).toBeCloseTo(0);
  });

  it('is darker by night, in winter too, and under clouds', () => {
    const day = lightOf(sky());
    for (const darker of [sky({ phase: 0.5 }), sky({ dark: 1 }), sky({ clouds: 1 })]) {
      expect(lightOf(darker).strength).toBeLessThan(day.strength);
      expect(lightOf(darker).glow).toBeLessThan(day.glow);
    }
    expect(lightOf(sky({ dark: 0 }))).toEqual(day);
  });

  it('has a high sun in June and a low one in November, but no glaring lawn', () => {
    const suns = Array.from({ length: SEASON_MONTHS }, (_, month) => lightOf(sky({ month })));
    const heights = suns.map(({ from: [x, y, z] }) => y / Math.hypot(x, y, z));
    const onLawn = suns.map(({ strength }, i) => strength * heights[i]);
    expect(heights.indexOf(Math.max(...heights))).toBe(2);
    expect(heights.indexOf(Math.min(...heights))).toBe(7);
    // It always comes from the front left, so that what faces the viewer isn't dark.
    for (const {
      from: [x, , z],
    } of suns) {
      expect(x).toBeLessThan(0);
      expect(z).toBeGreaterThan(0);
    }
    expect(Math.max(...onLawn)).toBeLessThan(onLawn[0] * 1.3);
    // The moon stands where it always does.
    expect(lightOf(sky({ month: 2, phase: 0.5 }))).toEqual(lightOf(sky({ month: 7, phase: 0.5 })));
  });
});
