// The tasks for the first days in a garden. The garden itself shows which are done; only that all of them were is saved.
import { def, findTiles, houseDangers, nestSites } from '../model/garden';
import { type Msg, msg } from '../model/messages';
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

const TASK_NAMES = Object.keys(TASKS) as FirstTask[]; // the keys of this very object

/** Whether all tasks are done at the moment. */
export const allTasksDone = (game: GameState): boolean => TASK_NAMES.every((task) => TASKS[task](game));

/** The tasks and which of them are done. Empty once all were done, and after the first year. */
export function firstTasks(game: GameState): { task: FirstTask; done: boolean }[] {
  if (game.firstTasksDone || game.year > 1) return [];
  return TASK_NAMES.map((task) => ({ task, done: TASKS[task](game) }));
}

/** After every change by day and after every night: closes the list for good once all is done, and says so that one time. */
export function finishFirstTasks(game: GameState): Msg | null {
  if (game.firstTasksDone || game.year > 1 || !allTasksDone(game)) return null;
  game.firstTasksDone = true;
  return msg('firstTasksDone', {});
}
