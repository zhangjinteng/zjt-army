import { drawBanner } from "./banner-draw.mjs";
import { createCanvas } from "@napi-rs/canvas";
import { writeFileSync } from "node:fs";
import { drawPose } from "./troops-hd.mjs";

// Six troop strips and four HD running strips (team x facing).
const canvas = createCanvas(19 * 128, 12 * 128 + 4 * 168),
  c = canvas.getContext("2d");
for (let team = 0; team < 2; team++) {
  for (let kind = 0; kind < 3; kind++) {
    for (let f = 0; f < 13 + [24, 17, 20][kind]; f++) {
      c.save();
      const x = (f % 19) * 128,
        y = ((team * 3 + kind) * 2 + Math.floor(f / 19)) * 128;
      c.beginPath();
      c.rect(x, y, 128, 128);
      c.clip();
      c.translate(x + 64, y + 64);
      c.scale(2.5, 2.5);
      drawPose(
        c,
        kind,
        f === 0 ? "idle" : f <= 12 ? "walk" : "attack",
        f === 0 ? 0 : f <= 12 ? f - 1 : f - 13,
        team ? "#c92f38" : "#100d10",
      );
      c.restore();
    }
  }
  for (let facing = 0; facing < 2; facing++) {
    const row = team * 2 + facing;
    for (let frame = 0; frame < 19; frame++) {
      c.save();
      c.translate(128 * (frame + facing), 1536 + row * 168);
      c.scale(((facing ? -1 : 1) * 128) / 80, 168 / 108);
      c.lineJoin = c.lineCap = "round";
      drawBanner(c, frame, team === 1, undefined, undefined, facing === 1);
      c.restore();
    }
  }
}
writeFileSync("web/art/field.png", canvas.toBuffer("image/png"));
