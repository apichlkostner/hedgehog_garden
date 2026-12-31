// The hedgehogs' prey at night and the butterflies by day. A little larger and lighter than in nature, as in insects-art.ts.
import { BUTTERFLY_COLORS, type Flier, butterflyAt } from '../art/looks';
import type { PreyKind } from '../model/types';
import type { Insect } from '../sim/actor';
import { Sculpt, Swarm } from './sculpt';
import { Group } from 'three';
import { TILE as T } from '../model/garden';
import { colour } from './batch';
import { rng } from '../art/draw';

/** As many as Night has at most, and some room. */
const MOST = 90;

const legs = (s: Sculpt, spread: number, reach: number, rgb: [number, number, number]): Sculpt => {
  for (const i of [-1, 0, 1])
    s.pair('rod', { at: [i * spread, 0.7, 0.4], size: [0.16, reach, 0.16], turn: [1.9, -i * 0.4, 0] }, rgb);
  return s;
};

const PREY: Record<PreyKind, () => Sculpt> = {
  worm: () => {
    const s = new Sculpt();
    for (let i = 0; i < 9; i++)
      s.add(
        'ball',
        { at: [-3.6 + i * 0.9, 0.7, Math.sin(i * 0.9) * 0.9], size: [0.75, 0.62, 0.62] },
        i === 5 ? [209, 131, 123] : [226, 161, 153],
      );
    return s;
  },
  beetle: () =>
    legs(new Sculpt(), 1.1, 2.1, [58, 74, 52])
      .add('ball', { at: [-0.3, 1, 0], size: [2.2, 1.15, 1.5] }, [111, 154, 92])
      .add('ball', { at: [2, 0.9, 0], size: [0.9, 0.7, 0.85] }, [84, 112, 74])
      .add('box', { at: [-0.5, 2.1, 0], size: [3, 0.12, 0.14] }, [52, 72, 46]),
  caterpillar: () => {
    const s = new Sculpt();
    for (let i = 0; i < 6; i++)
      s.add(
        'ball',
        { at: [-3 + i * 1.15, 0.95 + (i % 2) * 0.25, 0], size: 1.02 },
        i % 2 ? [195, 208, 106] : [162, 184, 80],
      );
    return s.add('ball', { at: [3.7, 1, 0], size: 0.85 }, [168, 105, 60]);
  },
  slug: () =>
    new Sculpt()
      .add('ball', { at: [-0.6, 0.6, 0], size: [3.1, 0.9, 1.05] }, [190, 150, 104])
      .add('ball', { at: [0.8, 1, 0], size: [1.3, 0.8, 0.95] }, [170, 130, 88])
      .pair('rod', { at: [2.1, 0.9, 0.35], size: [0.13, 1.5, 0.13], turn: [0.3, 0, -0.7] }, [207, 168, 120]),
  woodlouse: () => {
    const s = legs(new Sculpt(), 1.1, 1.8, [108, 114, 124]);
    for (let i = 0; i < 5; i++)
      s.add(
        'ball',
        { at: [-1.4 + i * 0.7, 0.8, 0], size: [0.6, 0.85 + (i % 2) * 0.08, 1.3 - Math.abs(i - 2) * 0.18] },
        i % 2 ? [168, 175, 187] : [139, 146, 158],
      );
    return s;
  },
  earwig: () =>
    legs(new Sculpt(), 0.9, 1.6, [154, 106, 60])
      .add('ball', { at: [-0.8, 0.8, 0], size: [2.1, 0.7, 0.8] }, [156, 92, 50])
      .add('ball', { at: [1, 0.8, 0], size: [0.9, 0.65, 0.75] }, [201, 138, 78])
      .add('ball', { at: [2.1, 0.8, 0], size: 0.65 }, [176, 108, 60])
      .pair('rod', { at: [-2.6, 0.8, 0.25], size: [0.18, 1.6, 0.18], turn: [0.25, 0, 1.57] }, [220, 164, 104]),
};

export class Insects {
  readonly group = new Group();
  private swarms = new Map<PreyKind, Swarm>();

  constructor() {
    for (const kind of Object.keys(PREY) as PreyKind[]) {
      const swarm = new Swarm(PREY[kind]().build(), MOST);
      this.swarms.set(kind, swarm);
      this.group.add(swarm.mesh);
    }
  }

  /** `floor` says how high the ground is at a spot: insects sit on logs and leaves, not in them. */
  update(insects: readonly Insect[], time: number, floor: (x: number, y: number) => number): void {
    for (const swarm of this.swarms.values()) swarm.clear();
    for (const ins of insects) {
      // It comes out of the ground, and goes back into it.
      const out = Math.max(0.15, Math.min(1, ins.age * 2, (ins.life - ins.age) / 3 + (ins.claimed ? 1 : 0)));
      const wave = Math.sin(time * 3 + ins.phase);
      this.swarms.get(ins.kind)!.put({
        at: [ins.x, floor(ins.x, ins.y) + 0.01, ins.y],
        size: (1.15 * out) / T,
        turn: [0, -ins.phase + wave * 0.14, 0],
      });
    }
  }
}

/** The wings of one side (1 or -1): a large one in front and a small one behind, white, because each butterfly gives them its colour. */
const wing = (side: number) =>
  new Sculpt()
    .add('ball', { at: [0.6, 0, 1.9 * side], size: [1.5, 0.07, 1.9], turn: [0, 0.4 * side, 0] }, [255, 255, 255])
    .add('ball', { at: [-1.2, 0, 1.3 * side], size: [1.2, 0.07, 1.3] }, [225, 225, 225])
    .add('ball', { at: [0.8, 0.06, 2.4 * side], size: [0.35, 0.07, 0.35] }, [70, 60, 60])
    .build();
const BODY = new Sculpt()
  .add('ball', { at: [0, 0, 0], size: [2, 0.42, 0.42] }, [56, 43, 32])
  .pair('rod', { at: [1.6, 0.1, 0.1], size: [0.08, 1.7, 0.08], turn: [0.5, 0, -1.1] }, [56, 43, 32])
  .build();

export class Butterflies {
  readonly group = new Group();
  private left = new Swarm(wing(1), 20);
  private right = new Swarm(wing(-1), 20);
  private bodies = new Swarm(BODY, 20);

  constructor() {
    this.group.add(this.left.mesh, this.right.mesh, this.bodies.mesh);
  }

  update(flies: readonly Flier[], time: number): void {
    this.left.clear();
    this.right.clear();
    this.bodies.clear();
    for (const f of flies) {
      const p = butterflyAt(f, time);
      const ahead = butterflyAt(f, time + 0.1);
      const r = rng((f.seed + 0.31) % 1);
      const ph = r() * 9;
      const way = -Math.atan2(ahead.y - p.y, ahead.x - p.x);
      const size = 1.6 / T;
      const tint = colour(BUTTERFLY_COLORS[Math.floor(r() * BUTTERFLY_COLORS.length)]);
      const at: [number, number, number] = [
        p.x,
        0.62 + Math.sin(time * 1.3 + ph) * 0.16 + Math.sin(time * 4.1 + ph) * 0.05,
        p.y,
      ];
      const beat = Math.sin(time * (9 + r() * 4) + ph) * 0.75 + 0.35;
      this.left.put({ at, size, turn: [-beat, way, 0] }, tint);
      this.right.put({ at, size, turn: [beat, way, 0] }, tint);
      this.bodies.put({ at, size, turn: [0, way, 0] });
    }
  }
}
