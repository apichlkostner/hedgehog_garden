// The small signs above the hedgehogs, which say what one is doing. Each is painted around the origin, about 9 garden
// pixels high. Bright colours show on the lawn at night, the dark rim shows on snow. icons.ts uses two of them too.
import { type Ctx, blob, hair } from './draw';

export type Sign = 'beetle' | 'bowl' | 'drop' | 'house' | 'warning' | 'exclamation';

const RIM = '#1c2118';

/** Fills a shape and puts the dark rim around it. */
function rimmed(ctx: Ctx, fill: string, path: () => void): void {
  ctx.beginPath();
  path();
  ctx.strokeStyle = RIM;
  ctx.lineWidth = 1.3;
  ctx.stroke();
  ctx.fillStyle = fill;
  ctx.fill();
}

const SIGNS: Record<Sign, (ctx: Ctx) => void> = {
  beetle(ctx) {
    for (const [width, color] of [[1.4, RIM], [0.7, '#a9cf8c']] as const) {
      for (const side of [-1, 1]) {
        for (const i of [-1, 0, 1]) hair(ctx, side * 1.6, 0.8 + i * 1.6, side > 0 ? i * 0.5 : Math.PI - i * 0.5, 2.5, width, color);
        hair(ctx, side * 0.6, -3, -Math.PI / 2 + side * 0.6, 1.7, width, color);
      }
    }
    rimmed(ctx, '#5f8f4c', () => ctx.ellipse(0, -2.4, 1.6, 1.4, 0, 0, Math.PI * 2));
    rimmed(ctx, '#8cc46e', () => ctx.ellipse(0, 1.1, 2.6, 3.2, 0, 0, Math.PI * 2));
    hair(ctx, 0, -1.8, Math.PI / 2, 5.8, 0.5, '#33502a');
    blob(ctx, -1.2, 0, 0.5, 1.2, 'rgba(255,255,255,0.6)', 0.2);
  },
  bowl(ctx) {
    rimmed(ctx, '#b9793f', () => ctx.ellipse(0, -0.8, 3.5, 2.5, 0, Math.PI, 0));
    for (const [x, y] of [[-1.8, -1.6], [0, -2.5], [1.8, -1.6], [0, -1.2]]) blob(ctx, x, y, 0.85, 0.65, '#e3ad6c');
    rimmed(ctx, '#7fb2d8', () => {
      ctx.moveTo(-4.6, -0.8);
      ctx.lineTo(4.6, -0.8);
      ctx.quadraticCurveTo(4.2, 3.6, 2.2, 3.6);
      ctx.lineTo(-2.2, 3.6);
      ctx.quadraticCurveTo(-4.2, 3.6, -4.6, -0.8);
      ctx.closePath();
    });
    hair(ctx, -3.8, -0.1, 0, 7.6, 0.7, '#d3e8f6');
  },
  drop(ctx) {
    rimmed(ctx, '#58b4ee', () => {
      ctx.moveTo(0, -4.6);
      ctx.bezierCurveTo(1, -2.2, 3.3, -0.4, 3.3, 1.5);
      ctx.arc(0, 1.5, 3.3, 0, Math.PI);
      ctx.bezierCurveTo(-3.3, -0.4, -1, -2.2, 0, -4.6);
      ctx.closePath();
    });
    blob(ctx, -1.3, 1.4, 0.7, 1.4, 'rgba(255,255,255,0.8)', 0.3);
  },
  house(ctx) {
    rimmed(ctx, '#f0dcae', () => ctx.rect(-3.2, -0.8, 6.4, 4.8));
    rimmed(ctx, '#d8683f', () => { ctx.moveTo(0, -4.6); ctx.lineTo(4.7, -0.3); ctx.lineTo(-4.7, -0.3); ctx.closePath(); });
    ctx.fillStyle = '#4a3420';
    ctx.beginPath();
    ctx.moveTo(-1.2, 4);
    ctx.lineTo(-1.2, 2.3);
    ctx.arc(0, 2.3, 1.2, Math.PI, 0);
    ctx.lineTo(1.2, 4);
    ctx.fill();
  },
  warning(ctx) {
    rimmed(ctx, '#e8473a', () => { ctx.moveTo(0, -4.4); ctx.lineTo(4.9, 3.8); ctx.lineTo(-4.9, 3.8); ctx.closePath(); });
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.moveTo(-0.8, -1.7); ctx.lineTo(0.8, -1.7); ctx.lineTo(0.45, 1.4); ctx.lineTo(-0.45, 1.4);
    ctx.fill();
    blob(ctx, 0, 2.5, 0.75, 0.75, '#fff');
  },
  exclamation(ctx) {
    rimmed(ctx, '#ffd23e', () => { ctx.moveTo(-1.5, -4.4); ctx.lineTo(1.5, -4.4); ctx.lineTo(0.8, 1.2); ctx.lineTo(-0.8, 1.2); ctx.closePath(); });
    rimmed(ctx, '#ffd23e', () => ctx.arc(0, 3.4, 1.15, 0, Math.PI * 2));
  },
};

/** Paints a sign with its middle at (x, y). */
export function drawSign(ctx: Ctx, sign: Sign, x: number, y: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.lineCap = ctx.lineJoin = 'round';
  SIGNS[sign](ctx);
  ctx.restore();
}
