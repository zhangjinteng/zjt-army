// Bake the supplied 30 Hz capture once. Only the two transparent sprite tracks
// are shipped. The game never loads the MP4 or plays back a recorded board.
import { execFileSync } from "node:child_process";
import { createCanvas } from "@napi-rs/canvas";
import { writeFileSync } from "node:fs";

const width = 160,
  height = 144,
  cols = 16,
  count = 151;
const frames = execFileSync(
  "python3",
  [
    "-c",
    `
import cv2, os, sys
v = cv2.VideoCapture(os.environ["MP"])
assert v.isOpened() and abs(v.get(5)-30)<0.01
for n in range(256):
    ok, frame = v.read()
    assert ok and frame.shape == (960,432,3)
    if n >= 105:
        for ground in (507,333):
            sys.stdout.buffer.write(frame[ground-127:ground+17,136:296,::-1].tobytes())
`,
  ],
  { maxBuffer: 24 * 1024 * 1024 },
);
const canvas = createCanvas(
  width * cols,
  height * Math.ceil((2 * count) / cols),
);
const ctx = canvas.getContext("2d");
const cel = ctx.createImageData(width, height);
const clamp = (x) => Math.max(0, Math.min(1, x));
for (let k = 0; k < 2 * count; k++) {
  const rgb = frames.subarray(k * width * height * 3);
  // Measure the parchment separately for each side, including compression drift.
  const paper = [0, 1, 2].map((ch) => {
    let sum = 0;
    for (let y = 0; y < height; y++)
      sum +=
        rgb[3 * (y * width + 3) + ch] + rgb[3 * (y * width + width - 4) + ch];
    return sum / (2 * height);
  });
  for (let p = 0; p < width * height; p++) {
    const r = rgb[3 * p],
      g = rgb[3 * p + 1],
      b = rgb[3 * p + 2];
    const dr = r - paper[0],
      dg = g - paper[1],
      db = b - paper[2];
    const delta = Math.max(Math.abs(dr), Math.abs(dg), Math.abs(db));
    const chroma = Math.max(dr, dg, db) - Math.min(dr, dg, db);
    // Preserve translucent shadows and warm sparks; unmix paper at the edges.
    const edge = clamp((delta - 12) / 16);
    const alpha = edge * clamp(Math.max(chroma / 42, dg / 36, -dg / 173));
    cel.data[p * 4 + 3] = 255 * alpha;
    for (let ch = 0; ch < 3; ch++)
      cel.data[p * 4 + ch] = alpha
        ? paper[ch] + (rgb[3 * p + ch] - paper[ch]) / alpha
        : 0;
  }
  ctx.putImageData(cel, (k % cols) * width, Math.floor(k / cols) * height);
}
writeFileSync("web/art/banner/intro.png", canvas.toBuffer("image/png"));
