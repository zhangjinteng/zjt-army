// A layered ink wash panorama. Seeded so all five takes have the same ground.
import { createCanvas } from "@napi-rs/canvas";
import { writeFileSync } from "node:fs";
let seed = 5419;
const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296,
  between = (a, b) => a + rand() * (b - a);
const paper = createCanvas(320, 320),
  p = paper.getContext("2d");
let dat = p.createImageData(320, 320);
for (let j = 0; j < dat.data.length; j += 4) {
  let f = rand() * 255;
  dat.data.set([f, f, f, 24], j);
}
p.putImageData(dat, 0, 0);
p.strokeStyle = "#805d3124";
p.lineWidth = 0.38;
for (let i = 0; i < 1100; i++) {
  let x = rand() * 320,
    y = rand() * 320;
  p.beginPath();
  p.moveTo(x, y);
  p.lineTo(x + between(-4, 4), y + between(-2, 2));
  p.stroke();
}
writeFileSync("web/art/paper.png", paper.toBuffer("image/png"));
const pic = createCanvas(2240, 1008),
  c = pic.getContext("2d");
c.scale(2, 2);
const dot = (x, y, w, h, col, r = 0) => {
  c.beginPath();
  c.ellipse(x, y, w, h, r, 0, Math.PI * 2);
  c.fillStyle = col;
  c.fill();
};
function path(ps, col, w = 0) {
  c.beginPath();
  for (const [x, y] of ps) c.lineTo(x, y);
  if (w) {
    c.strokeStyle = col;
    c.lineWidth = w;
    c.stroke();
  } else {
    c.fillStyle = col;
    c.fill();
  }
}
function wash(y, h, a, b) {
  let f = c.createLinearGradient(0, y, 0, h);
  f.addColorStop(0, a);
  f.addColorStop(1, b);
  return f;
}
c.fillStyle = wash(0, 504, "#ede4ce", "#fff7e6");
c.fillRect(0, 0, 1120, 504);
dot(716, 102, 48, 48, "#c44b35da");
for (let i = 0; i < 200; i++)
  dot(between(555, 915), between(93, 153), between(8, 93), rand() * 1.7, "#fcf2dd1a");
function pine(x, y, s, col) {
  c.save();
  c.translate(x, y);
  c.scale(s, s);
  const bend = between(-6, 6);
  path(
    [
      [-1, 0],
      [bend, -39],
      [1, 0],
    ],
    col,
  );
  for (let i = 0; i < 9; i++) {
    let h = -37 + i * 3.7,
      x = bend * (-h / 39),
      r = 2 + i * 0.76;
    for (let sign of [-1, 1]) {
      const tip = x + sign * r * between(0.55, 1.4);
      path(
        [
          [x, h - 2],
          [tip, h + 3],
          [x, h],
        ],
        col,
      );
      for (let j = 0; j < 9; j++)
        dot(between(x, tip), h + between(-1, 4), between(0.5, 1.8), rand() * 1.2, col);
    }
  }
  c.restore();
}
function mountains(pts, top, bottom, col, density) {
  const rough = (x, y, x1, y1, amp) => {
    if (x1 - x < 2) return [[x, y]];
    const m = (x + x1) / 2,
      n = (y + y1) / 2 + between(-amp, amp);
    return rough(x, y, m, n, amp * 0.64).concat(rough(m, n, x1, y1, amp * 0.64));
  };
  let ridge = [];
  for (let i = 1; i < pts.length; i++)
    ridge.push(...rough(...pts[i - 1], ...pts[i], Math.abs(pts[i][0] - pts[i - 1][0]) * 0.16));
  let edge = [...ridge, [1121, bottom], [-1, bottom]];
  path(edge, wash(top, bottom, col + "ce", col + "00"));
  c.save();
  c.clip();
  for (let [x, y] of ridge) {
    if (rand() > 0.7) continue;
    const l = between(7, 112),
      dir = between(-0.9, 0.4);
    let ps = [[x, y]];
    for (let k = 0; k < l; k += 3) ps.push([x + dir * k + between(-3, 3), y + k]);
    path(ps, wash(y, y + l, col + "31", col + "00"), rand() * 6);
    dot(x, y + rand() * 27, rand() * 9, rand() * 23, col + "0c", rand());
  }
  c.restore();
  for (let [x, y] of ridge)
    if (rand() < density) pine(x, y + 2, between(0.06, 0.5) * density * 5, col + "93");
}
mountains(
  [
    [-1, 71],
    [144, 137],
    [260, 84],
    [299, 132],
    [391, 72],
    [453, 136],
    [534, 108],
    [625, 171],
    [681, 161],
    [767, 142],
    [832, 87],
    [866, 124],
    [998, 53],
    [1123, 88],
  ],
  60,
  232,
  "#9da9a0",
  0.02,
);
mountains(
  [
    [-1, 115],
    [105, 78],
    [152, 125],
    [202, 109],
    [273, 174],
    [329, 155],
    [402, 182],
    [514, 161],
    [560, 193],
    [723, 191],
    [798, 117],
    [840, 154],
    [958, 94],
    [1123, 85],
  ],
  96,
  253,
  "#778e88",
  0.08,
);
mountains(
  [
    [-1, 83],
    [75, 104],
    [115, 160],
    [158, 139],
    [250, 196],
    [310, 192],
    [400, 223],
    [500, 246],
    [714, 233],
    [831, 205],
    [950, 152],
    [1006, 107],
    [1055, 133],
    [1121, 104],
  ],
  101,
  286,
  "#496961",
  0.13,
);
function pagoda(x, y, s, col) {
  c.save();
  c.translate(x, y);
  c.scale(s, s);
  path(
    [
      [-1, -70],
      [0, -96],
      [2, -68],
    ],
    col,
  );
  for (let j = 0; j < 4; j++) {
    let w = 17 + j * 3,
      z = -57 + j * 14;
    path(
      [
        [-w, z + 1],
        [-w + 3, z + 5],
        [-w + 6, z + 18],
        [w - 6, z + 18],
        [w - 3, z + 4],
        [w, z + 1],
      ],
      col,
    );
    path(
      [
        [-w - 7, z - 5],
        [-w, z],
        [-7, z - 6],
        [0, z - 17],
        [7, z - 6],
        [w, z],
        [w + 7, z - 5],
        [w, z + 4],
        [0, z + 3],
        [-w, z + 4],
      ],
      col,
    );
    for (let k = -1; k <= 1; k++)
      path(
        [
          [k * 6 - 1, z + 5],
          [k * 6, z + 10],
        ],
        "#ecdec884",
        1.6,
      );
  }
  c.restore();
}
pagoda(892, 185, 0.81, "#4e625ce0");
for (let y = 190; y < 284; y += 2) dot(rand() * 1120, y, rand() * 230, rand() * 4, "#fff8ec2d");
mountains(
  [
    [-1, 143],
    [113, 165],
    [170, 210],
    [238, 222],
    [301, 245],
    [409, 279],
    [606, 297],
    [770, 246],
    [853, 206],
    [895, 182],
    [945, 211],
    [1047, 169],
    [1121, 155],
  ],
  168,
  303,
  "#405b54",
  0.15,
);
for (let i = 0; i < 125; i++) {
  let x = rand() * 1120;
  pine(x, 275 - Math.pow(Math.abs(x - 560) / 560, 2) * 78, rand() * 0.8, "#445e5452");
}
c.fillStyle = wash(216, 300, "#faf2e000", "#f4ecda");
c.fillRect(0, 216, 1120, 290);
c.fillStyle = wash(271, 504, "#d2c3ac19", "#ba9e7535");
c.fillRect(0, 271, 1120, 240);
for (let i = 0; i < 870; i++) {
  let x = rand() * 1120,
    y = between(278, 504);
  dot(
    x,
    y,
    rand() * rand() * 70,
    rand() ** 2 * 2.4,
    rand() > 0.54 ? "#fffaeb59" : "#7457370d",
    between(-0.023, 0.023),
  );
}
for (let i = 0; i < 4000; i++) {
  let x = rand() * 1120,
    y = between(266, 504);
  dot(x, y, rand() ** 4 * 3.1, 0.22 + rand() * 0.47, "#694f3931");
}
function banner(x, y, s, flip, col) {
  c.save();
  c.translate(x, y);
  c.scale(s * flip, s);
  path(
    [
      [-2, 1],
      [-1, -160],
      [1, -160],
      [2, 2],
    ],
    "#443d34",
  );
  path(
    [
      [0, -178],
      [-4, -159],
      [4, -159],
    ],
    "#574a35",
  );
  path(
    [
      [0, -153],
      [10, -155],
      [44, -146],
      [63, -147],
      [91, -155],
      [76, -141],
      [32, -139],
      [0, -144],
    ],
    col,
  );
  path(
    [
      [0, -143],
      [26, -143],
      [54, -137],
      [81, -141],
      [68, -128],
      [49, -125],
      [59, -124],
      [82, -130],
      [68, -117],
      [45, -110],
      [77, -115],
      [52, -100],
      [21, -102],
      [0, -98],
    ],
    col,
  );
  path(
    [
      [0, -107],
      [15, -111],
      [27, -109],
      [52, -106],
    ],
    "#ede0accc",
    1.4,
  );
  path(
    [
      [4, -141],
      [5, -101],
    ],
    "#362a2844",
    1.9,
  );
  c.restore();
}
for (const side of [0, 1]) {
  c.save();
  if (side) {
    c.translate(1120, 0);
    c.scale(-1, 1);
  }
  for (let i = 0; i < 18; i++) pine(rand() * 165, between(253, 284), between(0.48, 2.16), "#344a4342");
  for (let i = 0; i < 5; i++)
    banner(30 + i * 30, 288 - rand() * 10, between(0.27, 0.53), 1, side ? "#93423180" : "#253d3d87");
  for (let i = 0; i < 68; i++) {
    let x = rand() * 228;
    dot(x, 281 + rand() * 10 - x / 23, rand() * 35, rand() * 4, "#3f403624");
  }
  for (let i = 0; i < 125; i++) {
    let x = rand() ** 2 * 264,
      y = 280 + rand() ** 1.8 * 224,
      d = (y - 223) / 280;
    let f = between(2, 20) * d;
    for (let j = 0; j < 5; j++)
      path(
        [
          [x, y],
          [x + between(-f * 0.7, f * 0.7), y - f * rand()],
        ],
        "#574d366e",
        d,
      );
  }
  banner(52, 304, 1.03, 1, side ? "#aa392af1" : "#263937ee");
  banner(16, 300, 0.77, 1, side ? "#843728ce" : "#283c3ec9");
  for (let i = 0; i < 44; i++) {
    let x = rand() ** 2 * 192,
      y = between(445, 510) + x / 6;
    dot(x, y, rand() * 28, rand() * 11, "#35443c33", -0.12);
    for (let j = 0; j < 10; j++)
      path(
        [
          [x, y],
          [x + between(-17, 17), y - rand() * 35],
          [x + 1.4, y + 1],
        ],
        "#283c32a3",
      );
  }
  c.restore();
}
let pixels = c.getImageData(0, 0, 2240, 1008);
for (let i = 0; i < pixels.data.length; i += 4) {
  let n = (rand() + rand() - 1) * 13;
  for (let k = 0; k < 3; k++) pixels.data[i + k] += n;
}
c.putImageData(pixels, 0, 0);
writeFileSync("web/art/valley.jpg", pic.toBuffer("image/jpeg", 92));
