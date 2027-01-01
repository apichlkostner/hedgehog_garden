// The player's gardens in localStorage: a list of them, and one entry per garden.
// Also turns a garden into the text of a file and back.
import { DANGERS, H, W, def, insectCapacity, isTileType, parseKey, tileAt } from '../model/garden';
import { FRAME_SPREAD, MAX_WEIGHT, MIN_WEIGHT } from '../model/hedgehog';
import { QUIRKS, TRAITS } from '../model/character';
import type { DangerType, FormerHedgehog, GameState, Garden, HedgehogRecord, Tile } from '../model/types';
import { MAX_DRY_NIGHTS, SEASON_NIGHTS, WEATHERS } from './calendar';
import { newGame } from './game';
import { parseGame } from './old-saves';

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
    return null; // storage disabled
  }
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

function storageKeys(): string[] {
  try {
    return Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i) ?? '');
  } catch {
    return []; // storage disabled
  }
}

/** All gardens. Read again before every change, because another tab may have changed them. */
export function readList(): GardenList {
  const list = parseList(read(LIST_KEY)) ?? findGardens();
  if (list.gardens.length && !list.gardens.some(({ id }) => id === list.current)) list.current = list.gardens[0].id;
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
  const pattern = new RegExp(`^${GARDEN_KEY}(?:-(\\d+))?$`);
  const ids: number[] = [];
  for (const storageKey of storageKeys()) {
    const match = storageKey.match(pattern);
    if (match) ids.push(Number(match[1] ?? 1));
  }
  ids.sort((one, other) => one - other);
  return { current: ids[0] ?? 0, nextId: Math.max(0, ...ids) + 1, gardens: ids.map((id) => ({ id })) };
}

const writeList = (list: GardenList): boolean => write(LIST_KEY, JSON.stringify(list));

/** Null if the garden does not exist or can't be read. */
export function readGarden(id: number): GameState | null {
  const text = read(gardenKey(id));
  return text === null ? null : parseGame(text);
}

/** Whether the garden is still in the list. Another tab may have deleted it. */
export const hasGarden = (id: number): boolean => readList().gardens.some((entry) => entry.id === id);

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
  const entry = list.gardens.find((garden) => garden.id === id);
  if (!entry) return;
  entry.name = name.trim() || undefined;
  writeList(list);
}

export function deleteGarden(id: number): void {
  const list = readList();
  list.gardens = list.gardens.filter((entry) => entry.id !== id);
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
/** Letters of a garden's name that are kept. */
const MAX_NAME = 60;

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
    const game = parseGame(JSON.stringify(file.game, withoutHtml));
    if (!game || !isSound(game)) return null;
    limitInsects(game.garden);
    // The garden's name is only ever set as textContent, so it may stay as it is.
    const name = typeof file.name === 'string' ? file.name.trim().slice(0, MAX_NAME) : '';
    return { name: name || undefined, game };
  } catch {
    return null;
  }
}

/** For JSON.stringify(): leaves out of every text what could become HTML. */
const withoutHtml = (_key: string, value: unknown): unknown =>
  typeof value === 'string' ? value.replace(/[<>&"]/g, '') : value;

/** Clamped, not refused: the capacity may be smaller now than in the version that wrote the file. */
function limitInsects(garden: Garden): void {
  for (const tile of garden.tiles) {
    if (tile.insects) tile.insects = Math.min(tile.insects, insectCapacity(tile.type));
  }
}

// ---------------------------------------------------------------- is a file sound?

/** No count in a game comes near this, and counting on from here is still exact. */
const MAX_COUNT = 1e9;
/** Nights of a hedgehog's life, far more than one lives in the game. */
const MOST_WEIGHTS = 10_000;
/** °C, far beyond any night in the game. */
const COLDEST = -50;
const WARMEST = 50;

// The types say what a game should be like. A file may hold anything instead, so nothing is taken for granted here.
const isWithin = (value: unknown, least: number, most: number): boolean =>
  typeof value === 'number' && value >= least && value <= most;
const isShare = (value: unknown): boolean => isWithin(value, 0, 1);
const isCount = (value: unknown): boolean => Number.isInteger(value) && isWithin(value, 0, MAX_COUNT);
const isFlag = (value: unknown): boolean => typeof value === 'boolean';
/** For a field that may be missing. */
const isMissingOr = (check: (value: unknown) => boolean, value: unknown): boolean =>
  value === undefined || check(value);
const allDiffer = (values: unknown[]): boolean => new Set(values).size === values.length;

/**
 * Whether a game from a file has the shape and the ranges the rest of the code relies on: a huge number can freeze the night.
 * May also throw if the shape is wrong.
 */
function isSound(game: GameState): boolean {
  const { garden, hedgehogs, former, log } = game;
  return (
    isSoundGarden(garden) &&
    [game.coins, game.night, game.year, game.nextId].every(isCount) &&
    game.night < SEASON_NIGHTS &&
    isSoundWeather(game) &&
    isSoundAccidents(game.knownAccidents) &&
    Array.isArray(former) &&
    allDiffer([...hedgehogs, ...former].map(({ id }) => id)) &&
    hedgehogs.every((hedgehog) => isSoundHedgehog(hedgehog, game)) &&
    former.every((hedgehog) => isSoundFormer(hedgehog, game)) &&
    Array.isArray(log) &&
    log.every((entry) => typeof entry === 'object' && entry !== null)
  );
}

const isSoundGarden = ({ w, h, tiles }: Garden): boolean =>
  w === W && h === H && tiles.length === W * H && tiles.every(isSoundTile);

const isSoundTile = ({ type, seed, fixed, insects, portions, dirt }: Tile): boolean =>
  isTileType(type) &&
  isShare(seed) &&
  isMissingOr(isFlag, fixed) &&
  isMissingOr((value) => isWithin(value, 0, Infinity), insects) && // see limitInsects()
  isMissingOr(isCount, portions) &&
  isMissingOr(isShare, dirt);

const isSoundWeather = ({ temperature, weather, dryNights }: GameState): boolean =>
  isWithin(temperature, COLDEST, WARMEST) &&
  WEATHERS.includes(weather) &&
  isCount(dryNights) &&
  dryNights <= MAX_DRY_NIGHTS;

const isSoundAccidents = (accidents: DangerType[]): boolean =>
  Array.isArray(accidents) && accidents.every((danger) => DANGERS.includes(danger)) && allDiffer(accidents);

function isSoundHedgehog(hedgehog: HedgehogRecord, { nextId, garden }: GameState): boolean {
  const { id, name, sex, mother, father, mate, nest } = hedgehog;
  return (
    [id, hedgehog.visits, hedgehog.firstSeen, hedgehog.awayNights, hedgehog.winters].every(isCount) &&
    id < nextId &&
    typeof name === 'string' &&
    ['f', 'm'].includes(sex) &&
    isSoundBody(hedgehog) &&
    isSoundStory(hedgehog) &&
    [hedgehog.hoglet, hedgehog.hadLitter].every(isFlag) &&
    [mother, father].every((parent) => parent === null || isCount(parent)) &&
    (mate === null || [mate.id, mate.night].every(isCount)) &&
    (nest === null || isNest(garden, nest))
  );
}

const isSoundFormer = (hedgehog: FormerHedgehog, game: GameState): boolean =>
  isCount(hedgehog.leftYear) && hedgehog.nest === null && isSoundHedgehog(hedgehog, game);

/** What the album tells about it. */
const isSoundStory = ({ firstYear, weights, seed, traits, quirk }: HedgehogRecord): boolean =>
  isCount(firstYear) &&
  Array.isArray(weights) &&
  weights.length <= MOST_WEIGHTS &&
  weights.every((weight) => isWithin(weight, MIN_WEIGHT, MAX_WEIGHT)) &&
  isShare(seed) &&
  traits.length === 2 &&
  traits.every((trait) => TRAITS.includes(trait)) &&
  QUIRKS.includes(quirk);

const isSoundBody = ({ weight, frame, worms, germs, poison, thirst }: HedgehogRecord): boolean =>
  isWithin(weight, MIN_WEIGHT, MAX_WEIGHT) &&
  isWithin(frame, 1 - FRAME_SPREAD, 1 + FRAME_SPREAD) &&
  [worms, germs, thirst].every(isShare) &&
  [0, 1].includes(poison);

function isNest(garden: Garden, nest: string): boolean {
  const tile = tileAt(garden, ...parseKey(nest));
  return !!tile && !!def(tile.type).nest;
}
