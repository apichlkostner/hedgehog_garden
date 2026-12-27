// How often the game is drawn on different screens.
import { describe, expect, it } from 'vitest';
import { type Pace, frameDue } from '../src/pace';

/** Frames in ten seconds, per second, on a screen with that many pictures per second. */
function framesPerSecond(hz: number, pace: Pace): number {
  let last = 0, frames = 0;
  for (let i = 1; i <= hz * 10; i++) {
    const now = (i * 1000) / hz;
    if (!frameDue(now - last, pace)) continue;
    last = now;
    frames++;
  }
  return frames / 10;
}

describe('the pace of drawing', () => {
  it('leaves screens of 60 to 100 Hz alone and slows faster ones down', () => {
    for (const hz of [60, 75, 90, 100]) expect(framesPerSecond(hz, 'full')).toBe(hz);
    expect(framesPerSecond(120, 'full')).toBe(60);
    expect(framesPerSecond(144, 'full')).toBe(72);
  });

  it('copes with calls that come a little early or late', () => {
    for (const hz of [60, 90, 100]) expect(frameDue(1000 / hz - 0.6, 'full')).toBe(true);
    expect(frameDue(1000 / 120 + 0.6, 'full')).toBe(false);
  });

  it('is about half as fast by day', () => {
    for (const hz of [60, 90, 120]) expect(framesPerSecond(hz, 'half')).toBeCloseTo(30, 0);
    for (const hz of [75, 100, 144, 165, 240]) {
      const fps = framesPerSecond(hz, 'half');
      expect(fps).toBeGreaterThanOrEqual(25);
      expect(fps).toBeLessThan(35);
    }
  });

  it('is slow behind another window, but never so slow that the game loses time', () => {
    for (const hz of [60, 75, 90, 100, 120, 144]) {
      const fps = framesPerSecond(hz, 'low');
      expect(fps).toBeLessThanOrEqual(16.5);
      expect(fps).toBeGreaterThan(10); // frame() simulates at most 0.1 s at once
    }
  });
});
