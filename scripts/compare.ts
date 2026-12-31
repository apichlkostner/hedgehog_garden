// Shows whether a change of the code leaves the game as it was: plays seeded years in several gardens and writes hashes of
// everything that happens. Run it in the old and in the new version, then compare the two files with diff. The first line that
// differs says in which garden and night, and after how many seconds, something went another way.
// Usage: npm run compare -- file [seed]     (default seed 1; the same seed for both versions)
// If a refactoring renames something that is read here, adapt this file, but keep what it writes and the order.
import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { makeSafe, stockGarden, withSeed } from '../src/dev/demo';
import type { Msg } from '../src/model/messages';
import type { GameState } from '../src/model/types';
import { SEASON_NIGHTS, preyActivity } from '../src/sim/calendar';
import { endNight, newGame } from '../src/sim/game';
import { type Actor, type Insect, Night, STEP } from '../src/sim/night';
import { neglect, tend } from './season';

declare const process: { argv: string[] };

/** More than one, so that also a winter and what follows from it is compared. */
const YEARS = 2;
/** Updates of the night between two lines: 5 simulated seconds. */
const STEPS_PER_LINE = 100;

const [file, seedText = '1'] = process.argv.slice(2);
const seed = Number(seedText);
if (!file) throw new Error('usage: npm run compare -- file [seed]');
if (!Number.isInteger(seed) || seed < 1) throw new Error(`seed must be a positive integer, got ${seedText}`);

interface Setup {
  name: string;
  build: (game: GameState) => void;
  byDay: (game: GameState) => Msg[];
}

const setups: Setup[] = [
  { name: 'stocked', build: (game) => stockGarden(game), byDay: tend },
  { name: 'neglected', build: (game) => stockGarden(game), byDay: neglect },
  { name: 'dangers', build: (game) => stockGarden(game, { dangers: true }), byDay: tend },
  { name: 'no-ramp', build: (game) => stockGarden(game, { ramp: false }), byDay: tend },
  { name: 'no-water', build: (game) => stockGarden(game, { water: false }), byDay: tend },
  { name: 'bare', build: makeSafe, byDay: tend },
];

const lines = setups.flatMap((setup) => withSeed(seed, () => playYears(setup)));
writeFileSync(file, lines.join('\n') + '\n');
console.log(`${file}: ${lines.length} lines`);

function playYears({ name, build, byDay }: Setup): string[] {
  const written: string[] = [];
  const randomCalls = countRandomCalls();
  const game = newGame();
  build(game);
  for (let i = 0; i < YEARS * SEASON_NIGHTS; i++) {
    const when = `${name} year ${game.year} night ${game.night + 1}`;
    const events = byDay(game);
    const night = new Night(game, (event) => events.push(event), preyActivity(game));
    for (let step = 0; !night.done; step++) {
      if (step % STEPS_PER_LINE === 0) {
        written.push(`${when} at ${Math.round(step * STEP)} s: ${nightHashes(night, events)} random ${randomCalls()}`);
      }
      night.update(STEP);
    }
    written.push(`${when} at its end: ${nightHashes(night, events)} random ${randomCalls()}`);
    const report = endNight(game, night);
    written.push(`${when} morning: game ${hash(game)} report ${hash(valuesOf(report))} random ${randomCalls()}`);
  }
  return written;
}

/** Counts the calls of Math.random from now on. withSeed() removes the counter again. */
function countRandomCalls(): () => number {
  const random = Math.random;
  let calls = 0;
  Math.random = () => {
    calls++;
    return random();
  };
  return () => calls;
}

function nightHashes(night: Night, events: Msg[]): string {
  const { eaten, meals, droppings, quarrels } = night;
  const traces = [[...eaten], meals.map(({ rec, feeder }) => [rec.id, feeder]), droppings, quarrels, events];
  const machines = [
    night.mowers.map(({ x, y }) => [x, y]),
    night.drones.map(({ x, y, hover, basket }) => [x, y, hover, basket.map(({ rec }) => rec.id)]),
  ];
  return [
    `actors ${hash(night.actors.map(actorValues))}`,
    `insects ${hash(night.insects.map(insectValues))}`,
    `machines ${hash(machines)}`,
    `traces ${hash(traces)}`,
  ].join(' ');
}

function actorValues(actor: Actor): unknown[] {
  return [
    [actor.rec, actor.kind, actor.state, actor.rescued],
    [actor.x, actor.y, actor.facing, actor.moving, actor.curl, actor.path],
    [actor.hunger, actor.thirst, actor.ate, actor.wormy, actor.bowls, actor.drank],
    // As text, since JSON turns Infinity into null
    [actor.spawnAt, actor.leaveAt, actor.leftAt, actor.timer].map(String),
    [actor.appeared, actor.goingHome, actor.leavesGarden, actor.leftThirsty, actor.newResident, actor.elsewhere],
  ];
}

function insectValues({ x, y, kind, age, life, dead, claimed }: Insect): unknown[] {
  return [[x, y, kind, age, life, dead], claimed?.rec.id];
}

/** The values without the names of their fields, so that a field with a new name is no difference. */
function valuesOf(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(valuesOf);
  if (typeof value === 'object' && value !== null) return Object.values(value).map(valuesOf);
  return value;
}

function hash(value: unknown): string {
  return createHash('sha1').update(JSON.stringify(value)).digest('hex').slice(0, 10);
}
