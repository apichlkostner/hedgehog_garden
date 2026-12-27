// How often the game is drawn. The browser calls once per picture of the screen; here some of these calls are left out.

/**
 * `full`: about 60 frames per second, at night and in the winter, when there is much to watch. `half`: about 30, by day.
 * `low`: about 15, while the page doesn't have the focus.
 */
export type Pace = 'full' | 'half' | 'low';

/**
 * The shortest time between two frames, in milliseconds. Only whole pictures of the screen can be left out, so each is
 * a little less than the time meant, with room for calls that come a little early or late.
 */
const LEAST: Record<Pace, number> = {
  // Between the 8.3 ms of 120 Hz, which becomes 60, and the 10 ms of 100 Hz, which stays. 144 Hz becomes 72.
  full: 9.3,
  half: 28.5,
  // Must stay well below the 100 ms that frame() in main.ts simulates at most, or the game slows down.
  low: 62,
};

/** Whether it is time for the next frame. */
export const frameDue = (sinceLast: number, pace: Pace): boolean => sinceLast >= LEAST[pace];
