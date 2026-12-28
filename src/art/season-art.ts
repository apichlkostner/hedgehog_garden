// How the garden looks in each month, and the frost and snow on it. Only colours and amounts: the drawing
// code (render.ts, items-art.ts) reads them, and the simulation knows nothing about them. A drawing must use the same
// random numbers in every month, so that plants keep their place.
import { TILE as T } from '../model/garden';
import type { Tile, TileType } from '../model/types';
import { type Ctx, type Rgb, blob, mix, rng } from './draw';

/** Dark and light end of a colour range. */
export type Range = readonly [Rgb, Rgb];

export interface SeasonLook {
  lawn: Range;
  /** Colours of the single blades of grass on the lawn. */
  blades: readonly [string, string];
  /** Share of the lawn tiles with a daisy. */
  daisies: number;
  /** Each shrub keeps its place in this list all year, so in autumn neighbours turn in different ways. */
  shrubs: readonly [Range, Range, Range];
  blossom: boolean;
  berries: boolean;
  /** Leaves of the flower beds, how many of the 8 flowers are open, and their colours. */
  foliage: Range;
  flowers: number;
  petals: readonly Rgb[];
  /** Grass between the pond's stones. */
  reeds: Rgb;
  lilyPads: boolean;
  waterLilies: boolean;
  /** Fallen leaves per lawn tile; more of them beside shrubs. */
  fallen: number;
  /** White on what stands in the garden: 0 = none, up to 0.3 = hoarfrost, 1 = snow. Pits and their gratings stay bare. */
  white: number;
  ice: boolean;
  shadow: string;
  /** At most this many in the whole garden. */
  butterflies: number;
  fireflies: number;
}

const GREEN: Range = [[38, 84, 40], [146, 192, 92]];
const FRESH: Range = [[48, 100, 42], [170, 214, 98]];
const TIRED: Range = [[52, 84, 38], [160, 182, 84]];
const YELLOW: Range = [[112, 84, 30], [226, 188, 78]];
const ORANGE: Range = [[108, 58, 28], [220, 140, 66]];
const RED: Range = [[92, 40, 32], [196, 92, 62]];
const BROWN: Range = [[70, 54, 36], [154, 122, 80]];
const TWIGS: Range = [[58, 48, 42], [122, 106, 92]];

const CROCUS: Rgb = [156, 124, 214], DAFFODIL: Rgb = [246, 214, 84], TULIP: Rgb = [226, 104, 96];
const SUMMER_PETALS: Rgb[] = [[244, 206, 84], [176, 134, 214], [232, 148, 180], [124, 158, 226]];
const ASTERS: Rgb[] = [[158, 116, 190], [206, 130, 62], [190, 84, 110]];

/** Early summer. The other months say what differs from it. */
const JUNE: SeasonLook = {
  lawn: [[66, 122, 50], [124, 172, 78]],
  blades: ['rgba(40,90,30,0.45)', 'rgba(150,200,110,0.4)'],
  daisies: 0.06,
  shrubs: [GREEN, GREEN, GREEN],
  blossom: false,
  berries: false,
  foliage: [[44, 92, 42], [116, 160, 78]],
  flowers: 8,
  petals: SUMMER_PETALS,
  reeds: [84, 134, 56],
  lilyPads: true,
  waterLilies: true,
  fallen: 0,
  white: 0,
  ice: false,
  shadow: 'rgb(12,30,8)',
  butterflies: 12,
  fireflies: 30,
};

/** April to November, like the months in game.ts. */
export const MONTH_LOOKS: readonly SeasonLook[] = [
  {
    ...JUNE, lawn: [[74, 130, 54], [146, 188, 86]], blades: ['rgba(48,104,34,0.45)', 'rgba(176,220,116,0.45)'],
    daisies: 0.1, shrubs: [FRESH, FRESH, FRESH], blossom: true, foliage: [[52, 104, 44], [138, 180, 84]],
    flowers: 5, petals: [CROCUS, DAFFODIL], lilyPads: false, waterLilies: false, butterflies: 3, fireflies: 0,
  },
  {
    ...JUNE, lawn: [[68, 128, 50], [134, 184, 80]], blades: ['rgba(42,98,32,0.45)', 'rgba(164,212,112,0.45)'],
    daisies: 0.14, shrubs: [FRESH, GREEN, FRESH], blossom: true, flowers: 7, petals: [TULIP, DAFFODIL, ...SUMMER_PETALS],
    waterLilies: false, butterflies: 8, fireflies: 10,
  },
  JUNE,
  { ...JUNE, lawn: [[72, 120, 50], [138, 172, 80]] },
  {
    ...JUNE, lawn: [[82, 118, 52], [156, 170, 86]], blades: ['rgba(62,92,34,0.45)', 'rgba(190,196,116,0.4)'],
    berries: true, daisies: 0.03,
  },
  {
    ...JUNE, lawn: [[78, 116, 52], [146, 162, 80]], blades: ['rgba(58,90,34,0.45)', 'rgba(176,186,110,0.4)'],
    daisies: 0.02, shrubs: [GREEN, TIRED, YELLOW], berries: true, foliage: [[58, 88, 40], [136, 150, 76]],
    flowers: 6, petals: ASTERS, waterLilies: false, fallen: 0.15, butterflies: 6, fireflies: 8,
  },
  {
    ...JUNE, lawn: [[82, 104, 50], [142, 146, 78]], blades: ['rgba(62,80,34,0.45)', 'rgba(168,166,104,0.4)'],
    daisies: 0, shrubs: [YELLOW, ORANGE, RED], berries: true, foliage: [[76, 80, 40], [150, 136, 76]],
    flowers: 3, petals: ASTERS, reeds: [136, 134, 66], waterLilies: false, fallen: 0.8, butterflies: 1, fireflies: 0,
  },
  {
    ...JUNE, lawn: [[90, 106, 70], [156, 162, 128]], blades: ['rgba(70,82,52,0.45)', 'rgba(226,232,224,0.5)'],
    daisies: 0, shrubs: [BROWN, ORANGE, BROWN], berries: true, foliage: [[78, 72, 48], [142, 126, 92]],
    flowers: 0, reeds: [156, 144, 98], lilyPads: false, waterLilies: false, fallen: 0.6, white: 0.25,
    butterflies: 0, fireflies: 0,
  },
];

const STRAW: Rgb = [186, 166, 96];
const dried = ([dark, light]: Range, by: number): Range => [mix(dark, STRAW, by * 0.6), mix(light, STRAW, by)];

/** The same months in a dry spell: the lawn turns to straw, and its flowers are gone. Shrubs have deeper roots. */
export const DRY_LOOKS: readonly SeasonLook[] = MONTH_LOOKS.map((look) => ({
  ...look, lawn: dried(look.lawn, 0.6), foliage: dried(look.foliage, 0.25), daisies: look.daisies * 0.2,
  blades: ['rgba(120,100,44,0.45)', 'rgba(224,208,140,0.45)'],
}));

/** Between November and April; see winter.ts. */
export const WINTER_LOOK: SeasonLook = {
  ...JUNE, lawn: [[208, 220, 234], [246, 249, 252]], blades: ['rgba(120,130,130,0.3)', 'rgba(255,255,255,0.5)'],
  daisies: 0, shrubs: [TWIGS, TWIGS, TWIGS], berries: true, foliage: [[112, 106, 92], [180, 176, 166]],
  flowers: 0, reeds: [168, 158, 128], lilyPads: false, waterLilies: false, white: 1, ice: true,
  shadow: 'rgb(44,62,100)', butterflies: 0, fireflies: 0,
};

/** March, while the snow melts: wet grass, white remains and the first crocuses. */
export const THAW_LOOK: SeasonLook = {
  ...WINTER_LOOK, lawn: [[96, 116, 72], [188, 198, 170]], blades: ['rgba(66,86,46,0.45)', 'rgba(228,234,222,0.5)'],
  flowers: 2, petals: [CROCUS], foliage: [[72, 92, 50], [146, 154, 104]], white: 0.3, ice: false, shadow: 'rgb(20,34,22)',
};

/** A colour under frost or snow, for the few things that have no picture of their own and so no drawWhite(). */
export const whiten = (color: Rgb, white: number): Rgb => mix(color, [243, 247, 253], white * 0.85);

/**
 * Frost or snow on what the picture of a tile shows so far. Only for a tile's own canvas (Renderer.stamp()):
 * `source-atop` keeps to the painted shapes, so an item needs no drawing of its own for it.
 */
export function drawWhite(ctx: Ctx, px: number, py: number, { type, seed }: Tile, white: number): void {
  if (!white) return;
  const r = rng((seed + 0.15) % 1);
  ctx.save();
  ctx.globalCompositeOperation = 'source-atop';
  if (white > 0.5) drawSnow(ctx, px, py, type, r);
  else for (let i = 0; i < white * 1000; i++) {              // hoarfrost: fine grains
    const size = 0.25 + r() * 0.45;
    blob(ctx, px - 5 + r() * (T + 10), py - 6 + r() * (T + 10), size, size * 0.75, 'rgba(238,244,248,0.5)');
  }
  ctx.restore();
}

/** A closed cover on flat tops, through which their pattern still shows; cushions on everything else. */
function drawSnow(ctx: Ctx, px: number, py: number, type: TileType, r: () => number): void {
  const cover = 'rgba(243,247,253,0.84)';
  ctx.fillStyle = cover;
  if (type === 'house') return ctx.fillRect(px - 5, py - 9, T + 10, 18.5); // the roof, but not its eaves
  // A pixel more on each side, or the tiles' soft edges would show as lines.
  if (type === 'wall') return ctx.fillRect(px - 1, py - 1, T + 3, 6.5);
  if (type === 'fence') return ctx.fillRect(px - 1, py - 1, T + 3, T + 3);
  if (type === 'hole') {                                                   // hedgehogs keep it open
    const around = ctx.createRadialGradient(px + 12, py + 12, 9, px + 12, py + 12, 13);
    around.addColorStop(0, 'rgba(243,247,253,0)');
    around.addColorStop(1, cover);
    ctx.fillStyle = around;
    return ctx.fillRect(px - 1, py - 1, T + 3, T + 3);
  }
  for (let i = 0; i < 60; i++) {
    const down = r() ** 1.7, size = 1.4 + r() * 2.2;         // most of it lies at the top
    blob(ctx, px - 5 + r() * (T + 10), py - 6 + down * (T + 10), size, size * 0.75,
      `rgba(${244 - down * 22},${248 - down * 16},253,0.9)`);
  }
}
