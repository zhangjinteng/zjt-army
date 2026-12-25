import { createHash } from "node:crypto";
import { createCanvas } from "@napi-rs/canvas";
import { writeFileSync as save, readFileSync as read, copyFileSync as cp } from "node:fs";
import { unit, flash } from "./cels.mjs";
import { drawPose } from "./troops-hd.mjs";
import { build } from "esbuild";
await build({
  entryPoints: ["assets/scripts/motion.ts"],
  outbase: ".",
  outdir: "temp/bake",
  format: "esm",
  outExtension: { ".js": ".mjs" },
  bundle: true,
});
const { counts, ids, beats, cell, red } = await import("../temp/bake/assets/scripts/motion.mjs");
const dir = "web/art/",
  offsets = {},
  atlas = {};
const targets = createCanvas(cell * 2, cell);
for (let g = 0; g < 3; g++) {
  const cel = unit(g, beats, cell);
  for (const [a, name] of ids.entries()) {
    const key = g + "-" + name;
    const tile = createCanvas(cell, cell),
      ctx = tile.getContext("2d");
    const frames = [],
      tiles = [],
      cache = new Map();
    // Only identical frame art shares a cell. The 30 Hz timeline and world
    // offsets are kept separately, including all held frames and repeat steps.
    offsets[key] = Array.from({ length: counts[a] }, (_, f) => {
      ctx.clearRect(0, 0, cell, cell);
      ctx.save();
      ctx.translate(cell / 2, cell / 2);
      const pos = cel(ctx, a, f);
      ctx.restore();
      const raw = tile.data();
      const hash = createHash("sha256").update(raw).digest("hex");
      if (!cache.has(hash)) {
        cache.set(hash, tiles.length);
        const copy = createCanvas(cell, cell);
        copy.getContext("2d").drawImage(tile, 0, 0);
        tiles.push(copy);
      }
      frames.push(cache.get(hash));
      return pos;
    });
    const columns = Math.ceil(Math.sqrt(tiles.length));
    if (columns > 6) throw Error("Oversize atlas " + key);
    const sheet = createCanvas(columns * cell, cell * Math.ceil(tiles.length / columns)),
      c = sheet.getContext("2d");
    tiles.forEach((tile, i) => c.drawImage(tile, (i % columns) * cell, Math.floor(i / columns) * cell));
    atlas[key] = { columns, frames };
    save(dir + key + ".png", sheet.toBuffer("image/png"));
  }
  const icon = createCanvas(320, 320),
    cx = icon.getContext("2d");
  cx.translate(160, 160);
  cx.scale(10, 10);
  drawPose(cx, g, "idle", 0);
  save(dir + "ink" + g + ".png", icon.toBuffer("image/png"));
  if (g !== 0) {
    const t = targets.getContext("2d");
    t.save();
    t.translate((g - 0.5) * cell, cell / 2);
    t.scale(cell / 40, cell / 40);
    drawPose(t, g, "idle", 0, red);
    t.restore();
  }
}
save(dir + "targets.png", targets.toBuffer("image/png"));
save(dir + "atlas.json", JSON.stringify(atlas));
save(dir + "offsets.json", JSON.stringify(offsets));
// Effects are sampled once per source frame. Each row is one complete contact sequence.
const effects = createCanvas(12 * 336, 10 * 336),
  fx = effects.getContext("2d");
for (let row = 0; row < 10; row++)
  for (let k = 0; k < 12; k++) {
    fx.save();
    fx.translate(k * 336 + 168, row * 336 + 168);
    if (row < 6 || row === 9) flash(fx, k, row);
    if (row !== 9) {
      const number = [6, 11, 6, 9, 13, 9, 9, 13, 13][row];
      const size = [0.48, 0.93, 1.08, 1.06, 1, 0.95, 0.88, 0.78, 0.66, 0.52, 0.37, 0.21][k];
      fx.translate([42, 43, 45, 9, 42, 64, 1, 0, 54][row] + k * 2, -99 - Math.min(k, 6) * 4);
      fx.scale(size, size);
      fx.font = "900 55px sans-serif";
      fx.textAlign = "center";
      fx.textBaseline = "middle";
      fx.lineJoin = "round";
      fx.strokeStyle = "#231d16";
      fx.lineWidth = 12;
      fx.strokeText(String(number), 0, 0);
      fx.fillStyle = "#fadb40";
      fx.fillText(String(number), 0, 0);
    }
    fx.restore();
  }
save(dir + "contact.png", effects.toBuffer("image/png"));

const font = "node_modules/@fontsource/ma-shan-zheng/";
const charset = [..."字兵演武墨阵场弓盾刀预览台行走待机攻击命中受格挡亡出三法同屏"];
const css = read(font + "400.css", "utf8")
  .match(/@font-face\s*{[^}]*}/g)
  .filter((rule) =>
    charset.some((ch) =>
      rule.match(/U\+[0-9a-f-]+/gi)?.some((range) => {
        const [l, r = l] = range
          .slice(2)
          .split("-")
          .map((k) => parseInt(k, 16));
        return ch.codePointAt(0) >= l && ch.codePointAt(0) <= r;
      }),
    ),
  )
  .map((rule) => {
    const file = rule.match(/(ma-shan-zheng-[\w-]+.woff2)/)[1];
    cp(font + "files/" + file, "web/font/" + file);
    return rule
      .replace(/src:.+;/, "src: url(./" + file + ') format("woff2");')
      .replaceAll("Ma Shan Zheng", "Brush");
  });
save("web/font/brush.css", css.join("\n"));
cp(font + "LICENSE", "web/font/LICENSE.txt");
console.log("Baked", counts.reduce((a, b) => a + b) * 3, "frames", css.length, "font subsets");
