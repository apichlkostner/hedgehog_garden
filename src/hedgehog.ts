// Persistent hedgehog records (what survives between nights).
import type { GameState, HedgehogRecord } from './types';

// Names for new hedgehogs. The UI sets them from the current language (tr().hogNames);
// a name is kept once given, so a hedgehog keeps it when the language changes.
let namePool: string[] = [];

export function setNamePool(names: string[]): void {
  namePool = names;
}

export const HIBERNATION_WEIGHT = 600;
export const ADULT_WEIGHT = 450;
/** Hoglets below this weight are still nursed. The rescue centre feeds them up to it. */
export const WEANED_WEIGHT = 300;

function pickName(game: GameState): string {
  const used = new Set(game.hedgehogs.map((h) => h.name));
  const free = namePool.filter((n) => !used.has(n));
  if (free.length) return free[Math.floor(Math.random() * free.length)];
  if (!namePool.length) return `🦔 ${game.nextId}`;
  return `${namePool[Math.floor(Math.random() * namePool.length)]} ${game.nextId}`;
}

export function newHedgehog(
  game: GameState,
  opts: { weight?: number; nest?: string | null; hoglet?: boolean; mother?: number | null } = {},
): HedgehogRecord {
  return {
    id: game.nextId++,
    name: pickName(game),
    sex: Math.random() < 0.5 ? 'f' : 'm',
    weight: opts.weight ?? Math.round(380 + Math.random() * 240),
    visits: 0,
    nest: opts.nest ?? null,
    hoglet: !!opts.hoglet,
    mother: opts.mother ?? null,
    hadLitter: false,
    awayNights: 0,
    firstSeen: game.night,
    last: null,
  };
}
