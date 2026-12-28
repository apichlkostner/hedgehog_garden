// The icons of the page: small drawings, painted once at the start and then used by HTML and CSS like picture files.
// Nothing here may touch the page while it is loaded, since the dictionaries import it and also run in Node.
import type { Ctx } from './draw';
import { HOG_SPRITE, hedgehogSprite } from './hedgehog-art';
import { drawPlaque } from './house-art';
import {
  drawBulb, drawCoin, drawDroneIcon, drawDrop, drawDryGround, drawForward, drawHeart, drawMoon, drawNest, drawRainCloud, drawSnowflake,
  drawSprout, drawSun, drawThermometer,
} from './icons-art';
import { drawBeetle } from './insects-art';
import { type Sign, drawSign } from './signs-art';
import { drawItem } from './tool-icons';
import { drawMagnifier, drawTrowel } from './tools-art';
import type { ItemType } from '../model/types';

/** Every drawing fills a square of this side. */
const SIDE = 24;
/** The side of a finished picture in pixels: enough for the title on a very sharp screen. */
const PIXELS = 96;

/** The same picture as on the tool button. */
const item = (type: ItemType) => (ctx: Ctx): void => drawItem(ctx, type, SIDE);

/** How much of a hedgehog's picture is seen: the rest of it is empty. */
const HOG_VIEW = 27;
function drawHog(ctx: Ctx, hoglet: boolean, size: number): void {
  const side = (HOG_SPRITE / HOG_VIEW) * SIDE * size, at = (SIDE - side) / 2;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(hedgehogSprite(hoglet, 0, 0, PIXELS / HOG_VIEW), at, at, side, side);
}
/** In a nest: at the size of the text beside it, a hoglet alone looks like any other hedgehog. */
function drawHoglet(ctx: Ctx): void {
  drawNest(ctx);
  drawHog(ctx, true, 0.72);
}
const sign = (name: Sign) => (ctx: Ctx): void => {
  ctx.scale(SIDE / 11, SIDE / 11);
  drawSign(ctx, name, 5.5, 5.5);
};

/** The one that the hedgehogs hunt, large and with its head up. */
function drawBeetleUp(ctx: Ctx): void {
  ctx.translate(12, 12.6);
  ctx.rotate(-Math.PI / 2);
  ctx.scale(3.7, 3.7);
  drawBeetle(ctx);
}

const DRAWINGS = {
  hedgehog: (ctx: Ctx): void => drawHog(ctx, false, 1), hoglet: drawHoglet,
  beetle: drawBeetleUp, drop: drawDrop, house: item('house'), warning: sign('warning'), exclamation: sign('exclamation'),
  plaque: (ctx: Ctx): void => drawPlaque(ctx, 11.8, 12, 1.2),
  magnifier: drawMagnifier, trowel: drawTrowel,
  coin: drawCoin, sun: drawSun, moon: drawMoon, snowflake: drawSnowflake, sprout: drawSprout, thermometer: drawThermometer,
  rain: drawRainCloud, dry: drawDryGround, forward: drawForward, heart: drawHeart, bulb: drawBulb, drone: drawDroneIcon,
} satisfies Record<string, (ctx: Ctx) => void>;

export type IconName = keyof typeof DRAWINGS;
export const ICON_NAMES = Object.keys(DRAWINGS) as IconName[];

/** An icon as HTML. Give it a `label` where no text beside it says the same: screen readers read it out. */
export const icon = (name: IconName, label?: string): string =>
  `<span class="icon icon-${name}"${label ? ` role="img" aria-label="${label}"` : ''}></span>`;

/** Paints all icons and offers them as the classes `icon-<name>` and, for style.css, as the variables `--icon-<name>`. */
export function installIcons(): void {
  const root = document.documentElement, rules: string[] = [];
  for (const name of ICON_NAMES) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = PIXELS;
    const ctx = canvas.getContext('2d')!;
    ctx.scale(PIXELS / SIDE, PIXELS / SIDE);
    ctx.lineCap = 'round';
    DRAWINGS[name](ctx);
    const url = canvas.toDataURL();
    root.style.setProperty(`--icon-${name}`, `url(${url})`);
    rules.push(`.icon-${name} { background-image: var(--icon-${name}); }`);
    if (name === 'hedgehog') document.querySelector<HTMLLinkElement>('link[rel="icon"]')!.href = url;
  }
  const style = document.createElement('style');
  style.textContent = rules.join('\n');
  document.head.append(style);
}
