// The photo of a hedgehog in the album: on the lawn, half from the front, with all that is special about its looks. Painted in code
// like everything else, once for each size. Units: the picture is 200 wide and 150 high, and the hedgehog looks to the left.
import type { HedgehogRecord } from '../model/types';
import { hibernationWeight } from '../model/hedgehog';
import { clamp } from '../model/numbers';
import { type Ctx, type Rgb, blob, hair, leaf, mix, rng, shade } from './draw';
import { type Look, hedgehogLook } from './hedgehog-look';

export const PORTRAIT_WIDTH = 200;
export const PORTRAIT_HEIGHT = 150;

export type Sitter = Pick<HedgehogRecord, 'seed' | 'hoglet' | 'weight' | 'winters' | 'frame'>;

/** Where the hedgehog sits and how large it is. Everything about its body is drawn around these. */
interface Body {
  x: number;
  y: number;
  /** Half its length and height. */
  long: number;
  high: number;
  /** How large the face is, and where its middle is. */
  face: number;
  faceX: number;
  faceY: number;
  spine: number;
}

const GROUND = 122;
/** How round a hedgehog looks that weighs this share of its winter goal. */
const THIN = 0.65;
const FAT = 1.3;

/** Steps of roundness that differ in the picture, so that a new photo isn't needed every night. */
const ROUNDNESS_STEPS = 8;
const roundness = (sitter: Sitter): number => {
  const share = clamp((sitter.weight / hibernationWeight(sitter) - THIN) / (FAT - THIN), 0, 1);
  return Math.round(share * ROUNDNESS_STEPS) / ROUNDNESS_STEPS;
};

function bodyOf(sitter: Sitter): Body {
  const round = sitter.hoglet ? 0.55 : roundness(sitter);
  const size = sitter.hoglet ? 0.66 : sitter.frame;
  const long = 56 * size * (0.93 + 0.11 * round);
  const high = 41 * size * (0.86 + 0.24 * round);
  const face = sitter.hoglet ? 0.86 : 0.98 * size;
  const y = GROUND - high * 0.86;
  const x = sitter.hoglet ? 108 : 112;
  return { x, y, long, high, face, faceX: x - long * 0.66, faceY: GROUND - 25 * face, spine: sitter.hoglet ? 12 : 17 };
}

const pictures = new Map<string, HTMLCanvasElement>();
/** Pictures that are kept. More than an album page shows at once. */
const MOST_PICTURES = 120;
/** Only small ones are kept, in pixels: a large one takes over a megabyte, and a page shows a single one. */
const WIDEST_KEPT = 300;

/** The finished photo, `width` pixels wide. It may be shared: copy it instead of putting it into the page. */
export function portraitOf(sitter: Sitter, width: number): HTMLCanvasElement {
  const { hoglet, seed, frame } = sitter;
  const id = [width, seed, frame, hoglet, hoglet || roundness(sitter)].join();
  let picture = pictures.get(id);
  if (!picture) {
    picture = document.createElement('canvas');
    picture.width = width;
    picture.height = Math.round((width * PORTRAIT_HEIGHT) / PORTRAIT_WIDTH);
    const ctx = picture.getContext('2d')!;
    ctx.scale(width / PORTRAIT_WIDTH, width / PORTRAIT_WIDTH);
    paintPortrait(ctx, sitter);
    if (width <= WIDEST_KEPT) {
      if (pictures.size >= MOST_PICTURES) pictures.clear();
      pictures.set(id, picture);
    }
  }
  return picture;
}

/** From the back to the front. */
function paintPortrait(ctx: Ctx, sitter: Sitter): void {
  const look = hedgehogLook(sitter.seed);
  const body = bodyOf(sitter);
  const random = rng((sitter.seed * 0.9 + 0.05) % 1);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  paintMeadow(ctx, random);
  blob(ctx, body.x - 4, GROUND + 3, body.long * 1.12, 8, 'rgba(20,30,10,0.4)');
  paintFoot(ctx, body.x + body.long * 0.55, body.face, look);
  paintFlank(ctx, random, body, look);
  paintCoat(ctx, random, body, look);
  paintFoot(ctx, body.x - body.long * 0.36, body.face * 1.1, look);
  paintFace(ctx, random, body, look);
  paintMane(ctx, random, body, look);
  paintNearEar(ctx, random, body, look);
  paintGrassInFront(ctx, random);
}

// ---------------------------------------------------------------- the place

/** Where and when the photo was taken, by the colours of what is far behind, of what is near, and of the lawn. */
const PLACES: readonly { far: Rgb; near: Rgb; lawn: Rgb; spots: Rgb[] }[] = [
  {
    far: [126, 158, 128],
    near: [92, 128, 78],
    lawn: [98, 138, 62],
    spots: [
      [214, 226, 160],
      [150, 184, 120],
    ],
  },
  {
    far: [196, 180, 140],
    near: [128, 134, 84],
    lawn: [118, 134, 62],
    spots: [
      [250, 222, 160],
      [222, 178, 116],
    ],
  },
  {
    far: [120, 142, 158],
    near: [78, 108, 92],
    lawn: [84, 122, 70],
    spots: [
      [190, 210, 214],
      [150, 178, 170],
    ],
  },
  {
    far: [188, 148, 104],
    near: [130, 106, 66],
    lawn: [122, 122, 58],
    spots: [
      [238, 176, 92],
      [204, 112, 62],
    ],
  },
];
const PETALS: Rgb[] = [
  [250, 246, 236],
  [244, 208, 92],
  [196, 156, 226],
  [240, 150, 164],
];

function paintMeadow(ctx: Ctx, random: () => number): void {
  const place = PLACES[Math.floor(random() * PLACES.length)];
  const back = ctx.createLinearGradient(0, 0, 0, GROUND);
  back.addColorStop(0, shade(place.far));
  back.addColorStop(0.8, shade(place.near));
  back.addColorStop(1, shade(place.lawn, 0.85));
  ctx.fillStyle = back;
  ctx.fillRect(0, 0, PORTRAIT_WIDTH, PORTRAIT_HEIGHT);
  // Out of focus, as in a real photo: discs of light between the leaves.
  for (let i = 0; i < 26; i++) {
    const [r, g, b] = place.spots[i % place.spots.length];
    const size = 5 + random() * 13;
    blob(ctx, random() * PORTRAIT_WIDTH, random() * 84, size, size, `rgba(${r},${g},${b},${0.08 + random() * 0.14})`);
  }
  const lawn = ctx.createLinearGradient(0, 88, 0, PORTRAIT_HEIGHT);
  lawn.addColorStop(0, `rgba(${place.lawn.join()},0)`);
  lawn.addColorStop(0.3, shade(place.lawn));
  lawn.addColorStop(1, shade(place.lawn, 0.62));
  ctx.fillStyle = lawn;
  ctx.fillRect(0, 88, PORTRAIT_WIDTH, PORTRAIT_HEIGHT - 88);
  for (let i = 0; i < 420; i++) {
    const y = 98 + random() * 52;
    const length = 4 + (y - 94) * 0.16;
    const light = 0.75 + random() * 0.5;
    hair(ctx, random() * PORTRAIT_WIDTH, y, -Math.PI / 2 + (random() - 0.5), length, 0.9, shade(place.lawn, light));
  }
  const petals = PETALS[Math.floor(random() * PETALS.length)];
  for (let i = 0; i < 5; i++) paintFlower(ctx, random() * PORTRAIT_WIDTH, 92 + random() * 12, petals);
}

function paintFlower(ctx: Ctx, x: number, y: number, petals: Rgb): void {
  hair(ctx, x, y + 10, -Math.PI / 2, 10, 0.9, '#55793a');
  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * Math.PI * 2;
    blob(ctx, x + Math.cos(angle) * 2, y + Math.sin(angle) * 1.6, 1.5, 1.1, shade(petals), angle);
  }
  blob(ctx, x, y, 1.1, 0.9, '#d9a528');
}

function paintGrassInFront(ctx: Ctx, random: () => number): void {
  for (let i = 0; i < 90; i++) {
    const x = random() * PORTRAIT_WIDTH;
    const length = 9 + random() * 12;
    const green = mix([62, 92, 40], [128, 164, 74], random());
    leaf(ctx, x, 128 + random() * 24, -Math.PI / 2 + (random() - 0.5) * 0.9, length, 1.6, shade(green));
  }
}

// ---------------------------------------------------------------- the hedgehog

const SPINES = 950;

/** The spines: the whole back, except for the face. Those at the back first, so that each lies on the ones behind it. */
function paintCoat(ctx: Ctx, random: () => number, body: Body, look: Look): void {
  const { x, y, long, high } = body;
  const skin = ctx.createRadialGradient(x - 10, y - 12, 8, x, y, long);
  skin.addColorStop(0, shade(mix(look.band, look.root, 0.3)));
  skin.addColorStop(1, shade(look.band, 0.75));
  ctx.fillStyle = skin;
  ctx.beginPath();
  ctx.ellipse(x, y, long, high, 0, Math.PI * 0.93, Math.PI * 2.06);
  ctx.quadraticCurveTo(x, y + high * 0.75, x - long * 0.9, y + high * 0.25);
  ctx.fill();

  const roots: { across: number; up: number; nearness: number }[] = [];
  while (roots.length < SPINES) {
    const across = random() * 2 - 1;
    const up = random() * 1.45 - 0.45;
    const reach = Math.hypot(across, up < 0 ? up * 1.7 : up);
    // The lower edge rises towards the face.
    const isCoat = reach < 1 && up > -0.42 + Math.max(0, -across - 0.35) * 0.9;
    if (isCoat) roots.push({ across, up, nearness: Math.sqrt(1 - Math.min(1, reach) ** 2) - across * 0.25 });
  }
  roots.sort((one, other) => one.nearness - other.nearness);
  const paleEvery = look.paleSpines ? Math.floor(SPINES / 2 / look.paleSpines) : Infinity;

  roots.forEach(({ across, up, nearness }, i) => {
    const rootX = x + across * long;
    const rootY = y - up * high;
    // They lie backwards, away from the face, and stand out at the rim.
    const angle = Math.atan2(-up * high * 0.9 + 6, across * long + 34) + (random() - 0.5) * 0.5;
    const length = body.spine * (0.8 + random() * 0.35) * (0.72 + 0.28 * (1 - clamp(nearness, 0, 1)));
    // Lit from the top left, as in the garden.
    const light = 0.72 + 0.34 * clamp(up + 0.25, 0, 1) - across * 0.1 + (random() - 0.5) * 0.16;
    const isPale = i > SPINES / 2 && i % paleEvery === 0;
    paintSpine(ctx, rootX, rootY, angle, length, light, isPale ? { ...look, band: look.tip, root: look.tip } : look);
  });
}

function paintSpine(ctx: Ctx, x: number, y: number, angle: number, length: number, light: number, look: Look): void {
  const { root, band, tip, bandFrom, bandTo } = look;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  spinePart(ctx, length, 0, 1, 1.45, shade(band, light * 0.5)); // an edge that separates it from the next one
  spinePart(ctx, length, 0, bandFrom, 0.95, shade(root, light));
  spinePart(ctx, length, bandFrom, bandTo, 0.95, shade(band, light));
  spinePart(ctx, length, bandTo, 1, 1, shade(tip, light));
  ctx.restore();
}

function spinePart(ctx: Ctx, length: number, from: number, to: number, width: number, color: string): void {
  const widthAt = (share: number): number => width * (1 - share * 0.8);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(length * from, -widthAt(from));
  ctx.lineTo(length * to, -widthAt(to));
  ctx.lineTo(length * to, widthAt(to));
  ctx.lineTo(length * from, widthAt(from));
  ctx.fill();
}

/** The fur below the spines. */
function paintFlank(ctx: Ctx, random: () => number, { x, y, long, high }: Body, { flank }: Look): void {
  blob(ctx, x - long * 0.05, y + high * 0.36, long * 0.9, high * 0.5, shade(flank, 0.66));
  for (let i = 0; i < 800; i++) {
    const across = random() * 1.9 - 0.95;
    const low = Math.sqrt(1 - across ** 2);
    const rootY = y + high * (0.1 + random() * 0.68 * low);
    const light = 0.62 + random() * 0.45 - ((rootY - y) / high) * 0.18;
    hair(ctx, x + across * long * 0.93, rootY, Math.PI / 2 - 0.45 + random() * 0.5, 7, 0.75, shade(flank, light));
  }
}

function paintFoot(ctx: Ctx, x: number, size: number, { skin }: Look): void {
  blob(ctx, x, GROUND - 1, 7.5 * size, 3.6 * size, shade(skin));
  for (const toe of [-1, 0, 1]) {
    const toeX = x - 5 * size + toe * 2.6 * size;
    blob(ctx, toeX, GROUND + 0.6 * size, 2 * size, 1.7 * size, shade(skin, 1.12));
    hair(ctx, toeX - 1.4 * size, GROUND + 1 * size, Math.PI * 0.9, 2.2 * size, 0.7, shade(skin, 0.5));
  }
}

/** Around its middle, one unit for a grown hedgehog of average build. It looks past the viewer, to the left. */
function paintFace(ctx: Ctx, random: () => number, { face, faceX, faceY }: Body, look: Look): void {
  ctx.save();
  ctx.translate(faceX, faceY);
  ctx.scale(face, face);
  paintEar(ctx, -5, -24, look, 0.85); // the far one, half behind the forehead
  const head = new Path2D(
    'M26-20 C14-29-6-26-13-14 C-18-6-27 2-34 5 C-38 7-37 13-32 14 C-20 19-6 23 8 21 C24 19 33 4 26-20Z',
  );
  const fur = ctx.createRadialGradient(6, -10, 4, 0, 0, 36);
  fur.addColorStop(0, shade(look.face, 1.08));
  fur.addColorStop(1, shade(look.face, 0.82));
  ctx.fillStyle = fur;
  ctx.fill(head);
  ctx.save();
  ctx.clip(head);
  // The mask: from the eyes down to the snout.
  const mask = ctx.createRadialGradient(-21, 5, 2, -14, 3, 24);
  mask.addColorStop(0, `rgba(${look.mask.map(Math.round).join()},0.95)`);
  mask.addColorStop(0.55, `rgba(${look.mask.map(Math.round).join()},0.6)`);
  mask.addColorStop(1, `rgba(${look.mask.map(Math.round).join()},0)`);
  ctx.fillStyle = mask;
  ctx.fillRect(-42, -30, 80, 60);
  ctx.restore();
  paintFaceFur(ctx, random, look);
  paintEye(ctx, 1, -4, 4.3);
  paintEye(ctx, -14.5, -6.5, 3.3);
  paintSnout(ctx, look);
  ctx.restore();
}

/** Spines and fur over the edge of the face, so that the two grow into each other. */
function paintMane(ctx: Ctx, random: () => number, { face, faceX, faceY, spine }: Body, look: Look): void {
  const edge = Array.from({ length: 150 }, () => random()).sort((one, other) => other - one);
  for (const down of edge) {
    // From the top of the forehead down to the cheek
    const x = faceX + face * (12 + 15 * Math.sin(down * Math.PI * 0.62) + (random() - 0.5) * 6);
    const y = faceY + face * (-27 + 38 * down);
    const angle = -1.15 + down * 1.35 + (random() - 0.5) * 0.45;
    paintSpine(ctx, x, y, angle, spine * (0.55 + random() * 0.3), 0.85 + random() * 0.25, look);
  }
  for (let i = 0; i < 130; i++) {
    const down = random();
    const x = faceX + face * (10 + 15 * Math.sin(down * Math.PI * 0.62) + (random() - 0.5) * 5);
    const y = faceY + face * (-27 + 48 * down);
    hair(ctx, x, y, -0.9 + down * 1.5 + (random() - 0.5) * 0.4, 6 * face, 0.6, shade(look.face, 0.8 + random() * 0.35));
  }
}

/** At the side of the head, behind the eye and in front of the spines. Fur grows over its lower edge. */
function paintNearEar(ctx: Ctx, random: () => number, { face, faceX, faceY }: Body, look: Look): void {
  ctx.save();
  ctx.translate(faceX, faceY);
  ctx.scale(face, face);
  paintEar(ctx, 18, -14, look, 1);
  for (let i = 0; i < 45; i++) {
    const x = 10 + random() * 13;
    const y = -9 + random() * 5;
    hair(ctx, x, y, -0.9 + random() * 0.8, 5, 0.6, shade(look.face, 0.8 + random() * 0.35));
  }
  ctx.restore();
}

function paintFaceFur(ctx: Ctx, random: () => number, look: Look): void {
  for (let i = 0; i < 1100; i++) {
    const x = random() * 62 - 32;
    const y = random() * 46 - 25;
    // Inside the head, which gets narrow towards the snout
    const narrow = clamp((x + 34) / 30, 0, 1);
    const middle = 9 - 11 * narrow;
    const isHead = Math.abs(y - middle) < 4 + 18 * narrow && x < 27 - Math.abs(y) * 0.15;
    if (!isHead) continue;
    const isMask = Math.hypot((x + 16) / 1.3, y - 2) < 13;
    const color = mix(look.face, look.mask, isMask ? 0.55 + random() * 0.3 : random() * 0.22);
    const away = Math.atan2(y - 6, x + 36) + (random() - 0.5) * 0.4; // it grows away from the nose
    hair(ctx, x, y, away, 3 + 3 * narrow, 0.55, shade(color, 0.84 + random() * 0.36));
  }
}

function paintEar(ctx: Ctx, x: number, y: number, { skin, face }: Look, size: number): void {
  blob(ctx, x, y, 7 * size, 7.6 * size, shade(mix(skin, face, 0.35), 0.85), 0.3);
  blob(ctx, x - 0.8, y + 0.8, 4.6 * size, 5.3 * size, shade(mix(skin, [226, 160, 140], 0.55)), 0.3);
}

function paintEye(ctx: Ctx, x: number, y: number, size: number): void {
  blob(ctx, x, y, size * 1.22, size * 1.16, 'rgba(50,32,22,0.55)');
  blob(ctx, x, y, size, size, '#140d0a');
  blob(ctx, x + 0.5, y + size * 0.35, size * 0.6, size * 0.45, 'rgba(110,72,46,0.5)');
  blob(ctx, x - size * 0.32, y - size * 0.36, size * 0.34, size * 0.34, '#fff');
  blob(ctx, x + size * 0.34, y + size * 0.3, size * 0.14, size * 0.14, 'rgba(255,255,255,0.7)');
}

function paintSnout(ctx: Ctx, { nose, mask }: Look): void {
  // The mouth, a little smile
  ctx.strokeStyle = shade(mask, 0.5);
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(-33, 12);
  ctx.quadraticCurveTo(-25, 18, -15, 13.5);
  ctx.stroke();
  for (const [angle, length] of [
    [2.5, 15],
    [2.75, 17],
    [0.5, 17],
    [0.25, 19],
  ])
    hair(ctx, -25, 9, angle, length, 0.35, 'rgba(40,28,22,0.55)');
  blob(ctx, -35.5, 6.5, 5, 4.4, shade(nose), -0.2);
  blob(ctx, -37, 4.8, 1.7, 1.1, 'rgba(255,255,255,0.6)', -0.4);
  blob(ctx, -36.8, 8, 0.9, 0.7, shade(nose, 0.5));
}
