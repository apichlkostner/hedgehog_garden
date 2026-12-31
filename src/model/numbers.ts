// Small calculations that several parts of the simulation need.

export const clamp = (value: number, least: number, most: number): number => Math.max(least, Math.min(most, value));

/** A random number in a range, given as its least and most. */
export const between = ([least, most]: readonly number[]): number => least + Math.random() * (most - least);

/** A copy in random order. */
export function shuffle<T>(list: readonly T[]): T[] {
  const shuffled = [...list];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
}
