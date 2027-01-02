// Males look for females and court them: the hedgehog carousel.
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Actor } from '../src/sim/actor';
import { isPossiblePair } from '../src/sim/courtship';
import { DAWN, Night, STEP } from '../src/sim/night';
import type { Msg } from '../src/model/messages';
import type { HedgehogRecord } from '../src/model/types';
import { tileAt } from '../src/model/garden';
import { hog, plainGame, seedRandom } from './helpers';

afterEach(() => {
  vi.restoreAllMocks();
});

const JUNE = 6;

/** A male and a female on the open lawn, some way apart, and nobody else. */
function pair({ month = JUNE, female = {} }: { month?: number; female?: Partial<HedgehogRecord> } = {}) {
  seedRandom(3);
  const game = plainGame();
  game.night = month;
  const records = [hog({ name: 'He', weight: 900 }), hog({ name: 'She', sex: 'f', weight: 900, ...female })];
  game.hedgehogs.push(...records);
  const events: Msg[] = [];
  const night = new Night(game, (event) => events.push(event));
  night.actors.splice(0, night.actors.length);
  const place = (rec: HedgehogRecord, x: number): Actor => {
    const other = new Night({ ...game, hedgehogs: [{ ...rec, nest: null }] }).actors[0];
    const calm = { state: 'idle', appeared: true, hunger: 0, thirst: 0, leaveAt: Infinity, spawnAt: 0 } as const;
    return Object.assign(other, calm, { rec, x, y: 9.5, mother: null, young: [] });
  };
  const [male, her] = [place(records[0], 12.5), place(records[1], 20.5)];
  night.actors.push(male, her);
  return { game, night, male, female: her, events };
}

/** Plays on until it is so, or the night is over. */
function playUntil(night: Night, isSo: () => boolean): boolean {
  while (!night.done && !isSo()) night.update(STEP);
  return isSo();
}

describe('courtship', () => {
  it('begins when he has followed her scent, and he circles her', () => {
    const { night, male, female, events } = pair();
    night.update(STEP);
    expect(male).toMatchObject({ state: 'toMate', courts: female });
    expect(playUntil(night, () => male.state === 'courting')).toBe(true);
    expect(female.state).toBe('courted');
    expect(events).toContainEqual({ key: 'courting', params: { male: 'He', female: 'She' } });

    const at = { x: female.x, y: female.y };
    const sides = new Set<number>();
    while (male.state === 'courting') {
      night.update(STEP);
      sides.add(Math.floor(Math.atan2(male.y - female.y, male.x - female.x) / (Math.PI / 2)));
      expect(Math.hypot(male.x - female.x, male.y - female.y)).toBeLessThan(1.7);
    }
    expect(female).toMatchObject(at);
    expect(sides.size).toBe(4); // he was on every side of her
  });

  it('ends with him standing still beside her, not walking on the spot', () => {
    const { night, male } = pair();
    playUntil(night, () => male.state === 'courting');
    vi.spyOn(Math, 'random').mockReturnValue(0); // she lets him
    playUntil(night, () => male.state === 'paired');
    let stepsOnTheSpot = 0;
    while (male.state === 'paired') {
      const { x, y } = male;
      night.update(STEP);
      if (male.moving && Math.hypot(male.x - x, male.y - y) < 1e-6) stepsOnTheSpot++;
    }
    expect(stepsOnTheSpot).toBeLessThan(2);
    expect(male.moving).toBe(false);
  });

  it('ends with a mating, or she walks away and he leaves her alone tonight', () => {
    for (const [roll, success] of [
      [0, true],
      [0.99, false],
    ] as const) {
      const { night, male, female, events } = pair();
      playUntil(night, () => male.state === 'courting');
      vi.spyOn(Math, 'random').mockReturnValue(roll);
      playUntil(night, () => male.state !== 'courting');
      seedRandom(1);
      expect([male.state, female.state]).toEqual(success ? ['paired', 'paired'] : ['idle', 'avoid']);
      playUntil(night, () => false);
      expect(night.matings).toEqual(success ? [{ mother: female.rec, father: male.rec }] : []);
      expect(events.filter(({ key }) => key === 'courting')).toHaveLength(1);
    }
  });

  it('leads him to another female if he cannot get to the nearest', () => {
    const { game, night, male, female } = pair();
    const nearest: Actor = { ...female, rec: hog({ name: 'Cut off', sex: 'f', weight: 900 }), x: 15.5, path: [] };
    night.actors.push(nearest);
    for (const x of [14, 15, 16]) {
      for (const y of [8, 9, 10]) {
        if (x !== 15 || y !== 9) tileAt(game.garden, x, y)!.type = 'pond';
      }
    }
    night.update(STEP);
    expect(male).toMatchObject({ state: 'toMate', courts: female });
  });

  it('is over at dawn', () => {
    const { night, male, female } = pair();
    playUntil(night, () => male.state === 'courting');
    night.t = DAWN * night.duration;
    night.update(STEP);
    expect([male.goingHome, female.goingHome]).toEqual([true, true]);
    expect(night.matings).toEqual([]);
  });

  it('lets her go if something happens to him', () => {
    const { night, male, female } = pair();
    playUntil(night, () => male.state === 'courting');
    Object.assign(male, { rescued: 'mower', state: 'hurt' });
    night.update(STEP);
    expect(female.state).toBe('idle');
    expect(female.timer).toBe(0);
    expect(male.state).toBe('hurt');
  });

  it('only happens from May to August', () => {
    const { night, male } = pair({ month: 0 });
    expect(playUntil(night, () => male.state === 'toMate')).toBe(false);
  });
});

describe('a possible pair', () => {
  const male = hog();
  it.each([
    ['a grown female', {}, true],
    ['a male', { sex: 'm' }, false],
    ['a female born this year', { winters: 0 }, false],
    ['a sick one', { worms: 0.95 }, false],
    ['one that has mated', { mate: { id: 1, night: 6 } }, false],
    ['one that has had her litter', { hadLitter: true }, false],
    ['his daughter', { father: male.id }, false],
  ] as [string, Partial<HedgehogRecord>, boolean][])('is a male and %s: %s', (_, over, isPossible) => {
    expect(isPossiblePair(male, hog({ sex: 'f', ...over }))).toBe(isPossible);
  });
});
