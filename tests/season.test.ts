// Plays whole seasons with the real simulation. Seeded, so every run gives the same result.
// For balance numbers rather than pass/fail, run `npm run sim`.
import { describe, expect, it } from 'vitest';
import { runSeason, stockGarden, type SeasonResult } from '../scripts/season';
import { def, parseKey, tileAt } from '../src/garden';

const SEEDS = [1, 2, 3];
const bare = SEEDS.map((s) => runSeason(s));
const stocked = SEEDS.map((s) => runSeason(s, stockGarden));
const sum = (rs: SeasonResult[], f: (r: SeasonResult) => number) => rs.reduce((n, r) => n + f(r), 0);

describe('a whole season', () => {
  it('is the same for the same seed', () => {
    const again = runSeason(SEEDS[0], stockGarden);
    expect(again.visits).toBe(stocked[0].visits);
    expect(again.season).toEqual(stocked[0].season);
  });

  it.each([['bare', bare], ['stocked', stocked]] as const)('ends and starts year 2 (%s garden)', (_, results) => {
    for (const { game } of results) {
      expect(game).toMatchObject({ night: 0, year: 2 });
    }
  });

  it.each([['bare', bare], ['stocked', stocked]] as const)('leaves a consistent state (%s garden)', (_, results) => {
    for (const { game, season } of results) {
      expect(game.hedgehogs.map((h) => h.name)).toEqual(season.ready.map((h) => h.name));
      const ids = new Set(game.hedgehogs.map((h) => h.id));
      for (const h of game.hedgehogs) {
        expect(h.weight).toBeGreaterThanOrEqual(600);
        expect(h.weight).toBeLessThanOrEqual(1200);
        expect(h.hoglet).toBe(false);
        if (h.mother !== null) expect(ids.has(h.mother)).toBe(true);
        if (h.nest) expect(def(tileAt(game.garden, ...parseKey(h.nest))!.type).nest).toBeTruthy();
      }
      // Only plain data in GameState: no actors or insects with circular references.
      expect(JSON.parse(JSON.stringify(game))).toEqual(game);
    }
  });
});

// Balance guard: these fail if a change makes habitat stop mattering.
// Bare gardens end with about 2 hedgehogs ready to hibernate, stocked ones with about 11.
describe('habitat matters', () => {
  it('brings many more visits', () => {
    expect(sum(stocked, (r) => r.visits)).toBeGreaterThan(2 * sum(bare, (r) => r.visits));
  });

  it('gets many more hedgehogs ready for hibernation', () => {
    expect(sum(stocked, (r) => r.season.ready.length)).toBeGreaterThan(2 * sum(bare, (r) => r.season.ready.length));
  });

  it('lets hedgehogs breed only where there are houses', () => {
    expect(sum(bare, (r) => r.hogletsBorn)).toBe(0);
    expect(sum(stocked, (r) => r.hogletsBorn)).toBeGreaterThan(0);
  });
});
