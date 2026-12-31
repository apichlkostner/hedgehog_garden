// Plays the seasons of the balance report, without the bare garden with dangers, and writes them night by night as CSV files, for plots.
// Usage: npm run sim:csv [-- seeds]     (default 10 seeds; seeds 1..n, so runs are repeatable)
import { mkdirSync, writeFileSync } from 'node:fs';
import { makeSafe, stockGarden } from '../src/dev/demo';
import type { GameState } from '../src/model/types';
import { runSeason } from './season';

declare const process: { argv: string[] };

const OUT = 'sim-output';

const seeds = Number(process.argv[2] ?? 10);
if (!Number.isInteger(seeds) || seeds < 1) throw new Error(`seeds must be a positive integer, got ${process.argv[2]}`);

const gardens: [string, (game: GameState) => void][] = [
  ['bare', makeSafe],
  ['stocked', stockGarden],
  ['no_water', (game) => stockGarden(game, { water: false })],
  ['steep', (game) => stockGarden(game, { ramp: false })],
  ['dangers', (game) => stockGarden(game, { dangers: true })],
];

type Cell = string | number | boolean | null;
const nights: Cell[][] = [];
const hedgehogs: Cell[][] = [];

for (const [garden, setup] of gardens) {
  for (let seed = 1; seed <= seeds; seed++) {
    runSeason(seed, setup, (n) => {
      nights.push([
        garden,
        seed,
        n.night,
        n.temperature,
        n.weather,
        n.visits,
        n.coins,
        n.insectFill.toFixed(4),
        n.rescues,
        n.births,
        n.thirsty,
      ]);
      for (const h of n.hogs) {
        hedgehogs.push([
          garden,
          seed,
          n.night,
          h.id,
          h.name,
          h.sex,
          h.weight,
          h.bornThisYear,
          h.hoglet,
          h.awayNights,
          h.ate,
          h.delta,
          h.winters,
          h.goal,
          h.thirst.toFixed(2),
        ]);
      }
    });
  }
}

mkdirSync(OUT, { recursive: true });
write('nights.csv', 'garden,seed,night,temperature,weather,visits,coins,insect_fill,rescues,births,thirsty', nights);
write(
  'hedgehogs.csv',
  'garden,seed,night,id,name,sex,weight,born_this_year,hoglet,away_nights,ate,delta,winters,goal,thirst',
  hedgehogs,
);

/** No quoting: no value here contains a comma. */
function write(file: string, header: string, rows: Cell[][]): void {
  const cell = (c: Cell) => (typeof c === 'boolean' ? Number(c) : (c ?? ''));
  writeFileSync(`${OUT}/${file}`, [header, ...rows.map((r) => r.map(cell).join(','))].join('\n') + '\n');
  console.log(`${OUT}/${file}: ${rows.length} rows`);
}
