// Sun, moon and sky over the garden, and the fireflies: a function of the time of the night.
import {
  AdditiveBlending, BufferGeometry, CanvasTexture, Color, DirectionalLight, Float32BufferAttribute, Group, HemisphereLight, Points, PointsMaterial, Vector3,
} from 'three';
import { DUSK, type Flier, fireflyAlpha } from '../art/render';
import { H, W } from '../model/garden';
import { type Rgb, mix, rng } from '../art/draw';
import { DAWN } from '../sim/night';
import { colour } from './batch';

/** The light at one moment. `from`: where sun or moon stands, seen from the middle of the garden. */
export interface Light { sun: Rgb; strength: number; from: [number, number, number]; sky: Rgb; ground: Rgb; glow: number }

// The light comes from the front left. From behind, as the shadows of the 2D drawing fall, all that faces the viewer would be dark.
const DAY: Light = { sun: [255, 244, 222], strength: 2.5, from: [-14, 22, 11], sky: [226, 238, 255], ground: [120, 128, 84], glow: 1.7 };
const SUNSET: Light = { sun: [255, 166, 96], strength: 1.9, from: [-24, 11, 9], sky: [196, 164, 176], ground: [92, 78, 66], glow: 1.15 };
// Brighter than a real night: the hedgehogs are what one wants to see.
const MOON: Light = { sun: [222, 224, 244], strength: 1.6, from: [-9, 22, 12], sky: [146, 154, 190], ground: [84, 84, 88], glow: 1.45 };
// Darker, because snow is so much brighter than grass, and because of the rockets.
const WINTER_MOON: Light = { sun: [190, 204, 250], strength: 0.75, from: [-9, 22, 12], sky: [112, 128, 190], ground: [84, 92, 124], glow: 0.75 };
const SUNRISE: Light = { sun: [255, 190, 164], strength: 1.4, from: [22, 11, 10], sky: [176, 166, 200], ground: [86, 80, 78], glow: 1.1 };

/** Fades from one light to another. The old one goes out before the new one shines, because they stand in different places. */
function between(a: Light, b: Light, f: number): Light {
  const near = f < 0.5 ? a : b;
  return {
    sun: near.sun, from: near.from, strength: near.strength * Math.abs(1 - 2 * f),
    sky: mix(a.sky, b.sky, f), ground: mix(a.ground, b.ground, f), glow: a.glow + (b.glow - a.glow) * f,
  };
}

/** `phase` is the fraction of the night, or null by day. */
export function lightAt(phase: number | null): Light {
  if (phase === null) return DAY;
  if (phase < DUSK) return between(SUNSET, MOON, phase / DUSK);
  if (phase > DAWN) return between(MOON, SUNRISE, (phase - DAWN) / (1 - DAWN));
  return MOON;
}

/** What the light depends on. */
export interface Sky {
  /** The fraction of the night, or null by day. */
  phase: number | null;
  /** Between two seasons, how dark it is from 0 to 1; otherwise null. */
  dark: number | null;
  /** How white the ground is, 0 to 1. Snow throws back so much light that everything would be glaring. */
  white: number;
  /** How thick the clouds are, 0 to 1. */
  clouds: number;
}

/** Sun or moon, dimmed by snow and by clouds, which take away more of the sun than of the sky. */
export function lightOf({ phase, dark, white, clouds }: Sky): Light {
  const light = dark === null ? lightAt(phase) : between(DAY, WINTER_MOON, dark), dimmed = 1 - 0.2 * white;
  return {
    ...light, strength: light.strength * dimmed * (1 - 0.6 * clouds), glow: light.glow * dimmed * (1 - 0.06 * clouds),
    sky: mix(light.sky, mix(light.sky, [150, 160, 176], 0.5), clouds),
  };
}

export class Lights {
  readonly group = new Group();
  readonly sun = new DirectionalLight();
  private sky = new HemisphereLight();

  constructor() {
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.03;
    this.sun.target.position.set(W / 2, 0, H / 2);
    // Wide enough for the whole garden, whatever way the light falls.
    Object.assign(this.sun.shadow.camera, { left: -20, right: 20, top: 16, bottom: -16, near: 1, far: 70 });
    this.group.add(this.sun, this.sun.target, this.sky);
  }

  update(light: Light): void {
    this.sun.color.copy(colour(light.sun));
    this.sun.intensity = light.strength;
    this.sun.position.copy(new Vector3(...light.from).normalize().multiplyScalar(34)).add(this.sun.target.position);
    this.sky.color.copy(colour(light.sky));
    this.sky.groundColor.copy(colour(light.ground));
    this.sky.intensity = light.glow;
  }
}

/** A soft round spot of light. */
function glowPicture(): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d')!, light = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  light.addColorStop(0, 'rgba(250,255,200,1)');
  light.addColorStop(0.12, 'rgba(225,255,140,0.85)');
  light.addColorStop(0.3, 'rgba(210,255,120,0.22)');
  light.addColorStop(1, 'rgba(210,255,120,0)');
  ctx.fillStyle = light;
  ctx.fillRect(0, 0, 64, 64);
  return new CanvasTexture(canvas);
}

/** Decoration like in the 2D view: the same places and the same rhythm, but at different heights. */
export class Fireflies {
  readonly points = new Points(new BufferGeometry(), new PointsMaterial({
    size: 0.75, map: glowPicture(), transparent: true, depthWrite: false, blending: AdditiveBlending, vertexColors: true,
  }));

  constructor() { this.points.frustumCulled = false; }

  /** `phase` is the fraction of the night, or null by day. */
  update(flies: readonly Flier[], time: number, phase: number | null): void {
    const alpha = phase === null ? 0 : fireflyAlpha(phase);
    this.points.visible = alpha > 0 && flies.length > 0;
    if (!this.points.visible) return;
    const places: number[] = [], colours: number[] = [], c = new Color();
    for (const f of flies) {
      const r = rng(f.seed), speed = 0.15 + r() * 0.2, ph = r() * 100, rate = 0.8 + r() * 0.6;
      const glow = Math.max(0, Math.sin(time * rate + ph)) ** 6 * alpha;
      places.push(
        f.x + 0.5 + Math.sin(time * speed + ph) * 1.2 + Math.sin(time * speed * 2.3 + ph * 2) * 0.4,
        0.65 + Math.sin(time * speed * 1.7 + ph * 3) * 0.35,
        f.y + 0.5 + Math.cos(time * speed * 0.8 + ph) * 0.9,
      );
      c.setScalar(glow);
      colours.push(c.r, c.g, c.b);
    }
    const { geometry } = this.points;
    // A new garden can have another number of them, and the size of an attribute is fixed.
    if (geometry.getAttribute('position')?.count !== flies.length) geometry.dispose();
    geometry.setAttribute('position', new Float32BufferAttribute(places, 3));
    geometry.setAttribute('color', new Float32BufferAttribute(colours, 3));
  }
}
