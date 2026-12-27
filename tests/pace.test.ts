// How often the game is drawn on different screens.
import { describe, expect, it } from 'vitest';
import { frameDue } from '../src/pace';

/** Frames in ten seconds, per second, on a screen with that many pictures per second. */
function framesPerSecond(hz: number, inFront: boolean): number {
  let last = 0, frames = 0;
  for (let i = 1; i <= hz * 10; i++) {
    const now = (i * 1000) / hz;
    if (!frameDue(now - last, inFront)) continue;
    last = now;
    frames++;
  }
  return frames / 10;
}

describe('the pace of drawing', () => {
  it('leaves screens of 60 to 100 Hz alone and slows faster ones down', () => {
    for (const hz of [60, 75, 90, 100]) expect(framesPerSecond(hz, true)).toBe(hz);
    expect(framesPerSecond(120, true)).toBe(60);
    expect(framesPerSecond(144, true)).toBe(72);
  });

  it('copes with calls that come a little early or late', () => {
    for (const hz of [60, 90, 100]) expect(frameDue(1000 / hz - 0.6, true)).toBe(true);
    expect(frameDue(1000 / 120 + 0.6, true)).toBe(false);
  });

  it('is slow behind another window, but never so slow that the game loses time', () => {
    for (const hz of [60, 75, 90, 100, 120, 144]) {
      const fps = framesPerSecond(hz, false);
      expect(fps).toBeLessThanOrEqual(16.5);
      expect(fps).toBeGreaterThan(10); // frame() simulates at most 0.1 s at once
    }
  });
});
