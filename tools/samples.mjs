import { readFileSync } from "node:fs";
import { createCanvas } from "@napi-rs/canvas";
const root = new URL("./samples/", import.meta.url);
export const windows = JSON.parse(readFileSync(new URL("index.json", root)));
export const scale = 6; // design units per capture pixel
export function capture(id, kind) {
  const raw = readFileSync(new URL(id + "-" + kind + ".bgr", root));
  return Array.from({ length: windows[id].length }, (_, f) => {
    const im = createCanvas(64, 48),
      ctx = im.getContext("2d"),
      data = ctx.createImageData(64, 48);
    const mask = new Float32Array(64 * 48);
    for (let i = 0; i < mask.length; i++) {
      const j = (f * 64 * 48 + i) * 3,
        b = raw[j],
        g = raw[j + 1],
        r = raw[j + 2];
      data.data.set([r, g, b, 255], i * 4);
      let x = (i % 64) - 32,
        y = Math.floor(i / 64) - 24;
      const walk = id.endsWith("walk"),
        bow = id[0] === "0",
        sword = id[0] === "2";
      // Fixed gates exclude neighbours, ground shadows and incoming projectiles.
      if (walk && (Math.abs(x) > (bow ? 10 : 11) || Math.abs(y) > 17)) continue;
      if (!walk && bow && (x < -9 || x > 12 || y < -14 || y > 15)) continue;
      if (!walk && sword && (x < -15 || x > 23 || y > 10 || y < -18)) continue;
      mask[i] = Math.min(1, Math.max(0, (170 - (g * 2 + r + b) * 0.25) / 144));
    }
    if (kind === "fit" && id === "0-attack") {
      // Exclude the separately rendered arrow head and nock above the bow.
      if (f === 8) mask.fill(0, 0, 13 * 64);
      if (f === 12) mask.fill(0, 10 * 64, 10 * 64 + 33);
    }
    ctx.putImageData(data, 0, 0);
    return { im, mask };
  });
}
export function raster(mask, d = 1.24, stain = false) {
  // Smooth compressed edges in the calibration stencil without filtering the scoring mask.
  const raw = mask;
  mask = raw.slice();
  for (let j = 65; j < raw.length - 65; j++) {
    mask[j] = raw[j] * 0.6 + (raw[j - 1] + raw[j + 1] + raw[j - 64] + raw[j + 64]) * 0.1;
  }
  const pic = createCanvas(320, 320),
    c = pic.getContext("2d"),
    rgba = c.createImageData(320, 320);
  for (let i = 0; i < 320 * 320; i++) {
    const x = ((i % 320) - 159.5) / (scale * d) + 31.5,
      y = (Math.floor(i / 320) - 159.5) / (scale * d) + 23.5;
    const k = Math.floor(x) + 64 * Math.floor(y),
      s = x % 1,
      t = y % 1;
    const ink =
      (mask[k] * (1 - s) + mask[k + 1] * s) * (1 - t) + (mask[k + 64] * (1 - s) + mask[k + 65] * s) * t;
    rgba.data.set([23, 28, 27, 255 * (stain ? ink : Math.min(1, Math.max(0, (ink - 0.118) * 1.48)))], i * 4);
  }
  c.putImageData(rgba, 0, 0);
  return pic;
}
