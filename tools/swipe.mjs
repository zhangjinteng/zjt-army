import { createCanvas } from "@napi-rs/canvas";
import { writeFileSync } from "node:fs";

let state = 813;
const random = () => (state = Math.imul(48271, state) >>> 0) / 4294967296;
const canvas = createCanvas(1500, 250),
  c = canvas.getContext("2d");
for (let i = 0; i < 1800; i++) {
  const y = 20 + random() * 210,
    edge = Math.abs(y - 125) / 105;
  const l = 12 + random() * 117 + edge * 65,
    r = 1490 - random() * 115 - edge * 60;
  c.beginPath();
  c.moveTo(l, y + random() * 6);
  c.quadraticCurveTo(750, y - 7 + Math.sin(y / 15) * 3, r, y + random() * 3);
  c.lineWidth = 1 + random() * 5;
  c.globalAlpha = 0.3 + random() * 0.7;
  c.stroke();
}
for (let i = 0; i < 220; i++) {
  const x = random() * 1450 + 25,
    y = random() < 0.5 ? random() * 24 : 225 + random() * 21;
  c.globalAlpha = random() * 0.5;
  c.fillRect(x, y, random() * 60, random() * 3);
}
writeFileSync("web/art/swipe.png", canvas.toBuffer("image/png"));
