// What a hedgehog is like, and who is related to whom.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TRAITS, characterOfId, drawTraits, goTogether } from '../src/model/character';
import { areRelated, familyOf } from '../src/model/kinship';
import { hog, plainGame, seedRandom } from './helpers';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('traits', () => {
  it('never contradict each other, drawn or made up for an old save', () => {
    seedRandom(1);
    const drawn = Array.from({ length: 500 }, () => drawTraits(['bolts', 'standsFirm', 'sleepy', 'lively']));
    const madeUp = Array.from({ length: 200 }, (_, id) => characterOfId(id).traits);
    for (const [one, other] of [...drawn, ...madeUp]) expect(goTogether(one, other)).toBe(true);
    expect(new Set(drawn.flat()).size).toBe(TRAITS.length);
  });

  it('often come from the parents', () => {
    seedRandom(1);
    const parents = ['stubborn', 'noisy'] as const;
    const share = (ofParents: readonly (typeof TRAITS)[number][]): number => {
      const drawn = Array.from({ length: 1000 }, () => drawTraits(ofParents)).flat();
      return drawn.filter((trait) => parents.some((one) => one === trait)).length / drawn.length;
    };
    expect(share(parents)).toBeGreaterThan(0.4);
    expect(share([])).toBeLessThan(0.2);
  });
});

describe('the family', () => {
  const grandmother = hog({ sex: 'f' });
  const mother = hog({ sex: 'f', mother: grandmother.id });
  const father = hog();
  const child = hog({ mother: mother.id, father: father.id });
  const halfSister = hog({ sex: 'f', father: father.id });
  const stranger = hog();

  it('is found among those still here and those that have left', () => {
    const game = plainGame();
    game.hedgehogs.push(child, halfSister, stranger, father);
    game.former.push({ ...mother, leftYear: 1 }, { ...grandmother, leftYear: 1 });
    const family = familyOf(game, child);
    expect(family.mothersSide).toMatchObject({
      parent: { id: mother.id },
      mother: { id: grandmother.id },
      father: null,
    });
    expect(family.fathersSide).toEqual({ parent: father, mother: null, father: null });
    expect(family.siblings).toEqual([halfSister]);
    expect(familyOf(game, father).children).toEqual([child, halfSister]);
    expect(familyOf(game, stranger)).toMatchObject({ siblings: [], children: [] });
  });

  it('is parents, children and siblings, but not two whose parents nobody knows', () => {
    expect(areRelated(child, mother)).toBe(true);
    expect(areRelated(father, child)).toBe(true);
    expect(areRelated(child, halfSister)).toBe(true);
    expect(areRelated(mother, father)).toBe(false);
    expect(areRelated(stranger, father)).toBe(false);
  });
});
