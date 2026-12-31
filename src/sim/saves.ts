// The player's gardens in localStorage: a list of them, and one entry per garden.
// Also turns a garden into the text of a file and back.
import { MAX_DRY_NIGHTS, WEATHERS, SEASON_NIGHTS } from './calendar';
import { newGame } from './game';
import { parseGame } from './old-saves';
import { DANGERS, H, W, def, insectCapacity, isTileType, parseKey, tileAt } from '../model/garden';
import { FRAME_SPREAD, MAX_WEIGHT, MIN_WEIGHT } from '../model/hedgehog';
import type { GameState } from '../model/types';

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
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  } // storage disabled
}

/** False if the storage is full or disabled. */
function write(key: string, text: string): boolean {
  try {
    localStorage.setItem(key, text);
    return true;
  } catch {
    return false;
  }
}

function erase(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    /* storage disabled */
  }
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
  } catch {
    return null;
  }
}

/** Without a list, look for the gardens themselves: a save from before the list, or the list got lost. */
function findGardens(): GardenList {
  const ids: number[] = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const match = localStorage.key(i)!.match(new RegExp(`^${GARDEN_KEY}(?:-(\\d+))?$`));
      if (match) ids.push(Number(match[1] ?? 1));
    }
  } catch {
    /* storage disabled */
  }
  ids.sort((a, b) => a - b);
  return { current: ids[0] ?? 0, nextId: Math.max(0, ...ids) + 1, gardens: ids.map((id) => ({ id })) };
}

const writeList = (list: GardenList): boolean => write(LIST_KEY, JSON.stringify(list));

/** Null if the garden does not exist or can't be read. */
export function readGarden(id: number): GameState | null {
  const text = read(gardenKey(id));
  return text === null ? null : parseGame(text);
}

/** Whether the garden is still in the list. Another tab may have deleted it. */
export const hasGarden = (id: number): boolean => readList().gardens.some((g) => g.id === id);

/** False if it was not saved: the storage is full, or the garden was deleted in another tab. */
export function saveGarden(id: number, game: GameState): boolean {
  return hasGarden(id) && write(gardenKey(id), JSON.stringify(game));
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
export interface OpenGarden {
  id: number | null;
  game: GameState;
}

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

// ---------------------------------------------------------------- files

const APP = 'hedgehog-garden';

/** A garden as the text of a file. Not for the live game during a night, which changes it. */
export const exportText = (game: GameState, name?: string): string => JSON.stringify({ app: APP, name, game });

/**
 * Reads an exported file, or returns null if it isn't one. The file may come from anybody. Names and log
 * texts end up in innerHTML, so the characters that make HTML are removed from every text in the game.
 * The garden's own name keeps them, so show it only through textContent.
 */
export function parseImport(text: string): { name?: string; game: GameState } | null {
  try {
    const file = JSON.parse(text);
    if (file?.app !== APP) return null;
    const game = parseGame(JSON.stringify(file.game, (_, v) => (typeof v === 'string' ? v.replace(/[<>&"]/g, '') : v)));
    if (!game || !isSound(game)) return null;
    // Clamped, not refused: the capacity may be smaller now than in the version that wrote the file.
    for (const t of game.garden.tiles) if (t.insects) t.insects = Math.min(t.insects, insectCapacity(t.type));
    // The garden's name is only ever set as textContent, so it may stay as it is.
    const name = typeof file.name === 'string' ? file.name.trim().slice(0, 60) : '';
    return { name: name || undefined, game };
  } catch {
    return null;
  }
}

/** No count in a game comes near this, and counting on from here is still exact. */
const MAX_COUNT = 1e9;

/** Whether a game from a file has the shape and the ranges the rest of the code relies on: a huge number can freeze the night. */
function isSound(g: GameState): boolean {
  const { garden } = g;
  const within = (v: unknown, min: number, max: number): boolean => typeof v === 'number' && v >= min && v <= max;
  const count = (v: unknown): boolean => Number.isInteger(v) && within(v, 0, MAX_COUNT);
  const flag = (v: unknown): boolean => typeof v === 'boolean';
  return (
    garden.w === W &&
    garden.h === H &&
    garden.tiles.length === W * H &&
    garden.tiles.every(
      (t) =>
        isTileType(t.type) &&
        within(t.seed, 0, 1) &&
        (t.fixed === undefined || flag(t.fixed)) &&
        (t.insects === undefined || within(t.insects, 0, Infinity)) &&
        (t.portions === undefined || count(t.portions)) &&
        (t.dirt === undefined || within(t.dirt, 0, 1)),
    ) &&
    [g.coins, g.night, g.year, g.nextId].every(count) &&
    g.night < SEASON_NIGHTS &&
    within(g.temperature, -50, 50) &&
    WEATHERS.includes(g.weather) &&
    count(g.dryNights) &&
    g.dryNights <= MAX_DRY_NIGHTS &&
    Array.isArray(g.knownAccidents) &&
    g.knownAccidents.every((d) => DANGERS.includes(d)) &&
    new Set(g.knownAccidents).size === g.knownAccidents.length &&
    new Set(g.hedgehogs.map((r) => r.id)).size === g.hedgehogs.length &&
    g.hedgehogs.every(
      (r) =>
        [r.id, r.visits, r.firstSeen, r.awayNights, r.winters].every(count) &&
        r.id < g.nextId &&
        typeof r.name === 'string' &&
        (r.sex === 'f' || r.sex === 'm') &&
        within(r.weight, MIN_WEIGHT, MAX_WEIGHT) &&
        within(r.worms, 0, 1) &&
        within(r.germs, 0, 1) &&
        within(r.thirst, 0, 1) &&
        within(r.frame, 1 - FRAME_SPREAD, 1 + FRAME_SPREAD) &&
        [r.hoglet, r.hadLitter].every(flag) &&
        (r.mother === null || count(r.mother)) &&
        (r.nest === null || !!def(tileAt(garden, ...parseKey(r.nest))!.type).nest),
    ) &&
    Array.isArray(g.log) &&
    g.log.every((e) => typeof e === 'object' && e !== null)
  );
}
