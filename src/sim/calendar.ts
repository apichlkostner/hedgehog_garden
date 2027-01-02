// The season calendar: months, temperatures and the weather, and what they mean for the prey.
import type { GameDate } from '../model/messages';
import type { GameState, PreyActivity, PreyKind, Weather } from '../model/types';

export const NIGHT_LENGTH = 120; // simulated seconds

/** Insect multiplier per month of the season, April to November. */
const INSECT_SEASON = [0.7, 0.9, 1.1, 1.2, 1.2, 1.0, 0.8, 0.6];
/** Average night temperature in °C, April to November, and how far a night can be from it. */
export const NIGHT_TEMPERATURE = [4, 8, 12, 14, 13, 10, 6, 2];
const TEMPERATURE_SPREAD = 4;

export const WEATHERS: Weather[] = ['mild', 'rain', 'dry'];
/** Chance per night of rain, and that a dry spell begins, April to November. */
const RAIN_CHANCE = [0.3, 0.3, 0.3, 0.3, 0.3, 0.25, 0.3, 0.3];
const DRY_CHANCE = [0.05, 0.05, 0.08, 0.2, 0.2, 0.12, 0, 0];
/** How many nights a dry spell lasts, at least and at most. */
const DRY_SPELL = [2, 4];
export const MAX_DRY_NIGHTS = DRY_SPELL[1];
/** Prey that needs a wet ground, and how active it is in each weather. The rest of the prey cares less. */
const MOIST_PREY: PreyKind[] = ['worm', 'slug'];
const MOIST_ACTIVITY: Record<Weather, number> = { mild: 1, rain: 2.5, dry: 0.1 };
const OTHER_ACTIVITY: Record<Weather, number> = { mild: 1, rain: 0.9, dry: 0.85 };
/** How much less active prey is per °C that a night is colder than usual in its month. */
const COLD_MOIST = 0.02;
const COLD_OTHER = 0.1;

export const SEASON_MONTHS = INSECT_SEASON.length;
export const NIGHTS_PER_MONTH = 3;
export const SEASON_NIGHTS = SEASON_MONTHS * NIGHTS_PER_MONTH;

/** From this month on (September), a light hedgehog nobody has seen before was born this year. */
const YOUNG_NEWCOMERS_FROM = 5;
export const newcomersAreYoung = (night: number): boolean => night >= YOUNG_NEWCOMERS_FROM * NIGHTS_PER_MONTH;

/** A night of the season, counted from 0, in a year, counted from 1. */
type SeasonNight = Pick<GameState, 'year' | 'night'>;

export const monthIndex = ({ night }: Pick<SeasonNight, 'night'>): number =>
  Math.min(SEASON_MONTHS - 1, Math.floor(night / NIGHTS_PER_MONTH));
/** All nights that are over, since the garden's first. */
export const nightsPlayed = ({ year, night }: SeasonNight): number => (year - 1) * SEASON_NIGHTS + night;
export const averageTemperature = (game: GameState): number => NIGHT_TEMPERATURE[monthIndex(game)];

/** A random temperature for the coming night, in whole degrees around the month's average. */
export const drawTemperature = (game: GameState): number =>
  averageTemperature(game) + Math.round((Math.random() * 2 - 1) * TEMPERATURE_SPREAD);

/** The weather of the coming night. A dry spell lasts for some nights, and then something else follows. */
export function drawWeather(game: GameState): void {
  if (game.dryNights > 1) {
    game.dryNights--;
    return;
  }
  const month = monthIndex(game);
  const dryChance = game.weather === 'dry' ? 0 : DRY_CHANCE[month];
  const luck = Math.random();
  if (luck < dryChance) game.weather = 'dry';
  else if (luck < dryChance + RAIN_CHANCE[month]) game.weather = 'rain';
  else game.weather = 'mild';
  const [least, most] = DRY_SPELL;
  game.dryNights = game.weather === 'dry' ? least + Math.floor(Math.random() * (most - least + 1)) : 0;
}

/** How active each kind of prey is in the coming night: from the month, the weather, and how cold it is for the month. */
export function preyActivity(game: GameState): PreyActivity {
  const cold = Math.max(0, averageTemperature(game) - game.temperature);
  const at = (kind: PreyKind): number => {
    const moist = MOIST_PREY.includes(kind);
    return (
      INSECT_SEASON[monthIndex(game)] *
      (moist ? MOIST_ACTIVITY : OTHER_ACTIVITY)[game.weather] *
      Math.max(0, 1 - cold * (moist ? COLD_MOIST : COLD_OTHER))
    );
  };
  return {
    worm: at('worm'),
    slug: at('slug'),
    beetle: at('beetle'),
    caterpillar: at('caterpillar'),
    woodlouse: at('woodlouse'),
    earwig: at('earwig'),
  };
}

export const gameDate = ({ year, night }: SeasonNight): GameDate => ({
  year,
  month: monthIndex({ night }),
  night: night + 1,
  nights: SEASON_NIGHTS,
});
