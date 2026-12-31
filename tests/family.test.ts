// Measuring how a family moves, for the debug view and the balance report.
import { describe, expect, it } from 'vitest';
import { familyRecorder } from '../scripts/family';
import { runSeason } from '../scripts/season';
import { stockGarden } from '../src/dev/demo';
import { familiesOut, measureFamily } from '../src/dev/family';
import type { Actor } from '../src/sim/actor';
import { leash } from '../src/sim/family';
import { type Night, STEP } from '../src/sim/night';
import { hog } from './helpers';

/** Only what the measurement reads from an actor. */
const actor = (x: number, y: number, over: Partial<Actor> = {}): Actor =>
  ({
    rec: hog({ weight: 200 }),
    x,
    y,
    state: 'sniff',
    path: [],
    rescued: null,
    young: [],
    ...over,
  }) as unknown as Actor;

describe('measureFamily', () => {
  it('gives the distances to the mother and the siblings', () => {
    const near = actor(5, 6);
    const far = actor(5, 9);
    const mother = actor(5, 5, { young: [near, far] });
    expect(measureFamily(mother)).toMatchObject([
      { hoglet: near, toMother: 1, toSiblings: [3], leash: leash(200), followFrom: leash(200) },
      { hoglet: far, toMother: 4, toSiblings: [3] },
    ]);
    mother.path = [[9, 5]]; // she walks
    expect(measureFamily(mother)[0].followFrom).toBeLessThan(leash(200));
  });

  it('leaves out hoglets that are not about, and families without their mother', () => {
    const asleep = actor(5, 6, { state: 'sleeping' });
    const out = actor(5, 7);
    const mother = actor(5, 5, { young: [asleep, out] });
    expect(measureFamily(mother).map((f) => f.hoglet)).toEqual([out]);
    const night = { actors: [mother, asleep, out] } as unknown as Night;
    expect(familiesOut(night)).toHaveLength(1);
    mother.rescued = 'pond';
    expect(familiesOut(night)).toEqual([]);
  });
});

describe('familyRecorder', () => {
  it('averages over all steps', () => {
    const { onStep, figures } = familyRecorder();
    const a = actor(5, 6);
    const b = actor(5, 6.2);
    const night = { actors: [actor(5, 5, { young: [a, b] })] } as unknown as Night;
    onStep(night);
    b.y = 10;
    onStep(night);
    const f = figures();
    expect(f.toMother).toBeCloseTo((1 + 1.2 + 1 + 5) / 4);
    expect(f.toNearestSibling).toBeCloseTo((0.2 + 4) / 2);
    expect(f).toMatchObject({ together: 0.5, overlapping: 0.5 });
  });

  it('sees every step of a season and does not change it', () => {
    let steps = 0;
    const watched = runSeason(1, stockGarden, undefined, (night) => {
      steps++;
      familiesOut(night);
    });
    const { season } = runSeason(1, stockGarden);
    expect(watched.season).toEqual(season);
    expect(steps).toBeGreaterThanOrEqual((24 * 120) / STEP);
  });
});
