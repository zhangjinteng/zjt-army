import { black } from "./motion";
export type C = CanvasRenderingContext2D;
export type MapPoint = (x: number, y: number, i: number) => number[];
export function rng(seed: number) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
}
// Variable-pressure ink ribbon with tapered tips, dry hairs and edge granulation.
export function stroke(c: C, row: number[], i: number, ink = black, warp?: MapPoint) {
  const rand = rng(i * 77 + 5),
    L: number[][] = [],
    R: number[][] = [];
  for (let j = 0; j < row.length - 3; j += 3) {
    const x = row[j],
      y = row[j + 1],
      dx = row[j + 3] - x,
      dy = row[j + 4] - y;
    const n = Math.max(3, Math.ceil(Math.hypot(dx, dy) / 1.7));
    for (let k = 0; k <= n; k++) {
      const f = k / n,
        a = j > 0 && k === 0 ? j - 3 : j,
        b = k === n && j + 6 < row.length ? j + 6 : j + 3;
      const t = Math.atan2(row[b + 1] - row[a + 1], row[b] - row[a]);
      const width = (row[j + 2] * (1 - f) + row[j + 5] * f) * 0.5;
      for (const side of [1, -1]) {
        const w = (width + 0.8 * rand() - 0.3) * side,
          xx = x + dx * f - Math.sin(t) * w,
          yy = y + dy * f + Math.cos(t) * w;
        (side === 1 ? L : R).push(warp ? warp(xx, yy, i) : [xx, yy]);
      }
    }
  }
  c.fillStyle = ink;
  c.beginPath();
  for (const [x, y] of L.concat(R.slice().reverse())) c.lineTo(x, y);
  c.closePath();
  c.fill();
  c.save();
  c.strokeStyle = ink;
  for (let j = 0; j < 9; j++) {
    let t = 1 + rand() * 0.38;
    c.lineWidth = 0.2 + rand() * 0.72;
    c.globalAlpha *= 0.48 + rand() * 0.43;
    c.beginPath();
    let start = Math.floor(rand() * L.length * 0.77),
      end = start + 3 + rand() * L.length * 0.45;
    for (let k = start; k < Math.min(L.length, end); k++) {
      const a = L[k],
        b = R[k],
        f = j % 2 ? t : 1 - t;
      c.lineTo(a[0] * f + b[0] * (1 - f), a[1] * f + b[1] * (1 - f));
    }
    c.stroke();
  }
  c.restore();
}
