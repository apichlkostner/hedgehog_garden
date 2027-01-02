// A hedgehog in the garden tonight and an insect it may eat, with small questions about them. What they do is in night.ts.
// They exist only for this night and are never saved.
import { INDEPENDENT_WEIGHT } from '../model/hedgehog';
import type { DangerType, HedgehogRecord, PreyKind, TileRef, WaterSpot } from '../model/types';

export interface Insect {
  x: number;
  y: number;
  /** The tile it surfaced from. */
  home: HabitatTile;
  kind: PreyKind;
  age: number;
  life: number;
  dead: boolean;
  claimed: Actor | null;
  phase: number;
}

export type ActorState =
  | 'waiting'
  | 'idle'
  | 'wander'
  | 'sniff'
  | 'toInsect'
  | 'eat'
  | 'toFood'
  | 'feed'
  | 'toWater'
  | 'drink'
  | 'atBait'
  | 'avoid'
  | 'quarrel'
  | 'rolledUp'
  | 'toMate'
  | 'courting'
  | 'courted'
  | 'paired'
  | 'follow'
  | 'toNest'
  | 'toHole'
  | 'sleeping'
  | 'gone'
  | 'inPond'
  | 'trapped'
  | 'hurt'
  | 'sick'
  | 'airlift'
  | 'curledUp';

export interface Actor {
  rec: HedgehogRecord;
  kind: 'resident' | 'visitor' | 'new';
  spawnAt: number;
  /** When it moves on to other gardens, in seconds. Not everyone does: see staysTonight(). */
  leaveAt: number;
  x: number;
  y: number;
  path: [number, number][];
  state: ActorState;
  timer: number;
  /** Seconds of walking until it looks again whether its goal is still a good one. */
  untilRethink: number;
  hunger: number;
  thirst: number;
  ate: number;
  /** How many of those were worms and slugs, which carry parasites. */
  wormy: number;
  bowls: number;
  drank: boolean;
  /** It has eaten from a bait box for rats. That shows only by day. */
  ateBait: boolean;
  insect: Insect | null;
  feeder: TileRef | null;
  drinkAt: WaterSpot | null;
  facing: number;
  moving: boolean;
  /** From 0 (as usual) over 1 (spines pulled over the face) to 2 (a ball). Only for the picture. */
  curl: number;
  appeared: boolean;
  goingHome: boolean;
  /** It leaves through a hole before dawn, also if it has a nest here: to forage elsewhere, or to look for water. */
  leavesGarden: boolean;
  /** Went away or home early because there was no water, or is the young of a mother who did. */
  leftThirsty: boolean;
  /** The share of the night that it foraged outside the garden, 0 to 1. Set at the end. */
  elsewhere: number;
  /** When it left through a hole. Infinity while it hasn't. */
  leftAt: number;
  /** A visitor that stays until dawn, because it may move into a free nest. */
  settling: boolean;
  /** On which side of the bowl it eats, as an angle. Null until it is close. */
  seat: number | null;
  /** Seconds of walking until an upset stomach shows again. */
  gut: number;
  /** Seconds left of a meal that a quarrel interrupted. */
  mealLeft: number;
  /** The feeder that the loser of a quarrel avoids until a certain time. */
  shunned: { feeder: TileRef; until: number } | null;
  /** The female whose scent he follows. Null once he circles her. */
  courts: Actor | null;
  claimNest: string | null;
  newResident: boolean;
  /** The danger that got it tonight, 'sick' if it was lying ill in the garden, or 'nest' if it was fetched because of its mother. */
  rescued: DangerType | 'sick' | 'nest' | null;
  /** The mother a hoglet follows while she is out. Null if she isn't here tonight, or if it is old enough. */
  mother: Actor | null;
  /** The hoglets whose `mother` this is. */
  young: Actor[];
}

/** A tile that produces insects, with the night's own count of its population. */
export interface HabitatTile extends TileRef {
  /** Insects it can hold; 0 for the lawn, which has no population. */
  capacity: number;
  /** Insects left. Starts at the tile's saved population, which the night never changes. */
  insects: number;
  /** The kinds that live here, and how strongly the tile sends them up tonight when it is full. */
  kinds: PreyKind[];
  strength: number;
}

/** Walking about in the garden: not still to come, asleep, gone or with the drone. */
export const isOut = (a: Actor): boolean =>
  !a.rescued && a.state !== 'waiting' && a.state !== 'sleeping' && a.state !== 'gone' && a.state !== 'curledUp';

/** To be seen in the garden: out, or waiting for the drone and carried off by it. */
export const isVisible = (a: Actor): boolean => a.state !== 'waiting' && a.state !== 'sleeping' && a.state !== 'gone';

/** The drone comes for it: it had an accident tonight, or lies ill in the garden. False for hoglets that were only fetched. */
export const hadAccident = (a: Actor): boolean => a.rescued !== null && a.rescued !== 'nest';

/** A small hoglet, which follows its mother if she is here. Heavier ones go out alone. */
export const needsMother = (a: Actor): boolean => a.rec.hoglet && a.rec.weight < INDEPENDENT_WEIGHT;

/** Small hoglets never have an accident. A game rule: in nature they are the most at risk. */
export const isSpared = needsMother;

/** Grown and out in the garden: these avoid each other. Families are a matter of their own. */
export const isGrownOut = (a: Actor): boolean => !a.rec.hoglet && isOut(a);

/** On its way without a pressing goal, so that it can go another way when it meets someone. */
export const canGiveWay = (a: Actor): boolean =>
  (a.state === 'wander' || a.state === 'toInsect') && !a.goingHome && !a.young.some(isOut);

/** Mother and child, or siblings, as long as one of them still lives in the nest. */
export const isFamily = ({ rec: a }: Actor, { rec: b }: Actor): boolean =>
  (a.hoglet || b.hoglet) && (a.mother === b.id || b.mother === a.id || (a.mother !== null && a.mother === b.mother));

/** Not busy with anything that matters more than a quarrel. */
export const mayQuarrel = (a: Actor): boolean =>
  ['wander', 'toInsect', 'sniff', 'idle', 'eat'].includes(a.state) && !a.goingHome && !a.young.some(isOut);

/** The same for both orders. */
export const pairKey = (a: Actor, b: Actor): string => [a.rec.id, b.rec.id].sort((p, q) => p - q).join(' ');

/** Whether they share a nest. Not if the player removed it: then they come and go one by one. */
export const sameNest = (a: Actor, b: Actor): boolean => a.rec.nest !== null && a.rec.nest === b.rec.nest;

/** Tells whether a hedgehog can be at a point. */
export type IsFree = (x: number, y: number) => boolean;

export const distance = (a: Actor, b: Actor): number => Math.hypot(a.x - b.x, a.y - b.y);
