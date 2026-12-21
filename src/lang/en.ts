// English texts. This is the reference dictionary: every other language is typed as
// Messages, so a missing or misspelt key is a type error.
// Messages that need grammar (plurals, gender, articles) are functions of their parameters.
import type { PlaceReason } from '../garden';
import type { ActorState } from '../night';
import type { TileType } from '../types';

const TILES: Record<TileType, { name: string; desc: string }> = {
  grass:   { name: 'Lawn', desc: 'Short grass with a few worms.' },
  fence:   { name: 'Fence', desc: 'Solid fence. Hedgehogs can only get through holes.' },
  flowers: { name: 'Wildflowers', desc: 'Native flowers attract beetles and caterpillars.' },
  shrub:   { name: 'Native shrub', desc: 'Dense cover where hedgehogs feel safe.' },
  logs:    { name: 'Log pile', desc: 'Rotting wood full of beetles and woodlice.' },
  leaves:  { name: 'Leaf pile', desc: 'Insects, plus a simple nest site for one hedgehog.' },
  compost: { name: 'Compost heap', desc: 'Worms and slugs: a hedgehog buffet.' },
  pond:    { name: 'Pond', desc: 'Natural water with sloped edges. Hedgehogs drink at the side.' },
  water:   { name: 'Water dish', desc: 'A shallow dish of fresh water. Never give milk!' },
  food:    { name: 'Feeding station', desc: 'Refilled every evening with 4 portions of hedgehog food.' },
  house:   { name: 'Hedgehog house', desc: 'The best nest site. Mothers raise hoglets here.' },
  hole:    { name: 'Fence hole', desc: 'A 13 cm gap so hedgehogs can get in. Must go on the fence.' },
};

/** "log pile": an item name inside a sentence. */
const lower = (t: TileType): string => TILES[t].name.toLowerCase();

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

  tiles: TILES,

  /** What a hedgehog is doing, as shown in the panel and tooltip. */
  states: {
    waiting: 'not here yet', idle: 'looking around', wander: 'exploring', sniff: 'sniffing',
    toInsect: 'chasing a snack', eat: 'eating', toFood: 'heading to the feeder', feed: 'at the feeder',
    toWater: 'going for a drink', drink: 'drinking', toNest: 'going to bed', toHole: 'leaving',
    sleeping: 'asleep', gone: 'left the garden',
  } satisfies Record<ActorState, string>,

  /** The season runs April to November. */
  months: ['April', 'May', 'June', 'July', 'August', 'September', 'October', 'November'],
  date: (p: { year: number; month: string; night: number; nights: number }) =>
    `Year ${p.year} · ${p.month} · night ${p.night} of ${p.nights}`,

  place: {
    notOnFence: 'Fence holes go on the fence.',
    cornerPost: 'Not on a corner post.',
    isFence: 'That is the fence.',
    occupied: 'Something is already here. Remove it first.',
  } satisfies Record<PlaceReason, string>,

  tooltip: {
    homeOf: (p: { names: string }) => `Home of ${p.names}`,
    emptyNest: 'Empty: waiting for a tenant',
    hoglet: '(hoglet)',
    portions: (p: { left: number; total: number }) => `${p.left} of ${p.total} portions left`,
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
