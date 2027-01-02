// The album: what the weight chart says about each night, and who stands in the family tree.
import { describe, expect, it } from 'vitest';
import { goalIn, weighingsOf } from '../src/ui/weight-chart';
import { QUIRK, QUIRKS, TRAIT, TRAITS } from '../src/model/character';
import { SEASON_NIGHTS, nightsPlayed } from '../src/sim/calendar';
import { familyOf } from '../src/model/kinship';
import { hibernationWeight } from '../src/model/hedgehog';
import { de } from '../src/lang/de';
import { en } from '../src/lang/en';
import { hog, plainGame } from './helpers';

describe('weighingsOf', () => {
  it('gives the last weight to the last night', () => {
    const nightsOver = nightsPlayed({ year: 2, night: 3 });
    expect(weighingsOf({ weights: [500, 510] }, nightsOver)).toEqual([
      { year: 2, night: 1, weight: 500 },
      { year: 2, night: 2, weight: 510 },
    ]);
  });

  it('goes on in April where the November before ended', () => {
    const nightsOver = nightsPlayed({ year: 3, night: 1 });
    expect(weighingsOf({ weights: [900, 700] }, nightsOver)).toEqual([
      { year: 2, night: SEASON_NIGHTS - 1, weight: 900 },
      { year: 3, night: 0, weight: 700 },
    ]);
  });

  it('drops weights from before the first night, as an imported file may have', () => {
    expect(weighingsOf({ weights: [1, 2, 3] }, 1)).toEqual([{ year: 1, night: 0, weight: 3 }]);
  });

  it('has nothing to show for one that was never weighed', () => {
    expect(weighingsOf({ weights: [] }, 0)).toEqual([]);
  });
});

describe('goalIn', () => {
  it('is that of its age in that year', () => {
    const hedgehog = hog({ winters: 2, frame: 1.1 });
    expect(goalIn(3, hedgehog, 3)).toBe(hibernationWeight(hedgehog));
    expect(goalIn(2, hedgehog, 3)).toBe(hibernationWeight(hog({ winters: 1, frame: 1.1 })));
    expect(goalIn(1, hedgehog, 3)).toBe(hibernationWeight(hog({ winters: 0 })));
  });
});

describe('familyOf', () => {
  it('finds relatives on both sides, also those that have left, and leaves gaps for the unknown', () => {
    const game = plainGame();
    const grandmother = { ...hog({ sex: 'f' }), leftYear: 1 };
    const mother = hog({ sex: 'f', mother: grandmother.id });
    const father = hog();
    const hedgehog = hog({ sex: 'f', mother: mother.id, father: father.id });
    const halfBrother = hog({ father: father.id });
    const child = hog({ mother: hedgehog.id });
    game.former = [grandmother];
    game.hedgehogs = [mother, father, hedgehog, halfBrother, child, hog()];
    expect(familyOf(game, hedgehog)).toEqual({
      mothersSide: { parent: mother, mother: grandmother, father: null },
      fathersSide: { parent: father, mother: null, father: null },
      siblings: [halfBrother],
      children: [child],
    });
  });
});

describe.each([
  ['en', en],
  ['de', de],
])('the character in %s', (_, { album }) => {
  it('has words of its own for every trait and quirk, with the name', () => {
    const sentences = [
      ...TRAITS.map((trait) => album.character({ name: 'Pip', traits: [trait], quirk: QUIRK.rain })),
      ...QUIRKS.map((quirk) => album.character({ name: 'Pip', traits: [TRAIT.curious], quirk })),
    ];
    expect(new Set(sentences).size).toBe(TRAITS.length + QUIRKS.length - 1); // curious and rain come in both lists
    for (const sentence of sentences) expect(sentence.match(/Pip/g)).toHaveLength(2);
  });
});
