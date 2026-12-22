import type { Msg } from './messages';

export type ItemType =
  | 'flowers' | 'shrub' | 'logs' | 'leaves' | 'compost'
  | 'pond' | 'water' | 'food' | 'house' | 'hole';

export type TileType = ItemType | 'grass' | 'fence';

export interface Tile {
  type: TileType;
  seed: number;
  portions?: number;
  /** Insects living here, as a float. Only on habitat items; see insectCapacity(). */
  insects?: number;
  /** Only on ponds: whether a ramp lies here. Missing only in saves from before ramps. */
  ramp?: boolean;
}

export interface Garden {
  w: number;
  h: number;
  tiles: Tile[];
}

/** Mechanics of a tile type. Names and descriptions are in the dictionaries (src/lang/). */
export interface TileDef {
  cost?: number;
  icon?: string;
  /** Relative rate at which the tile produces prey. */
  insects?: number;
  /** How much hedgehogs like lingering here. */
  cover?: number;
  /** Nest site quality: 1 = basic, 2 = good enough for hoglets. */
  nest?: number;
  /** Movement cost multiplier. */
  walkCost?: number;
  water?: boolean;
  /** Water with steep sides: a hedgehog that falls in can't get out unless there is a ramp. */
  steep?: boolean;
  /** Portions refilled each evening. */
  food?: number;
  walkable?: boolean;
  onFence?: boolean;
}

export interface TilePos { x: number; y: number }
export interface TileRef extends TilePos { t: Tile }
/** Where a hedgehog stands to drink. `pond` is the tile it can fall into; missing if it is safe. */
export interface WaterSpot extends TilePos { pond?: TilePos }

export interface HedgehogRecord {
  id: number;
  name: string;
  sex: 'f' | 'm';
  weight: number;
  visits: number;
  /** "x,y" key of the nest tile, or null for visitors. */
  nest: string | null;
  hoglet: boolean;
  /** Its first winter is still ahead. Stays true when a hoglet has grown up and left the nest. */
  bornThisYear: boolean;
  mother: number | null;
  hadLitter: boolean;
  /** Nights left at the rescue centre; 0 when it is around. */
  awayNights: number;
  firstSeen: number;
  last: { ate: number; bowls: number; drank: boolean; delta: number } | null;
}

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
  hedgehogs: HedgehogRecord[];
  nextId: number;
  log: LogEntry[];
}
