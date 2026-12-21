// Persistent hedgehog records (what survives between nights).
import type { GameState, HedgehogRecord } from './types';

const NAMES = [
  'Bramble', 'Hazel', 'Conker', 'Thistle', 'Nutmeg', 'Pickles', 'Bilberry', 'Sage', 'Spike',
  'Clover', 'Acorn', 'Pepper', 'Truffle', 'Willow', 'Bracken', 'Pip', 'Sorrel', 'Juniper',
  'Moss', 'Fern', 'Barley', 'Quill', 'Rosehip', 'Teasel', 'Burdock', 'Nettle', 'Mallow',
  'Hawthorn', 'Sloe', 'Bluebell', 'Parsnip', 'Crumble', 'Biscuit', 'Hops', 'Rowan', 'Damson',
];

export const HIBERNATION_WEIGHT = 600;
export const ADULT_WEIGHT = 450;

function pickName(game: GameState): string {
  const used = new Set(game.hedgehogs.map((h) => h.name));
  const free = NAMES.filter((n) => !used.has(n));
  if (free.length) return free[Math.floor(Math.random() * free.length)];
  return `${NAMES[Math.floor(Math.random() * NAMES.length)]} ${game.nextId}`;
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
    firstSeen: game.night,
    last: null,
  };
}
