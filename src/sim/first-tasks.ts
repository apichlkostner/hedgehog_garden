// The tasks for the first days in a garden. The garden itself shows which are done; only that all of them were is saved.
import { def, hasDealtWithDanger, insectCapacity, nestSites } from '../model/garden';
import { type Msg, msg } from '../model/messages';
import type { GameState, TileType } from '../model/types';

/** Habitat that the player builds for the insects. Without the shrubs, since a new garden has some already. */
const isNewHabitat = (type: TileType): boolean => type !== 'shrub' && insectCapacity(type) > 0;

/** In the order of the list. */
const TASKS = {
  insects: ({ garden }) => garden.tiles.some(({ type }) => isNewHabitat(type)),
  water: ({ garden }) => garden.tiles.some(({ type }) => def(type).water),
  nest: ({ garden }) => nestSites(garden).length > 0,
  danger: ({ garden }) => hasDealtWithDanger(garden),
  night: ({ night }) => night > 0,
  resident: ({ hedgehogs }) => hedgehogs.some(({ nest }) => nest !== null),
} satisfies Record<string, (game: GameState) => boolean>;

export type FirstTask = keyof typeof TASKS;

const TASK_NAMES = Object.keys(TASKS) as FirstTask[]; // the keys of this very object

/** Whether all tasks are done at the moment. */
export const allTasksDone = (game: GameState): boolean => TASK_NAMES.every((task) => TASKS[task](game));

/** Whether the list is gone for good: all tasks were done once, or the first year is over. */
const areFirstTasksOver = ({ firstTasksDone, year }: GameState): boolean => firstTasksDone || year > 1;

/** The tasks and which of them are done. Empty once they are over. */
export function firstTasks(game: GameState): { task: FirstTask; done: boolean }[] {
  if (areFirstTasksOver(game)) return [];
  return TASK_NAMES.map((task) => ({ task, done: TASKS[task](game) }));
}

/** After every change by day and after every night: closes the list for good once all is done, and says so that one time. */
export function finishFirstTasks(game: GameState): Msg | null {
  if (areFirstTasksOver(game) || !allTasksDone(game)) return null;
  game.firstTasksDone = true;
  return msg('firstTasksDone', {});
}
