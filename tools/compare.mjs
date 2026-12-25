import { build } from "esbuild";
import { createCanvas, Image } from "@napi-rs/canvas";
import { readFileSync, writeFileSync } from "node:fs";
import { capture, windows, scale } from "./samples.mjs";

await build({
  stdin: {
    contents: "export * from './assets/scripts/frames';export * from './assets/scripts/motion'",
    resolveDir: process.cwd(),
  },
  outfile: "temp/compare.mjs",
  bundle: true,
  format: "esm",
  platform: "node",
});
const { Frames, ids, actions } = await import("../temp/compare.mjs");
process.chdir("web");
globalThis.Image = Image;
globalThis.fetch = async (file) => ({ json: () => JSON.parse(readFileSync(file, "utf8")) });
const sprites = new Frames();
await sprites.load();
// Centre each alpha silhouette independently, retaining the recorded scale and pose.
function centre(a) {
  let X = 0,
    Y = 0,
    S = 0;
  for (let i = 0; i < a.length; i++) {
    X += a[i] * (i % 64);
    Y += a[i] * (i >> 6);
    S += a[i];
  }
  if (!S) throw Error("empty frame");
  X = 32 - X / S;
  Y = 24 - Y / S;
  const m = new Float32Array(64 * 48);
  for (let i = 0; i < a.length; i++)
    if (a[i]) {
      const x = (i % 64) + X,
        y = (i >> 6) + Y,
        k = Math.floor(y) * 64 + Math.floor(x),
        s = x % 1,
        t = y % 1;
      m[k] += a[i] * (1 - s) * (1 - t);
      m[k + 1] += a[i] * s * (1 - t);
      m[k + 64] += a[i] * (1 - s) * t;
      m[k + 65] += a[i] * s * t;
    }
  return m;
}
function overlap(a, b) {
  let inter = 0,
    union = 0;
  for (let i = 0; i < a.length; i++) {
    inter += Math.min(a[i], b[i]);
    union += Math.max(a[i], b[i]);
  }
  return +((100 * inter) / union).toFixed(2);
}
const cv = createCanvas(384, 288),
  ctx = cv.getContext("2d");
const byFrame = {},
  fixedByFrame = {},
  rows = [],
  sheet = createCanvas(
    64 * Math.max(...Object.values(windows).map((v) => v.length)),
    48 * Object.keys(windows).length,
  );
const csv = ["字兵,动作,原片帧号（从0开始）,秒,居中字形重合度(%),原位重合度(%),备注"];
for (const [id, info] of Object.entries(windows)) {
  const g = Number(id[0]),
    a = ids.indexOf(id.slice(2));
  const row = info.row,
    values = (byFrame[id] = []),
    fixed = (fixedByFrame[id] = []);
  sprites.sheet = await sprites.loadSheet(g, a);
  for (const [f, { im, mask }] of capture(id, "check").entries()) {
    sheet.getContext("2d").drawImage(im, 64 * f, 48 * row);
    const frame = info.start + f;
    if (info.fit) {
      ctx.resetTransform();
      ctx.clearRect(0, 0, 384, 288);
      ctx.translate(192, 144);
      const p = sprites.body(ctx, g, a, f);
      const data = ctx.getImageData(Math.round(p.x), Math.round(p.y), 384, 288).data;
      const small = new Float32Array(64 * 48);
      for (let i = 0; i < data.length / 4; i++)
        small[Math.floor((i % 384) / scale) + 64 * Math.floor(i / (384 * scale))] +=
          data[i * 4 + 3] / (255 * 36);

      const score = overlap(centre(mask), centre(small));
      values.push(score);
      // Also preserve the crop origin to catch phase drift and small pose offsets.
      fixed.push(overlap(mask, small));
      rows.push(score);
    }
    csv.push(
      [
        "弓盾刀"[g],
        actions[a],
        frame,
        (frame / 30).toFixed(3),
        values[f] ?? "",
        fixed[f] ?? "",
        info.fit ? "同片段重建，居中对齐" : info.note,
      ].join(","),
    );
  }
}
const mean = +(rows.reduce((s, n) => s + n, 0) / rows.length).toFixed(2);
console.log(rows.length, "scored frames, average", mean);
writeFileSync("art/review.png", sheet.toBuffer("image/png"));
writeFileSync("art/review.json", JSON.stringify({ windows, byFrame, fixedByFrame, mean }));
writeFileSync("../tools/samples/frames.csv", "\uFEFF" + csv.join("\r\n"));
