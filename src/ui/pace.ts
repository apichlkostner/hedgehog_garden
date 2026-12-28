// How often the game is drawn. The browser calls once per picture of the screen; here some of these calls are left out.

/**
 * The shortest time between two frames, in milliseconds, for about 30 per second. Only whole pictures of the screen can
 * be left out, so it is a little less than 1000 / 30, with room for calls that come a little early.
 */
const FOCUSED = 28.5;
/** About 15 per second. Must stay well below the 100 ms that frame() in main.ts simulates at most, or the game slows down. */
const UNFOCUSED = 62;

/**
 * Whether it is time for the next frame. The page has no focus while the player uses another window, but also while they
 * type in the browser's address bar.
 */
export const frameDue = (sinceLast: number, focused: boolean): boolean => sinceLast >= (focused ? FOCUSED : UNFOCUSED);
