// The main loop without a browser: what goes on while the game is paused.
import { afterEach, expect, it, vi } from 'vitest';
import { newGame } from '../src/sim/game';
import { Night } from '../src/sim/night';
import { MainLoop } from '../src/ui/main-loop';
import { Session } from '../src/ui/session';

afterEach(() => {
  vi.unstubAllGlobals();
});

/** Plays a night for a second with a mouse that stands still, and counts how often the tooltip is brought up to date. */
function tooltipUpdates({ frozen }: { frozen: boolean }): { updates: number; phase: number } {
  let frame: FrameRequestCallback = () => {};
  vi.stubGlobal('requestAnimationFrame', (next: FrameRequestCallback) => (frame = next));
  vi.stubGlobal('document', { querySelector: () => null, hasFocus: () => true });
  vi.stubGlobal('performance', { now: () => 0 });

  const session = new Session(newGame());
  session.night = new Night(session.game, () => {});
  session.frozen = frozen;
  const pointing = { pointer: {}, hover: null, update: vi.fn() };
  const nothing = { draw() {}, refreshNight() {}, update() {}, drawn() {}, finishNight() {}, finishWinter() {} };
  // Only what the loop uses of them.
  const fake = nothing as any;
  new MainLoop(session, fake, fake, pointing as any, fake, fake, fake).start();
  for (let time = 50; time <= 1000; time += 50) frame(time);
  return { updates: pointing.update.mock.calls.length, phase: session.night.phase };
}

it('keeps the tooltip up to date while the night is paused, since the camera may move', () => {
  const paused = tooltipUpdates({ frozen: true });
  const running = tooltipUpdates({ frozen: false });
  expect(paused.phase).toBe(0);
  expect(running.phase).toBeGreaterThan(0);
  expect(paused.updates).toBeGreaterThanOrEqual(3);
  expect(running.updates).toBeGreaterThanOrEqual(3);
});
