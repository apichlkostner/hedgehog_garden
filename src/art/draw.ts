// Small drawing helpers shared by the files that paint on a canvas.

export type Ctx = CanvasRenderingContext2D;
export type Rgb = [number, number, number];

/** A seeded random generator, so that a drawing looks the same every time. `seed` is in 0..1. */
export function rng(seed: number): () => number {
  let s = Math.floor(seed * 2147483646) + 1;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export const mix = (a: Rgb, b: Rgb, f: number): Rgb => [
  a[0] + (b[0] - a[0]) * f,
  a[1] + (b[1] - a[1]) * f,
  a[2] + (b[2] - a[2]) * f,
];

/** A CSS colour, made lighter or darker by the factor `f`. */
export function shade(rgb: Rgb, f = 1): string {
  return `rgb(${rgb.map((c) => Math.round(Math.min(255, c * f))).join(',')})`;
}

export function ellipse(ctx: Ctx, x: number, y: number, rx: number, ry: number, rot = 0): void {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
  ctx.fill();
}

export function circle(ctx: Ctx, x: number, y: number, r: number): void {
  ellipse(ctx, x, y, r, r);
}

/** An ellipse with its own colour. */
export function blob(
  ctx: Ctx,
  x: number,
  y: number,
  rx: number,
  ry: number,
  fill: string | CanvasGradient,
  rot = 0,
): void {
  ctx.fillStyle = fill;
  ellipse(ctx, x, y, rx, ry, rot);
}

/** One hair (or blade, claw, whisker) from a point in a direction. */
export function hair(ctx: Ctx, x: number, y: number, ang: number, len: number, width: number, color: string): void {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
  ctx.stroke();
}

/** A pointed leaf with its stem end at (x, y). */
export function leaf(ctx: Ctx, x: number, y: number, ang: number, len: number, width: number, color: string): void {
  const c = Math.cos(ang);
  const s = Math.sin(ang);
  const mx = x + c * len * 0.45;
  const my = y + s * len * 0.45;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.quadraticCurveTo(mx - s * width, my + c * width, x + c * len, y + s * len);
  ctx.quadraticCurveTo(mx + s * width, my - c * width, x, y);
  ctx.fill();
}
