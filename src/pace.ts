// How often the game is drawn. The browser calls once per picture of the screen; here some of these calls are left out.

/**
 * The shortest time between two frames, in milliseconds. Only whole pictures of the screen can be left out, so this is
 * less than 1000 / 60: screens of 60 to 100 Hz keep their own pace, 120 Hz becomes 60 and 144 Hz becomes 72. It lies
 * between the 8.3 ms of 120 Hz and the 10 ms of 100 Hz, with room for calls that come a little early or late.
 */
const IN_FRONT = 9.3;
/** About 15 per second. Must stay well below the 100 ms that frame() in main.ts simulates at most, or the game slows down. */
const BEHIND = 62;

/**
 * Whether it is time for the next frame. `inFront`: the page has the focus. It hasn't while the player uses another
 * window, but also while they type in the browser's address bar.
 */
export const frameDue = (sinceLast: number, inFront: boolean): boolean => sinceLast >= (inFront ? IN_FRONT : BEHIND);
