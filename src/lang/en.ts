// English texts. This is the reference dictionary: every other language is typed as
// Messages, so a missing or misspelt key is a type error.
// Messages that need grammar (plurals, gender, articles) are functions of their parameters.
import { CONTACT } from '../ui/contact';
import { icon } from '../art/icons';
import { QUIRK, type Quirk, TRAIT, type Trait } from '../model/character';
import type { PlaceReason } from '../model/garden';
import type { Illness } from '../model/health';
import type { Build } from '../model/hedgehog';
import type { GuestAct, GuestKind, GuestState } from '../sim/guest';
import type { GameDate, LogMessages } from '../model/messages';
import type { ActorState } from '../sim/actor';
import type { FirstTask } from '../sim/first-tasks';
import type { DangerType, FixableType, HedgehogRecord, TileType, Weather } from '../model/types';
import type { WinterHog, WinterMonth, WinterNote } from '../sim/winter';

/** A control and what it does. */
export type Control = readonly [string, string];

/** Lists, so that a language can add a topic or leave one out. */
interface HelpTexts {
  controls: { heading: string; keys: Control[] }[];
  topics: { heading: string; text: string }[];
}

const TILES: Record<TileType, { name: string; desc: string }> = {
  grass: { name: 'Lawn', desc: 'Short grass with a few worms.' },
  fence: { name: 'Fence', desc: 'Solid fence. Hedgehogs can only get through holes.' },
  wall: { name: 'Your house', desc: 'This is where you live. No fence hole can go here.' },
  lightwell: {
    name: 'Light well',
    desc: 'A shaft in front of a cellar window. Its grating only lies on the ground: hedgehogs fall in through the gap at the wall.',
  },
  stairs: { name: 'Cellar stairs', desc: 'Steep steps down to the cellar. Hedgehogs that walk past can fall in.' },
  mower: {
    name: 'Robotic mower',
    desc: "Its charging station. It mows the lawn, but doesn't notice hedgehogs until it touches them.",
  },
  pellets: {
    name: 'Slug pellets',
    desc: 'They kill the prey of the hedgehogs around them. Clear them away with “Remove”.',
  },
  snaptrap: {
    name: 'Snap trap',
    desc: 'Meant for rats, but it snaps at anyone who sniffs at the bait. Clear it away with “Remove”.',
  },
  ratpoison: {
    name: 'Bait box with rat poison',
    desc: 'Small hedgehogs fit through the hole and eat the poison. Clear the box away with “Remove”.',
  },
  flowers: { name: 'Wildflowers', desc: 'Native flowers attract beetles and caterpillars.' },
  shrub: { name: 'Native shrub', desc: 'Dense cover where hedgehogs feel safe.' },
  logs: { name: 'Log pile', desc: 'Rotting wood full of beetles and woodlice.' },
  leaves: { name: 'Leaf pile', desc: 'Insects, plus a simple nest site for one hedgehog.' },
  compost: { name: 'Compost heap', desc: 'Worms, slugs, beetles and woodlice: a hedgehog buffet.' },
  pond: { name: 'Pond', desc: 'Hedgehogs drink at the edge. Only safe with a ramp as a way out.' },
  water: { name: 'Water dish', desc: 'A shallow dish of fresh water. Never give milk!' },
  food: {
    name: 'Feeding station',
    desc: 'Refilled every evening with 4 portions of hedgehog food. The more hedgehogs eat here, the sooner it needs cleaning.',
  },
  house: { name: 'Hedgehog house', desc: 'The best nest site. Mothers raise hoglets here.' },
  birdfeeder: {
    name: 'Bird feeder',
    desc: 'Sparrows and squirrels visit the garden more often. Hedgehogs don’t care about it.',
  },
  hole: { name: 'Fence hole', desc: 'A 13 cm gap so hedgehogs can get in. Must go on the fence.' },
};

/** "log pile": an item name inside a sentence. */
const lower = (t: TileType): string => TILES[t].name.toLowerCase();

/** How full a habitat item is. Name the amount, not a trend: it may be growing or being eaten. */
export type InsectLevel = 'scarce' | 'some' | 'plenty';
const INSECT_LEVELS: Record<InsectLevel, string> = { scarce: 'scarce', some: 'some', plenty: 'plenty' };

const MONTHS = ['April', 'May', 'June', 'July', 'August', 'September', 'October', 'November'];
const date = (d: GameDate): string => `Year ${d.year} · ${MONTHS[d.month]} · night ${d.night} of ${d.nights}`;

/** Where it fell in, and what makes that place safe. Without a danger, an old log entry about the pond. */
const FELL_INTO = { pond: 'the pond', lightwell: 'the light well', stairs: 'the cellar stairs' };
const ADVICE: Record<DangerType, string> = {
  pond: 'A ramp makes the pond safe.',
  lightwell: 'A grille that also covers the window makes the light well safe.',
  stairs: 'Bricks on the steps make the cellar stairs safe.',
  mower: 'With a timer, the mower only runs by day.',
  snaptrap: 'On the ground, a snap trap is never safe for hedgehogs. Clear it away.',
};

/** "Bramble and Hazel", "Bramble, Hazel and Pip". */
const list = (names: string[]): string =>
  names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;

/** An amount with the drawn coin: only for texts that are shown as HTML. */
const coins = (n: number): string => `${icon('coin', 'coins')}\u00a0${n}`;

/** Each completes the sentence “Bramble is …”. */
const TRAITS: Record<Trait, string> = {
  [TRAIT.bolts]: 'quick to run away',
  [TRAIT.standsFirm]: 'not easily scared',
  [TRAIT.huffs]: 'quick to huff',
  [TRAIT.calm]: 'calm',
  [TRAIT.staysCurled]: 'very thorough at rolling up',
  [TRAIT.uncurlsSoon]: 'never rolled up for long',
  [TRAIT.climber]: 'a real mountaineer',
  [TRAIT.grounded]: 'rarely off the ground',
  [TRAIT.shoves]: 'quick to shove things aside',
  [TRAIT.careful]: 'careful',
  [TRAIT.curious]: 'curious',
  [TRAIT.gourmet]: 'choosy about food',
  [TRAIT.greedy]: 'greedy',
  [TRAIT.sleepy]: 'sleepy',
  [TRAIT.lively]: 'lively',
  [TRAIT.leisurely]: 'leisurely',
  [TRAIT.noisy]: 'noisy',
  [TRAIT.persistent]: 'persistent',
  [TRAIT.clumsy]: 'clumsy',
};

/** What is special about it, as a sentence. */
const QUIRKS: Record<Quirk, (name: string) => string> = {
  [QUIRK.sniffsTheWind]: (name) => `${name} often stops halfway and holds its nose into the wind.`,
  [QUIRK.rain]: (name) => `After rain, ${name} spends a long time looking for earthworms.`,
  [QUIRK.earwigs]: (name) => `${name} would walk right across the garden for an earwig.`,
  [QUIRK.leafOnSpines]: (name) => `${name} often has a leaf stuck to the spines.`,
  [QUIRK.sneezes]: (name) => `${name} often sneezes when soil gets on its nose while digging.`,
  [QUIRK.smacks]: (name) => `${name} smacks so loudly that everyone knows who is eating.`,
  [QUIRK.sameWay]: (name) => `${name} takes the same way every night, step for step.`,
  [QUIRK.secretPaths]: (name) => `${name} knows every secret path under the shrubs.`,
  [QUIRK.rustles]: (name) => `${name} rustles so loudly in the leaves that one expects a much larger animal.`,
  [QUIRK.flowers]: (name) => `${name} pushes straight through the flowers instead of going around them.`,
  [QUIRK.snores]: (name) => `${name} snores. You can hear it through the leaves.`,
  [QUIRK.drinksLong]: (name) => `${name} often takes a long drink before moving on.`,
  [QUIRK.compost]: (name) => `${name} spends a long time poking about in the compost heap.`,
  [QUIRK.hides]: (name) => `${name} sometimes hides so well that nobody is looking any more.`,
  [QUIRK.blackbird]: (name) => `${name} is sometimes still about when the first blackbird sings.`,
  [QUIRK.hearsBeetles]: (name) => `${name} hears a beetle long before it can be seen.`,
  [QUIRK.sniffsTwice]: (name) => `${name} sniffs at everything twice, to be on the safe side.`,
  [QUIRK.stretches]: (name) => `${name} has a good long stretch before setting out.`,
  [QUIRK.nestLeaves]: (name) => `${name} always carries a few more leaves into the nest.`,
};

/** The first signs of an illness, and what helps. */
const SIGNS: Record<Illness, (name: string) => string> = {
  worms: (name) =>
    `${name} is coughing: too many worms. They come with slugs and earthworms, and make a hedgehog thinner over time. Where there are plenty of insects to eat, a hedgehog often gets over it by itself.`,
  germs: (name) =>
    `${name} has an upset stomach and leaves green droppings. Germs like these spread where many hedgehogs eat at a dirty feeding station.`,
  poison: (name) => `${name} has eaten rat poison. It causes internal bleeding, and that only shows days later.`,
};

const FORECAST = {
  rain: 'Rain tonight. It brings worms and slugs to the surface.',
  dry: 'A dry night ahead. Worms stay deep in the ground, and hedgehogs get very thirsty: is there water in the garden?',
};

/** Log and morning-report messages, one per key in LogMessages (src/model/messages.ts). */
const log: LogTexts = {
  newHog: (p) => `A new hedgehog squeezed through the fence. Let's call ${p.sex === 'f' ? 'her' : 'him'} ${p.name}.`,
  visitor: (p) => `${p.name} is back for a visit.`,
  hogletOut: (p) => `Hoglet ${p.name} toddles out of the nest.`,
  familyOut: (p) => `${p.mother} leads ${list(p.names)} out into the garden.`,
  wakesUp: (p) => `${p.name} wakes up in the ${lower(p.item)}.`,
  thirstyLeft: (p) => `${p.name} finds nothing to drink here and leaves to look for water.`,
  thirstyHome: (p) => `${p.name} finds nothing to drink here and goes home early.`,
  quarrel: (p) => `${p.winner} and ${p.loser} quarrel over the food. ${p.loser} gives way.`,
  quarrelMet: (p) => `${p.winner} and ${p.loser} run into each other and quarrel. ${p.loser} gives way.`,
  quarrels: (p) =>
    `${p.count} quarrels at the feeding stations. Hedgehogs like to eat alone. To help them meet less often, place several feeding stations far apart and, above all, offer plenty of natural food: insects live in log piles, leaves, compost, wildflowers and under shrubs.`,
  movedIn: (p) => `${p.name} moved into your ${lower(p.item)}!`,
  grownUp: (p) => `${p.name} is all grown up (${p.weight} g) and has left the nest.`,
  courting: (p) => `${p.male} is circling ${p.female}, and she huffs at him: a hedgehog carousel!`,
  mated: (p) => `${p.male} has won ${p.female} over. They mate, and then each goes its own way.`,
  litter: (p) =>
    `${p.mother} had ${p.names.length} hoglets: ${list(p.names)}!${p.father ? ` Their father is ${p.father}.` : ''}`,
  fellIn: (p) =>
    `${p.name} fell into ${FELL_INTO[p.danger ?? 'pond']} and can't get out. The rescue drone is on its way!`,
  mowerHurt: (p) => `The robotic mower has hurt ${p.name}. The rescue drone is on its way!`,
  trapHurt: (p) => `${p.name} was caught in a snap trap and is badly hurt. The rescue drone is on its way!`,
  ateBait: (p) => `${p.name} squeezes into the bait box for rats and eats from it. Nothing shows yet…`,
  passedSafely: (p) =>
    `${p.name} strolls past the ${p.danger === 'stairs' ? 'cellar stairs. Good that there are bricks on the steps' : 'light well. Good that there is a grille on it'}!`,
  searchYoung: (p) => `${p.mother} has hoglets in the garden! The drone is searching the houses for them.`,
  foundYoung: (p) => `Found! The drone is taking ${list(p.names)} to their mother.`,
  droneRescue: (p) =>
    `The drone took ${list(p.names)} to the rescue centre for a month. ${p.nextCost ? `That was free, because it was the first accident of this kind here. From the next one on, each flight costs ${coins(p.nextCost)}.` : `That cost ${coins(p.coins)}.`} ${ADVICE[p.danger ?? 'pond']}`,
  youngRescue: (p) =>
    `The drone flew again to bring ${list(p.names)} to their mother ${p.mother}. ${p.free ? 'This flight was free.' : `That cost ${coins(p.coins)}.`}`,
  signs: (p) => SIGNS[p.illness](p.name),
  fellIll: (p) =>
    `${p.illness === 'poison' ? `${SIGNS.poison(p.name)} ` : ''}${p.name} is lying in the garden in broad daylight, too ill to hide. Click or tap ${p.name} to call the rescue centre!`,
  centreCalled: (p) =>
    `The rescue centre has fetched ${list([p.name, ...p.young])} and is taking good care of ${p.young.length ? 'them' : 'the patient'}. Good that you looked!${p.poisoned ? ` There is an antidote, and ${p.name} was lucky: rescue centres report that for most poisoned hedgehogs help comes too late.` : ''}`,
  sickFound: (p) => `${p.name} is still lying in the garden, very ill. The rescue drone is on its way!`,
  sickRescue: (p) =>
    `The drone took ${list(p.names)} to the rescue centre. After so long without help, the cure takes two months. That cost ${coins(p.coins)}. If you call by day, the centre comes for free.`,
  feederDirty: () =>
    'A feeding station is very dirty, and germs spread there. Click or tap it with “Look” to clean it.',
  feederCleaned: () => 'The feeding station is clean again.',
  backAgain: (p) => `${p.name} is well again and back from the rescue centre.`,
  allBackAgain: (p) => `${list(p.names)} are well again and back from the rescue centre.`,
  evicted: (p) => `${p.name} lost their home when you removed the ${lower(p.item)}.`,
  dusk: (p) => `Dusk falls. ${date(p.date)}.`,
  quiet: () => '…the garden is quiet. Without a fence hole no hedgehog can get in.',
  morning: (p) => `Morning: you earned ${coins(p.coins)}.`,
  forecast: (p) => FORECAST[p.weather],
  freshGarden: () => 'A fresh garden. Add habitat, then start the night to meet your first hedgehogs.',
  dangers: () => 'Not everything here is safe for hedgehogs yet. Take a look around your garden!',
  insectsDying: (p) =>
    `The insects in the ${lower(p.item)} are dying, and it isn't only the hedgehogs. Look what is lying around there.`,
  pelletsGone: () => 'The slug pellets are gone. The insects around them can recover.',
  trapGone: () => 'The snap trap is gone. Against rats it helps most to leave nothing edible lying around.',
  ratPoisonGone: () => 'The rat poison is gone. It belongs in hazardous waste, not in the bin.',
  houseSafe: (p) =>
    `Well done: everything around the house is safe for hedgehogs now! You get ${coins(p.coins)}. ${p.plaque ? 'The house now wears the plaque “Hedgehog-friendly garden”.' : 'As soon as every pond has a ramp too, the house gets the plaque “Hedgehog-friendly garden”.'}`,
  plaqueGone: () => 'The plaque was taken down: a pond has no ramp, and hedgehogs could fall in.',
  plaqueUp: () => 'Everything is safe: the plaque “Hedgehog-friendly garden” is on the house!',
  firstTasksDone: () =>
    'Well done: you have taken all the first steps! Now help your hedgehogs to be heavy enough by winter.',
  welcome: () => 'Welcome! By day, add habitat to your garden. By night, watch who visits.',
  tip: () =>
    'Hedgehogs need a way in (fence holes), insects (logs, compost, leaves, flowers), water and somewhere to nest.',
};

export const en = {
  langName: 'English',

  /** Static texts in index.html, filled by translatePage(). */
  page: {
    appTitle: 'Hedgehog Garden',
    gardens: 'Gardens',
    fullscreen: 'Full screen',
    sound: 'Sound',
    soundOff: 'Turn the sound off',
    soundOn: 'Turn the sound on',
    show3d: 'Show the garden in 3D',
    showFlat: 'Show the garden flat',
    no3d: "The garden can't be shown in 3D here. The browser may lack WebGL, or the connection failed.",
    dayHeading: 'Daytime: tend your garden',
    firstTasks: 'First steps',
    startNight: 'Start the night',
    dangerHint:
      'Some things in your garden harm hedgehogs. Point at anything that looks suspicious to read what can be done.',
    nightHeading: 'Night',
    pause: 'Pause (P)',
    playOn: 'Play on (P)',
    skip: 'Skip to dawn',
    winterHeading: 'Winter',
    skipWinter: 'Skip to spring',
    yourHedgehogs: 'Your hedgehogs',
    album: 'Album',
    overview: 'All photos',
    back: '← Back',
    previous: '‹ Previous hedgehog',
    next: 'Next hedgehog ›',
    goodMorning: 'Good morning!',
    yourGardens: 'Your gardens',
    newGarden: 'New garden',
    importGarden: 'Import a file',
    close: 'Close',
    saveWarning: 'Your garden is not being saved!',
    saveAgain: 'Save again',
    exportUnsaved: 'Export this garden',
    help: 'Help',
    showTour: 'Show the tour',
    tourNext: 'Next',
    tourBack: 'Back',
    tourSkip: 'Skip',
    tourEnd: "Let's go!",
    about: 'Contact & privacy',
  },

  tiles: TILES,

  /** What a hedgehog is doing, as shown in the panel and tooltip. */
  states: {
    waiting: 'not here yet',
    idle: 'looking around',
    wander: 'exploring',
    sniff: 'sniffing',
    toInsect: 'chasing a snack',
    eat: 'eating',
    toFood: 'heading to the feeder',
    feed: 'at the feeder',
    toWater: 'going for a drink',
    drink: 'drinking',
    atBait: 'eating rat poison',
    avoid: 'keeping out of the way',
    quarrel: 'quarrelling',
    rolledUp: 'rolled up into a ball',
    follow: 'following its mother',
    toMate: 'following the scent of a female',
    courting: 'courting',
    courted: 'being courted, and huffing',
    paired: 'mating',
    toNest: 'going to bed',
    toHole: 'leaving',
    sleeping: 'asleep',
    gone: 'left the garden',
    inPond: 'in the pond, waiting for the drone',
    trapped: 'trapped, waiting for the drone',
    hurt: 'hurt, waiting for the drone',
    sick: 'ill, waiting for the drone',
    airlift: 'flying to the rescue centre',
    curledUp: 'curled up, waiting',
  } satisfies Record<ActorState, string>,

  /** Animals that only pass through. */
  guests: {
    cat: {
      name: 'Cat',
      states: {
        arrive: 'coming over the fence',
        walk: 'exploring the garden',
        sit: 'sitting and watching',
        watch: 'wary of a hedgehog',
        ride: 'riding the mower',
        leave: 'on its way out',
      },
    },
    blackbird: {
      name: 'Blackbird',
      states: {
        arrive: 'flying in',
        walk: 'hopping along',
        sit: 'listening for worms',
        watch: 'watching out',
        ride: 'riding along',
        leave: 'flying away',
      },
    },
    squirrel: {
      name: 'Squirrel',
      states: {
        arrive: 'coming along the fence',
        walk: 'scurrying through the garden',
        sit: 'on the lookout',
        watch: 'watching out',
        ride: 'riding along',
        leave: 'scurrying away',
      },
    },
    sparrow: {
      name: 'House sparrow',
      states: {
        arrive: 'flying in',
        walk: 'hopping along',
        sit: 'looking for seeds',
        watch: 'watching out',
        ride: 'riding along',
        leave: 'flying away',
      },
    },
  } satisfies Record<GuestKind, { name: string; states: Record<Exclude<GuestState, GuestAct>, string> }>,
  /** What only some of them do. */
  guestActs: {
    sing: 'singing',
    feed: 'eating at the bird feeder',
    bury: 'burying a nut',
  } satisfies Record<GuestAct, string>,

  date,
  temperature: (p: { degrees: number }) => `${p.degrees} °C`,
  temperatureHint:
    "Tonight's temperature. The colder the night, the more weight it costs the hedgehogs, and the fewer insects are out.",
  /** Next to the temperature; nothing on a mild night. The hint explains it. */
  weather: { rain: 'Rain', dry: 'Dry' } satisfies Record<Exclude<Weather, 'mild'>, string>,
  weatherHint: FORECAST satisfies Record<Exclude<Weather, 'mild'>, string>,

  place: {
    notOnFence: 'Fence holes go on the fence.',
    cornerPost: 'Not on a corner post.',
    isFence: 'That is the fence.',
    occupied: 'Something is already here. Remove it first.',
    isHouse: 'This belongs to your house.',
    nothingToFix: 'There is no danger here.',
    needsBank: 'The ramp must reach the bank. Place it at the edge of the pond.',
    alreadySafe: 'This is already safe.',
    justRemove: 'Nothing makes this safe. Remove it.',
  } satisfies Record<PlaceReason, string>,

  tooltip: {
    homeOf: (p: { names: string }) => `Home of ${p.names}`,
    emptyNest: 'Empty: waiting for a tenant',
    hoglet: '(hoglet)',
    portions: (p: { left: number; total: number }) => `${p.left} of ${p.total} portions left`,
    dirty: 'Dirty: germs spread here.',
    clickToClean: 'Click or tap with “Look” to clean it.',
    safe: {
      pond: 'Safe: a ramp leads out',
      lightwell: 'Safe: a grille covers the shaft and the window, without a gap',
      stairs: 'Safe: bricks make the steps lower',
      mower: 'Safe: a timer lets it run only by day',
    } satisfies Record<FixableType, string>,
    unsafe: {
      pond: 'Steep sides: a hedgehog that falls in is trapped. Add a ramp with “Make safe”.',
      lightwell: 'Open at the wall: a hedgehog that falls in is trapped. Close the gap with “Make safe”.',
      stairs: 'Steps too high to climb: a hedgehog that falls in is trapped. Add bricks with “Make safe”.',
      mower: 'It also runs at night and hurts hedgehogs. Give it a timer with “Make safe”.',
    } satisfies Record<FixableType, string>,
    plaque: 'Hedgehog-friendly garden: no danger is lying in wait for hedgehogs here.',
    poisoned: 'Slug pellets nearby are killing the insects.',
    insects: (p: { level: InsectLevel; left: number; total: number }) =>
      `Insects: ${INSECT_LEVELS[p.level]} (${p.left} of ${p.total})`,
  },

  tools: {
    inspect: {
      name: 'Look',
      desc: 'Point at or tap anything to learn about it. A click on a dirty feeding station cleans it.',
    },
    remove: { name: 'Remove', desc: 'Clear a tile. You get back half the cost of what you bought.' },
    fix: {
      name: 'Make safe',
      desc: 'Makes a danger to hedgehogs safe. Point at something to find out whether it is dangerous.',
    },
  },
  /** What to do in the first days. Which dangers there are is for the player to find out. */
  tasks: {
    insects: 'Attract insects: with a log pile, leaves, compost or flowers',
    water: 'Offer water',
    nest: 'Build a place to nest: a leaf pile or a hedgehog house',
    danger: 'Look around and deal with a danger',
    night: 'Start the first night and watch who comes',
    resident: 'Wait for a hedgehog to move in',
  } satisfies Record<FirstTask, string>,
  dangerCount: (p: { done: number; total: number }) => `Dangers dealt with: ${p.done} of ${p.total}`,
  notEnoughCoins: 'Not enough coins.',

  /** The window with all saved gardens. */
  gardens: {
    coins: 'Coins',
    hedgehogs: 'Hedgehogs',
    unnamed: (p: { id: number }) => `Garden ${p.id}`,
    copyOf: (p: { name: string }) => `${p.name} (copy)`,
    open: 'Open',
    backToEvening: 'Back to the evening',
    rename: 'Rename',
    duplicate: 'Duplicate',
    exportFile: 'Export',
    remove: 'Delete',
    newName: 'Name of the garden:',
    confirmRemove: (p: { name: string }) => `Delete “${p.name}”? The garden and its hedgehogs will be lost.`,
    nightNote:
      'The night is paused. If you open a garden now, this night is lost, and this garden goes back to the evening before.',
    unreadable: "This garden can't be read.",
    unsaved:
      "The garden you are playing is not being saved. The browser has no room for it, or it was deleted in another tab. Delete a garden you don't need and save again, or export this one to a file.",
    noStorage:
      "This browser doesn't let the game save anything. Your garden is lost when you close the page, unless you export it to a file.",
    confirmLeave: 'The garden you are playing could not be saved. Leave it anyway and lose what is not saved?',
    badFile: 'This file is not a garden that the game can read.',
    full: "That didn't work: the browser has no room for another garden. Delete one first.",
  },

  /** The cards of the tour for new players, see tour.ts. Like the help, it doesn't say which dangers there are. */
  tour: {
    welcome: {
      heading: 'Welcome to your hedgehog garden!',
      text: 'By day you make your garden a good place for hedgehogs, and by night you watch who visits. The goal: by winter, every hedgehog should be heavy enough to hibernate.',
    },
    garden: {
      heading: 'Your garden',
      text: 'Hedgehogs come in through the hole in the fence. Point at anything, or tap it, to learn about it. Do look around: not everything here is safe for hedgehogs yet.',
    },
    tools: {
      heading: 'Build',
      text: 'Choose something here, then click or tap in the garden. Drag to build on several tiles. The number is the price in coins.',
    },
    tasks: {
      heading: 'First steps',
      text: 'Not sure how to begin? This list shows what hedgehogs need first. What is done gets a tick.',
    },
    night: {
      heading: 'The night',
      text: 'When you are ready, start the night. Then you only watch, and can pause or speed it up. Visits bring coins for the next day.',
    },
    help: {
      heading: 'Any questions?',
      text: 'Here you find all the controls, how the game works, and this tour again. Have fun!',
    },
  },

  /** The window with the help. Without numbers from the balance, which may change. */
  help: {
    controls: [
      {
        heading: 'Mouse',
        keys: [
          ['Point', 'shows what is there'],
          ['Click or drag', 'uses the chosen tool, by day'],
          [
            'Click a hedgehog',
            'follows it at night, in the garden or in the list. By day, the list opens its page in the album',
          ],
        ],
      },
      {
        heading: 'Touchscreen',
        keys: [
          ['Tap or drag', 'uses the chosen tool, by day'],
          ['Tap with “Look”', 'shows what is there'],
          ['Tap a hedgehog', 'follows it at night'],
          ['One finger', 'scrolls the page with “Look” and at night'],
          ['Two fingers', 'zoom. In 3D they also turn and move the garden'],
        ],
      },
      {
        heading: 'Keyboard',
        keys: [
          ['P', 'pauses the night or the winter, and plays on'],
          ['Esc', 'puts the tool away and closes windows'],
          ['Arrow keys', 'turn and tilt the garden in 3D'],
        ],
      },
      {
        heading: '3D view with the mouse',
        keys: [
          ['Wheel', 'zooms'],
          ['Right button + drag', 'turns and tilts the garden'],
          ['Middle button + drag or Ctrl + right button + drag', 'moves the garden once you have zoomed in'],
          ['Shift + move the mouse', 'turns and tilts without a button, handy on a touchpad'],
        ],
      },
    ],
    topics: [
      {
        heading: 'What hedgehogs need',
        text: 'A way in through the fence, insects to eat, water, and a place to nest. Insects live in log piles, leaves, compost, flowers and shrubs. New habitat needs some nights to fill up, and the more there is, the less quickly it is eaten empty. A feeding station helps, but gets dirty: click on it with “Look” to clean it.',
      },
      {
        heading: 'Dangers',
        text: 'Some things in and around the garden harm hedgehogs. Point at whatever looks suspicious to read what to do: “Make safe” or “Remove”. After an accident a drone takes the hedgehog to the rescue centre, and it comes back later. The first time at each danger is free, after that the flight costs coins.',
      },
      {
        heading: 'Coins',
        text: 'Hedgehogs that visit bring coins, and more if they leave well fed and have found water. Those that move in and hoglets bring some too.',
      },
      {
        heading: 'Weather',
        text: 'Next to the date you see by day what the coming night will be like. Cold nights cost more weight. Rain brings out worms and slugs. In a dry spell, water matters most.',
      },
      {
        heading: 'Weight and winter',
        text: 'A season lasts from April to November. By then each hedgehog needs a weight that suits its age and build; the bars in the list show how far it is. Those that are too light spend the winter at the rescue centre.',
      },
      {
        heading: 'Residents and hoglets',
        text: 'Hedgehogs that know the garden may move into a leaf pile or a hedgehog house. A well-fed female in a hedgehog house can have hoglets in summer, once a male has won her over.',
      },
      {
        heading: 'Illness',
        text: 'If a hedgehog lies in the garden by day, it is ill. Click on it, and the rescue centre fetches it for free.',
      },
      {
        heading: 'Saving',
        text: 'Your garden saves itself in this browser, by day after every change and after every night. A night that is still running is not saved. Under “Gardens” you can start more gardens, copy them, or export them to a file.',
      },
    ],
  } as HelpTexts,

  /** The window about the game and its privacy. Keep it true: it must name every kind of data that is processed. */
  about: {
    maker: {
      heading: 'Who made this',
      text: `Hedgehog Garden is a free hobby project by ${CONTACT.name}.`,
    },
    contact: 'Questions, also about privacy, are welcome at:',
    ai: {
      heading: 'Made with AI',
      text: 'This game was developed with the help of AI. No AI runs in the game itself.',
    },
    software: {
      heading: 'Software by others',
      text: 'The 3D view is drawn with Three.js, which is free under the MIT licence. The fonts Nunito, Fredoka and Caveat are free under the SIL Open Font License.',
    },
    licences: {
      three: 'Licence of Three.js',
      nunito: 'Licence of Nunito',
      fredoka: 'Licence of Fredoka',
      caveat: 'Licence of Caveat',
    },
    storage: {
      heading: 'Your gardens stay in your browser',
      text: "Your gardens, the language you choose, whether the sound is on and whether you see the garden in 3D are saved only in this browser and sent nowhere. There are no cookies, no ads and no tracking. You can delete them under “Gardens” or by clearing this site's data in your browser.",
    },
    hosting: {
      heading: 'Visiting this page',
      text: 'The page is hosted by GitHub. When you open it, GitHub stores your IP address for security, possibly also in the USA. I have no access to it. More about this, including how long it is kept:',
    },
    githubPrivacy: "GitHub's privacy statement",
    mail: {
      heading: 'Emails',
      text: 'I use messages only to answer them, and delete them when they are no longer needed. The mailbox is hosted by GMX.',
    },
    rights: {
      heading: 'Your rights for IP addresses and emails',
      /** The right to object stands in a paragraph of its own: Art. 21 (4) GDPR. */
      text: 'You can object to their use at any time; a short email is enough. For IP addresses, it is best to ask GitHub directly.',
      others:
        'You also have the right to access, correction, deletion and restriction, and to complain to a data protection authority. The legal basis is the legitimate interest in providing the page securely and answering emails (Art. 6 (1) (f) GDPR).',
    },
    /** When the text last changed. */
    asOf: 'As of December 2026',
  },

  hogs: {
    none: 'No hedgehogs yet. Make the garden inviting and start the night!',
    hoglet: 'hoglet',
    livesIn: (p: { item: TileType }) => `lives in ${lower(p.item)}`,
    visitor: 'visitor',
    elsewhere: 'elsewhere tonight',
    outNow: 'Out in the garden',
    notOut: 'In the nest or elsewhere',
    atCentre: (p: { nights: number }) => `at the rescue centre for ${p.nights} more night${p.nights === 1 ? '' : 's'}`,
    visits: (p: { n: number }) => `${p.n} visit${p.n === 1 ? '' : 's'}`,
    weight: (p: { weight: number; goal: number }) => `${p.weight} of ${p.goal} g`,
    age: (p: { winters: number }) =>
      p.winters ? `${p.winters} year${p.winters === 1 ? '' : 's'} old` : 'born this year',
    build: { small: 'small', medium: 'medium', large: 'large' } satisfies Record<Build, string>,
    food: 'Food',
    water: 'Water',
    /** From content to in great need, for the bars that are full when all is well. */
    foodNeeds: ['full', 'hungry', 'very hungry'] as readonly string[],
    waterNeeds: ['fine', 'thirsty', 'very thirsty'] as readonly string[],
    family: (p: { name: string }) => `${p.name}’s family`,
    /** The signs of an illness, as far as the player could see them. */
    signs: { worms: 'has a cough', germs: 'has an upset stomach', poison: 'poisoned' } satisfies Record<
      Illness,
      string
    >,
    lyingIll: 'lying ill in the garden',
    callCentre: 'Too ill to hide. Click or tap to call the rescue centre: it comes for free.',
  },

  /** The album with everyone the garden has ever known. Plain text: names are in it. */
  album: {
    here: 'In your garden',
    former: 'Former hedgehogs',
    day: (d: GameDate) => `night ${d.night} · ${MONTHS[d.month]} · year ${d.year}`,
    leftIn: (p: { year: number }) => `until year ${p.year}`,
    sex: { f: 'female', m: 'male' } satisfies Record<HedgehogRecord['sex'], string>,
    character: (p: { name: string; traits: readonly Trait[]; quirk: Quirk }) =>
      `${p.name} is ${list(p.traits.map((trait) => TRAITS[trait]))}. ${QUIRKS[p.quirk](p.name)}`,
    birthday: 'Born',
    firstSeen: 'First seen',
    left: 'Left',
    leftFor: (p: { year: number }) => `November of year ${p.year}, to stay at a hedgehog rescue`,
    home: 'Home',
    visits: 'Visits',
    weight: 'Weight',
    grams: (p: { weight: number }) => `${p.weight} g`,
    weightSoFar: 'Weight over its life',
    notWeighed: 'Not weighed yet.',
    goal: (p: { goal: number }) => `Winter goal, last ${p.goal} g`,
    year: (p: { year: number }) => `Year ${p.year}`,
    months: MONTHS,
    familyTree: 'Family tree',
    unknown: 'unknown',
    cameFromOutside: 'Nobody here knows the parents.',
    mother: 'Mother',
    father: 'Father',
    grandmother: 'Grandmother',
    grandfather: 'Grandfather',
    siblings: 'Siblings',
    children: 'Children',
  },

  follow: {
    hint: 'Click or tap a hedgehog, in the garden or in the list, to follow it.',
    tonight: (p: { bugs: number; meals: number; drank: boolean }) =>
      `Tonight: ${p.bugs} bugs, ${p.meals} meals${p.drank ? ', had a drink' : ''}`,
  },

  log,

  plaque: {
    title: 'Hedgehog-friendly garden',
    text: 'You have dealt with all the dangers in your garden. Hedgehogs can now walk around without traps. The plaque stays on your house as long as every pond has a ramp too.',
    coins: (p: { coins: number }) => `You get <b>${coins(p.coins)}</b>.`,
    ok: 'Back to the garden',
  },

  report: {
    title: (p: { night: number }) => `Morning after night ${p.night}`,
    hedgehog: 'Hedgehog',
    bugs: 'Bugs',
    meals: 'Meals',
    water: 'Water',
    weight: 'Weight',
    noVisitors: 'No hedgehogs visited last night. Try more habitat, food, water, or another fence hole.',
    earned: (p: { coins: number }) => `You earned <b>${coins(p.coins)}</b> for looking after your visitors.`,
    winter: 'Winter is coming',
    ready: (p: { names: string; bonus: number }) =>
      `Ready to hibernate, each at a weight that suits its age and build: <b>${p.names}</b>. Bonus ${coins(p.bonus)}.`,
    noneReady: 'No hedgehog was heavy enough to hibernate safely this year.',
    wintering: (p: { names: string }) =>
      `Too light or ill for hibernation, but cared for at the rescue centre and back in spring: ${p.names}.`,
    leaving: (p: { names: string }) => `Too light for winter, taken to a hedgehog rescue: ${p.names}.`,
    asleep: (p: { names: string }) => `Asleep in your garden until spring: ${p.names}.`,
  },

  /** The minute between November and April. Say "can" about the fireworks: there is no study of hedgehogs. */
  winter: {
    enter: 'On to winter',
    months: { december: 'December', newYearsEve: "New Year's Eve", january: 'January', march: 'March' } as Record<
      WinterMonth,
      string
    >,
    notes: {
      sleep: 'Hedgehogs sleep deeply now. Their hearts beat only a few times a minute.',
      weak: 'A thin hedgehog staggers about in broad daylight. It needs help.',
      stirs: 'Awake for a moment, a look around, back to sleep. That is quite normal.',
      fireworks: 'Happy New Year! The bangs can startle hedgehogs out of their sleep.',
      calm: 'Quiet again. A fright like that uses up fat that has to last until spring.',
      newYear: 'A new year, and another one that needs the drone.',
      thaw: 'The snow is melting. Soon the sleepers will come out, thin and hungry.',
    } as Record<WinterNote, string>,
    stranger: "A hedgehog you don't know",
    states: {
      stagger: 'Too thin, and out by day',
      stir: 'Having a look around',
      scared: 'Frightened by the bangs',
      home: 'On its way back to bed',
      weak: 'Has no strength left. The drone is coming',
      airlift: 'Off to the rescue centre',
    } as Record<WinterHog['state'], string>,
    asleep: (p: { names: string }) => `${p.names}: fast asleep. Do not disturb.`,
    tiles: {
      leaves: 'Best left alone until spring: somebody may be sleeping underneath.',
      shrub: 'Dry leaves under a shrub make a good winter nest.',
      house: 'Dry and well padded with leaves.',
      logs: 'Beetles and woodlice spend the winter in here.',
      flowers: 'Insects spend the winter in the old stems.',
      pond: 'Cold and quiet.',
    } as Partial<Record<TileType, string>>,
    spring: 'Spring arrives',
    awake: (p: { names: string }) => `Woken up in your garden, thin and hungry: ${p.names}.`,
    newYear: (p: { year: number }) => `Welcome to year ${p.year}!`,
  },

  /** Names for new hedgehogs. */
  hogNames: [
    'Bramble',
    'Hazel',
    'Conker',
    'Thistle',
    'Nutmeg',
    'Pickles',
    'Bilberry',
    'Sage',
    'Spike',
    'Clover',
    'Acorn',
    'Pepper',
    'Truffle',
    'Willow',
    'Bracken',
    'Pip',
    'Sorrel',
    'Juniper',
    'Moss',
    'Fern',
    'Barley',
    'Quill',
    'Rosehip',
    'Teasel',
    'Burdock',
    'Nettle',
    'Mallow',
    'Hawthorn',
    'Sloe',
    'Bluebell',
    'Parsnip',
    'Crumble',
    'Biscuit',
    'Hops',
    'Rowan',
    'Damson',
  ],
};

export type Messages = typeof en;

/** The `log` section's type: one text function per message key. */
export type LogTexts = { [K in keyof LogMessages]: (p: LogMessages[K]) => string };
