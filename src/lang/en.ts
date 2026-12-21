// English texts. This is the reference dictionary: every other language is typed as
// Messages, so a missing or misspelt key is a type error.
// Messages that need grammar (plurals, gender, articles) are functions of their parameters.
import { def } from '../garden';
import type { TileType } from '../types';

// Temporary: item names still live in ITEMS until they move into this file.
const lower = (t: TileType): string => def(t).name.toLowerCase();

export const en = {
  langName: 'English',

  /** Static texts in index.html, filled by translatePage(). */
  page: {
    appTitle: 'Hedgehog Garden',
    newGame: 'New game',
    dayHeading: '☀️ Daytime: tend your garden',
    startNight: '🌙 Start the night',
    nightHeading: '🌙 Night',
    skip: '⏩ Skip to dawn',
    yourHedgehogs: 'Your hedgehogs',
    goodMorning: 'Good morning! ☀️',
  },

  tools: {
    inspect: { name: 'Look', desc: 'Hover over anything to learn about it.' },
    remove: { name: 'Remove', desc: 'Clear a tile. You get half the cost back.' },
  },
  notEnoughCoins: 'Not enough coins.',
  confirmNewGame: 'Start a new garden? Your current garden and hedgehogs will be lost.',

  hogs: {
    none: 'No hedgehogs yet. Make the garden inviting and start the night!',
    hoglet: '🍼 hoglet',
    livesIn: (p: { item: TileType }) => `🏡 lives in ${lower(p.item)}`,
    visitor: '🚶 visitor',
    elsewhere: 'elsewhere tonight',
    visits: (p: { n: number }) => `${p.n} visit${p.n === 1 ? '' : 's'}`,
    hunger: (p: { pct: number }) => `hunger ${p.pct}%`,
  },

  follow: {
    hint: 'Click a hedgehog to follow it.',
    needs: (p: { hunger: number; thirst: number }) => `Hunger ${p.hunger}% · thirst ${p.thirst}%`,
    tonight: (p: { bugs: number; meals: number; drank: boolean }) =>
      `Tonight: ${p.bugs} bugs, ${p.meals} meals${p.drank ? ', had a drink' : ''}`,
  },

  report: {
    hedgehog: 'Hedgehog', bugs: 'Bugs', meals: 'Meals', water: 'Water', weight: 'Weight',
    noVisitors: 'No hedgehogs visited last night. Try more habitat, food, water, or another fence hole.',
    earned: (p: { coins: number }) => `You earned <b>🪙 ${p.coins}</b> for looking after your visitors.`,
    winter: '❄️ Winter is coming',
    ready: (p: { min: number; names: string; bonus: number }) =>
      `Ready to hibernate (≥ ${p.min} g): <b>${p.names}</b>. Bonus 🪙 ${p.bonus}.`,
    noneReady: 'No hedgehog was heavy enough to hibernate safely this year.',
    rescued: (p: { names: string }) => `Too light for winter, taken to a hedgehog rescue: ${p.names}.`,
    newYear: (p: { year: number }) => `Spring arrives: welcome to year ${p.year}!`,
  },
};

export type Messages = typeof en;
