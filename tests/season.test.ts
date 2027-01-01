// Plays whole seasons with the real simulation. Seeded, so every run gives the same result.
// For balance numbers rather than pass/fail, run `npm run sim`.
import { describe, expect, it } from 'vitest';
import { runSeason, SETTLED_NIGHT, type NightLog, type SeasonResult } from '../scripts/season';
import { makeSafe, stockGarden } from '../src/dev/demo';
import { def, parseKey, tileAt } from '../src/model/garden';

const SEEDS = [1, 2, 3, 4, 5, 6]; // with fewer, it may happen that no season has a litter
const bare = SEEDS.map((s) => runSeason(s, makeSafe));
const stocked = SEEDS.map((s) => runSeason(s, stockGarden));
const steep = SEEDS.map((s) => runSeason(s, (game) => stockGarden(game, { ramp: false })));
const sum = (rs: SeasonResult[], f: (r: SeasonResult) => number) => rs.reduce((n, r) => n + f(r), 0);

describe('a whole season', () => {
  it('is the same for the same seed', () => {
    const again = runSeason(SEEDS[0], stockGarden);
    expect(again.visits).toBe(stocked[0].visits);
    expect(again.season).toEqual(stocked[0].season);
  });

  it.each([
    ['bare', bare],
    ['stocked', stocked],
  ] as const)('ends and starts year 2 (%s garden)', (_, results) => {
    for (const { game } of results) {
      expect(game).toMatchObject({ night: 0, year: 2 });
    }
  });

  it.each([
    ['bare', bare],
    ['stocked', stocked],
    ['steep pond', steep],
  ] as const)('leaves a consistent state (%s garden)', (_, results) => {
    for (const { game, season } of results) {
      const stayed = [...season.ready, ...season.wintering].map((h) => h.name);
      expect(game.hedgehogs.map((h) => h.name).sort()).toEqual(stayed.sort());
      const ids = new Set([...game.hedgehogs, ...game.former].map((h) => h.id));
      expect(game.former.map((h) => h.name).sort()).toEqual(season.leaving.map((h) => h.name).sort());
      for (const h of game.hedgehogs) {
        expect(h.weight).toBeGreaterThanOrEqual(375); // 500 g less a quarter
        expect(h.weight).toBeLessThanOrEqual(1500);
        expect(h.hoglet).toBe(false);
        expect(h.awayNights).toBe(0);
        if (h.mother !== null) expect(ids.has(h.mother)).toBe(true);
        expect(h.father === null).toBe(h.mother === null); // no father is unknown if the mother isn't
        if (h.nest) expect(def(tileAt(game.garden, ...parseKey(h.nest))!.type).nest).toBeTruthy();
      }
      // Only plain data in GameState: no actors or insects with circular references.
      expect(JSON.parse(JSON.stringify(game))).toEqual(game);
    }
  });
});

describe('the log of each night', () => {
  const logs: NightLog[] = [];
  const result = runSeason(
    SEEDS[0],
    (game) => stockGarden(game, { ramp: false }),
    (log) => logs.push(log),
  );
  const total = (f: (log: NightLog) => number) => logs.reduce((n, log) => n + f(log), 0);

  it('adds up to the season and does not change it', () => {
    expect(result.season).toEqual(steep[0].season);
    expect(logs.map((log) => log.night)).toEqual(Array.from({ length: 24 }, (_, i) => i + 1));
    expect(total((log) => log.visits)).toBe(result.visits);
    expect(total((log) => log.rescues)).toBe(result.rescues);
    expect(total((log) => log.births)).toBe(result.born.length);
  });

  // In these seasons the drone fetches hoglets that have not come out, but had on earlier nights.
  it.each([6, 14, 18, 20])('has food and weight change only for visitors (seed %i)', (seed) => {
    runSeason(
      seed,
      (game) => stockGarden(game, { ramp: false }),
      ({ visits, hogs }) => {
        expect(hogs.filter((h) => h.ate !== null)).toHaveLength(visits);
        expect(hogs.filter((h) => h.delta !== null)).toHaveLength(visits);
      },
    );
  });

  it('ends with the weights in November, before the winter', () => {
    const { ready, wintering, leaving } = result.season;
    const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name);
    expect(
      logs
        .at(-1)!
        .hogs.map(({ name, weight, goal }) => ({ name, weight, goal }))
        .sort(byName),
    ).toEqual([...ready, ...wintering, ...leaving].sort(byName));
  });
});

// Balance guard: these fail if a change makes habitat stop mattering.
// Bare gardens end with about 1 hedgehog ready to hibernate, stocked ones with about 13.
describe('habitat matters', () => {
  it('brings many more visits', () => {
    expect(sum(stocked, (r) => r.visits)).toBeGreaterThan(2 * sum(bare, (r) => r.visits));
  });

  it('gets many more hedgehogs ready for hibernation', () => {
    expect(sum(stocked, (r) => r.season.ready.length)).toBeGreaterThan(2 * sum(bare, (r) => r.season.ready.length));
  });

  it('lets hedgehogs breed only where there are houses', () => {
    expect(sum(bare, (r) => r.born.length)).toBe(0);
    expect(sum(stocked, (r) => r.born.length)).toBeGreaterThan(0);
  });
});

describe('a pond without a ramp', () => {
  it('needs the drone, a pond with a ramp never does', () => {
    expect(sum(stocked, (r) => r.rescues)).toBe(0);
    expect(sum(steep, (r) => r.rescues)).toBeGreaterThan(0);
  });
});

// Feedback guard: hunting must leave a mark on the insects, but never empty the garden.
// From June on, a stocked garden's habitat is about 62 % full, a bare one's over 90 %.
describe('insect populations settle', () => {
  const settled = (rs: SeasonResult[]) => rs.flatMap((r) => r.insectFill.slice(SETTLED_NIGHT));
  const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;

  it('between empty and full where many hedgehogs hunt', () => {
    const fill = settled(stocked);
    expect(mean(fill)).toBeGreaterThan(0.5);
    expect(mean(fill)).toBeLessThan(0.8);
    expect(Math.min(...fill)).toBeGreaterThan(0.35);
  });

  it('higher where few hedgehogs hunt', () => {
    expect(mean(settled(bare))).toBeGreaterThan(mean(settled(stocked)) + 0.1);
  });
});
