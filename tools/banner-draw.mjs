import { poses } from "./banner-poses.mjs";
// Additional hand-traced fabric guides per video frame: crest and trough on
// each hem at 25%, 50%, 75%, and the horizontal notch at the fly.
const hems = [
  [24, 21, 19, 52, 49, 44, 4.5],
  [25, 21, 18, 52, 49, 43, 4.1],
  [25, 20, 16, 52, 48, 42, 3.4],
  [23, 18, 12, 51, 46, 39, 2.8],
  [22, 17, 11, 51, 45, 37, 2.4],
  [19, 14, 8, 47, 41, 34, 2.0],
  [16, 11, 4, 44, 38, 31, 2.3],
  [16, 11, 4, 43, 39, 30, 2.5],
  [22, 17, 11, 48, 46, 34, 3.7],
  [26, 23, 18, 51, 48, 37, 5],
  [28, 25, 22, 51, 49, 41, 6],
  [27, 25, 23, 50, 47, 40, 6.3],
  [26, 24, 23, 47, 44, 39, 6.3],
  [23, 21, 20, 45, 42, 37, 6.5],
  [20, 18, 18, 42, 39, 35, 6.2],
  [16, 14, 14, 41, 38, 35, 5.9],
  [18, 15, 15, 44, 41, 37, 5.6],
  [22, 19, 18, 48, 44, 41, 5],
  [25, 23, 21, 52, 49, 45, 4.7],
];
function spline(knots, u) {
  const i = Math.min(3, Math.floor(u * 4)),
    t = u * 4 - i;
  const a = knots[Math.max(0, i - 1)],
    b = knots[i],
    d = knots[i + 1],
    e = knots[Math.min(4, i + 2)];
  return b + 0.5 * t * (d - a + t * (2 * a - 5 * b + 4 * d - e + t * (3 * (b - d) + e - a)));
}
export function drawBanner(c, frame, blue, pose = poses[frame], hem = hems[frame], flip = false) {
  const p = pose,
    [x, y, tx, ty, bx, by] = p.slice(12);
  const slope = (33 - x) / (p[3] - y - 5);
  const pole = (h, l = 0) => [x + slope * h + l, y + h - slope * l];
  const [a, b, d, e, f, g, fold] = hem;
  const top = [y + 10.5, a, b, d, ty],
    base = [y + 38.8, e, f, g, by];
  function uv(u, v) {
    const x0 = pole(10.5 + 28.3 * v)[0],
      x1 = tx + (bx - tx) * v;
    const xx = x0 + (x1 - x0) * u - u * u * Math.sin(Math.PI * v) * fold;
    return [xx, spline(top, u) * (1 - v) + spline(base, u) * v];
  }
  function trace(points, ink, w = 0) {
    c.beginPath();
    c.moveTo(...points[0]);
    for (const pt of points.slice(1)) c.lineTo(...pt);
    if (w) {
      c.lineWidth = w;
      c.strokeStyle = ink;
      c.stroke();
    } else {
      c.closePath();
      c.fillStyle = ink;
      c.fill();
    }
  }
  const contour = [];
  for (let i = 0; i < 4; i++)
    for (let j = 0; j < 56; j++) {
      const t = j / 56;
      contour.push([uv(t, 0), uv(1, t), uv(1 - t, 1), uv(0, 1 - t)][i]);
    }
  contour.push(contour[0]);
  const grad = c.createLinearGradient(...pole(22), tx, ty + 9);
  (blue
    ? ["#233b61", "#385f91", "#294d79", "#385e89", "#203f6d"]
    : ["#792632", "#bc4342", "#9c2e38", "#bd4540", "#902535"]
  ).forEach((color, i) => grad.addColorStop(i / 4, color));
  trace(contour, grad);
  trace(contour, "#50271d", 2.05);
  trace(contour, "#efbe72", 1.22);
  // The brush strokes follow the fabric in each drawing.
  function brush(pts, w) {
    // Keep the lettering readable on both sides of the cloth.
    if (flip) pts = pts.map(([u, v]) => [1 - u, v]);
    const line = [];
    for (let i = 1; i < pts.length; i++) {
      const [u, v] = pts[i - 1],
        [r, s] = pts[i];
      for (let k = 0; k < 9; k++) line.push(uv(u + ((r - u) * k) / 9, v + ((s - v) * k) / 9));
    }
    line.push(uv(...pts.at(-1)));
    trace(line, "#80291159", w + 0.4);
    trace(line, "#ffda99", w);
  }
  brush(
    [
      [0.226, 0.294],
      [0.236, 0.405],
      [0.226, 0.545],
    ],
    1.84,
  );
  brush(
    [
      [0.332, 0.195],
      [0.345, 0.4],
      [0.335, 0.645],
      [0.315, 0.75],
      [0.274, 0.82],
    ],
    2.18,
  );
  brush(
    [
      [0.46, 0.3],
      [0.465, 0.445],
      [0.46, 0.63],
    ],
    1.95,
  );
  brush(
    [
      [0.466, 0.308],
      [0.61, 0.3],
      [0.766, 0.3],
      [0.761, 0.646],
      [0.722, 0.613],
    ],
    1.92,
  );
  brush(
    [
      [0.607, 0.17],
      [0.61, 0.44],
      [0.597, 0.794],
    ],
    2.09,
  );
  // Staff, gold spearhead, tie and two collars.
  const staff = [pole(2), [33, p[3] - 5]];
  trace(staff, "#331a1b", 2.55);
  trace(staff, "#92573a", 1.25);
  const wing = [pole(9), pole(9, 4), pole(7.3, 9.6), pole(10.1, 8.1), pole(11.75, 4.5), pole(11)];
  trace(wing, "#502a1c", 1.45);
  trace(wing, "#edbc72");
  const tip = [pole(0), pole(4.8, 2.1), pole(8), pole(4.8, -2.1), pole(0)];
  trace(tip, "#4b291e", 1.28);
  trace(tip, "#c3823c");
  trace([pole(0.35), pole(4.75, -1.86), pole(7.75), pole(4.75, 0.52)], "#ffdf99");
  trace([pole(3.2), pole(5, -0.74)], "#fff6cd", 0.7);
  for (const k of [8, 11]) {
    const ring = [pole(k, -1.9), pole(k, 1.9)];
    trace(ring, "#492518", 2.65);
    trace(ring, "#dda359", 1.38);
    trace([pole(k - 0.24, -1.4), pole(k - 0.24, 0.18)], "#ffedbe", 0.56);
  }
  const ink = "#0b0809";
  for (const k of [4, 8]) {
    const [kx, ky, fx, fy] = p.slice(k, k + 4);
    c.beginPath();
    c.moveTo(36, p[3]);
    c.lineTo(36 * 0.14 + kx * 0.86, p[3] * 0.14 + ky * 0.86);
    c.quadraticCurveTo(kx, ky, kx * 0.86 + fx * 0.14, ky * 0.86 + fy * 0.14);
    c.lineTo(fx, fy);
    c.lineWidth = 4.18;
    c.strokeStyle = ink;
    c.stroke();
  }
  trace(
    [
      [36, p[3]],
      [p[0], p[1]],
    ],
    ink,
    5.6,
  );
  trace(
    [
      [p[0], p[1]],
      [p[0] + 0.46, p[1] + 1],
    ],
    ink,
    7.08,
  );
}
