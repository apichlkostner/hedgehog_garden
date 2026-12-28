// How the small animals look: the hedgehogs' prey at night and the butterflies by day.
// Drawn every frame, so each one is only a handful of shapes. They are a little larger and
// lighter than in nature: on the dark lawn they would be invisible otherwise.
import { TILE as T } from '../model/garden';
import type { Insect, PreyKind } from '../sim/night';
import { type Ctx, type Rgb, blob, ellipse, hair, shade } from './draw';

/** Each kind is painted at the origin, head to the right (+x); `wave` swings between -1 and 1. */
const PREY_ART: Record<PreyKind, (ctx: Ctx, wave: number) => void> = {
  worm(ctx, wave) {
    const body = (width: number, color: string): void => {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.moveTo(-3.6, wave * 0.8);
      ctx.bezierCurveTo(-1.5, -1.6 * wave - 0.6, 1, 1.8 * wave + 0.6, 3.6, -wave * 0.6);
      ctx.stroke();
    };
    body(1.5, '#a85f5c');
    body(0.9, '#e2a199');
    blob(ctx, 0.9, 0.35 * wave + 0.1, 0.8, 0.8, '#d1837b'); // the saddle
  },
  beetle: (ctx, wave) => paintBeetle(ctx, wave, '#3a4a34'),
  caterpillar(ctx, wave) {
    for (let i = 0; i < 6; i++) {
      const x = -3 + i * 1.15, y = Math.sin(i * 1.1 + wave * 1.5) * 0.45;
      blob(ctx, x, y, 0.95, 1.05, i % 2 ? '#c3d06a' : '#a2b850');
      blob(ctx, x, y - 0.3, 0.35, 0.3, '#eaf0a8');
    }
    blob(ctx, 3.6, Math.sin(6.6 + wave * 1.5) * 0.45, 0.8, 0.8, '#a8693c');
  },
  slug(ctx, wave) {
    blob(ctx, -0.6, 0, 3 + wave * 0.25, 1.05, '#a07c54');
    blob(ctx, -0.5, -0.15, 2.5 + wave * 0.25, 0.7, '#cfa878');
    blob(ctx, 0.9, 0, 1.2, 0.95, '#b98e60');                 // the mantle
    antennae(ctx, 2.2, 1.5, '#cfa878');
  },
  woodlouse(ctx, wave) {
    legs(ctx, 1.2, 1.7, wave, '#6c727c');
    blob(ctx, 0, 0, 2.2, 1.4, '#8b929e');
    ctx.strokeStyle = '#c4cad4';                             // the plates
    ctx.lineWidth = 0.3;
    for (const x of [-1.3, -0.6, 0.1, 0.8]) {
      ctx.beginPath();
      ctx.ellipse(x - 0.5, 0, 0.8, 1.15, 0, -1.2, 1.2);
      ctx.stroke();
    }
    antennae(ctx, 2, 1.2, '#a5abb6');
  },
  earwig(ctx, wave) {
    legs(ctx, 0.9, 1.5, wave, '#9a6a3c');
    blob(ctx, -0.8, 0, 2, 0.8, '#9c5c32');
    blob(ctx, 1, 0, 0.9, 0.75, '#c98a4e');
    blob(ctx, 2.1, 0, 0.7, 0.65, '#b06c3c');
    ctx.strokeStyle = '#dca468';                             // pincers at the tail
    ctx.lineWidth = 0.4;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(-2.7, side * 0.25);
      ctx.quadraticCurveTo(-3.6, side * 1.2, -4.2, side * 0.15);
      ctx.stroke();
    }
    antennae(ctx, 2.6, 1.6, '#c98a4e');
  },
};

function paintBeetle(ctx: Ctx, wave: number, legColor: string): void {
  legs(ctx, 1.1, 1.9, wave, legColor);
  blob(ctx, 2, 0, 0.8, 0.8, '#54704a');
  blob(ctx, -0.3, 0, 2.1, 1.45, '#6f9a5c');
  blob(ctx, -0.5, -0.5, 1.2, 0.45, '#b4d49a');            // shine on the wing cases
  hair(ctx, -2.3, 0, 0, 3.4, 0.25, '#34482e');
  antennae(ctx, 2.6, 1.3, '#8fae80');
}

/** Three pairs of legs that wriggle a little. */
function legs(ctx: Ctx, spread: number, len: number, wave: number, color: string): void {
  for (const side of [-1, 1]) {
    for (const i of [-1, 0, 1]) hair(ctx, i * spread, 0, side * (Math.PI / 2 - i * 0.4 + wave * 0.12), len, 0.35, color);
  }
}

function antennae(ctx: Ctx, x: number, len: number, color: string): void {
  for (const side of [-1, 1]) hair(ctx, x, side * 0.2, side * 0.5, len, 0.25, color);
}

/** The beetle as an icon: it fills a square of 24 by 24, head up. Its legs are lighter, for the dark panels and the night. */
export function drawBeetleUp(ctx: Ctx): void {
  ctx.translate(12, 14.4); // the antennae reach further than the tail
  ctx.rotate(-Math.PI / 2);
  ctx.scale(3.7, 3.7);
  paintBeetle(ctx, 0, '#8fae80');
}

export function drawInsect(ctx: Ctx, ins: Insect, time: number): void {
  const fade = Math.min(1, ins.age * 2, (ins.life - ins.age) / 3 + (ins.claimed ? 1 : 0));
  ctx.save();
  ctx.globalAlpha = Math.max(0.15, fade);
  ctx.lineCap = 'round';
  ctx.translate(ins.x * T, ins.y * T);
  ctx.rotate(ins.phase); // random per insect, so they face all ways
  PREY_ART[ins.kind](ctx, Math.sin(time * 3 + ins.phase));
  ctx.restore();
}

/** A butterfly at the origin with its head up (-y). `flap` is how far its wings are open, 0 to 1. */
export function paintButterfly(ctx: Ctx, color: Rgb, flap: number): void {
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.scale(side * flap, 1);
    const wing = (grow: number, fill: string): void => {
      ctx.fillStyle = fill;
      ctx.beginPath();                                        // hind wing
      ctx.ellipse(1.5, 1.2, 1.3 * grow, 1.25 * grow, 0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();                                        // fore wing, pointing forwards
      ctx.moveTo(0.2, 0.3);
      ctx.quadraticCurveTo(1.2, -2.6 * grow, 3.7 * grow, -2.5 * grow);
      ctx.quadraticCurveTo(4 * grow, -0.2, 0.2, 0.5);
      ctx.fill();
    };
    wing(1.08, shade(color, 0.5));
    wing(0.9, shade(color));
    ctx.fillStyle = shade(color, 0.45);
    ellipse(ctx, 2.4, -1.4, 0.35, 0.35);
    ctx.fillStyle = shade(color, 1.15);
    ellipse(ctx, 1.4, 1.2, 0.5, 0.5);
    ctx.restore();
  }
  blob(ctx, 0, 0.1, 0.45, 1.9, '#382b20');
  for (const side of [-1, 1]) hair(ctx, 0, -1.6, -Math.PI / 2 + side * 0.45, 1.5, 0.2, '#382b20');
}
