// The wildflowers of the flower beds, seen from above like the shrubs and the pond. Which plants stand in a bed in
// which month is in season-art.ts. Their height shows in the shadow each head throws on the leaves below it.
import { tileAt } from '../model/garden';
import type { Garden, TileType } from '../model/types';
import { type Join, joins } from './joins';
import type { Plant, SeasonLook } from './season-art';
import { type Ctx, type Rgb, blob, hair, leaf, mix, rng, shade } from './draw';

/** Draws a head with its middle at (x, y), at a size around 1 and with its own randomness. */
type Head = (ctx: Ctx, x: number, y: number, s: number, r: () => number) => void;

/** Light from the top left: brighter on that side of a head, darker on the other. */
const lit = (color: Rgb, a: number, by = 0.12): string => shade(color, 1 - (Math.cos(a) + Math.sin(a)) * by);

/** Petals around a middle: `width` is half of a petal's. */
function rays(ctx: Ctx, x: number, y: number, n: number, len: number, width: number, color: Rgb, turn: number): void {
  for (let i = 0; i < n; i++) {
    const a = turn + (i / n) * Math.PI * 2;
    blob(ctx, x + Math.cos(a) * len * 0.55, y + Math.sin(a) * len * 0.55, len * 0.48, width, lit(color, a), a);
  }
}

/** The same with pointed petals. */
function points(ctx: Ctx, x: number, y: number, n: number, len: number, width: number, color: Rgb, turn: number): void {
  for (let i = 0; i < n; i++) {
    const a = turn + (i / n) * Math.PI * 2;
    leaf(ctx, x, y, a, len * (i % 2 ? 1 : 0.8), width, lit(color, a));
  }
}

const crocus: Head = (ctx, x, y, s, r) => {
  const turn = r() * 6;
  points(ctx, x, y, 3, 2.9 * s, 2.3 * s, [126, 90, 190], turn);
  points(ctx, x, y, 3, 2.7 * s, 2.1 * s, [168, 132, 224], turn + Math.PI / 3);
  blob(ctx, x, y, 0.65 * s, 0.65 * s, '#f0a030');
};

const cowslip: Head = (ctx, x, y, s, r) => {
  const turn = r() * 6;
  for (let i = 0; i < 6; i++) {
    const a = turn + i * 1.257;
    const d = i < 5 ? 1.55 * s : 0; // five around one
    const cx = x + Math.cos(a) * d;
    const cy = y + Math.sin(a) * d;
    blob(ctx, cx, cy, 0.95 * s, 0.95 * s, lit([242, 204, 62], a));
    blob(ctx, cx, cy, 0.35 * s, 0.35 * s, '#d08a24');
  }
};

/** Several open blossoms of five petals. */
const cluster =
  (color: Rgb, size: number, middle: string, count: number): Head =>
  (ctx, x, y, s, r) => {
    const turn = r() * 6;
    for (let i = 0; i < count; i++) {
      const a = turn + (i / count) * Math.PI * 2;
      const d = size * 0.95 * s;
      const cx = x + Math.cos(a) * d;
      const cy = y + Math.sin(a) * d;
      rays(ctx, cx, cy, 5, size * s, size * 0.42 * s, color, r() * 6);
      blob(ctx, cx, cy, size * 0.22 * s, size * 0.22 * s, middle);
    }
  };

const daisy: Head = (ctx, x, y, s, r) => {
  rays(ctx, x, y, 12, 3 * s, 0.55 * s, [240, 238, 226], r());
  blob(ctx, x, y, 1.1 * s, 1.1 * s, '#cf9122');
  blob(ctx, x - 0.25 * s, y - 0.25 * s, 0.6 * s, 0.6 * s, '#f4cc52');
};

const poppy: Head = (ctx, x, y, s, r) => {
  const turn = r() * 6;
  for (let i = 0; i < 4; i++) {
    // two petals below, two above, each with its own shadow
    const a = turn + (i % 2) * Math.PI + (i > 1 ? Math.PI / 2 : 0);
    const above = i > 1;
    const cx = x + Math.cos(a) * 1.55 * s;
    const cy = y + Math.sin(a) * 1.55 * s;
    if (above) blob(ctx, cx + 0.25, cy + 0.3, 1.35 * s, 1.75 * s, 'rgba(90,10,8,0.5)', a);
    blob(
      ctx,
      cx,
      cy,
      (above ? 1.35 : 1.6) * s,
      (above ? 1.7 : 2.1) * s,
      lit(above ? [226, 66, 46] : [178, 46, 36], a),
      a,
    );
  }
  blob(ctx, x, y, 0.7 * s, 0.7 * s, '#2a1512');
};

const cornflower: Head = (ctx, x, y, s, r) => {
  points(ctx, x, y, 10, 3 * s, 1.1 * s, [84, 114, 214], r() * 6);
  blob(ctx, x, y, 0.95 * s, 0.95 * s, '#5a4396');
  blob(ctx, x - 0.25 * s, y - 0.25 * s, 0.4 * s, 0.4 * s, '#8d76c8');
};

const knapweed: Head = (ctx, x, y, s, r) => {
  points(ctx, x, y, 14, 2.7 * s, 0.8 * s, [176, 78, 158], r() * 6);
  points(ctx, x, y, 9, 1.5 * s, 0.7 * s, [208, 118, 192], r() * 6);
};

const aster: Head = (ctx, x, y, s, r) => {
  points(ctx, x, y, 14, 2.9 * s, 0.75 * s, [158, 126, 206], r() * 6);
  blob(ctx, x, y, 0.95 * s, 0.95 * s, '#d9a02c');
  blob(ctx, x - 0.2 * s, y - 0.2 * s, 0.5 * s, 0.5 * s, '#f3cd5c');
};

/** A round plate of tiny blossoms or seeds in small bunches, on ribs that show between them. */
const umbel =
  (color: Rgb, width: number, rib: Rgb): Head =>
  (ctx, x, y, s, r) => {
    const turn = r() * 6;
    const w = width * s;
    for (let i = 0; i < 8; i++) hair(ctx, x, y, turn + i * 0.785, w * 0.8, 0.4, shade(rib));
    for (let i = 0; i < 11; i++) {
      const a = turn + (i < 8 ? i * 0.785 : i * 2.1);
      const d = w * (i < 8 ? 0.8 : 0.32);
      const cx = x + Math.cos(a) * d;
      const cy = y + Math.sin(a) * d;
      for (let k = 0; k < 4; k++)
        blob(ctx, cx + (r() - 0.5) * 1.1 * s, cy + (r() - 0.5) * 1.1 * s, 0.42 * s, 0.42 * s, lit(color, a, 0.08));
    }
  };

const poppySeeds: Head = (ctx, x, y, s, r) => {
  blob(ctx, x, y, 1.55 * s, 1.55 * s, '#74603c');
  blob(ctx, x - 0.2 * s, y - 0.2 * s, 1.25 * s, 1.25 * s, '#a98f62');
  const turn = r() * 6;
  for (let i = 0; i < 7; i++) hair(ctx, x, y, turn + (i / 7) * Math.PI * 2, 1.2 * s, 0.35, '#5f4c2e');
};

const knapweedSeeds: Head = (ctx, x, y, s, r) => {
  points(ctx, x, y, 9, 2 * s, 0.8 * s, [190, 164, 118], r() * 6);
  blob(ctx, x, y, 0.85 * s, 0.85 * s, '#5e4730');
};

const DRY: Rgb = [142, 112, 74];
const GREEN_RIB: Rgb = [122, 146, 88];

/** The head of each plant, and how far it stands above the leaves, in garden pixels: so far falls its shadow. */
const PLANTS: Record<Plant, { head: Head; height: number }> = {
  crocus: { head: crocus, height: 0.6 },
  cowslip: { head: cowslip, height: 1 },
  campion: { head: cluster([222, 92, 142], 1.65, '#f6d9e4', 3), height: 1.3 },
  daisy: { head: daisy, height: 1.5 },
  poppy: { head: poppy, height: 1.7 },
  cornflower: { head: cornflower, height: 1.7 },
  mallow: { head: cluster([206, 130, 192], 2.2, '#f3e3ee', 2), height: 1.3 },
  yarrow: { head: umbel([238, 226, 220], 2.4, GREEN_RIB), height: 1.6 },
  carrot: { head: umbel([244, 246, 238], 3, GREEN_RIB), height: 1.9 },
  knapweed: { head: knapweed, height: 1.6 },
  aster: { head: aster, height: 1.3 },
  poppySeeds: { head: poppySeeds, height: 1.7 },
  umbelSeeds: { head: umbel([134, 102, 66], 2.4, DRY), height: 1.7 },
  knapweedSeeds: { head: knapweedSeeds, height: 1.6 },
};
const isDry = (plant: Plant): boolean => plant.endsWith('Seeds');

const PLACES = 9;

export function drawFlowers(ctx: Ctx, px: number, py: number, r: () => number, look: SeasonLook): void {
  drawPatch(ctx, px + 12, py + 12, 14, look); // a little larger than the tile
  // Beds differ, but a plant stays in its place all year: only the look decides what grows there.
  const first = Math.floor(r() * look.plants.length);
  const turn = r() * Math.PI * 2;
  const places = Array.from({ length: PLACES }, (_, i) => {
    // In a spiral like the seeds of a sunflower: evenly spread, but never in rows.
    const a = turn + i * 2.4;
    const d = Math.sqrt((i + 0.4) / PLACES) * 11;
    return place(
      px + 12 + Math.cos(a) * d + (r() - 0.5) * 2.5,
      py + 12 + Math.sin(a) * d + (r() - 0.5) * 2.5,
      first + i,
      r,
      look,
    );
  });
  drawFoliage(ctx, places, look);
  drawHeads(ctx, places, look);
}

/** What the leaves of a flower bed and the undergrowth stand on: soft at the rim, so that patches merge. */
function drawPatch(ctx: Ctx, x: number, y: number, size: number, look: SeasonLook): void {
  const patch = ctx.createRadialGradient(x, y, size * 0.2, x, y, size);
  const ground = look.white > 0.5 ? '176,190,212' : look.foliage[0].map((c) => Math.round(c * 0.8)).join(',');
  patch.addColorStop(0, `rgba(${ground},${0.25 + look.growth * 0.5})`); // short leaves hide less of the lawn
  patch.addColorStop(1, `rgba(${ground},0)`);
  blob(ctx, x, y, size, size, patch);
}

/** Where a plant stands, and how. `plant` is null in months in which it has only leaves. */
interface Place {
  x: number;
  y: number;
  size: number;
  way: number;
  lean: number;
  own: () => number;
  plant: Plant | null;
}

/** `kind` is its place in the list of plants. */
function place(x: number, y: number, kind: number, r: () => number, look: SeasonLook): Place {
  return {
    x,
    y,
    size: 0.82 + r() * 0.34,
    way: r() * Math.PI * 2,
    lean: 2.5 + r() * 2,
    own: rng((r() * 997) % 1), // rng(r()) would only continue r(), and the rosettes would be alike
    plant: look.plants[kind % look.plants.length],
  };
}

/** Places along a side where tiles meet, or around a corner. */
function placesAt(j: Join, r: () => number, look: SeasonLook): Place[] {
  const first = Math.floor(r() * look.plants.length);
  return (j.dx || j.dy ? [-0.7, 0, 0.7] : [0]).map((along, i) =>
    place(j.x + along * j.dx + (r() - 0.5) * 3, j.y + along * j.dy + (r() - 0.5) * 3, first + i, r, look),
  );
}

const PLANTED: readonly TileType[] = ['shrub', 'flowers'];
/** Beside plants, these get undergrowth too. It lies below them, so they stay easy to see. */
const OVERGROWN: readonly TileType[] = [...PLANTED, 'logs', 'leaves', 'compost', 'house'];

/** Not where only shrubs meet: the hedge would hide it, and painting it takes long. */
const undergrowthJoins = (g: Garden, x: number, y: number): Join[] =>
  joins(g, x, y, OVERGROWN).filter(
    ({ tiles }) => tiles.some((t) => PLANTED.includes(t.type)) && tiles.some((t) => t.type !== 'shrub'),
  );

export const hasUndergrowth = (g: Garden, x: number, y: number): boolean => undergrowthJoins(g, x, y).length > 0;

/** Leaves that close the gaps between plants and beside them, with flowers at the edge of a flower bed. Between beds, drawMeadow() has them. */
export function drawUndergrowth(ctx: Ctx, g: Garden, x: number, y: number, look: SeasonLook): void {
  const r = rng((tileAt(g, x, y)!.seed + 0.9) % 1);
  const spots = undergrowthJoins(g, x, y).map((j) => ({
    places: placesAt(j, r, look),
    blooms: j.tiles.some((t) => t.type === 'flowers') && j.tiles.some((t) => t.type !== 'flowers'),
  }));
  const places = spots.flatMap((s) => s.places);
  for (const p of places) drawPatch(ctx, p.x, p.y, 8, look);
  drawFoliage(ctx, places, look, 10); // most of it lies below other plants, and leaves take long to paint
  drawHeads(
    ctx,
    spots.flatMap((s) => (s.blooms ? s.places : [])),
    look,
  );
}

/** Flowers where beds meet, on top of the leaves of both. */
export function drawMeadow(ctx: Ctx, g: Garden, x: number, y: number, look: SeasonLook): void {
  const r = rng((tileAt(g, x, y)!.seed + 0.95) % 1);
  drawHeads(
    ctx,
    joins(g, x, y, ['flowers']).flatMap((j) => placesAt(j, r, look)),
    look,
  );
}

/** `leaves` is for each plant. */
function drawFoliage(ctx: Ctx, places: Place[], look: SeasonLook, leaves = 24): void {
  const [dark, light] = look.foliage;
  for (const { x, y, own } of places) rosette(ctx, x, y, leaves, dark, light, look.growth, own);
  if (look.white > 0.5)
    for (const { x, y, way } of places) blob(ctx, x + 1 + Math.cos(way), y + 1 + Math.sin(way), 3.2, 2.7, SNOW);
}

function drawHeads(ctx: Ctx, places: Place[], look: SeasonLook): void {
  const snow = look.white > 0.5;
  for (const { x, y, size, way, lean, own, plant } of places) {
    if (!plant) continue;
    const { head, height } = PLANTS[plant];
    // A dry stem leans, so that some of it shows from above.
    const off = isDry(plant) ? lean : 0;
    const hx = x + Math.cos(way) * off;
    const hy = y + Math.sin(way) * off;
    if (off) hair(ctx, x, y, way, off, 0.7, shade(DRY));
    blob(ctx, hx + height, hy + height, 2.3 * size, 2.3 * size, snow ? 'rgba(70,90,130,0.3)' : 'rgba(14,32,12,0.38)');
    head(ctx, hx, hy, size, own);
    if (snow) blob(ctx, hx - 0.3, hy - 0.3, 1.2 * size, 1.1 * size, SNOW);
  }
}

const SNOW = 'rgb(244,248,253)';

/** Narrow leaves in all directions from one foot, the dark ones first; those towards the top left lie in the light. */
function rosette(
  ctx: Ctx,
  x: number,
  y: number,
  n: number,
  dark: Rgb,
  light: Rgb,
  growth: number,
  r: () => number,
): void {
  for (let i = 0; i < n; i++) {
    const a = r() * Math.PI * 2;
    const tone = (i / n) * 0.6 + r() * 0.3 - (Math.cos(a) + Math.sin(a)) * 0.14;
    leaf(
      ctx,
      x + Math.cos(a) * 0.6,
      y + Math.sin(a) * 0.6,
      a,
      (3.4 + r() * 3.8) * growth,
      1.1,
      shade(mix(dark, light, Math.min(1, Math.max(0, tone)))),
    );
  }
}
