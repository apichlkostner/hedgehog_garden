// Game state, season calendar, end-of-night bookkeeping and save/load.
import { createGarden, key, parseKey, tileAt } from './garden';
import { ADULT_WEIGHT, HIBERNATION_WEIGHT, newHedgehog } from './hedgehog';
import type { Night } from './night';
import type { GameState, HedgehogRecord } from './types';

export const MONTHS = ['April', 'May', 'June', 'July', 'August', 'September', 'October', 'November'];
export const NIGHTS_PER_MONTH = 3;
export const SEASON_NIGHTS = MONTHS.length * NIGHTS_PER_MONTH;
const INSECT_SEASON = [0.7, 0.9, 1.1, 1.2, 1.2, 1.0, 0.8, 0.6];
const SAVE_KEY = 'hedgehog-garden-save-v1';

export interface VisitorSummary {
  name: string; ate: number; bowls: number; drank: boolean;
  weight: number; delta: number; hoglet: boolean;
}

export interface SeasonSummary { ready: string[]; rescued: string[]; bonus: number }

export interface NightReport {
  title: string;
  visitors: VisitorSummary[];
  lines: string[];
  coins: number;
  seasonEnd: SeasonSummary | null;
}

export function newGame(): GameState {
  return {
    version: 1,
    garden: createGarden(),
    coins: 60,
    night: 0,
    year: 1,
    hedgehogs: [],
    nextId: 1,
    log: [],
  };
}

export const monthIndex = (game: GameState): number =>
  Math.min(MONTHS.length - 1, Math.floor(game.night / NIGHTS_PER_MONTH));
export const insectMultiplier = (game: GameState): number => INSECT_SEASON[monthIndex(game)];

export const dateLabel = (game: GameState): string =>
  `Year ${game.year} · ${MONTHS[monthIndex(game)]} · night ${game.night + 1} of ${SEASON_NIGHTS}`;

export function saveGame(game: GameState): void {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(game)); } catch { /* storage full or disabled */ }
}

export function loadGame(): GameState | null {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const g = JSON.parse(raw) as GameState;
    return g && g.version === 1 ? g : null;
  } catch { return null; }
}

export function clearSave(): void {
  localStorage.removeItem(SAVE_KEY);
}

/** Residents of a nest that was removed during the day lose their home. */
export function evictResidents(game: GameState, x: number, y: number): HedgehogRecord[] {
  const k = key(x, y);
  const evicted = game.hedgehogs.filter((r) => r.nest === k);
  for (const r of evicted) r.nest = null;
  return evicted;
}

/** Apply the results of a night and return the morning report. */
export function endNight(game: GameState, night: Night): NightReport {
  const lines: string[] = [];
  let coins = 0;
  const present = night.actors.filter((a) => a.appeared);
  const presentIds = new Set(present.map((a) => a.rec.id));

  for (const a of present) {
    const r = a.rec;
    r.visits++;
    let gain = a.ate * 5 + a.bowls * 12;
    if (r.hoglet) gain *= 1.8;
    const delta = Math.round(gain - 12);
    r.weight = clamp(r.weight + delta, 150, 1200);
    r.last = { ate: a.ate, bowls: a.bowls, drank: a.drank, delta };
    coins += 2;
    if (a.hunger < 0.45) coins += 2;
    if (a.drank) coins += 1;
    if (a.newResident && r.nest) {
      coins += 8;
      const t = tileAt(game.garden, ...parseKey(r.nest));
      lines.push(`🏡 ${r.name} moved into your ${t?.type === 'house' ? 'hedgehog house' : 'leaf pile'}!`);
    }
  }

  // Hedgehogs that did not visit fend for themselves elsewhere, less well.
  for (const r of game.hedgehogs) {
    if (presentIds.has(r.id)) continue;
    r.weight = clamp(r.weight + Math.round(-5 + Math.random() * 12), 150, 1200);
    r.last = null;
  }

  // Hoglets grow up and leave their mother's nest.
  for (const r of game.hedgehogs) {
    if (r.hoglet && r.weight >= ADULT_WEIGHT) {
      r.hoglet = false;
      r.nest = null;
      lines.push(`🎓 ${r.name} is all grown up (${r.weight} g) and has left the nest.`);
    }
  }

  // Litters in June and July for well-fed mothers living in a hedgehog house.
  const m = monthIndex(game);
  if (m === 2 || m === 3) {
    for (const mum of [...game.hedgehogs]) {
      if (mum.sex !== 'f' || mum.hoglet || mum.hadLitter || !mum.nest || mum.weight < 650) continue;
      const t = tileAt(game.garden, ...parseKey(mum.nest));
      if (!t || t.type !== 'house' || Math.random() > 0.35) continue;
      mum.hadLitter = true;
      mum.weight -= 80;
      const n = 2 + Math.floor(Math.random() * 3);
      const names: string[] = [];
      for (let i = 0; i < n; i++) {
        const h = newHedgehog(game, {
          weight: 180 + Math.round(Math.random() * 50), hoglet: true, mother: mum.id, nest: mum.nest,
        });
        game.hedgehogs.push(h);
        names.push(h.name);
      }
      coins += 5 * n;
      lines.push(`🍼 ${mum.name} had ${n} hoglets: ${names.join(', ')}!`);
    }
  }

  game.coins += coins;
  game.night++;

  const report: NightReport = {
    title: `Morning after night ${game.night}`,
    visitors: present.map((a) => ({
      name: a.rec.name, ate: a.ate, bowls: a.bowls, drank: a.drank,
      weight: a.rec.weight, delta: a.rec.last!.delta, hoglet: a.rec.hoglet,
    })),
    lines,
    coins,
    seasonEnd: null,
  };
  if (game.night >= SEASON_NIGHTS) report.seasonEnd = endSeason(game);
  return report;
}

function endSeason(game: GameState): SeasonSummary {
  const ready = game.hedgehogs.filter((r) => r.weight >= HIBERNATION_WEIGHT);
  const light = game.hedgehogs.filter((r) => r.weight < HIBERNATION_WEIGHT);
  const bonus = ready.length * 10;
  game.coins += bonus;
  // Underweight hedgehogs spend the winter at a rescue centre and do not return.
  game.hedgehogs = ready;
  const ids = new Set(ready.map((r) => r.id));
  for (const r of ready) {
    r.hadLitter = false;
    r.hoglet = false;
    if (r.mother !== null && !ids.has(r.mother)) r.mother = null;
  }
  game.night = 0;
  game.year++;
  return {
    ready: ready.map((r) => `${r.name} (${r.weight} g)`),
    rescued: light.map((r) => `${r.name} (${r.weight} g)`),
    bonus,
  };
}

const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));
