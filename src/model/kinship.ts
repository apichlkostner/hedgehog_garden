// Who is related to whom. Parents are ids in the records, and everything else follows from them. Hedgehogs that have left the
// garden count too.
import type { GameState, HedgehogRecord } from './types';

type Parents = Pick<HedgehogRecord, 'id' | 'mother' | 'father'>;

/** Everyone this garden has ever known: those still around, then those that have left. */
export const everyone = ({ hedgehogs, former }: GameState): HedgehogRecord[] => [...hedgehogs, ...former];

/** Null for an unknown id, also for that of a parent nobody knows. */
export const findHedgehog = (game: GameState, id: number | null): HedgehogRecord | null =>
  everyone(game).find((hedgehog) => hedgehog.id === id) ?? null;

const shareParent = (one: Parents, other: Parents): boolean =>
  (one.mother !== null && one.mother === other.mother) || (one.father !== null && one.father === other.father);

const isParentOf = (parent: Parents, child: Parents): boolean =>
  child.mother === parent.id || child.father === parent.id;

/** Parent and child, or siblings, also those with only one parent in common. */
export const areRelated = (one: Parents, other: Parents): boolean =>
  isParentOf(one, other) || isParentOf(other, one) || shareParent(one, other);

/** A parent and its own parents. Null where nobody knows who it is. */
export interface Ancestors {
  parent: HedgehogRecord | null;
  mother: HedgehogRecord | null;
  father: HedgehogRecord | null;
}

export interface Family {
  mothersSide: Ancestors;
  fathersSide: Ancestors;
  siblings: HedgehogRecord[];
  children: HedgehogRecord[];
}

export function familyOf(game: GameState, hedgehog: HedgehogRecord): Family {
  const others = everyone(game).filter(({ id }) => id !== hedgehog.id);
  const sideOf = (id: number | null): Ancestors => {
    const parent = findHedgehog(game, id);
    return {
      parent,
      mother: findHedgehog(game, parent?.mother ?? null),
      father: findHedgehog(game, parent?.father ?? null),
    };
  };
  return {
    mothersSide: sideOf(hedgehog.mother),
    fathersSide: sideOf(hedgehog.father),
    siblings: others.filter((other) => shareParent(hedgehog, other)),
    children: others.filter((other) => isParentOf(hedgehog, other)),
  };
}
