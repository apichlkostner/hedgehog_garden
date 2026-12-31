// Collects how families move over a season: pass `onStep` to runSeason() and read `figures()` afterwards.
import { OVERLAP, familiesOut } from '../src/dev/family';
import type { Night } from '../src/sim/night';

/** Siblings within this distance count as being together, in tiles. */
const TOGETHER = 4;

export interface FamilyFigures {
  /** Average distances in tiles. NaN in a season without a family walk. */
  toMother: number;
  toNearestSibling: number;
  /** Share of the time that two siblings are together, and that they overlap, 0 to 1. */
  together: number;
  overlapping: number;
}

export function familyRecorder(): { onStep: (night: Night) => void; figures: () => FamilyFigures } {
  let hoglets = 0;
  let toMother = 0;
  let withSiblings = 0;
  let toNearest = 0;
  let pairs = 0;
  let together = 0;
  let overlapping = 0;
  return {
    onStep: (night) => {
      for (const [, young] of familiesOut(night))
        for (const f of young) {
          hoglets++;
          toMother += f.toMother;
          if (!f.toSiblings.length) continue;
          withSiblings++;
          toNearest += Math.min(...f.toSiblings);
          // Every pair is seen from both sides, which doesn't change its share.
          for (const d of f.toSiblings) {
            pairs++;
            if (d < TOGETHER) together++;
            if (d < OVERLAP) overlapping++;
          }
        }
    },
    figures: () => ({
      toMother: toMother / hoglets,
      toNearestSibling: toNearest / withSiblings,
      together: together / pairs,
      overlapping: overlapping / pairs,
    }),
  };
}
