// Small calculations that several parts of the simulation need.

export const clamp = (value: number, least: number, most: number): number => Math.max(least, Math.min(most, value));

/** A random number in a range, given as its least and most. */
export const between = ([least, most]: readonly number[]): number => least + Math.random() * (most - least);

export const pick = <T>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)];

/** A number from 0 to below 1 for each id, always the same one. Those of ids in a row are spread evenly. */
export const scatter = (id: number): number => (id * 0.618034) % 1;

/** A copy in random order. */
export function shuffle<T>(list: readonly T[]): T[] {
  const shuffled = [...list];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
}
