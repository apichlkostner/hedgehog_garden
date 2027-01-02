// Reads a saved game, and brings one from an older version of the game up to date.
import { canFix, findTiles, insectCapacity } from '../model/garden';
import { QUIRKS, TRAITS, drawQuirk, drawTraits } from '../model/character';
import { scatter } from '../model/numbers';
import type { GameState, Garden, HedgehogRecord, Tile } from '../model/types';
import { allTasksDone } from './first-tasks';
import { averageTemperature, newcomersAreYoung } from './calendar';

const OLD_SAVE_WORMS = 0.2;
/** The age of a grown hedgehog in a save from before ages: the one with the lower goal, so that the update costs nobody a hedgehog. */
const OLD_SAVE_WINTERS = 1;

/** Reads a saved game and brings an old one up to date. Null if it can't be read. Storage is in saves.ts. */
export function parseGame(text: string): GameState | null {
  try {
    const game = JSON.parse(text) as GameState;
    if (game?.version !== 1) return null;
    updateOldGarden(game.garden);
    for (const hedgehog of game.hedgehogs) updateOldHedgehog(hedgehog, game);
    game.former ??= []; // saves from before the album
    for (const hedgehog of [...game.hedgehogs, ...game.former]) replaceUnknownCharacter(hedgehog);
    updateOldGame(game);
    return game;
  } catch {
    return null;
  }
}

/** After the garden and the hedgehogs, which the tasks look at. */
function updateOldGame(game: GameState): void {
  game.temperature ??= averageTemperature(game); // saves from before temperatures
  game.weather ??= 'mild'; // saves from before the weather
  game.dryNights ??= 0;
  game.knownAccidents ??= []; // saves from before the free first flight
  // Saves from before the first tasks: a garden that has it all is not congratulated afterwards.
  game.firstTasksDone ??= game.year > 1 || allTasksDone(game);
}

function updateOldGarden(garden: Garden): void {
  for (const tile of garden.tiles as (Tile & { ramp?: boolean })[]) {
    // Saves from before insect populations: that habitat is established, so it is full.
    const capacity = insectCapacity(tile.type);
    if (capacity) tile.insects ??= capacity;
    // Saves from when a pond was the only danger: its ramp had a field of its own.
    if (tile.ramp !== undefined) tile.fixed ??= tile.ramp;
    delete tile.ramp;
  }
  // Saves from before ramps: ponds were always safe, so each gets one. The first tile with a
  // bank takes it; the pond's other tiles are then safe and get none.
  for (const { x, y, tile: pond } of findTiles(garden, (tile) => tile.type === 'pond')) {
    pond.fixed ??= canFix(garden, x, y).ok;
  }
}

function updateOldHedgehog(hedgehog: HedgehogRecord & { bornThisYear?: boolean }, game: GameState): void {
  hedgehog.awayNights ??= 0;
  // Saves from before illness: everybody starts with a load that doesn't show.
  hedgehog.worms ??= OLD_SAVE_WORMS;
  hedgehog.germs ??= 0;
  hedgehog.poison ??= 0; // saves from before the rat poison
  // Saves from before the age: some only knew who was born this year, older ones not even that.
  const young = hedgehog.bornThisYear ?? wasBornThisYear(hedgehog, game.night);
  hedgehog.winters ??= young ? 0 : OLD_SAVE_WINTERS;
  delete hedgehog.bornThisYear;
  hedgehog.frame ??= 1;
  hedgehog.thirst ??= 0;
  addLifeStory(hedgehog, game);
}

/** For saves from before the album. What nobody knows any more is guessed, the looks from the id. */
function addLifeStory(hedgehog: HedgehogRecord, { night, year }: GameState): void {
  hedgehog.father ??= null;
  hedgehog.mate ??= null;
  hedgehog.firstYear ??= guessFirstYear(hedgehog, night, year);
  hedgehog.weights ??= night ? [hedgehog.weight] : []; // in April it is no longer the weight after the last night
  hedgehog.seed ??= scatter(hedgehog.id);
}

/** Draws a new trait or quirk where the save has none, or one that this version of the game doesn't know. */
function replaceUnknownCharacter(hedgehog: HedgehogRecord): void {
  const { traits, quirk } = hedgehog;
  const areKnown = Array.isArray(traits) && traits.length === 2 && traits.every((trait) => TRAITS.includes(trait));
  if (!areKnown) hedgehog.traits = drawTraits();
  if (!QUIRKS.includes(quirk)) hedgehog.quirk = drawQuirk();
}

function guessFirstYear(hedgehog: HedgehogRecord, night: number, year: number): number {
  const bornHere = hedgehog.mother !== null;
  if (bornHere) return Math.max(1, year - hedgehog.winters);
  return isMetThisYear(hedgehog, night) ? year : Math.max(1, year - 1);
}

/** A first night still to come, or more visits than nights since, means an earlier year. */
const isMetThisYear = ({ firstSeen, visits }: HedgehogRecord, night: number): boolean =>
  firstSeen < night && visits <= night - firstSeen;

/** A guess for saves that don't say it: young are those born here or met in autumn, if that was this year. */
function wasBornThisYear(hedgehog: HedgehogRecord, night: number): boolean {
  if (hedgehog.hoglet) return true;
  const bornHere = hedgehog.mother !== null;
  return isMetThisYear(hedgehog, night) && (bornHere || newcomersAreYoung(hedgehog.firstSeen));
}
