// The robotic mower and the rescue drone with its sling or basket, and the drone's light.
import { CylinderGeometry, Group, Mesh, MeshBasicMaterial, SpotLight } from 'three';
import { Sculpt, sculpted } from './sculpt';
import { SHADE_HEIGHT, shadeMesh } from './shapes';
import { overRoof } from './heights';
import { TILE as T } from '../model/garden';

const MOWER = new Sculpt()
  .add('box', { at: [0, 3.6, 0], size: [22, 4, 15] }, [84, 92, 97])
  .add('ball', { at: [0, 5, 0], size: [12, 3.6, 8] }, [96, 105, 110])
  .add('ball', { at: [-0.5, 6.4, 0], size: [9, 3.4, 5.8] }, [224, 123, 57])
  .add('ball', { at: [-2.4, 8.7, 0], size: [3.8, 1.4, 2.8] }, [43, 47, 50])
  .pair('ball', { at: [-6, 3.6, 8.2], size: [3.6, 3.6, 1.7] }, [29, 32, 34])
  .pair('ball', { at: [-6, 3.6, 9.3], size: [1.8, 1.8, 0.8] }, [224, 123, 57])
  .add('ball', { at: [9, 1.8, 0], size: [1.8, 1.8, 1.2] }, [29, 32, 34])
  .build();
/** How high its back is: there a cat sits. */
export const MOWER_HEIGHT = 9 / T;

export function mowerModel(): Mesh {
  const mower = new Mesh(MOWER, sculpted);
  mower.scale.setScalar(1 / T);
  mower.castShadow = mower.receiveShadow = true;
  const shade = shadeMesh();
  shade.position.y = SHADE_HEIGHT * T;
  shade.scale.set(17, 1, 13);
  mower.add(shade);
  return mower;
}

const ARM = 9;
const CORNERS = [
  [-1, -1],
  [1, -1],
  [1, 1],
  [-1, 1],
].map(([x, z]) => [x * ARM, z * ARM * 0.85]);
const DRONE = (() => {
  const s = new Sculpt()
    .add('ball', { at: [0, 0, 0], size: [5, 2.4, 4.6] }, [233, 235, 230])
    .add('ball', { at: [0, -0.7, 0], size: [5.15, 1.4, 4.75] }, [224, 123, 57])
    .add('ball', { at: [-5.2, 0, 0], size: 0.9 }, [255, 90, 74])
    .add('ball', { at: [5.2, 0, 0], size: 0.9 }, [89, 224, 122])
    .add('ball', { at: [0, -2, 0], size: [1.6, 1.2, 1.6] }, [255, 244, 200]);
  for (const [x, z] of CORNERS) {
    const long = Math.hypot(x, z);
    s.add(
      'box',
      { at: [x / 2, 0.4, z / 2], size: [long, 1.1, 1.3], turn: [0, -Math.atan2(z, x), 0] },
      [70, 78, 84],
    ).add('rod', { at: [x, 0, z], size: [1.1, 2.4, 1.1] }, [35, 40, 44]);
  }
  return s.build();
})();
const BLADES = new Sculpt().add('box', { at: [0, 0, 0], size: [9.6, 0.25, 0.9] }, [225, 232, 236]).build();
const DISC = new CylinderGeometry(5.2, 5.2, 0.1, 24);
const blur = new MeshBasicMaterial({ color: '#d2e1eb', transparent: true, opacity: 0.2, depthWrite: false });

/** How high it flies above the ground, in tiles. */
const FLIGHT = 1.9;
/** How far a hedgehog hangs below the drone, and the bottom of the basket. */
const ROPE = 20;
const sling = (loaded: boolean): Sculpt => {
  const half = loaded ? 8 : 3.5;
  const drop = loaded ? ROPE - 6 : 12;
  const s = new Sculpt();
  for (const side of [-1, 1])
    s.add(
      'rod',
      {
        at: [0, -drop, side * half],
        size: [0.22, Math.hypot(drop, half - 2), 0.22],
        turn: [-side * Math.atan2(half - 2, drop), 0, 0],
      },
      [216, 210, 192],
    );
  for (let i = 0; i < 12; i++) {
    // the band under its belly
    const a = Math.PI * ((i + 0.5) / 12);
    const deep = loaded ? 9.5 : 4;
    s.add(
      'box',
      {
        at: [0, -drop - Math.sin(a) * deep, Math.cos(a) * half],
        size: [loaded ? 5 : 3, 0.7, (half * Math.PI) / 11],
        turn: [Math.atan2(Math.cos(a) * deep, Math.sin(a) * half), 0, 0],
      },
      [224, 123, 57],
    );
  }
  return s;
};
const SLING = sling(false).build();
const LOADED = sling(true).build();
const BASKET_R = 13;
const BASKET = (() => {
  const s = new Sculpt();
  for (const side of [-1, 1])
    for (const z of [-1, 1])
      s.add(
        'rod',
        {
          at: [side * BASKET_R * 0.68, -ROPE + 7, z * BASKET_R * 0.68],
          size: [0.22, ROPE - 7, 0.22],
          turn: [-z * 0.52, 0, side * 0.52],
        },
        [216, 210, 192],
      );
  for (let row = 0; row < 4; row++)
    for (let i = 0; i < 28; i++) {
      // woven: each row starts half a strand later
      const a = ((i + (row % 2) / 2) / 28) * Math.PI * 2;
      const r = BASKET_R - (3 - row) * 0.6;
      s.add(
        'box',
        {
          at: [Math.cos(a) * r, -ROPE + 1 + row * 1.9, Math.sin(a) * r],
          size: [1, 1.8, (r * Math.PI) / 15],
          turn: [0, -a, 0],
        },
        i % 2 ? [185, 134, 72] : [150, 104, 54],
      );
    }
  return s.add('ball', { at: [0, -ROPE + 0.3, 0], size: [BASKET_R - 1, 0.7, BASKET_R - 1] }, [140, 106, 66]).build();
})();

type Load = 'empty' | 'hedgehog' | 'basket';

class Drone {
  readonly group = new Group();
  private rotors: Mesh[];
  private load = new Mesh(SLING, sculpted);

  constructor() {
    const body = new Mesh(DRONE, sculpted);
    this.rotors = CORNERS.map(([x, z]) => {
      const rotor = new Mesh(BLADES, sculpted);
      const disc = new Mesh(DISC, blur);
      rotor.position.set(x, 2.6, z);
      disc.position.copy(rotor.position);
      this.group.add(disc);
      return rotor;
    });
    body.castShadow = this.load.castShadow = true;
    this.group.add(body, this.load, ...this.rotors);
  }

  pose(x: number, z: number, time: number, load: Load, size: number): void {
    this.group.scale.setScalar((size * 1.15) / T);
    this.group.position.set(x, FLIGHT + overRoof(z) + sway(time), z);
    this.load.geometry = { empty: SLING, hedgehog: LOADED, basket: BASKET }[load];
    this.rotors.forEach((rotor, i) => {
      rotor.rotation.y = time * (i % 2 ? 37 : -37) + i;
    });
  }
}

/** All that hangs in the air bobs a little. */
const sway = (time: number): number => Math.sin(time * 3) * 0.03;
/** How high a hedgehog hangs in the sling at `z`, and hoglets sit in the basket. `size` is that of the drone, see presence(). */
export const hangingAt = (z: number, time: number, size: number): number =>
  FLIGHT - size * ((ROPE * 1.15) / T - 0.05) + overRoof(z) + sway(time);

/** At most this many lights are lit at once. Their number must not change: that would build every material anew. */
const LIGHTS = 2;

/** All drones in the air. */
export class Drones {
  readonly group = new Group();
  private drones: Drone[] = [];
  private used = 0;
  private lights = Array.from({ length: LIGHTS }, () => new SpotLight('#ffe6ae', 0, 0, 0.42, 0.7, 0));

  constructor() {
    for (const light of this.lights) this.group.add(light, light.target);
  }

  begin(): void {
    this.used = 0;
    for (const light of this.lights) light.intensity = 0;
  }

  /** `size`: see presence(). `beam`: where its light falls, or null without light, as in winter by day. */
  fly(x: number, z: number, time: number, load: Load, size: number, beam: { x: number; z: number } | null): void {
    if (size <= 0) return;
    const drone = this.drones[this.used] ?? new Drone();
    if (!this.drones[this.used]) {
      this.drones.push(drone);
      this.group.add(drone.group);
    }
    const light = this.lights[this.used++];
    drone.group.visible = true;
    drone.pose(x, z, time, load, size);
    if (!light || !beam) return;
    light.position.set(x, FLIGHT + overRoof(z) + 1.2, z);
    light.target.position.set(beam.x, 0, beam.z);
    light.intensity = 5 * size;
  }

  end(): void {
    this.drones.forEach((drone, i) => {
      drone.group.visible = i < this.used;
    });
  }
}
