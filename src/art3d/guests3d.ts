// Cat and blackbird as models. What they do and when is up to guests.ts; their coats are those of the drawings.
import { type BufferGeometry, Group, Mesh } from 'three';
import { COATS, type Coat, LOOKING as CAT_LOOKS } from '../art/cat-art';
import { LOOKING as BIRD_LOOKS, PECK_EVERY, PECK_TIME, PLUMAGES, type Plumage } from '../art/blackbird-art';
import { Sculpt, sculpted } from './sculpt';
import { type Guest, isResting } from '../sim/guests';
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
const TAIL = 7;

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
    let parent: Group = this.group;
    for (let i = 0; i < TAIL; i++) {
      const joint = new Group();
      const tip = i === TAIL - 1;
      joint.add(
        mesh(
          shape(id(tip ? 'tip' : `tail${i % 2}`), () =>
            new Sculpt().add(
              'ball',
              { at: [-1.1, 0, 0], size: [1.65, 1.05, 1.05] },
              tip && c.white ? WHITE : i % 2 && c.stripes ? c.dark : c.fur,
            ),
          ),
        ),
      );
      if (i) joint.position.x = -2.1;
      parent.add(joint);
      this.tail.push((parent = joint));
    }
    this.group.add(this.body, this.head, ...this.legs.map((l) => l.mesh));
  }

  // oxlint-disable-next-line complexity
  pose(a: Guest, time: number, height: number): void {
    const t = time + this.coat * 7.3;
    const resting = isResting(a);
    const watching = a.state === 'watch'; // not all in step
    const step = !resting && a.moving && !a.up ? Math.sin(time * 9) : 0;
    const leap = !resting && a.up > 0;
    this.group.position.set(a.x, height, a.y);
    this.group.rotation.set(0, -a.facing, 0);
    this.group.scale.setScalar((CAT_SIZE * (a.state === 'ride' && resting ? RIDER_SIZE : 1)) / T);
    // Sitting, its back goes up steeply, and the hind legs are folded.
    const breath = 1 + 0.025 * Math.sin(t * 2.4);
    this.body.position.set(resting ? -1.5 : 0, resting ? 8.2 : 9.3 + Math.abs(step) * 0.3, 0);
    this.body.rotation.z = resting ? 0.86 : leap ? 0.18 : 0;
    this.body.scale.set(resting ? 0.86 : 1, resting ? breath : 1, resting ? breath * 1.05 : 1);
    for (const { mesh: leg, front, swing } of this.legs) {
      leg.position.x = resting ? (front ? 3.7 : -2.6) : front ? 5.5 : -6;
      leg.scale.y = resting && !front ? 0.35 : 1;
      leg.position.y = resting && !front ? 2.9 : 8;
      leg.rotation.z = leap ? (front ? 1.1 : -1.1) : step * swing * 0.5;
    }
    this.head.position.set(resting ? 4 : 9, resting ? 16.4 : 12.6 + Math.abs(step) * 0.3, 0);
    this.head.rotation.set(0, resting && !watching ? -lookAngle(t, CAT_LOOKS) : 0, watching ? -0.2 : -0.06);
    // Watching a hedgehog, it lashes its tail.
    const wag = watching ? Math.sin(t * 7) * 0.3 : Math.sin(t * 1.7) * (0.12 + 0.07 * Math.sin(t * 0.6));
    this.tail[0].position.set(resting ? -5.6 : -9.6, resting ? 1.3 : 10.6, 0);
    this.tail.forEach((joint, i) =>
      joint.rotation.set(0, resting ? (i ? 0.36 : 0.5) + wag * (i / TAIL) : wag * 0.6, resting ? 0 : i ? -0.13 : 0.15),
    );
  }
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
    const t = time + this.coat * 5.1;
    const flying = a.up > 0 && a.state !== 'sing';
    const singing = a.phrase !== null;
    const hop = a.state === 'walk' && a.moving && !flying ? Math.abs(Math.sin(time * 12)) * 0.16 : 0;
    const left = PECK_EVERY - (t % PECK_EVERY);
    const peck = a.state === 'sit' && left < PECK_TIME ? Math.abs(Math.sin((left / PECK_TIME) * Math.PI * 2)) : 0;
    this.group.position.set(a.x, height + hop, a.y);
    this.group.rotation.set(0, -a.facing, 0);
    this.group.scale.setScalar(1.15 / T);
    this.body.position.y = flying ? 4 : 5.2;
    this.body.rotation.z = flying ? 0 : singing ? 0.35 : 0.12 - peck * 0.75;
    this.legs.visible = !flying;
    const beat = Math.sin(t * 24);
    this.wings.forEach((wing, i) => {
      const side = i ? -1 : 1;
      if (flying) wing.rotation.set(-side * beat * 0.8, 0, 0);
      else wing.rotation.set(side * 0.35, -side * 1.35, 0); // folded over its back
      wing.scale.set(1, 1, side * (flying ? 1.25 : 0.72));
    });
    this.head.position.set(4.4, 2.4, 0);
    const looks = (a.state === 'sit' && left >= PECK_TIME) || (a.state === 'sing' && !singing);
    this.head.rotation.set(0, looks ? -lookAngle(t, BIRD_LOOKS) : 0, singing ? 0.25 + Math.sin(t * 40) * 0.06 : 0); // its throat trembles
  }
}

export const guestModel = (a: Guest): GuestModel => (a.kind === 'cat' ? new Cat(a.coat) : new Blackbird(a.coat));
