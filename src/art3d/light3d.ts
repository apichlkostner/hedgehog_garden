// Sun, moon and sky over the garden, and the fireflies: a function of the time of the night.
import {
  AdditiveBlending,
  BufferGeometry,
  DirectionalLight,
  Float32BufferAttribute,
  Group,
  HemisphereLight,
  Points,
  PointsMaterial,
  Vector3,
} from 'three';
import { DUSK, type Flier, fireflyAlpha } from '../art/looks';
import { H, W } from '../model/garden';
import { type Rgb, mix, rng } from '../art/draw';
import { DAWN } from '../sim/night';
import { colour } from './batch';
import { spot } from './textures';

/** The light at one moment. `from`: where sun or moon stands, seen from the middle of the garden. `haze`: the colour of the distance,
 * and `zenith`: that of the sky high above, which is seen in the water. */
export interface Light {
  sun: Rgb;
  strength: number;
  from: [number, number, number];
  sky: Rgb;
  ground: Rgb;
  glow: number;
  haze: Rgb;
  zenith: Rgb;
}

// The light comes from the front left. From behind, as the shadows of the 2D drawing fall, all that faces the viewer would be dark.
// The sun is warm, strong and low, and the light of the sky cool and weak: long shadows and their contrast give the picture its depth.
// By day it is as strong as here in April, and `sunnyDay()` says where it stands in each month.
const DAY: Omit<Light, 'from'> = {
  sun: [255, 216, 160],
  strength: 7.4,
  sky: [168, 190, 255],
  ground: [116, 112, 116],
  glow: 1.4,
  haze: [198, 216, 228],
  zenith: [84, 142, 214],
};
const SUNSET: Light = {
  sun: [255, 184, 112],
  strength: 5.2,
  from: [-24, 10, 8],
  sky: [176, 156, 196],
  ground: [104, 88, 80],
  glow: 1.15,
  haze: [222, 160, 126],
  zenith: [92, 98, 156],
};
// Brighter than a real night: the hedgehogs are what one wants to see.
const MOON: Light = {
  sun: [200, 208, 246],
  strength: 1.1,
  from: [-11, 20, 12],
  sky: [134, 146, 206],
  ground: [80, 80, 104],
  glow: 1,
  haze: [34, 46, 78],
  zenith: [14, 24, 56],
};
// Darker, because snow is so much brighter than grass, and because of the rockets.
const WINTER_MOON: Light = {
  sun: [190, 204, 250],
  strength: 0.75,
  from: [-9, 22, 12],
  sky: [112, 128, 190],
  ground: [84, 92, 124],
  glow: 0.75,
  haze: [52, 66, 108],
  zenith: [16, 26, 62],
};
const SUNRISE: Light = {
  sun: [255, 198, 164],
  strength: 4,
  from: [23, 10, 9],
  sky: [176, 166, 200],
  ground: [86, 80, 78],
  glow: 0.95,
  haze: [218, 176, 172],
  zenith: [104, 122, 184],
};

/** How high the sun stands by day in each month of the season, April to November, in degrees. Lower than in nature: above 45, the shadows would be too short. */
const SUN_HEIGHT = [26, 36, 42, 41, 35, 28, 22, 18] as const;
/** How far to the front it comes from, in degrees: 0 is from the left. The higher it stands, the further, or walls and hedgehogs would be darker in June. */
const SUN_WAY = { low: 14.6, high: 26.6 } as const;
/** How much of the light that a higher sun would add on the lawn is taken away, 0 to 1. With all of it the lawn would glare. */
const TAMED = 0.55;

/** The light by day in a month of the season, 0 for April. */
function sunnyDay(month: number): Light {
  const rad = Math.PI / 180;
  const first = SUN_HEIGHT[0];
  const degrees = SUN_HEIGHT[month];
  const high = Math.max(0, (degrees - first) / (Math.max(...SUN_HEIGHT) - first));
  const height = degrees * rad;
  const way = (SUN_WAY.low + (SUN_WAY.high - SUN_WAY.low) * high) * rad;
  return {
    ...DAY,
    from: [-Math.cos(way) * Math.cos(height), Math.sin(height), Math.sin(way) * Math.cos(height)],
    strength: DAY.strength * Math.min(1, Math.sin(first * rad) / Math.sin(height)) ** TAMED,
  };
}

/** How much brighter the sky is while neither sun nor moon shines, or it would be darker then than at midnight. */
const BETWEEN = 0.5;

/** Fades from one light to another. The old one goes out before the new one shines, because they stand in different places. */
function between(a: Light, b: Light, f: number): Light {
  const near = f < 0.5 ? a : b;
  return {
    sun: near.sun,
    from: near.from,
    strength: near.strength * Math.abs(1 - 2 * f),
    sky: mix(a.sky, b.sky, f),
    ground: mix(a.ground, b.ground, f),
    glow: a.glow + (b.glow - a.glow) * f + BETWEEN * (1 - Math.abs(1 - 2 * f)),
    haze: mix(a.haze, b.haze, f),
    zenith: mix(a.zenith, b.zenith, f),
  };
}

/** `phase` is the fraction of the night. */
function nightLight(phase: number): Light {
  if (phase < DUSK) return between(SUNSET, MOON, phase / DUSK);
  if (phase > DAWN) return between(MOON, SUNRISE, (phase - DAWN) / (1 - DAWN));
  return MOON;
}

/** What the light depends on. */
export interface Sky {
  /** The month of the season, 0 for April. By day the height of the sun depends on it. */
  month: number;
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
export function lightOf({ month, phase, dark, white, clouds }: Sky): Light {
  const day = sunnyDay(month);
  const light = dark !== null ? between(day, WINTER_MOON, dark) : phase === null ? day : nightLight(phase);
  const dimmed = 1 - 0.2 * white;
  const grey = (0.85 * (light.haze[0] + light.haze[1] + light.haze[2])) / 3;
  return {
    ...light,
    strength: light.strength * dimmed * (1 - 0.6 * clouds),
    glow: light.glow * dimmed * (1 - 0.06 * clouds),
    sky: mix(light.sky, mix(light.sky, [150, 160, 176], 0.5), clouds),
    haze: mix(light.haze, [grey, grey, grey], 0.7 * clouds),
    zenith: mix(light.zenith, [grey, grey, grey], 0.8 * clouds),
  };
}

export class Lights {
  readonly group = new Group();
  readonly sun = new DirectionalLight();
  private sky = new HemisphereLight();

  constructor() {
    this.sun.castShadow = true;
    this.soften(true);
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.03;
    this.sun.target.position.set(W / 2, 0, H / 2);
    // Wide enough for the whole garden, whatever way the light falls.
    Object.assign(this.sun.shadow.camera, { left: -20, right: 20, top: 16, bottom: -16, near: 1, far: 70 });
    this.group.add(this.sun, this.sun.target, this.sky);
  }

  /** Finer shadows with softer edges, or cheaper ones. */
  soften(fine: boolean): void {
    const { shadow } = this.sun;
    shadow.mapSize.setScalar(fine ? 4096 : 2048);
    shadow.radius = fine ? 4.5 : 2;
    shadow.map?.dispose(); // made anew in its new size
    shadow.map = null;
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

/** Brighter than white, so that light spreads around them: see picture3d.ts. */
const BRIGHT = 2.5;
/** More than a garden has: see fliersNear() in looks.ts. */
const MOST = 64;

/** Decoration like in the 2D view: the same places and the same rhythm, but at different heights. */
export class Fireflies {
  private places = new Float32BufferAttribute(new Float32Array(MOST * 3), 3);
  private colours = new Float32BufferAttribute(new Float32Array(MOST * 3), 3);
  readonly points = new Points(
    new BufferGeometry().setAttribute('position', this.places).setAttribute('color', this.colours),
    new PointsMaterial({
      size: 0.75,
      map: spot([
        [0, 'rgba(250,255,200,1)'],
        [0.12, 'rgba(225,255,140,0.85)'],
        [0.3, 'rgba(210,255,120,0.22)'],
        [1, 'rgba(210,255,120,0)'],
      ]),
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      vertexColors: true,
    }),
  );

  constructor() {
    this.points.frustumCulled = false;
  }

  /** `phase` is the fraction of the night, or null by day. */
  update(flies: readonly Flier[], time: number, phase: number | null): void {
    const alpha = phase === null ? 0 : fireflyAlpha(phase);
    this.points.visible = alpha > 0 && flies.length > 0;
    if (!this.points.visible) return;
    const count = Math.min(MOST, flies.length);
    for (let i = 0; i < count; i++) {
      const f = flies[i];
      const r = rng(f.seed);
      const speed = 0.15 + r() * 0.2;
      const ph = r() * 100;
      const rate = 0.8 + r() * 0.6;
      const glow = Math.max(0, Math.sin(time * rate + ph)) ** 6 * alpha;
      this.places.setXYZ(
        i,
        f.x + 0.5 + Math.sin(time * speed + ph) * 1.2 + Math.sin(time * speed * 2.3 + ph * 2) * 0.4,
        0.65 + Math.sin(time * speed * 1.7 + ph * 3) * 0.35,
        f.y + 0.5 + Math.cos(time * speed * 0.8 + ph) * 0.9,
      );
      this.colours.setXYZ(i, glow * BRIGHT, glow * BRIGHT, glow * BRIGHT);
    }
    this.places.needsUpdate = this.colours.needsUpdate = true;
    this.points.geometry.setDrawRange(0, count);
  }
}
