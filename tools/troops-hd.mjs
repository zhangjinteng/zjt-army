import poses from "./troop-poses.json" with { type: "json" };
const blend = (a, b, t) => a + (b - a) * t;
const curve = (a, b, c, d, t) =>
  0.5 * (2 * b + t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a))));

// Smooth pressure along the centre line, then trace the two nib edges. The
// deterministic fine bristles follow the curve, so holds don't shimmer.
function brush(c, points, seed = 1) {
  const edges = [[], []],
    core = [];
  for (let j = 0; j < points.length - 1; j++) {
    const a = points[Math.max(0, j - 1)],
      b = points[j],
      d = points[j + 1],
      e = points[Math.min(points.length - 1, j + 2)];
    const at = (k, t) => curve(a[k], b[k], d[k], e[k], t);
    const steps = Math.max(10, Math.ceil(Math.hypot(d[0] - b[0], d[1] - b[1]) * 5));
    for (let m = 0; m < steps + (j === points.length - 2 ? 1 : 0); m++) {
      const t = m / steps,
        x = at(0, t),
        y = at(1, t),
        w = Math.max(0.015, at(2, t) * 0.5);
      core.push([x, y, w]);
      const angle = Math.atan2(at(1, t + 0.001) - at(1, t - 0.001), at(0, t + 0.001) - at(0, t - 0.001));
      for (let side = 0; side < 2; side++) {
        const s = (j + t) * 8 + seed * 6 + side * 3;
        const r =
          (side ? 1 : -1) * w * (1 + 0.017 * Math.sin(s) + 0.009 * Math.sin(2.6 * s) + 0.007 * Math.cos(6 * s));
        edges[side].push([x - r * Math.sin(angle), y + r * Math.cos(angle)]);
      }
    }
  }
  function fill(top, bottom) {
    c.beginPath();
    for (let i = 0; i < top.length; i++) c.lineTo(top[i][0], top[i][1]);
    for (let i = bottom.length - 1; i >= 0; i--) c.lineTo(bottom[i][0], bottom[i][1]);
    c.closePath();
    c.fill();
  }
  fill(...edges);
  // Close the inside of sharp, pressure-loaded turns.
  c.beginPath();
  for (const [x, y, w] of core) {
    c.moveTo(x + w * 0.87, y);
    c.arc(x, y, w * 0.87, 0, 2 * Math.PI);
  }
  c.fill();
  c.save();
  c.globalAlpha *= 0.76;
  for (let side = 0; side < 2; side++) {
    const rail = edges[side],
      opp = edges[1 - side];
    const hair = (width) =>
      rail.map(([x, y], i) => {
        const t = i / (rail.length - 1);
        const u = width * Math.sin(t * Math.PI) * (0.75 + 0.45 * Math.sin(t * 17 + seed + side));
        return [blend(x, opp[i][0], -u), blend(y, opp[i][1], -u)];
      });
    fill(hair(0.025), hair(0.052));
  }
  c.restore();
}

// Coordinates are relative to the tracked origin, in source pixels.
// Each pressure knot is [x, y, width]. Bake the curves directly at atlas
// density, preserving open counters when the shield crosses its own stem.
export function drawPose(c, g, kind, f, color = "#121715") {
  const paths = poses[g + "-" + kind][f];
  c.fillStyle = color;
  paths.forEach((path, i) => {
    if (g === 1 && kind === "attack" && f >= 4 && f <= 11 && i === 4) {
      c.save();
      c.globalCompositeOperation = "destination-out";
      c.beginPath();
      for (const [stroke, knots] of [
        [4, [1, 2, 3, 4]],
        [5, [4, 3, 2, 1]],
      ]) {
        for (const k of knots) c.lineTo(paths[stroke][k][0], paths[stroke][k][1]);
      }
      c.closePath();
      c.fill();
      c.restore();
    }
    brush(c, path, i + 1);
  });
}
