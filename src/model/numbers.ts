// Small calculations that several parts of the simulation need.

export const clamp = (value: number, least: number, most: number): number => Math.max(least, Math.min(most, value));

/** A random number in a range, given as its least and most. */
export const between = ([least, most]: readonly number[]): number => least + Math.random() * (most - least);
