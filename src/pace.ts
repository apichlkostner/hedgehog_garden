// How often the game is drawn. The browser calls once per picture of the screen; here some of these calls are left out.

/**
 * The shortest time between two frames, in milliseconds. Only whole pictures of the screen can be left out, so this is
 * less than 1000 / 60: screens of 60 to 90 Hz keep their own pace, also when a call comes a little early, 120 Hz
 * becomes 60 and 144 Hz becomes 72.
 */
const IN_FRONT = 10.5;
/** About 15 per second. Must stay well below the 100 ms that frame() in main.ts simulates at most, or the game slows down. */
const BEHIND = 62;

/** Whether it is time for the next frame. `inFront`: the player is using this window and not another one. */
export const frameDue = (sinceLast: number, inFront: boolean): boolean => sinceLast >= (inFront ? IN_FRONT : BEHIND);
