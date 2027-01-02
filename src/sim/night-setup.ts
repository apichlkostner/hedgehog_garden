// Who comes tonight, when, and from where. Everything is decided before the night begins.
import { attractiveness, holes, key, nestSites, parseKey } from '../model/garden';
import { hungerFromWeight, newHedgehog } from '../model/hedgehog';
import { between, shuffle } from '../model/numbers';
import type { GameState, HedgehogRecord } from '../model/types';
import { type Actor, needsMother, sameNest } from './actor';
import { isCourtingSeason, isPossiblePair } from './courtship';
import { NIGHT_LENGTH, newcomersAreYoung } from './calendar';
import { type SickHog, sickByDay } from './illness';
import { flightTime } from './search-drone';

/** New hedgehogs only come while the garden knows fewer. */
const MAX_KNOWN = 16;
/** Chance that a known hedgehog without a nest comes, as long as there are places left. */
const RETURN_CHANCE = 0.75;

// How many visitors come
const ATTRACTIVENESS_PER_VISITOR = 12; // see attractiveness(). One more comes to every garden
const LEAST_LUCK = 0.7; // the number is multiplied by the luck of the night, on average 1
const LUCK_SPREAD = 0.6;
const MAX_VISITORS_PER_HOLE = 2; // and as many more if there is a hole at all
const MAX_VISITORS = 7; // however many holes there are

// One garden is only a part of a hedgehog's home range. Times are fractions of the night, as [least, most].
const VISITOR_ARRIVES = [0.03, 0.68];
const RESIDENT_WAKES = [0, 0.5];
const MOTHER_WAKES = [0, 0.12]; // her hoglets need the time
/** How long they stay before they move on to other gardens. */
const VISITOR_STAY = [0.18, 0.3];
const RESIDENT_STAY = [0.2, 0.35];

/** When a male comes that has smelled a female, as shares of the time she is out. */
const FOLLOWS_HER = [0.05, 0.3];

const FAMILY_DELAY = 3; // seconds until the last hoglet has followed her out of the nest
const SICK_WAITS = 5; // seconds after dusk before the drone comes for one that was overlooked by day

/** Hunger and thirst when it comes out, before the weight and last night's thirst are added. */
const LEAST_HUNGER = 0.45;
const HUNGER_SPREAD = 0.25;
const LEAST_THIRST = 0.2;
const THIRST_SPREAD = 0.3;

/** The hedgehogs of the coming night. New ones are added to the game. */
export function setupActors(game: GameState): Actor[] {
  forgetLostNests(game);
  // Overlooked by day: they still lie there, and the drone comes for them.
  const sick = sickByDay(game);
  const lying = new Set(sick.map(({ rec }) => rec));
  const healthy = game.hedgehogs.filter((rec) => !rec.awayNights && !lying.has(rec));
  const homeless = healthy.filter(({ nest }) => !nest);

  const actors = sick.map(sickActor);
  for (const rec of healthy) {
    if (rec.nest) actors.push(residentActor(rec, rec.nest));
  }
  actors.push(...visitors(game, homeless));

  const alone = actors.filter((hedgehog) => !hedgehog.rescued && !hasFamily(game, hedgehog.rec));
  const isResident = (hedgehog: Actor): boolean => hedgehog.kind === 'resident';
  takeTurns(
    alone.filter((hedgehog) => !isResident(hedgehog)),
    VISITOR_ARRIVES,
  );
  takeTurns(alone.filter(isResident), RESIDENT_WAKES);
  if (isCourtingSeason(game)) leadToFemales(alone);
  linkFamilies(actors);
  return actors;
}

/** The player may have removed a nest by day. */
function forgetLostNests(game: GameState): void {
  const nests = new Set(nestSites(game.garden).map(({ x, y }) => key(x, y)));
  for (const rec of game.hedgehogs) {
    if (rec.nest && !nests.has(rec.nest)) rec.nest = null;
  }
}

/** First known hedgehogs without a nest, then new ones, which are added to the game. */
function visitors(game: GameState, homeless: HedgehogRecord[]): Actor[] {
  const entrances = holes(game.garden).length;
  if (!entrances) return [];
  const actors: Actor[] = [];
  const places = visitorCount(game, entrances);
  for (const rec of shuffle(homeless)) {
    if (actors.length >= places) break;
    if (Math.random() < RETURN_CHANCE) actors.push(visitorActor(game, rec, 'visitor'));
  }
  while (actors.length < places && game.hedgehogs.length < MAX_KNOWN) {
    const rec = newHedgehog(game, newcomersAreYoung(game.night) ? { winters: 0 } : {});
    game.hedgehogs.push(rec);
    actors.push(visitorActor(game, rec, 'new'));
  }
  return actors;
}

function visitorCount(game: GameState, entrances: number): number {
  const luck = LEAST_LUCK + Math.random() * LUCK_SPREAD;
  const count = Math.round((1 + attractiveness(game.garden) / ATTRACTIVENESS_PER_VISITOR) * luck);
  return Math.min(count, MAX_VISITORS_PER_HOLE * (entrances + 1), MAX_VISITORS);
}

function hasFamily(game: GameState, rec: HedgehogRecord): boolean {
  return rec.hoglet || game.hedgehogs.some(({ hoglet, mother }) => hoglet && mother === rec.id);
}

/** Spread them evenly over their part of the night, in random order, so that few are out at once. Not for families, which keep their time. */
function takeTurns(group: Actor[], [from, to]: number[]): void {
  shuffle(group).forEach((hedgehog, i) => {
    setOutAt(hedgehog, (from + ((i + Math.random()) / group.length) * (to - from)) * NIGHT_LENGTH);
  });
}

/** Males come when a female that lives here is out: her scent leads them. Otherwise most would miss each other. */
function leadToFemales(hedgehogs: Actor[]): void {
  const led = new Set<Actor>();
  for (const female of shuffle(hedgehogs.filter(({ rec }) => rec.nest))) {
    const male = shuffle(hedgehogs).find((one) => !led.has(one) && isPossiblePair(one.rec, female.rec));
    if (!male) continue;
    led.add(male);
    const stay = female.leaveAt - female.spawnAt;
    setOutAt(male, female.spawnAt + between(FOLLOWS_HER) * stay);
  }
}

/** It comes out at this time, in seconds, and stays as long as it would have. */
function setOutAt(hedgehog: Actor, spawnAt: number): void {
  hedgehog.leaveAt += spawnAt - hedgehog.spawnAt;
  hedgehog.spawnAt = spawnAt;
}

/** Small hoglets follow their mother, and leave the nest right after her. If she lies ill outside, they wait for the drone there. */
function linkFamilies(actors: Actor[]): void {
  for (const hoglet of actors) {
    if (hoglet.rescued || !needsMother(hoglet)) continue; // rescued: it lies ill outside
    const mother = actors.find(({ rec }) => rec.id === hoglet.rec.mother);
    if (!mother) continue;
    hoglet.mother = mother;
    mother.young.push(hoglet);
    if (!sameNest(hoglet, mother)) continue;
    hoglet.spawnAt = mother.rescued ? Infinity : mother.spawnAt + Math.random() * FAMILY_DELAY;
  }
}

function sickActor({ rec, x, y, facing }: SickHog): Actor {
  return {
    ...newActor(rec, rec.nest ? 'resident' : 'visitor', x, y, 0),
    facing,
    state: 'sick',
    rescued: 'sick',
    timer: SICK_WAITS + flightTime(y),
  };
}

function residentActor(rec: HedgehogRecord, nest: string): Actor {
  const [x, y] = parseKey(nest);
  return newActor(rec, 'resident', x, y, between(MOTHER_WAKES) * NIGHT_LENGTH);
}

/** It comes in through a random hole and looks towards the middle of the garden. */
function visitorActor({ garden }: GameState, rec: HedgehogRecord, kind: 'visitor' | 'new'): Actor {
  const entrances = holes(garden);
  const { x, y } = entrances[Math.floor(Math.random() * entrances.length)];
  const actor = newActor(rec, kind, x, y, between(VISITOR_ARRIVES) * NIGHT_LENGTH);
  actor.facing = Math.atan2(garden.h / 2 - y, garden.w / 2 - x);
  return actor;
}

/** On the tile `x`, `y`, where it appears after `spawnAt` seconds. */
function newActor(rec: HedgehogRecord, kind: Actor['kind'], x: number, y: number, spawnAt: number): Actor {
  return {
    rec,
    kind,
    spawnAt,
    leaveAt: spawnAt + between(kind === 'resident' ? RESIDENT_STAY : VISITOR_STAY) * NIGHT_LENGTH,
    x: x + 0.5,
    y: y + 0.5,
    path: [],
    state: 'waiting',
    timer: 0,
    untilRethink: 0,
    hunger: Math.min(1, LEAST_HUNGER + Math.random() * HUNGER_SPREAD + hungerFromWeight(rec)),
    thirst: Math.min(1, rec.thirst + LEAST_THIRST + Math.random() * THIRST_SPREAD),
    ate: 0,
    wormy: 0,
    bowls: 0,
    drank: false,
    ateBait: false,
    insect: null,
    feeder: null,
    drinkAt: null,
    facing: Math.random() * Math.PI * 2,
    moving: false,
    curl: 0,
    appeared: false,
    goingHome: false,
    leavesGarden: false,
    leftThirsty: false,
    elsewhere: 0,
    leftAt: Infinity,
    settling: false,
    seat: null,
    gut: 0,
    mealLeft: 0,
    shunned: null,
    courts: null,
    claimNest: null,
    newResident: false,
    rescued: null,
    mother: null,
    young: [],
  };
}
