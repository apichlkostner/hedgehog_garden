// The tasks for the first days in a garden. Nothing about them is saved: the garden itself shows what is done.
import { def, findTiles, houseDangers, nestSites } from '../model/garden';
import type { GameState, ItemType, TileType } from '../model/types';

/** Habitat that the player builds for the insects. Without the shrubs, since a new garden has some already. */
const INSECT_HABITAT: readonly TileType[] = ['logs', 'leaves', 'compost', 'flowers'] satisfies ItemType[];

/** In the order of the list. */
const TASKS = {
  insects: ({ garden }) => findTiles(garden, ({ type }) => INSECT_HABITAT.includes(type)).length > 0,
  water: ({ garden }) => findTiles(garden, ({ type }) => !!def(type).water).length > 0,
  nest: ({ garden }) => nestSites(garden).length > 0,
  danger({ garden }) {
    const dangers = houseDangers(garden);
    return dangers === null || dangers.done > 0; // old gardens have no house, and nothing to deal with
  },
  night: ({ night }) => night > 0,
  resident: ({ hedgehogs }) => hedgehogs.some(({ nest }) => nest !== null),
} satisfies Record<string, (game: GameState) => boolean>;

export type FirstTask = keyof typeof TASKS;

/** The tasks and which of them are done. Empty once all are, and after the first year. */
export function firstTasks(game: GameState): { task: FirstTask; done: boolean }[] {
  if (game.year > 1) return [];
  const names = Object.keys(TASKS) as FirstTask[]; // the keys of this very object
  const tasks = names.map((task) => ({ task, done: TASKS[task](game) }));
  return tasks.every(({ done }) => done) ? [] : tasks;
}
