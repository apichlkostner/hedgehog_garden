// The player's gardens in localStorage: a list of them, and one entry per garden.
import { newGame, parseGame } from './game';
import type { GameState } from './types';

const LIST_KEY = 'hedgehog-garden-saves';
/** Garden 1 has this key, which held the only save before there were several. Others append their id. */
const GARDEN_KEY = 'hedgehog-garden-save-v1';

export interface GardenEntry {
  id: number;
  /** Only if the player chose one. Otherwise the UI makes a name from the id. */
  name?: string;
}

export interface GardenList {
  /** The garden to open at the start. */
  current: number;
  /** Ids are never used twice: another tab may still have a deleted garden open. */
  nextId: number;
  gardens: GardenEntry[];
}

const gardenKey = (id: number): string => (id === 1 ? GARDEN_KEY : `${GARDEN_KEY}-${id}`);

function read(key: string): string | null {
  try { return localStorage.getItem(key); } catch { return null; } // storage disabled
}

/** False if the storage is full or disabled. */
function write(key: string, text: string): boolean {
  try { localStorage.setItem(key, text); return true; } catch { return false; }
}

function erase(key: string): void {
  try { localStorage.removeItem(key); } catch { /* storage disabled */ }
}

/** All gardens. Read again before every change, because another tab may have changed them. */
export function readList(): GardenList {
  const list = parseList(read(LIST_KEY)) ?? findGardens();
  if (list.gardens.length && !list.gardens.some((g) => g.id === list.current)) list.current = list.gardens[0].id;
  return list;
}

function parseList(text: string | null): GardenList | null {
  try {
    const list = JSON.parse(text ?? 'null') as GardenList | null;
    return list && Array.isArray(list.gardens) && Number.isInteger(list.nextId) ? list : null;
  } catch { return null; }
}

/** Without a list, look for the gardens themselves: a save from before the list, or the list got lost. */
function findGardens(): GardenList {
  const ids: number[] = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const match = localStorage.key(i)!.match(new RegExp(`^${GARDEN_KEY}(?:-(\\d+))?$`));
      if (match) ids.push(Number(match[1] ?? 1));
    }
  } catch { /* storage disabled */ }
  ids.sort((a, b) => a - b);
  return { current: ids[0] ?? 0, nextId: Math.max(0, ...ids) + 1, gardens: ids.map((id) => ({ id })) };
}

const writeList = (list: GardenList): boolean => write(LIST_KEY, JSON.stringify(list));

/** Null if the garden does not exist or can't be read. */
export function readGarden(id: number): GameState | null {
  const text = read(gardenKey(id));
  return text === null ? null : parseGame(text);
}

/** Saves a garden, unless it was deleted in another tab. */
export function saveGarden(id: number, game: GameState): void {
  if (readList().gardens.some((g) => g.id === id)) write(gardenKey(id), JSON.stringify(game));
}

/** Adds a garden to the list and returns its id, or null if it could not be stored. */
export function addGarden(game: GameState, name?: string): number | null {
  const list = readList();
  const id = list.nextId++;
  list.gardens.push({ id, name });
  if (write(gardenKey(id), JSON.stringify(game)) && writeList(list)) return id;
  erase(gardenKey(id));
  return null;
}

/** Copies a garden as it was last saved. Null if that failed. */
export function duplicateGarden(id: number, name: string): number | null {
  const game = readGarden(id);
  return game && addGarden(game, name);
}

/** An empty name brings back the one made from the id. */
export function renameGarden(id: number, name: string): void {
  const list = readList();
  const entry = list.gardens.find((g) => g.id === id);
  if (!entry) return;
  entry.name = name.trim() || undefined;
  writeList(list);
}

export function deleteGarden(id: number): void {
  const list = readList();
  list.gardens = list.gardens.filter((g) => g.id !== id);
  writeList(list);
  erase(gardenKey(id));
}

/** Remembers which garden to open at the next start. */
export function setCurrent(id: number): void {
  writeList({ ...readList(), current: id });
}

/** A garden that is being played. Without an id it can't be saved: storage disabled, or the demo. */
export interface OpenGarden { id: number | null; game: GameState }

/** The garden to start with. One that can't be read is left alone, and a new one opens next to it. */
export function openCurrent(): OpenGarden {
  const { current } = readList();
  const game = readGarden(current);
  return game ? { id: current, game } : openNew();
}

export function openNew(): OpenGarden {
  const game = newGame();
  const id = addGarden(game);
  if (id !== null) setCurrent(id);
  return { id, game };
}
