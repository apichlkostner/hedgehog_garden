// Lamps and lit windows. Only the lamp at our house is a real light that shines on lawn and hedgehogs: each real light makes every frame
// more expensive. The others only glow.
import {
  AdditiveBlending,
  BoxGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  PointLight,
  Sprite,
  SpriteMaterial,
  type Texture,
} from 'three';
import { findTiles, plaquePlace, tileAt } from '../model/garden';
import { DAWN } from '../sim/night';
import { DUSK } from '../art/looks';
import type { Garden } from '../model/types';
import { NO_MIRROR_LAYER, lightWindow } from './shapes';
import { PARK_LAMPS } from './village3d';
import type { Sky } from './light3d';
import { spot } from './textures';

/** How bright the lamps are, 0 to 1. */
export interface Lit {
  park: number;
  wall: number;
  early: number;
  late: number;
}

/** Parts of the night at which the lights behind most windows go out, the lamp at our house, and the last windows. */
const EARLY = 0.35;
const WALL = 0.25;
const LATE = 0.6;
/** How long one takes to fade: longer than in nature, so that it doesn't look like a fault. */
const FADE = 0.012;

const clamp = (v: number): number => Math.min(1, Math.max(0, v));

/** Our own lamp burns only in the early evening: light all night long would disturb hedgehogs and insects. */
export function litLamps({ phase, dark }: Pick<Sky, 'phase' | 'dark'>): Lit {
  if (dark !== null) {
    const on = clamp(dark * 2 - 0.6);
    return { park: on, wall: on, early: on, late: on };
  } // New Year's Eve: all are awake
  if (phase === null) return { park: 0, wall: 0, early: 0, late: 0 };
  const dusk = clamp((phase - DUSK * 0.3) / (DUSK * 0.5));
  const until = (end: number): number => Math.min(dusk, clamp((end - phase) / FADE));
  return {
    park: Math.min(dusk, clamp((DAWN + 0.08 - phase) / 0.04)),
    wall: until(WALL),
    early: until(EARLY),
    late: until(LATE),
  };
}

/** Where the lamp hangs: on the wall near the middle, beside windows, plaque and pits. Null in old gardens without a house. */
export function lampPlace(g: Garden): { x: number; y: number } | null {
  const walls = findTiles(g, (t) => t.type === 'wall');
  const plaque = plaquePlace(g);
  const middle = walls.reduce((sum, w) => sum + w.x, 0) / walls.length;
  const free = walls.filter(
    ({ x, y }) => x % 3 !== 0 && x !== plaque?.x && !['lightwell', 'stairs'].includes(tileAt(g, x, y + 1)?.type ?? ''),
  );
  free.sort((a, b) => Math.abs(a.x - middle) - Math.abs(b.x - middle));
  return free[0] ?? null;
}

const HEIGHT = 1.12;

/** Light that is added to what lies behind it. */
const added = (): {
  map: Texture;
  transparent: true;
  depthWrite: false;
  blending: typeof AdditiveBlending;
  color: string;
} => ({
  map: spot([
    [0, 'rgba(255,255,255,1)'],
    [0.15, 'rgba(255,255,255,0.55)'],
    [0.45, 'rgba(255,255,255,0.14)'],
    [1, 'rgba(255,255,255,0)'],
  ]),
  transparent: true,
  depthWrite: false,
  blending: AdditiveBlending,
  color: '#ffb866',
});

export class Lamps {
  readonly group = new Group();
  private light = new PointLight('#ffb866', 0, 11, 1.5);
  private lantern = new Group();
  private bulb = new MeshStandardMaterial({ color: '#fff0d0', emissive: '#ffb050', emissiveIntensity: 0 });
  private halo = new Sprite(new SpriteMaterial(added()));
  /** The lamps of the park, with a light patch on the ground below each. */
  private park = new Group();
  private glow = new SpriteMaterial(added());
  private pool = new MeshBasicMaterial(added());

  constructor() {
    const iron = new MeshStandardMaterial({ color: '#3a3e42', roughness: 0.5, metalness: 0.4 });
    const box = (w: number, h: number, d: number, y: number, z: number, material = iron): Mesh => {
      const mesh = new Mesh(new BoxGeometry(w, h, d), material);
      mesh.position.set(0, y, z);
      return mesh;
    };
    this.halo.position.z = 0.3;
    this.lantern.add(
      box(0.16, 0.2, 0.16, 0, 0.16, this.bulb),
      box(0.24, 0.05, 0.24, 0.125, 0.16),
      box(0.18, 0.03, 0.18, -0.11, 0.16),
      box(0.08, 0.2, 0.08, 0.02, 0.04),
      this.halo,
    );
    for (const [x, h, z] of PARK_LAMPS) {
      const halo = new Sprite(this.glow);
      const pool = new Mesh(new PlaneGeometry(6, 6).rotateX(-Math.PI / 2), this.pool);
      halo.position.set(x, h, z);
      halo.scale.setScalar(2);
      pool.position.set(x, 0.09, z);
      for (const o of [halo, pool]) {
        o.layers.set(NO_MIRROR_LAYER);
        this.park.add(o);
      }
    }
    this.group.add(this.lantern, this.light, this.park);
  }

  place(g: Garden): void {
    const at = lampPlace(g);
    this.lantern.visible = !!at;
    if (!at) return;
    this.lantern.position.set(at.x + 0.5, HEIGHT, at.y + 1);
    this.light.position.set(at.x + 0.5, HEIGHT + 0.05, at.y + 1.75); // away from the wall, or it would only light a small spot there
  }

  /**
   * The light stays in the scene when it is out: another number of lights would build every material anew. Returns how dark it is, 0 to 1:
   * the lamps of the park burn all night.
   */
  update(sky: Pick<Sky, 'phase' | 'dark'>): number {
    const lit = litLamps(sky);
    const wall = this.lantern.visible ? lit.wall : 0;
    lightWindow('early', lit.early);
    lightWindow('late', lit.late);
    this.light.intensity = wall * 9;
    this.bulb.emissiveIntensity = wall * 4;
    this.halo.visible = wall > 0;
    this.halo.material.opacity = wall * 0.6;
    this.park.visible = lit.park > 0;
    this.glow.opacity = lit.park * 0.8;
    this.pool.opacity = lit.park * 0.3;
    return lit.park;
  }
}
