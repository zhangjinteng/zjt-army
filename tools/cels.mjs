import { createCanvas } from "@napi-rs/canvas";
import { drawPose } from "./troops-hd.mjs";
import { capture, raster, windows } from "./samples.mjs";
const limit = (x) => Math.min(1, Math.max(0, x));
function extract(frame, keep, stain = false) {
  const { data } = frame.im.getContext("2d").getImageData(0, 0, 64, 48);
  const ink = new Float32Array(64 * 48);
  for (let i = 0; i < ink.length; i++) {
    const x = (i % 64) - 32,
      y = (i >> 6) - 24;
    if (!keep(x, y)) continue;
    const v = (data[4 * i] + 2 * data[4 * i + 1] + data[4 * i + 2]) / 4;
    ink[i] = limit(stain ? (191 - v) / 173 : (170 - v) / 144);
  }
  return ink;
}
// Stain after the exposed blade falls. Remove the nearby banner and damage text.
const stain = extract(
  capture("2-fall", "check")[16],
  (x, y) => x < 19 && y >= -17 && Math.hypot(x, y) < 21,
  true,
);
// Feather the faint codec residue before the atlas boundary, keeping the
// dark core and the separate splashes inside the 640px cell.
for (let i = 0; i < stain.length; i++) {
  const radius = Math.hypot((i % 64) - 31.5, (i >> 6) - 23.5);
  stain[i] *= limit((19.5 - radius) / 2);
}
const bloom = raster(stain, 1.24, true);
export function unit(g, beats, cell) {
  // Render at native atlas density. Isolating each pose in its own layer also
  // lets hurt/fall fade uniformly where two strokes cross.
  const density = cell / 320;
  function paint(kind, f, d = 1.24) {
    const image = createCanvas(cell, cell),
      ctx = image.getContext("2d");
    ctx.translate(cell / 2, cell / 2);
    ctx.scale(6 * d * density, 6 * d * density);
    drawPose(ctx, g, kind, f);
    return image;
  }
  const still = paint("idle", 0);
  const steps = Array.from({ length: 12 }, (_, i) => paint("walk", i));
  const blows = Array.from({ length: windows[g + "-attack"].length }, (_, i) =>
    paint("attack", i, g === 0 ? 1.24 : 0.94),
  );
  const track = windows[g + "-spawn"].track;
  const land = [7, 7, 5][g],
    end = track[land];
  // The hit clips include a stride and (for the blade) the start of a
  // counterattack. A tuple selects a painted pose and its measured offset
  // inside the fixed reference crop. Negative indices denote attack cels.
  const hurt = [
    [
      [7, -1, -1],
      [8, -1, 0],
      [10, -1, -2],
      [11, -1, -1],
      [1, -1, -1],
      [2, -2, -2],
      [2, -2, -2],
      [3, -2, -2],
      [4, -2, -2],
      [5, -2, -3],
      [6, -2, -4],
      [7, -2, -4],
      [7, -2, -4],
      [8, -3, -3],
      [9, -3, -3],
      [11, -2, -3],
      [0, -2, -3],
      [1, -3, -5],
      [2, -3, -5],
      [3, -3, -4],
      [4, -3, -3],
      [5, -3, -3],
    ],
    [
      [3, -1, -1],
      [4, -1, -1],
      [4, -2, 0],
      [4, -2, 0],
      [4, -2, 0],
      [5, -3, 0],
      [5, -3, 1],
      [6, -4, 1],
      [7, -4, 1],
      [0, -2, 0],
      [0, -2, 0],
      [1, -2, 1],
      [2, -2, -1],
      [2, -2, -1],
      [5, -3, 0],
      [5, -3, -1],
      [-1, -1, -1],
      [-1, -1, -1],
    ],
    [
      [5, -1, -1],
      [5, -1, -1],
      [6, -1, 0],
      [7, -1, 0],
      [9, -1, -2],
      [9, -1, -2],
      [-1, -1, 1],
      [-1, -1, 1],
      [-1, -1, 1],
      [-1, -1, 1],
      [-1, -1, 1],
      [-1, -1, 1],
      [-1, -1, 1],
      [-1, -1, 1],
      [-4, -1, 1],
      [-5, 0, 2],
      [-6, 0, 1],
      [-7, 0, 0],
      [-8, 0, 0],
      [-9, 0, 0],
      [-10, 0, 0],
      [-11, 0, 0],
      [-12, 0, 0],
      [-13, 0, 0],
      [-14, 0, 0],
      [-15, 0, 0],
      [-16, 0, 0],
    ],
  ][g];
  const injuryStep = [
    [8, 10, 0, 1, 2, 3],
    [2, 8, 7, 7, 6, 6],
    [7, 7, 8, 9, 9, 11],
  ][g];
  const landSteps = [
    [null, null, 9, 9, 6, 6, null, 1, 1, 1, 2, 2, 2, 3, 5, 6],
    [11, 8, 2, 2, 11, 8, 8, 8, 9, 9, 10, 11, 11, 2, 2, 3],
    [8, 9, null, null, 9, 8, 8, 9, 9, 11, 1, 2, 2, 3, 4, 5],
  ][g];
  // Residual motion after removing the tracked position. Keep the take-off
  // and landing holds, then continue the 12-frame gait from the landing foot.
  const settle = [
    [
      [0, 0],
      [0, -1],
      [-1, -1],
      [-1, -1],
      [-2, 0],
      [-1, 0],
      [1, 0],
      [0, 1],
      [0, 0],
      [0, 1],
      [1, -3],
      [1, -1],
      [1, 0],
      [1, -2],
      [2, -5],
      [2, -7],
    ],
    [
      [-3, -2],
      [-1, -1],
      [-1, 0],
      [-1, 0],
      [-1, 1],
      [-1, 0],
      [-2, 0],
      [-2, -2],
      [-2, -4],
      [-1, -2],
      [-1, -1],
      [0, -1],
      [-1, 0],
      [-1, -1],
      [-1, -1],
      [0, -5],
    ],
    [
      [-1, -3],
      [-2, -3],
      [-1, 1],
      [-2, 0],
      [-3, -3],
      [-3, -2],
      [-3, -2],
      [-2, -3],
      [-2, -4],
      [-1, -3],
      [-1, 0],
      [0, -2],
      [-1, 0],
      [0, -2],
      [1, -4],
      [2, -6],
    ],
  ][g];
  const hurtSteps = g === 2 ? steps.map((_, i) => paint("walk", i, 0.94)) : steps;
  const hurtBlows = g === 1 ? { 1: paint("attack", 1) } : blows;

  const fade = [
    [0.94, 0.84, 0.56, 0.19, 0.055, 0.26, 0.5, 0.72, 0.88, 0.96],
    [0.78, 0.68, 0.23, 0.09, 0.21, 0.54, 0.68, 0.83, 0.91, 0.96],
    [0.89, 0.74, 0.38, 0.09, 0.04, 0.23, 0.45, 0.63, 0.85, 0.97],
  ][g];
  return function cel(c, a, j) {
    let image = still,
      x = 0,
      y = 0;
    if (a === 1) image = steps[j % 12];
    if (a === 2 || a === 3) {
      const k = j + (a === 3 ? beats[g] - 7 : 0);
      image = blows[Math.min(blows.length - 1, Math.max(0, k))];
    }

    if (a === 4) {
      const [pose, dx, dy] = hurt[Math.min(j, hurt.length - 1)];
      image = pose < 0 ? hurtBlows[-pose] : hurtSteps[pose];
      x = 6 * dx;
      y = 6 * dy;
      c.globalAlpha = fade[j - 5] ?? 1;
    }
    if (a === 6) image = steps[injuryStep[Math.min(j, 5)]];
    if (a === 5) {
      // No proven guard clip. A short, low-amplitude brace keeps a readable silhouette.
      const b = [0.12, 0.33, 0.66, 1, 1, 0.85, 0.58, 0.4, 0.22, 0.1][j - 9] ?? 0;
      // Draw the compressed pose at native resolution to avoid a second filter pass.
      c.scale(6 * 1.24 * density * (1 + 0.055 * b), 6 * 1.24 * density * (1 - 0.09 * b));
      drawPose(c, g, "idle", 0);
      return [0, 6 * b];
    }
    if (a === 6 && j >= 5) {
      const k = j - 5;
      c.save();
      const r = [0.57, 0.82, 0.96, 1][k] ?? 1;
      c.scale(r * density, r * density);
      c.globalAlpha = [0.52, 0.74, 0.92][k] ?? 1;
      c.drawImage(bloom, -160, -160);
      c.restore();
      if (!g && k < 16) {
        // Ink briefly pools under the bow before being absorbed into the stain.
        c.save();
        c.globalAlpha = limit((16 - k) / 7);
        c.scale(1 + Math.min(k, 10) * 0.084, 1 - Math.max(0, k - 5) * 0.04);
        c.scale(density, density);
        const pool = c.createRadialGradient(0, 5, 9, 0, 5, 65);
        pool.addColorStop(0, "#141117bb");
        pool.addColorStop(0.55, "#141117ee");
        pool.addColorStop(1, "#170d1700");
        c.fillStyle = pool;
        c.fillRect(-70, -65, 140, 140);
        c.restore();
      }
      c.globalAlpha = limit(1 - (k - [6, 0, 1][g]) / [8, 5, 4][g]);
      c.scale(0.88 + Math.min(k, 10) * 0.045, 0.82 - Math.min(k, 10) * 0.047);
    }
    if (a === 7) {
      const t = track[Math.min(j, track.length - 1)];
      x = 6 * (t[0] - (track[0][0] + end[0]) / 2);
      y = 6 * (t[1] - end[1]) - Math.max(0, j - track.length + 1) * 4;

      const last = landSteps.length - 1;
      const pose = j <= last ? landSteps[j] : (landSteps[last] + j - last) % 12;
      image = pose == null ? still : steps[pose];
      const [dx, dy] = settle[Math.min(j, last)];
      // Keep sub-step offsets in the cel. The reference camera cancels
      // the launch path but must preserve motion inside the tracking window.
      c.translate(Math.round(6 * 1.24 * density * dx), Math.round(6 * 1.24 * density * dy));
    }
    c.drawImage(image, -cell / 2, -cell / 2);
    return [x, y];
  };
}

// Extract the two broken highlights from the recording, retaining their asymmetric
// placement and timing. Exclude the second soldier's flash in the shield formation.
const flashes = ["0-impact", "1-impact", "2-impact", "0-hurt", "1-hurt", "2-hurt"].map((id, row) => {
  const start = row < 3 ? 7 : 5;
  return capture(id, "check")
    .slice(start, start + 12)
    .map(({ im }, k) => {
      const source = im.getContext("2d").getImageData(0, 0, 64, 48).data;
      const field = new Float32Array(64 * 48);
      for (let i = 0; i < field.length; i++) {
        const x = (i % 64) - 32,
          y = (i >> 6) - 24;
        if (y < -19 || Math.abs(x) > 26 || (row === 4 && x > 7) || k >= [10, 9, 8, 10, 8, 9][row]) continue;
        if (row === 3 && x > 4) continue;
        const light = Math.min(source[4 * i], source[4 * i + 1], source[4 * i + 2] + 10);
        field[i] = limit((light - 204) / 41);
      }
      // Reject isolated codec ringing along dark glyph edges.
      const raw = field.slice();
      for (let i = 65; i < field.length - 65; i++) {
        if (!raw[i]) continue;
        let sum = 0;
        for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) sum += raw[i + dy * 64 + dx];
        if (sum < 1.65) field[i] = 0;
      }
      const layer = createCanvas(336, 336),
        ctx = layer.getContext("2d");
      const data = ctx.createImageData(336, 336);
      for (let p = 0; p < data.width * data.height; p++) {
        const x = ((p % 336) + 0.5) / 6 + 3.5,
          y = (((p / 336) | 0) + 0.5) / 6 - 4.5;
        if (y < 0 || y >= 46) continue;
        const i = Math.floor(y) * 64 + Math.floor(x),
          s = x % 1,
          t = y % 1;
        const a =
          (field[i] * (1 - s) + field[i + 1] * s) * (1 - t) + (field[i + 64] * (1 - s) + field[i + 65] * s) * t;
        if (a < 0.04) continue;
        const v = 78 + 177 * limit((a - 0.23) * 3.6);
        data.data.set([v, v - 2, v - 5, 255 * limit((a - 0.04) * 4)], 4 * p);
      }
      ctx.putImageData(data, 0, 0);
      return layer;
    });
});
export function flash(c, k, row) {
  c.drawImage(flashes[row === 9 ? 5 : row][k], -168, -168);
}
