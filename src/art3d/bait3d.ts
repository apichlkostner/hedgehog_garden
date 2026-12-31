// Models of what people put out against rats: a snap trap and a bait box with poison, as in the flat view (bait-art.ts).
import { ARCH, BALL, BOX, LUMP, type Point, STEEL_BOX, WOOD_BOX, shade } from './shapes';
import { BOX_LABEL, BOX_PLASTIC, POISON_BLUE, TRAP_BAIT, TRAP_WOOD } from '../art/bait-art';
import type { Builder } from './plants3d';
import type { Rgb } from '../art/draw';

const METAL: Rgb = [205, 212, 217];
const WIRE = 0.025; // thickness in tiles

/** A set trap: a wooden board with a spring across it, a wire bow on one half and the bait on the other. */
export const snaptrap: Builder = (batch, _g, x, y, r) => {
  const turn = (r() - 0.5) * 0.6;
  /** A point on the board: along it, across it, and its height. */
  const at = (along: number, across: number, height: number): Point => [
    x + 0.5 + Math.cos(turn) * along + Math.sin(turn) * across,
    height,
    y + 0.5 - Math.sin(turn) * along + Math.cos(turn) * across,
  ];
  const lying: Point = [0, turn, 0];
  shade(batch, x + 0.5, y + 0.5, 0.95, 0.7);
  batch.add(WOOD_BOX, { at: at(0, 0, 0.035), size: [0.72, 0.05, 0.42], turn: lying }, TRAP_WOOD);
  batch.add(STEEL_BOX, { at: at(0, 0, 0.085), size: [0.07, 0.06, 0.36], turn: lying }, METAL, 0.8);
  batch.add(STEEL_BOX, { at: at(-0.3, 0, 0.08), size: [WIRE, WIRE, 0.36], turn: lying }, METAL);
  for (const side of [-1, 1]) {
    batch.add(STEEL_BOX, { at: at(-0.15, side * 0.17, 0.08), size: [0.3, WIRE, WIRE], turn: lying }, METAL);
  }
  batch.add(LUMP, { at: at(0.2, 0, 0.09), size: [0.08, 0.045, 0.07], turn: lying }, TRAP_BAIT);
};

/** A black plastic box with a hole at the front, a warning label beside it, and crumbs of the blue bait. */
export const ratpoison: Builder = (batch, _g, x, y, r) => {
  const front = y + 0.8;
  shade(batch, x + 0.5, y + 0.52, 1.15, 0.95);
  batch.add(BOX, { at: [x + 0.5, 0.13, y + 0.52], size: [0.76, 0.26, 0.56] }, BOX_PLASTIC);
  batch.add(BOX, { at: [x + 0.5, 0.28, y + 0.52], size: [0.8, 0.05, 0.6] }, BOX_PLASTIC, 1.4);
  batch.add(ARCH, { at: [x + 0.32, 0.1, front + 0.004], size: 0.1 }, [6, 6, 8]);
  batch.add(BOX, { at: [x + 0.32, 0.05, front], size: [0.2, 0.1, 0.008] }, [6, 6, 8]);
  batch.add(BOX, { at: [x + 0.66, 0.14, front], size: [0.22, 0.14, 0.008] }, BOX_LABEL);
  batch.add(BOX, { at: [x + 0.66, 0.155, front + 0.004], size: [0.025, 0.06, 0.008] }, [28, 26, 22]);
  batch.add(BOX, { at: [x + 0.66, 0.1, front + 0.004], size: [0.025, 0.022, 0.008] }, [28, 26, 22]);
  batch.add(BOX, { at: [x + 0.5, 0.306, y + 0.52], size: [0.3, 0.004, 0.2] }, BOX_LABEL);
  for (let i = 0; i < 6; i++) {
    batch.add(BALL, { at: [x + 0.2 + r() * 0.3, 0.025, front + 0.04 + r() * 0.1], size: 0.025 }, POISON_BLUE);
  }
};
