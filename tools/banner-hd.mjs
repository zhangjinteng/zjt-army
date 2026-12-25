// Offline ink drawings for the 19-frame cycle. Only PNG cells are used at runtime.
import { createCanvas } from "@napi-rs/canvas";
import { writeFileSync } from "node:fs";
import { drawBanner } from "./banner-draw.mjs";
import { poses } from "./banner-poses.mjs";
import { build } from "esbuild";
import assert from "node:assert/strict";
const module = await build({ entryPoints: ["assets/scripts/bannerMotion.ts"], write: false, format: "esm" });
const { period, columns, width, height, density } = await import(
  "data:text/javascript;base64," + Buffer.from(module.outputFiles[0].contents).toString("base64")
);
assert.equal(poses.length, period);
for (const team of ["red", "blue"]) {
  const atlas = createCanvas(columns * width * density, Math.ceil(period / columns) * height * density);
  const ctx = atlas.getContext("2d");
  ctx.scale(density, density);
  ctx.lineJoin = ctx.lineCap = "round";
  for (let frame = 0; frame < period; frame++) {
    ctx.save();
    ctx.translate((frame % columns) * width, Math.floor(frame / columns) * height);
    drawBanner(ctx, frame, team === "blue");
    ctx.restore();
  }
  writeFileSync("web/art/banner/" + team + "-hd.png", atlas.toBuffer("image/png"));
}
