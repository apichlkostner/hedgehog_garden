// The list of tasks at the start of a garden.
import { expect, it } from 'vitest';
import { clearAway, fix, placeItem, removeItem } from '../src/model/garden';
import type { GameState, ItemType } from '../src/model/types';
import { type FirstTask, finishFirstTasks, firstTasks } from '../src/sim/first-tasks';
import { endNight, newGame } from '../src/sim/game';
import { parseGame } from '../src/sim/old-saves';
import { exportText, parseImport } from '../src/sim/saves';
import { fakeNight, hog, plainGame } from './helpers';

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

it.each([
  ['one of the two heaps of pellets', 9, 6],
  ['the snap trap', 10, 1],
  ['the rat poison', 1, 14],
])('counts a danger that was cleared away: %s', (_what, x, y) => {
  const game = newGame();
  clearAway(game.garden, x, y);
  expect(doneIn(game)).toEqual(['danger']);
});

it('counts a danger that was made safe, also the ramp of a pond', () => {
  const game = newGame();
  fix(game.garden, 13, 1); // the light well
  expect(doneIn(game)).toEqual(['danger']);
  const withPond = gameWith('pond');
  fix(withPond.garden, 5, 10);
  expect(doneIn(withPond)).toEqual(['water', 'danger']);
});

it('asks for no danger in an old garden without a house', () => {
  expect(doneIn(plainGame())).toEqual(['danger']);
});

it('counts the first night and the first resident', () => {
  const game = { ...newGame(), night: 1, hedgehogs: [hog({ nest: '5,10' })] };
  expect(doneIn(game)).toEqual(['night', 'resident']);
});

/** A new garden in which only the danger is left to deal with. */
const nearlyDone = (): GameState => ({
  ...gameWith('leaves', 'water'),
  night: 1,
  hedgehogs: [hog({ nest: '5,10' })],
});

it('says once that all is done, and the list stays away', () => {
  const game = nearlyDone();
  expect(finishFirstTasks(game)).toBeNull();
  clearAway(game.garden, 10, 1);
  expect(finishFirstTasks(game)?.key).toBe('firstTasksDone');
  removeItem(game.garden, 6, 10); // the water
  expect(firstTasks(game)).toEqual([]);
  placeItem(game.garden, 6, 10, 'water');
  expect(finishFirstTasks(game)).toBeNull();
});

it('says it in the morning if the night brought the last one', () => {
  const game = { ...nearlyDone(), night: 0 };
  clearAway(game.garden, 10, 1);
  expect(endNight(game, fakeNight([])).lines.map(({ key }) => key)).toContain('firstTasksDone');
});

it('ends with the first year, without a message', () => {
  const game = { ...nearlyDone(), year: 2 };
  clearAway(game.garden, 10, 1);
  expect(firstTasks(game)).toEqual([]);
  expect(finishFirstTasks(game)).toBeNull();
});

it('keeps the end in the save, and looks at the garden in a save from before', () => {
  const game = nearlyDone();
  const load = (saved: Partial<GameState>): GameState => parseGame(JSON.stringify(saved))!;
  expect(load({ ...game, firstTasksDone: true }).firstTasksDone).toBe(true);
  const { firstTasksDone: _, ...old } = game;
  expect(load(old).firstTasksDone).toBe(false);
  clearAway(game.garden, 10, 1);
  expect(load(old).firstTasksDone).toBe(true);
  expect(load({ ...old, garden: newGame().garden, year: 2 }).firstTasksDone).toBe(true);
});

it('refuses a file in which the end is no yes or no', () => {
  const game = { ...newGame(), firstTasksDone: 'yes' as never };
  expect(parseImport(exportText(game))).toBeNull();
});
