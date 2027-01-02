// Language-free messages for the log and the morning report.
// The simulation and game logic produce a Msg (a key plus parameters); each dictionary
// has a function per key in its `log` section that turns the parameters into text.
// Parameters are ids and numbers (item: 'leaves'), never translated words, so a saved
// log can be shown in whatever language is selected later.
import type { Illness } from './health';
import type { DangerType, FixableType, TileType, Weather } from './types';

export interface LogMessages {
  newHog: { name: string; sex: 'f' | 'm' };
  visitor: { name: string };
  hogletOut: { name: string };
  /** A mother leaves the nest, and her young follow her. */
  familyOut: { mother: string; names: string[] };
  wakesUp: { name: string; item: TileType };
  /** Found no water in the garden: away through a fence hole, or home early if there is no hole or it has its young along. */
  thirstyLeft: { name: string };
  thirstyHome: { name: string };
  /** At a feeder. */
  quarrel: { winner: string; loser: string };
  /** Anywhere else. */
  quarrelMet: { winner: string; loser: string };
  /** In the morning, after a night with several at the feeders. */
  quarrels: { count: number };
  movedIn: { name: string; item: TileType };
  grownUp: { name: string; weight: number };
  /** He is circling her. */
  courting: { male: string; female: string };
  mated: { male: string; female: string };
  /** Without `father` in logs from before hedgehogs mated. */
  litter: { mother: string; father?: string; names: string[] };
  /** Without `danger` in logs from when there was only the pond. */
  fellIn: { name: string; danger?: Exclude<FixableType, 'mower'> };
  mowerHurt: { name: string };
  trapHurt: { name: string };
  /** It has eaten rat poison from a bait box. Nothing shows until the next day. */
  ateBait: { name: string };
  /** It walked past a pit that the player has made safe. */
  passedSafely: { name: string; danger: 'lightwell' | 'stairs' };
  /** The drone comes back to look for the young of a mother it has just rescued. */
  searchYoung: { mother: string };
  foundYoung: { names: string[] };
  /**
   * `coins` is what the player paid, which may be less than the drone costs. `danger` as in fellIn. With `nextCost` this was
   * the first accident at the danger and cost nothing; it is what every further flight costs.
   */
  droneRescue: { names: string[]; coins: number; danger?: DangerType; nextCost?: number };
  /** The second flight, for the young of a rescued mother. */
  youngRescue: { mother: string; names: string[]; coins: number; free?: boolean };
  /** In the morning: a hedgehog shows signs for the first time. They tell the player what it has. */
  signs: { name: string; illness: Illness };
  /** It is too ill to leave, and lies in the garden by day. */
  fellIll: { name: string; illness: Illness };
  /** The player called the rescue centre for it. `young` are the hoglets that went along. `poisoned`: with rat poison. */
  centreCalled: { name: string; young: string[]; poisoned?: boolean };
  /** Nobody helped it by day: the drone sets off in the evening, and in the morning this is what it cost. */
  sickFound: { name: string };
  sickRescue: { names: string[]; coins: number };
  /** In the morning: a feeder has just become very dirty. */
  feederDirty: Record<string, never>;
  feederCleaned: Record<string, never>;
  backAgain: { name: string };
  /** Several come back on the same morning, such as a mother and her young. */
  allBackAgain: { names: string[] };
  evicted: { name: string; item: TileType };
  dusk: { date: GameDate };
  quiet: Record<string, never>;
  morning: { coins: number };
  /** What the coming night will be like, unless it is mild. */
  forecast: { weather: Exclude<Weather, 'mild'> };
  freshGarden: Record<string, never>;
  /** A new garden comes with dangers. Doesn't say which: the player is to find them. */
  dangers: Record<string, never>;
  /** In the morning: slug pellets have just brought the insects of this item below half. Doesn't say what it was. */
  insectsDying: { item: TileType };
  /** The player has cleared a danger away. */
  pelletsGone: Record<string, never>;
  trapGone: Record<string, never>;
  ratPoisonGone: Record<string, never>;
  /** The last danger of the house is gone. `plaque` is false as long as a pond has no ramp. */
  houseSafe: { coins: number; plaque: boolean };
  /** Later, when a pond has cost the plaque, or its ramp has brought it. */
  plaqueGone: Record<string, never>;
  plaqueUp: Record<string, never>;
  firstTasksDone: Record<string, never>;
  welcome: Record<string, never>;
  tip: Record<string, never>;
}

export type MsgKey = keyof LogMessages;

/** One message: a key and the parameters that key needs. */
export type Msg = { [K in MsgKey]: { key: K; params: LogMessages[K] } }[MsgKey];

export const msg = <K extends MsgKey>(key: K, params: LogMessages[K]): Msg => ({ key, params }) as Msg;

/** A point in the season. `month` is an index (0 = April); `night` counts from 1. */
export interface GameDate {
  year: number;
  month: number;
  night: number;
  nights: number;
}
