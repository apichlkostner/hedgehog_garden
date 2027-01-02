// Balance report: plays seasons in a bare garden and a well-stocked one, both safe and with the dangers
// of a new garden, and in the stocked one with nobody looking after it, without its pond ramp or without any water, and prints averages.
// Usage: npm run sim [-- seeds]     (default 10 seeds; seeds 1..n, so runs are repeatable)
import { makeSafe, stockGarden } from '../src/dev/demo';
import type { Illness } from '../src/model/health';
import { NIGHTS_PER_MONTH, SEASON_NIGHTS } from '../src/sim/calendar';
import type { HogWeight } from '../src/sim/season-end';
import type { Msg } from '../src/model/messages';
import type { GameState } from '../src/model/types';
import { type CrowdFigures, crowdRecorder } from './crowd';
import { type FamilyFigures, familyRecorder } from './family';
import { neglect, runSeason, SETTLED_NIGHT, type SeasonResult } from './season';

// Node global; declared here instead of adding @types/node, which would also leak into src/.
declare const process: { argv: string[] };

const seeds = Number(process.argv[2] ?? 10);
if (!Number.isInteger(seeds) || seeds < 1) throw new Error(`seeds must be a positive integer, got ${process.argv[2]}`);

interface Result extends SeasonResult {
  family: FamilyFigures;
  crowd: CrowdFigures;
}

function play(seed: number, setup?: (game: GameState) => void, byDay?: (game: GameState) => Msg[]): Result {
  const family = familyRecorder();
  const crowd = crowdRecorder();
  const result = runSeason(
    seed,
    setup,
    undefined,
    (night) => {
      family.onStep(night);
      crowd.onStep(night);
    },
    byDay,
  );
  return { ...result, family: family.figures(), crowd: crowd.figures() };
}

/** Those on the list that were born this season. */
const young = (r: SeasonResult, hogs: HogWeight[]) => hogs.filter((h) => r.born.some((b) => b.name === h.name));
/** November weights of this season's young; empty in a season without a litter. */
const youngWeights = (r: SeasonResult) =>
  young(r, [...r.season.ready, ...r.season.wintering, ...r.season.leaving]).map((h) => h.weight);
/** How many hedgehogs showed signs of an illness, or were too ill to leave the garden. */
const ailing = (r: SeasonResult, key: 'signs' | 'fellIll', illness: Illness) =>
  r.messages.filter((m) => m.key === key && m.params.illness === illness).length;
const AUGUST = 4 * NIGHTS_PER_MONTH;

const metrics: [string, (r: Result) => number][] = [
  ['visits', (r) => r.visits],
  ['  out at once', (r) => r.crowd.outAtOnce],
  ['  on average', (r) => r.crowd.outOnAverage],
  ['  meetings per night', (r) => r.crowd.meetings],
  ['  quarrels at feeders', (r) => r.messages.filter((m) => m.key === 'quarrel').length / SEASON_NIGHTS],
  ['  quarrels elsewhere', (r) => r.messages.filter((m) => m.key === 'quarrelMet').length / SEASON_NIGHTS],
  ['courtships', (r) => r.messages.filter((m) => m.key === 'courting').length],
  ['  matings', (r) => r.messages.filter((m) => m.key === 'mated').length],
  ['ready to hibernate', (r) => r.season.ready.length],
  ['wintering at centre', (r) => r.season.wintering.length],
  ['sent to rescue', (r) => r.season.leaving.length],
  ['litters', (r) => r.messages.filter((m) => m.key === 'litter').length],
  ['hoglets born', (r) => r.born.length],
  ['  from August on', (r) => r.born.filter((b) => b.night >= AUGUST).length],
  ['  ready to hibernate', (r) => young(r, r.season.ready).length],
  ['drone rescues', (r) => r.rescues],
  ['  hurt by the mower', (r) => r.messages.filter((m) => m.key === 'mowerHurt').length],
  ['  caught in the trap', (r) => r.messages.filter((m) => m.key === 'trapHurt').length],
  ['searches for young', (r) => r.searches],
  ['showed signs: worms', (r) => ailing(r, 'signs', 'worms')],
  ['  germs', (r) => ailing(r, 'signs', 'germs')],
  ['fell ill: worms', (r) => ailing(r, 'fellIll', 'worms')],
  ['  germs', (r) => ailing(r, 'fellIll', 'germs')],
  ['  rat poison', (r) => ailing(r, 'fellIll', 'poison')],
  ['  fetched by drone', (r) => r.messages.filter((m) => m.key === 'sickFound').length],
  ['left thirsty', (r) => r.thirsty],
  ['coins earned', (r) => r.coinsEarned],
  ['avg weight ready (g)', (r) => avg(r.season.ready.map((h) => h.weight))],
  ['avg weight young (g)', (r) => avg(youngWeights(r))],
  ['heaviest young (g)', (r) => Math.max(...youngWeights(r))],
  ['hoglet to mother (tiles)', (r) => r.family.toMother],
  ['  to next sibling', (r) => r.family.toNearestSibling],
  ['  siblings together (%)', (r) => 100 * r.family.together],
  ['  overlapping (%)', (r) => 100 * r.family.overlapping],
  ['insects, average (%)', (r) => 100 * avg(r.insectFill)],
  ['lowest from June (%)', (r) => 100 * Math.min(...r.insectFill.slice(SETTLED_NIGHT))],
];

const gardens: [string, Result[]][] = [
  ['bare', range(seeds).map((s) => play(s, makeSafe))],
  ['bare, dangers', range(seeds).map((s) => play(s))],
  ['stocked', range(seeds).map((s) => play(s, stockGarden))],
  ['stocked, neglected', range(seeds).map((s) => play(s, stockGarden, neglect))],
  ['stocked, no water', range(seeds).map((s) => play(s, (game) => stockGarden(game, { water: false })))],
  ['stocked, steep pond', range(seeds).map((s) => play(s, (game) => stockGarden(game, { ramp: false })))],
  ['stocked, dangers', range(seeds).map((s) => play(s, (game) => stockGarden(game, { dangers: true })))],
];

console.log(`Season averages over ${seeds} seeds (min–max in brackets)\n`);
const col = 24;
console.log(''.padEnd(col) + gardens.map(([name]) => name.padStart(col)).join(''));
for (const [label, f] of metrics) {
  const cells = gardens.map(([, rs]) => {
    const v = rs.map(f).filter(Number.isFinite); // a season without young has no weights for them
    if (!v.length) return '–'.padStart(col);
    return `${avg(v).toFixed(1)} (${Math.min(...v).toFixed(0)}–${Math.max(...v).toFixed(0)})`.padStart(col);
  });
  console.log(label.padEnd(col) + cells.join(''));
}

function range(n: number): number[] {
  return Array.from({ length: n }, (_, i) => i + 1);
}
function avg(v: number[]): number {
  return v.reduce((a, b) => a + b, 0) / v.length;
}
