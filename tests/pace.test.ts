// How often the game is drawn on different screens.
import { describe, expect, it } from 'vitest';
import { frameDue } from '../src/ui/pace';

const SCREENS = [60, 75, 90, 100, 120, 144, 165, 240];

/** Frames in ten seconds, per second, on a screen with that many pictures per second. */
function framesPerSecond(hz: number, focused: boolean): number {
  let last = 0;
  let frames = 0;
  for (let i = 1; i <= hz * 10; i++) {
    const now = (i * 1000) / hz;
    if (!frameDue(now - last, focused)) continue;
    last = now;
    frames++;
  }
  return frames / 10;
}

describe('the pace of drawing', () => {
  it('is about 30 frames per second on every screen', () => {
    for (const hz of [60, 90, 120]) expect(framesPerSecond(hz, true)).toBeCloseTo(30, 0);
    for (const hz of SCREENS) {
      const fps = framesPerSecond(hz, true);
      expect(fps).toBeGreaterThanOrEqual(25);
      expect(fps).toBeLessThan(35);
    }
  });

  it('copes with calls that come a little early or late', () => {
    expect(frameDue(1000 / 30 - 2, true)).toBe(true);
    expect(frameDue(1000 / 60 + 2, true)).toBe(false);
  });

  it('is slow without the focus, but never so slow that the game loses time', () => {
    for (const hz of SCREENS) {
      const fps = framesPerSecond(hz, false);
      expect(fps).toBeLessThanOrEqual(16.5);
      expect(fps).toBeGreaterThan(10); // MainLoop simulates at most 0.1 s at once
    }
  });
});
