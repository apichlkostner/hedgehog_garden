// The list of tasks at the start of a garden.
import { expect, it } from 'vitest';
import { clearAway, placeItem } from '../src/model/garden';
import type { GameState, ItemType } from '../src/model/types';
import { type FirstTask, firstTasks } from '../src/sim/first-tasks';
import { newGame } from '../src/sim/game';
import { hog, plainGame } from './helpers';

const doneIn = (game: GameState): FirstTask[] =>
  firstTasks(game)
    .filter(({ done }) => done)
    .map(({ task }) => task);

function gameWith(...items: ItemType[]): GameState {
  const game = newGame();
  items.forEach((item, i) => placeItem(game.garden, 5 + i, 10, item));
  return game;
}

it('has everything still to do in a new garden, in spite of its shrubs and its hole', () => {
  expect(firstTasks(newGame())).toHaveLength(6);
  expect(doneIn(newGame())).toEqual([]);
});

it.each<[ItemType, FirstTask[]]>([
  ['logs', ['insects']],
  ['leaves', ['insects', 'nest']],
  ['shrub', []],
  ['water', ['water']],
  ['pond', ['water']],
  ['house', ['nest']],
])('knows what %s is good for', (item, tasks) => {
  expect(doneIn(gameWith(item))).toEqual(tasks);
});

it('counts a danger that was cleared away', () => {
  const game = newGame();
  clearAway(game.garden, 10, 1); // the snap trap
  expect(doneIn(game)).toEqual(['danger']);
});

it('asks for no danger in an old garden without a house', () => {
  expect(doneIn(plainGame())).toEqual(['danger']);
});

it('counts the first night and the first resident', () => {
  const game = { ...newGame(), night: 1, hedgehogs: [hog({ nest: '5,10' })] };
  expect(doneIn(game)).toEqual(['night', 'resident']);
});

it('is over once all is done, or the first year is', () => {
  const game = { ...gameWith('leaves', 'water'), night: 1, hedgehogs: [hog({ nest: '5,10' })] };
  expect(firstTasks(game)).toHaveLength(6);
  clearAway(game.garden, 10, 1);
  expect(firstTasks(game)).toEqual([]);
  expect(firstTasks({ ...newGame(), year: 2 })).toEqual([]);
});
