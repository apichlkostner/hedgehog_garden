// The passing animals as models. What they do and when is up to guests.ts; their coats are those of the drawings.
import { type BufferGeometry, Group, Mesh } from 'three';
import { COATS, type Coat, LOOKING as CAT_LOOKS } from '../art/cat-art';
import {
  BIRD_SHAPES,
  type BirdKind,
  type BirdShape,
  LOOKING as BIRD_LOOKS,
  PLUMAGES,
  type Plumage,
  isFlying,
  looksAround,
  peckDepth,
  wingBeat,
} from '../art/bird-art';
import { FURS, type Fur, PACE, LOOKING as SQUIRREL_LOOKS } from '../art/squirrel-art';
import { Sculpt, sculpted } from './sculpt';
import { type Guest, type GuestKind, isResting } from '../sim/guest';
import { type Rgb, mix } from '../art/draw';
import { TILE as T } from '../model/garden';
import { lookAngle } from '../art/guest-art';

export interface GuestModel {
  readonly group: Group;
  /** `height`: of its feet above the ground, in tiles. */
  pose(a: Guest, time: number, height: number): void;
}

const mesh = (geometry: BufferGeometry): Mesh => {
  const m = new Mesh(geometry, sculpted);
  m.castShadow = m.receiveShadow = true;
  return m;
};
/** Models of the same coat share their shapes, which live as long as the page. */
const shapes = new Map<string, BufferGeometry>();
function shape(id: string, make: () => Sculpt): BufferGeometry {
  let geometry = shapes.get(id);
  if (!geometry) shapes.set(id, (geometry = make().build()));
  return geometry;
}

const WHITE: Rgb = [238, 234, 224];
/** Larger than a hedgehog by as much as in the 2D view. On a mower it huddles, or it would hide it. */
const CAT_SIZE = 1.3;
const RIDER_SIZE = 0.8;
/** Joints of its tail. */
const TAIL = 7;
/** How a leaping cat stretches: the angles of its body, and of its legs to the front and to the back. */
const LEAP = { body: 0.18, legs: 1.1 } as const;

const catBody = (c: Coat) => (): Sculpt => {
  const s = new Sculpt()
    .add('ball', { at: [-1, 0, 0], size: [8.6, 4, 3.7] }, c.fur)
    .add('ball', { at: [5, 0.3, 0], size: [4, 4.1, 3.6] }, c.white ? WHITE : c.fur)
    .add('ball', { at: [-6, 0, 0], size: [4.2, 4.2, 3.9] }, c.fur)
    .add('ball', { at: [0, -1.6, 0], size: [7.6, 2.7, 3.2] }, c.white ? WHITE : c.light);
  if (c.stripes)
    for (let i = 0; i < 7; i++) s.add('ball', { at: [-7.6 + i * 2.2, 0.75, 0], size: [0.42, 3.55, 3.55] }, c.dark);
  return s;
};
const catHead = (c: Coat) => (): Sculpt => {
  const s = new Sculpt()
    .add('ball', { at: [2, 0, 0], size: [3.9, 3.5, 3.8] }, c.fur)
    .add('ball', { at: [4.8, -1.2, 0], size: [1.9, 1.4, 1.9] }, c.white ? WHITE : c.light)
    .add('ball', { at: [6.5, -0.7, 0], size: [0.45, 0.4, 0.6] }, [196, 122, 116])
    .pair('cone', { at: [1.2, 2.3, 2.2], size: [1.5, 3.4, 1.2], turn: [0.25, 0, 0] }, c.fur)
    .pair('cone', { at: [1.6, 2.4, 2.2], size: [1, 2.5, 0.8], turn: [0.25, 0, -0.1] }, [206, 150, 140])
    .pair('ball', { at: [4.9, 0.6, 1.7], size: [0.75, 0.95, 0.8] }, [190, 206, 90])
    .pair('ball', { at: [5.45, 0.6, 1.85], size: [0.3, 0.75, 0.32] }, [16, 14, 14])
    .pair('rod', { at: [5.6, -1.1, 1], size: [0.07, 4, 0.07], turn: [1.4, 0.3, 0] }, [236, 232, 224]);
  if (c.stripes) for (const z of [-1.1, 0, 1.1]) s.add('ball', { at: [2.6, 2.6, z], size: [1.7, 0.95, 0.35] }, c.dark);
  return s;
};
const catLeg = (c: Coat) => (): Sculpt =>
  new Sculpt()
    .add('rod', { at: [0, -8, 0], size: [1.15, 8.5, 1.15] }, c.fur)
    .add('ball', { at: [0, -0.4, 0], size: [2, 2.6, 1.6] }, c.fur)
    .add('ball', { at: [0.7, -7.4, 0], size: [1.9, 0.95, 1.35] }, c.white ? WHITE : c.light);

class Cat implements GuestModel {
  readonly group = new Group();
  private body: Mesh;
  private head: Mesh;
  private legs: { mesh: Mesh; front: boolean; swing: number }[];
  /** Each joint is the child of the one before, so that the tail bends. */
  private tail: Group[] = [];

  constructor(private coat: number) {
    const c = COATS[coat];
    const id = (part: string): string => `cat,${coat},${part}`;
    this.body = mesh(shape(id('body'), catBody(c)));
    this.head = mesh(shape(id('head'), catHead(c)));
    this.legs = [
      [5.5, 2, 1],
      [5.5, -2, -1],
      [-6, 2.2, -1],
      [-6, -2.2, 1],
    ].map(([x, z, swing]) => {
      const leg = mesh(shape(id('leg'), catLeg(c)));
      leg.position.set(x, 8, z);
      return { mesh: leg, front: x > 0, swing };
    });
    let parent = this.group;
    for (let i = 0; i < TAIL; i++) {
      const joint = this.tailJoint(c, i);
      parent.add(joint);
      this.tail.push(joint);
      parent = joint;
    }
    this.group.add(this.body, this.head, ...this.legs.map((l) => l.mesh));
  }

  private tailJoint(c: Coat, i: number): Group {
    const isTip = i === TAIL - 1;
    // All joints but the tip share two shapes, for stripes.
    const part = isTip ? 'tip' : `tail${i % 2}`;
    const make = (): Sculpt =>
      new Sculpt().add('ball', { at: [-1.1, 0, 0], size: [1.65, 1.05, 1.05] }, tailColour(c, i));
    const joint = new Group();
    joint.add(mesh(shape(`cat,${this.coat},${part}`, make)));
    if (i) joint.position.x = -2.1;
    return joint;
  }

  pose(a: Guest, time: number, height: number): void {
    const ownTime = time + this.coat * 7.3; // not all in step
    const resting = isResting(a);
    const huddles = a.state === 'ride' && resting;
    this.group.position.set(a.x, height, a.y);
    this.group.rotation.set(0, -a.facing, 0);
    this.group.scale.setScalar((CAT_SIZE * (huddles ? RIDER_SIZE : 1)) / T);
    if (resting) this.sit(ownTime);
    else this.stretch(a.moving && !a.up ? Math.sin(time * 9) : 0, a.up > 0);
    this.turnHead(ownTime, a.state === 'watch', resting);
    this.wagTail(ownTime, a.state === 'watch', resting);
  }

  /** Its back goes up steeply, and the hind legs are folded. */
  private sit(time: number): void {
    const breath = 1 + 0.025 * Math.sin(time * 2.4);
    this.body.position.set(-1.5, 8.2, 0);
    this.body.rotation.z = 0.86;
    this.body.scale.set(0.86, breath, breath * 1.05);
    for (const { mesh: leg, front } of this.legs) {
      leg.position.x = front ? 3.7 : -2.6;
      leg.position.y = front ? 8 : 2.9;
      leg.scale.y = front ? 1 : 0.35;
      leg.rotation.z = 0;
    }
    this.head.position.set(4, 16.4, 0);
    this.tail[0].position.set(-5.6, 1.3, 0);
  }

  /** Standing, walking or leaping. `step`: where it is in its step, from -1 to 1. */
  private stretch(step: number, leaping: boolean): void {
    const bob = Math.abs(step) * 0.3;
    this.body.position.set(0, 9.3 + bob, 0);
    this.body.rotation.z = leaping ? LEAP.body : 0;
    this.body.scale.set(1, 1, 1);
    for (const { mesh: leg, front, swing } of this.legs) {
      const reach = front ? LEAP.legs : -LEAP.legs;
      leg.position.x = front ? 5.5 : -6;
      leg.position.y = 8;
      leg.scale.y = 1;
      leg.rotation.z = leaping ? reach : step * swing * 0.5;
    }
    this.head.position.set(9, 12.6 + bob, 0);
    this.tail[0].position.set(-9.6, 10.6, 0);
  }

  /** At rest it looks around, unless it watches a hedgehog. */
  private turnHead(time: number, watching: boolean, resting: boolean): void {
    const looksAround = resting && !watching;
    this.head.rotation.set(0, looksAround ? -lookAngle(time, CAT_LOOKS) : 0, watching ? -0.2 : -0.06);
  }

  /** At rest the tail lies around the cat. Watching a hedgehog, it lashes its tail. */
  private wagTail(time: number, watching: boolean, resting: boolean): void {
    const wag = watching ? Math.sin(time * 7) * 0.3 : Math.sin(time * 1.7) * (0.12 + 0.07 * Math.sin(time * 0.6));
    this.tail.forEach((joint, i) => {
      const isFirst = i === 0;
      if (resting) joint.rotation.set(0, (isFirst ? 0.5 : 0.36) + wag * (i / TAIL), 0);
      else joint.rotation.set(0, wag * 0.6, isFirst ? 0.15 : -0.13);
    });
  }
}

function tailColour(c: Coat, i: number): Rgb {
  if (i === TAIL - 1 && c.white) return WHITE;
  return i % 2 && c.stripes ? c.dark : c.fur;
}

const birdBody =
  (p: Plumage, { body, tail: tailSize, streaks }: BirdShape) =>
  (): Sculpt => {
    const tail = 6.4 * tailSize;
    const { length, width } = body;
    const s = new Sculpt()
      .add('ball', { at: [-0.4, 0, 0], size: [length * 0.86, width * 0.81, width * 0.81], turn: [0, 0, 0.25] }, p.fur)
      .add('ball', { at: [2.6, 0.2, 0], size: [2.9, 2.8, 2.6] }, mix(p.fur, p.light, 0.25))
      .add('box', { at: [2.1 - length - tail / 2, -1.6, 0], size: [tail, 0.5, 2.6], turn: [0, 0, 0.22] }, p.dark);
    if (!streaks) return s;
    for (const z of [-1.5, -0.5, 0.5, 1.5]) {
      s.add('ball', { at: [-0.8, 3.1 - Math.abs(z) * 0.35, z], size: [3, 0.35, 0.28], turn: [0, 0, 0.25] }, p.dark);
    }
    return s.add('ball', { at: [0.6, -0.8, 0], size: [4.1, 3, 3.2], turn: [0, 0, 0.25] }, p.cheek);
  };
const birdHead = (p: Plumage, billLength: number, bill: Rgb, ring: Rgb) => (): Sculpt => {
  const s = new Sculpt()
    .add('ball', { at: [0.6, 0.6, 0], size: [2.4, 2.25, 2.1] }, p.cheek)
    .add('ball', { at: [0.3, 0.95, 0], size: [2.4, 1.95, 2.05] }, p.brow)
    .add('ball', { at: [0.5, 1.2, 0], size: [2.35, 1.85, 1.6] }, p.crown)
    .add('cone', { at: [2.6, 0.5, 0], size: [0.7, 3.1 * billLength, 0.6], turn: [0, 0, -1.65] }, bill)
    .pair('ball', { at: [1.5, 1, 1.6], size: [0.8, 0.8, 0.5] }, ring)
    .pair('ball', { at: [1.6, 1, 1.85], size: [0.52, 0.52, 0.4] }, [12, 10, 12]);
  return p.bib ? s.add('ball', { at: [1.7, -0.7, 0], size: [1.3, 1.5, 1.2] }, p.bib) : s;
};
const birdLegs = (bill: Rgb): Sculpt =>
  new Sculpt()
    .pair('rod', { at: [0.3, 0, 1.2], size: [0.24, 3.6, 0.24] }, bill, 0.8)
    .pair('box', { at: [1, 0.15, 1.2], size: [2.4, 0.3, 0.5] }, bill, 0.8);
/** Stretched out to the left; folded, it is turned back. */
const birdWing = (p: Plumage) => (): Sculpt =>
  new Sculpt()
    .add('ball', { at: [0, 0, 3.4], size: [2.7, 0.45, 4] }, mix(p.fur, p.light, 0.15))
    .add('ball', { at: [-1.2, -0.1, 6.4], size: [2.2, 0.35, 3.6], turn: [0, 0.35, 0] }, p.dark);
const css = (hex: string): Rgb => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Rgb;

/** Compared with its picture in the 2D view. */
const BIRD_SIZE: Record<BirdKind, number> = { blackbird: 1.15, sparrow: 0.85 };

class Bird implements GuestModel {
  readonly group = new Group();
  private body = new Group();
  private head: Mesh;
  private legs: Mesh;
  private wings: Mesh[];

  constructor(
    private kind: BirdKind,
    coat: number,
  ) {
    const p = PLUMAGES[kind][coat];
    const id = (part: string): string => `${kind},${coat},${part}`;
    const s = BIRD_SHAPES[kind];
    const bill = css(p.bill);
    this.head = mesh(shape(id('head'), birdHead(p, s.bill, bill, css(p.ring))));
    this.head.scale.setScalar(s.head);
    this.legs = mesh(shape(id('legs'), () => birdLegs(bill)));
    this.wings = [1, -1].map((side) => {
      const wing = mesh(shape(id('wing'), birdWing(p)));
      wing.position.set(1.4, 1.2, side * 1.8);
      wing.scale.z = side;
      return wing;
    });
    this.body.add(mesh(shape(id('body'), birdBody(p, s))), this.head, ...this.wings);
    this.group.add(this.body, this.legs);
  }

  pose(a: Guest, time: number, height: number): void {
    const ownTime = time + a.rhythm;
    const flying = isFlying(a);
    const hopping = a.state === 'walk' && a.moving && !flying;
    const hop = hopping ? Math.abs(Math.sin(ownTime * 12)) * 0.16 : 0;
    this.group.position.set(a.x, height + hop, a.y);
    this.group.rotation.set(0, -a.facing, 0);
    this.group.scale.setScalar(BIRD_SIZE[this.kind] / T);
    this.legs.visible = !flying;
    this.poseWings(ownTime, flying);
    this.body.position.y = flying ? 4 : 5.2;
    this.body.rotation.z = flying ? 0 : this.lean(a, ownTime);
    this.turnHead(a, ownTime);
  }

  /** How far it leans back on the ground: far while it sings, and forward to peck. */
  private lean(a: Guest, time: number): number {
    return a.phrase !== null ? 0.35 : 0.12 - (peckDepth(a, time) ?? 0) * 0.75;
  }

  private poseWings(time: number, flying: boolean): void {
    const beat = flying ? wingBeat(this.kind, time) : null;
    const { span } = BIRD_SHAPES[this.kind];
    this.wings.forEach((wing, i) => {
      const side = i ? -1 : 1;
      if (beat !== null) wing.rotation.set(-side * beat * 0.8, 0, 0);
      else wing.rotation.set(side * 0.35, -side * 1.35, 0); // folded over its back
      wing.scale.set(1, 1, side * span * (beat !== null ? 1.25 : 0.72));
    });
  }

  /** Sitting still and between two phrases it looks around. While it sings, its throat trembles. */
  private turnHead(a: Guest, time: number): void {
    const tremble = a.phrase !== null ? 0.25 + Math.sin(time * 40) * 0.06 : 0;
    this.head.position.set(BIRD_SHAPES[this.kind].neck - 0.2, 2.4, 0);
    this.head.rotation.set(0, looksAround(a, time) ? -lookAngle(time, BIRD_LOOKS) : 0, tremble);
  }
}

const BELLY: Rgb = [240, 232, 214];

const squirrelBody = (f: Fur) => (): Sculpt =>
  new Sculpt()
    .add('ball', { at: [0, 0, 0], size: [6.6, 3.1, 3] }, f.fur)
    .add('ball', { at: [-2.6, 0, 0], size: [4, 3.5, 3.4] }, f.fur)
    .add('ball', { at: [1.4, -1, 0], size: [5, 2.5, 2.4] }, BELLY);
const squirrelHead = (f: Fur) => (): Sculpt =>
  new Sculpt()
    .add('ball', { at: [1.6, 0, 0], size: [3.2, 2.6, 2.5] }, f.fur)
    .add('ball', { at: [3.6, -0.8, 0], size: [1.5, 1.2, 1.3] }, f.light)
    .add('ball', { at: [5, -0.5, 0], size: [0.4, 0.35, 0.45] }, f.dark)
    .pair('cone', { at: [0.4, 1.8, 1.4], size: [0.8, 3.6, 0.6], turn: [0.2, 0, 0.1] }, f.dark)
    .pair('ball', { at: [2.7, 0.6, 1.9], size: [0.75, 0.8, 0.5] }, [16, 12, 10]);
const squirrelLeg = (f: Fur) => (): Sculpt =>
  new Sculpt()
    .add('rod', { at: [0, -4.2, 0], size: [0.85, 4.4, 0.85] }, f.fur)
    .add('ball', { at: [0.7, -3.8, 0], size: [1.5, 0.6, 0.9] }, f.dark);
const squirrelTail = (f: Fur) => (): Sculpt =>
  new Sculpt()
    .add('ball', { at: [-1.6, 0, 0], size: [4.2, 2.6, 2.4] }, f.fur)
    .add('ball', { at: [-1.6, 0.25, 0], size: [4.1, 2.5, 1.9] }, mix(f.fur, f.light, 0.25));

const SQUIRREL_SIZE = 1.05;
/** Joints of its tail, how thick each is, and how far it is bent: almost straight while it runs, in an S behind its back when it sits, and hanging over the edge of the board at a feeder, under whose roof it wouldn't fit. */
const BUSH = {
  thick: [0.75, 1.05, 1.35, 1.5, 1.35, 0.95],
  running: [0.1, -0.1, -0.1, 0, 0.1, 0.1],
  sitting: [-1.1, -0.45, -0.35, 0, 0.6, 0.7],
  feeding: [0, 0.1, 0.4, 0.4, 0.1, -0.4],
};

function tailBends(a: Guest): number[] {
  if (a.state === 'feed') return BUSH.feeding;
  return isResting(a) ? BUSH.sitting : BUSH.running;
}

class Squirrel implements GuestModel {
  readonly group = new Group();
  private body: Mesh;
  private head: Mesh;
  private legs: { mesh: Mesh; front: boolean; side: number }[];
  /** Each joint is the child of the one before, as in the cat. */
  private tail: Group[] = [];

  constructor(coat: number) {
    const f = FURS[coat];
    const id = (part: string): string => `squirrel,${coat},${part}`;
    this.body = mesh(shape(id('body'), squirrelBody(f)));
    this.head = mesh(shape(id('head'), squirrelHead(f)));
    this.legs = [true, false].flatMap((front) =>
      [1, -1].map((side) => ({ mesh: mesh(shape(id('leg'), squirrelLeg(f))), front, side })),
    );
    let parent = this.group;
    for (const thick of BUSH.thick) {
      const joint = new Group();
      const hair = mesh(shape(id('tail'), squirrelTail(f)));
      hair.scale.set(1, thick, thick);
      joint.add(hair);
      if (this.tail.length) joint.position.x = -2.8;
      parent.add(joint);
      this.tail.push(joint);
      parent = joint;
    }
    this.group.add(this.body, this.head, ...this.legs.map((leg) => leg.mesh));
  }

  pose(a: Guest, time: number, height: number): void {
    const ownTime = time + a.rhythm;
    this.group.position.set(a.x, height, a.y);
    this.group.rotation.set(0, -a.facing, 0);
    this.group.scale.setScalar(SQUIRREL_SIZE / T);
    if (a.state === 'bury') this.dig(ownTime);
    else if (a.state === 'feed') this.eat(ownTime);
    else if (isResting(a)) this.sit(ownTime);
    else this.run(a.moving ? Math.sin(ownTime * PACE.run) : 0);
    this.bendTail(tailBends(a), ownTime);
  }

  /** Bounding: front and hind legs swing against each other. `step` runs from -1 to 1. */
  private run(step: number): void {
    this.body.position.set(0, 5.6 + Math.abs(step) * 0.8, 0);
    this.body.rotation.z = step * 0.12;
    this.head.position.set(6.4, 7.4 + step * 0.6, 0);
    this.head.rotation.set(0, 0, 0);
    for (const { mesh: leg, front, side } of this.legs) {
      leg.position.set(front ? 4 : -4, 4.4, side * 1.9);
      leg.rotation.z = step * (front ? 0.9 : -0.9);
    }
    this.tail[0].position.set(-6, 6, 0);
  }

  /** Upright, looking around. */
  private sit(time: number): void {
    this.body.position.set(-0.6, 6.2, 0);
    this.body.rotation.z = 1.05;
    this.head.position.set(1.8, 12.6, 0);
    this.head.rotation.set(0, -lookAngle(time, SQUIRREL_LOOKS), 0);
    for (const { mesh: leg, front, side } of this.legs) {
      leg.position.set(front ? 2.2 : 0.6, front ? 8.6 : 4.2, side * (front ? 1.3 : 2.5));
      leg.rotation.z = front ? 1.9 : 0;
    }
    this.tail[0].position.set(-3.6, 2.4, 0);
  }

  /** Crouching below the roof of the feeder, the front paws at its mouth. */
  private eat(time: number): void {
    this.body.position.set(-0.6, 4.6, 0);
    this.body.rotation.z = 0.5;
    this.head.position.set(3.8, 8.4 + Math.sin(time * PACE.gnaw) * 0.12, 0);
    this.head.rotation.set(0, 0, -0.3);
    for (const { mesh: leg, front, side } of this.legs) {
      leg.position.set(front ? 3.4 : -1.4, front ? 5.6 : 4.2, side * (front ? 1.3 : 2.5));
      leg.rotation.z = front ? 1.9 : 0;
    }
    this.tail[0].position.set(-4.4, 4.4, 0);
  }

  /** Nose to the ground, scratching with both front paws in turn. */
  private dig(time: number): void {
    this.body.position.set(-0.4, 5, 0);
    this.body.rotation.z = -0.25;
    this.head.position.set(5.4, 3.8 + Math.sin(time * 3) * 0.4, 0);
    this.head.rotation.set(0, 0, -0.5);
    for (const { mesh: leg, front, side } of this.legs) {
      leg.position.set(front ? 4 : -4, 4.2, side * 1.9);
      leg.rotation.z = front ? 0.5 + Math.sin(time * PACE.dig) * side * 0.5 : 0;
    }
    this.tail[0].position.set(-5.4, 6, 0);
  }

  private bendTail(bends: number[], time: number): void {
    this.tail.forEach((joint, i) => {
      joint.rotation.z = bends[i] + Math.sin(time * 2.2 - i * 0.5) * 0.04;
    });
  }
}

const MODELS: Record<GuestKind, (coat: number) => GuestModel> = {
  cat: (coat) => new Cat(coat),
  blackbird: (coat) => new Bird('blackbird', coat),
  squirrel: (coat) => new Squirrel(coat),
  sparrow: (coat) => new Bird('sparrow', coat),
};

export const guestModel = ({ kind, coat }: Guest): GuestModel => MODELS[kind](coat);
