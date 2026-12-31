// Cat and blackbird as models. What they do and when is up to guests.ts; their coats are those of the drawings.
import { type BufferGeometry, Group, Mesh } from 'three';
import { COATS, type Coat, LOOKING as CAT_LOOKS } from '../art/cat-art';
import { LOOKING as BIRD_LOOKS, PECK_EVERY, PECK_TIME, PLUMAGES, type Plumage } from '../art/blackbird-art';
import { Sculpt, sculpted } from './sculpt';
import { type Guest, isResting } from '../sim/guest';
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

const birdBody = (p: Plumage) => (): Sculpt =>
  new Sculpt()
    .add('ball', { at: [-0.4, 0, 0], size: [5.4, 3, 3], turn: [0, 0, 0.25] }, p.fur)
    .add('ball', { at: [2.6, 0.2, 0], size: [2.9, 2.8, 2.6] }, mix(p.fur, p.light, 0.25))
    .add('box', { at: [-7.4, -1.6, 0], size: [6.4, 0.5, 2.6], turn: [0, 0, 0.22] }, p.dark);
const birdHead = (p: Plumage, bill: Rgb, ring: Rgb) => (): Sculpt =>
  new Sculpt()
    .add('ball', { at: [0.6, 0.6, 0], size: [2.4, 2.25, 2.1] }, p.fur)
    .add('cone', { at: [2.6, 0.5, 0], size: [0.7, 3.1, 0.6], turn: [0, 0, -1.65] }, bill)
    .pair('ball', { at: [1.5, 1, 1.6], size: [0.8, 0.8, 0.5] }, ring)
    .pair('ball', { at: [1.6, 1, 1.85], size: [0.52, 0.52, 0.4] }, [12, 10, 12]);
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

class Blackbird implements GuestModel {
  readonly group = new Group();
  private body = new Group();
  private head: Mesh;
  private legs: Mesh;
  private wings: Mesh[];

  constructor(private coat: number) {
    const p = PLUMAGES[coat];
    const id = (part: string): string => `bird,${coat},${part}`;
    const bill = css(p.bill);
    this.head = mesh(shape(id('head'), birdHead(p, bill, css(p.ring))));
    this.legs = mesh(shape(id('legs'), () => birdLegs(bill)));
    this.wings = [1, -1].map((side) => {
      const wing = mesh(shape(id('wing'), birdWing(p)));
      wing.position.set(1.4, 1.2, side * 1.8);
      wing.scale.z = side;
      return wing;
    });
    this.body.add(mesh(shape(id('body'), birdBody(p))), this.head, ...this.wings);
    this.group.add(this.body, this.legs);
  }

  pose(a: Guest, time: number, height: number): void {
    const ownTime = time + this.coat * 5.1; // not all in step
    const flying = a.up > 0 && a.state !== 'sing';
    const hopping = a.state === 'walk' && a.moving && !flying;
    const hop = hopping ? Math.abs(Math.sin(time * 12)) * 0.16 : 0;
    this.group.position.set(a.x, height + hop, a.y);
    this.group.rotation.set(0, -a.facing, 0);
    this.group.scale.setScalar(1.15 / T);
    this.legs.visible = !flying;
    this.poseWings(ownTime, flying);
    this.body.position.y = flying ? 4 : 5.2;
    this.body.rotation.z = flying ? 0 : this.lean(a, ownTime);
    this.turnHead(a, ownTime);
  }

  /** How far it leans back on the ground: far while it sings, and forward to peck. */
  private lean({ state, phrase }: Guest, time: number): number {
    if (phrase !== null) return 0.35;
    const left = untilPecked(time);
    const isPecking = state === 'sit' && left < PECK_TIME;
    const peck = isPecking ? Math.abs(Math.sin((left / PECK_TIME) * Math.PI * 2)) : 0;
    return 0.12 - peck * 0.75;
  }

  private poseWings(time: number, flying: boolean): void {
    const beat = Math.sin(time * 24);
    this.wings.forEach((wing, i) => {
      const side = i ? -1 : 1;
      if (flying) wing.rotation.set(-side * beat * 0.8, 0, 0);
      else wing.rotation.set(side * 0.35, -side * 1.35, 0); // folded over its back
      wing.scale.set(1, 1, side * (flying ? 1.25 : 0.72));
    });
  }

  /** Sitting still and between two phrases it looks around. While it sings, its throat trembles. */
  private turnHead({ state, phrase }: Guest, time: number): void {
    const singing = phrase !== null;
    const looksAround = (state === 'sit' && untilPecked(time) >= PECK_TIME) || (state === 'sing' && !singing);
    const tremble = singing ? 0.25 + Math.sin(time * 40) * 0.06 : 0;
    this.head.position.set(4.4, 2.4, 0);
    this.head.rotation.set(0, looksAround ? -lookAngle(time, BIRD_LOOKS) : 0, tremble);
  }
}

/** Seconds until a sitting blackbird has pecked the next time: it does so at the end of each round. */
const untilPecked = (time: number): number => PECK_EVERY - (time % PECK_EVERY);

export const guestModel = (a: Guest): GuestModel => (a.kind === 'cat' ? new Cat(a.coat) : new Blackbird(a.coat));
