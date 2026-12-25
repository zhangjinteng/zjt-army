import { build } from "esbuild";
import { createCanvas, Image } from "@napi-rs/canvas";
import { readFileSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";
await build({
  stdin: {
    contents:
      "export * from './assets/scripts/review';export * from './assets/scripts/banner';export * from './assets/scripts/bannerMotion';export * from './assets/scripts/arena';export * from './assets/scripts/frames';export * from './assets/scripts/motion'",
    resolveDir: process.cwd(),
  },
  outfile: "temp/test.mjs",
  bundle: true,
  format: "esm",
  platform: "node",
});
const { Frames, Arena, counts, ids, cell, flight, release, beats } = await import("../temp/test.mjs");
process.chdir("web");
globalThis.Image = Image;
globalThis.fetch = async (file) => ({
  ok: true,
  text: () => readFileSync(file.split("?")[0], "utf8"),
  json: () => JSON.parse(readFileSync(file.split("?")[0], "utf8")),
});
const sprites = new Frames();
await sprites.load();
const cv = createCanvas(336, 151),
  c = cv.getContext("2d"),
  scene = new Arena(c, sprites);
assert.equal(cell, 640);
assert.equal(flight.length, beats[0] - release + 1);
assert(flight.every(([, y], i) => !i || y < flight[i - 1][1]));
const bodyCanvas = createCanvas(cell, cell),
  body = bodyCanvas.getContext("2d");
function coverage(sheet, x, y, sharp) {
  body.clearRect(0, 0, cell, cell);
  body.drawImage(sheet, x, y, cell, cell, 0, 0, cell, cell);
  const data = body.getImageData(0, 0, cell, cell).data;
  let mass = 0,
    opaque = 0,
    soft = 0;
  for (let i = 3; i < data.length; i += 4) {
    const a = data[i];
    if (!a) continue;
    const pixel = (i - 3) / 4;
    assert(
      pixel % cell > 0 && pixel % cell < cell - 1 && pixel >= cell && pixel < cell * (cell - 1),
      "cropped cel",
    );
    mass += a;
    if (a > 243) opaque++;
    else if (a > 12) soft++;
  }
  if (sharp) assert(opaque > 8000 && soft / opaque < 0.13, "soft ink edge " + soft / opaque);
  return mass;
}
let cases = 0,
  ticks = 0;
for (let g = 0; g < 3; g++)
  for (let a = 0; a < ids.length; a++) {
    sprites.sheet = await sprites.loadSheet(g, a);
    const n = counts[a];
    const { width: w, height: h } = sprites.sheet;
    assert(w % cell === 0 && h % cell === 0 && w <= 4096 && h <= 4096);
    const checked = new Map();
    const masses = Array.from({ length: n }, (_, f) => {
      const { x, y } = sprites.crop(g, a, f);
      assert(x >= 0 && y >= 0 && x + cell <= w && y + cell <= h);
      const key = y * w + x;
      if (!checked.has(key)) checked.set(key, coverage(sprites.sheet, x, y, a !== 4 && a !== 6));
      return checked.get(key);
    });
    if (a === 1) assert(checked.size === 12);
    if (a === 2) assert(checked.size >= 10);
    assert(
      masses.every((m) => m > 0),
      "empty cel",
    );
    if (a === 4) {
      assert(Math.min(...masses.slice(8, 10)) < masses[0] * 0.15);
      assert(masses[15] > masses[0] * 0.6 && checked.size >= 12);
      assert(sprites.position(g, a, 0).x !== 0);
      assert(masses[16] > masses[9] * 4);
    }
    if (a === 6) assert(masses[40] > 0 && masses[40] === masses[41]);
    for (let f = 0; f < n; f++) {
      const p = sprites.position(g, a, f);
      assert(Number.isFinite(p.x) && Number.isFinite(p.y));
      scene.draw(g, a, f, false);
      scene.draw(g, a, f, true);
      if (a === 7) assert(p.y >= -220 && p.y <= 118, "entrance out of view");
      ticks++;
    }
    scene.draw(g, a, Math.floor(n / 2), true);
    cases++;
  }
assert.equal(ticks, 927);
console.log("Verified", cases, "unit/action clips,", ticks, "frame draws and formation views.");
const { Standard, period, width, height, density, columns } = await import("../temp/test.mjs");
const flag = new Standard();
await flag.load();
assert.equal(flag.count, 19);
const tile = createCanvas(width * density, height * density),
  ctx = tile.getContext("2d");
for (const blue of [false, true]) {
  flag.blue = blue;
  const sheet = flag.images[Number(blue)];
  assert.equal(sheet.width, tile.width * columns);
  assert.equal(sheet.height, tile.height * Math.ceil(period / columns));
  for (let i = 0; i < period; i++) {
    flag.thumbnail(ctx, i);
    const data = ctx.getImageData(0, 0, tile.width, tile.height).data;
    let solid = 0;
    for (let j = 3; j < data.length; j += 4) {
      if (!data[j]) continue;
      const pixel = (j - 3) / 4;
      assert(
        pixel % tile.width > 0 &&
          pixel % tile.width < tile.width - 1 &&
          pixel >= tile.width &&
          pixel < tile.width * (tile.height - 1),
        "clipped " + i,
      );
      solid++;
    }
    assert(solid > 40000);
    flag.reference = false;
    flag.draw(c, sprites.plate, i, false);
    flag.reference = true;
    flag.draw(c, sprites.plate, i, false);
  }
}
flag.reference = false;
flag.travel = true;
assert.equal(flag.count, 76);
for (let f = 0; f < flag.count; f++) flag.draw(c, sprites.plate, f, false);
console.log("Verified both HD sheets, 38 transparent cell boundaries, reference mode and 76 patrol frames.");

const { Review } = await import("../temp/test.mjs");
const review = new Review();
await review.load();
let reviewed = 0,
  scored = 0;
for (let g = 0; g < 3; g++)
  for (let a = 0; a < ids.length; a++) {
    assert.equal(review.supports(g, a), a !== 5);
    if (a === 5) continue;
    sprites.sheet = await sprites.loadSheet(g, a);
    const frames = review.report.byFrame[g + "-" + ids[a]];
    const length = review.length(g, a);
    const info = review.report.windows[g + "-" + ids[a]];
    assert.equal(frames.length, info.fit ? length : 0);
    assert(
      length <= counts[a] && length * 64 <= review.refs.width && (info.row + 1) * 48 <= review.refs.height,
    );
    for (let f = 0; f < length; f++) {
      if (frames[f] != null) {
        assert(Number.isFinite(frames[f]) && frames[f] > 0 && frames[f] <= 100);
        scored++;
      }
      review.draw(c, sprites, g, a, f);
      reviewed++;
    }
  }
assert.equal(reviewed, 425);
assert.equal(scored, 80);
console.log("Verified", reviewed, "comparison frames,", scored, "with silhouette measurements.");
