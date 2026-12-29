// The light of the 3D view, as a function of time and weather.
import { type Sky, lightOf } from '../src/art3d/light3d';
import { describe, expect, it, vi } from 'vitest';
import { DAWN } from '../src/sim/night';
import { DUSK } from '../src/art/render';

vi.stubGlobal('document', { createElement: () => ({ getContext: () => null }) });

const sky = (options: Partial<Sky> = {}): Sky => ({ phase: null, dark: null, white: 0, clouds: 0, ...options });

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
});
