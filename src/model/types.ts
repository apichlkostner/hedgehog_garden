// The data types that the whole game shares. GameState is what is saved.
import type { Quirk, Trait } from './character';
import type { Msg } from './messages';

export type ItemType =
  | 'flowers'
  | 'shrub'
  | 'logs'
  | 'leaves'
  | 'compost'
  | 'pond'
  | 'water'
  | 'food'
  | 'house'
  | 'birdfeeder'
  | 'hole';

/** Parts of the player's house and garden that are there from the start and can't be bought. */
export type FixtureType = 'wall' | 'lightwell' | 'stairs' | 'mower';

/** Dangers that nothing makes safe: the player clears them away. */
export type ClearableType = 'pellets' | 'snaptrap' | 'ratpoison';

export type TileType = ItemType | FixtureType | ClearableType | 'grass' | 'fence';

/** Dangers that the player makes safe. A `mower` tile is its charging station. */
export type FixableType = 'pond' | 'lightwell' | 'stairs' | 'mower';

/** Where a hedgehog can have an accident, so that the drone must come. */
export type DangerType = FixableType | 'snaptrap';

export interface Tile {
  type: TileType;
  seed: number;
  portions?: number;
  /** Insects living here, as a float. Only on habitat items; see insectCapacity(). */
  insects?: number;
  /** Only on a FixableType: whether the fix is here, such as a pond's ramp. See isSafe(). */
  fixed?: boolean;
  /** Leftovers and droppings on the ground, 0 to 1. Comes from a feeder and stays for a while when that is gone. Missing where it is clean. */
  dirt?: number;
}

export interface Garden {
  w: number;
  h: number;
  tiles: Tile[];
}

/** Mechanics of a tile type. Names and descriptions are in the dictionaries (src/lang/). */
export interface TileDef {
  cost?: number;
  /** Relative rate at which the tile produces prey. */
  insects?: number;
  /** How much hedgehogs like lingering here. */
  cover?: number;
  /** Nest site quality: 1 = basic, 2 = good enough for hoglets. */
  nest?: number;
  /** Movement cost multiplier. */
  walkCost?: number;
  water?: boolean;
  /** Portions refilled each evening. */
  food?: number;
  walkable?: boolean;
  onFence?: boolean;
}

export interface TilePos {
  x: number;
  y: number;
}
export interface TileRef extends TilePos {
  tile: Tile;
}
/** Where a hedgehog stands to drink. `pond` is the tile it can fall into; missing if it is safe. */
export interface WaterSpot extends TilePos {
  pond?: TilePos;
}

export interface HedgehogRecord {
  id: number;
  name: string;
  sex: 'f' | 'm';
  weight: number;
  visits: number;
  /** "x,y" key of the nest tile, or null for visitors. */
  nest: string | null;
  hoglet: boolean;
  /** Its age: how many winters it has survived. 0 for the young of this year, also those that have left the nest. */
  winters: number;
  /** Its build, the same for all its life: 1 is average, less is small. Partly inherited from its parents. */
  frame: number;
  /** Ids of its parents, also once they have left. Null if nobody knows them: it was born elsewhere. */
  mother: number | null;
  father: number | null;
  hadLitter: boolean;
  /** Females only: with whom she mated this year (id), and in which night. Null again in the next year. */
  mate: { id: number; night: number } | null;
  /** Nights left at the rescue centre; 0 when it is around. */
  awayNights: number;
  /** What it carries, 0 to 1 each. Everyone has some; see health.ts for what that means. */
  worms: number;
  germs: number;
  /** Rat poison: 1 once it has eaten from a bait box, else 0. Only the rescue centre can help. */
  poison: number;
  /** How thirsty it went to bed, 0 to 1. Only dry nights leave a thirst; hunger shows in the weight instead. */
  thirst: number;
  /** The night in which it was born here or came for the first time, counted from 0, and the year of that. */
  firstSeen: number;
  firstYear: number;
  /** Grams after each night since then; the last one belongs to the last night. Only the newest in gardens from before this field. */
  weights: number[];
  /** What is special about its looks, 0 to 1. See hedgehogLook() in hedgehog-look.ts. */
  seed: number;
  /** What it is like. Only for the player to read. */
  traits: [Trait, Trait];
  quirk: Quirk;
  last: { ate: number; bowls: number; drank: boolean; delta: number } | null;
}

/** One that went to the rescue centre for good. It stays in the album and in the family tree. */
export interface FormerHedgehog extends HedgehogRecord {
  /** It left at the end of this year's season. */
  leftYear: number;
}

/** What the coming night is like. `mild` is neither wet nor dry. */
export type Weather = 'mild' | 'rain' | 'dry';

export type PreyKind = 'worm' | 'beetle' | 'caterpillar' | 'slug' | 'woodlouse' | 'earwig';

/** How active each kind of prey is tonight; 1 is usual. See preyActivity() in calendar.ts. */
export type PreyActivity = Record<PreyKind, number>;

export interface LogEntry {
  night: number;
  year: number;
  /** Translated when shown, so the log follows the selected language. */
  message?: Msg;
  /** Saves from before translations: the finished English text. */
  msg?: string;
}

export interface GameState {
  version: 1;
  garden: Garden;
  coins: number;
  /** Nights completed this season. */
  night: number;
  year: number;
  /** Temperature of the coming night in °C; also how cold the running night is. */
  temperature: number;
  /** The same for its weather, which is already there on the day before. */
  weather: Weather;
  /** Nights the current dry spell still lasts, the coming one included. 0 unless `weather` is 'dry'. */
  dryNights: number;
  /** The dangers that have had an accident here. The first night with one costs the player nothing. */
  knownAccidents: DangerType[];
  /** All tasks for the first days were done once. They don't come back, whatever happens to the garden. */
  firstTasksDone: boolean;
  hedgehogs: HedgehogRecord[];
  /** Those that have left for good. They stay in the album and in the families, and their names are given again only when no other is left. */
  former: FormerHedgehog[];
  nextId: number;
  log: LogEntry[];
}
