import { Battle, FX, Point, returnTime } from "./Battle";

type C = CanvasRenderingContext2D;
const tau = Math.PI * 2, ink = "#30242a", sun = "#ffd76c";
const serif = '"Songti SC", "STSong", "SimSun", serif';

function dot(c: C, x: number, y: number, r: number, fill: string) {
  c.beginPath();
  c.arc(x, y, r, 0, tau);
  c.fillStyle = fill;
  c.fill();
}

// Small status impression in the gap between the flags. No pointer or input gating.
export function opening(c: C, b: Battle, wide: boolean) {
  const seconds = Math.max(0, Math.ceil(returnTime - b.time));
  const progress = seconds ? b.time / returnTime :
    Math.min(1, b.boards[0].reduce((m, card) => Math.max(m, card?.charge || 0), 0) / b.config.rules.fullCharge);
  if (!seconds && !progress) return;
  c.save();
  c.translate(wide ? 450 : 216, wide ? 327 : 366);
  c.globalAlpha = Math.min(1, (b.time + 0.02) * 4, Math.max(0, (18 - b.time) * 3));
  // Tapered ends, with a fine broken dry-brush edge.
  c.fillStyle = "#3a2b26ee";
  c.beginPath();
  c.moveTo(-85, -14);
  c.lineTo(68, -16); c.lineTo(84, -13); c.lineTo(77, -8);
  c.lineTo(87, -5); c.lineTo(82, 2); c.lineTo(85, 12); c.lineTo(64, 15);
  c.lineTo(-78, 16); c.lineTo(-85, 10); c.lineTo(-80, 4); c.lineTo(-88, 1);
  c.lineTo(-81, -3); c.fill();
  c.fillRect(-68, -17, 89, 0.9); c.fillRect(-10, 16, 84, 1);
  c.lineWidth = 2;
  c.beginPath(); c.arc(-56, 0, 8, 0, tau); c.strokeStyle = "#faedce50"; c.stroke();
  c.beginPath(); c.arc(-56, 0, 8, -tau / 4, (progress - 0.25) * tau); c.strokeStyle = sun; c.stroke();
  dot(c, -56, 0, 3.6, "#e16142");
  c.textBaseline = "middle";
  c.font = "bold 15px " + serif;
  c.textAlign = "left";
  c.fillStyle = "#fff6e4";
  c.fillText(seconds ? "帅旗回营" : "首批集结", -38, 1);
  c.textAlign = "right";
  c.fillStyle = sun;
  c.font = "bold 15px system-ui";
  c.fillText(seconds ? seconds + "秒" : Math.floor(100 * progress) + "%", 65, 0);
  c.restore();
}

// Polar droplets with ballistic falloff. Effects never sample the battle RNG.
export function burst(c: C, p: number, count: number, reach: number, color: string, weight = 1) {
  if (p < 0 || p >= 1) return;
  c.save();
  c.globalAlpha *= (1 - p) * 0.94;
  for (let i = 0; i < count; i++) {
    const a = i * 2.4, d = reach * (0.45 + (i * 13 % 17) / 30) * (0.24 + 0.76 * (2 - p) * p);
    const r = weight * (1 + i % 3) * (1 - 0.5 * p);
    c.beginPath();
    c.ellipse(Math.cos(a) * d, Math.sin(a) * d - p * (1 - p) * 26 + p * p * 13,
      r * (1.6 - p * 0.6), r * 0.72, a, 0, tau);
    c.fillStyle = i % 4 ? color : "#e19a31";
    c.fill();
  }
  c.restore();
}

export function launchInk(c: C, start: Point, p: number, count: number, red: boolean) {
  c.save();
  c.translate(start.x, start.y);
  burst(c, p, 5 + count * 2, 30 + count * 4, red ? "#b53327" : ink);
  c.globalAlpha *= 1 - p;
  c.beginPath();
  c.ellipse(0, 0, 14 + p * 24, 8 + p * 15, -0.16, 0, tau);
  c.strokeStyle = "#ffe494";
  c.lineWidth = 4 * (1 - p);
  c.stroke();
  c.restore();
}

// Draw from the direction of the incoming strike, including the rotated wide layout.
export function impact(c: C, e: FX, wide: boolean) {
  const t = e.time / 0.22;
  if (t >= 1) return;
  c.save();
  c.globalAlpha *= 1 - t * t;
  c.rotate((e.angle || 0) + (wide ? Math.PI / 2 : 0));
  const col = e.side ? "#382835" : "#a52823";
  if (e.kind === 1) {
    // A shield drives a broad front of pressure through the point of contact.
    for (let j = 0; j < 2; j++) {
      c.beginPath();
      c.arc(-8, 0, 11 + 14 * t + j * 3, -1.17, 1.17);
      c.lineWidth = (j ? 2.5 : 4) * (1 - t * 0.8);
      c.strokeStyle = j ? "#ffdf89" : col;
      c.stroke();
    }
  } else if (e.kind === 2) {
    c.rotate(-0.87);
    c.translate(8 * t, 0);
    c.fillStyle = col;
    c.beginPath(); c.moveTo(-21, 3); c.quadraticCurveTo(1, -6, 24, -1);
    c.quadraticCurveTo(3, -1, -21, 3); c.fill();
    c.strokeStyle = "#fff2bd"; c.lineWidth = 1.8;
    c.beginPath(); c.moveTo(-14, 1); c.lineTo(20, -2); c.stroke();
  } else {
    c.strokeStyle = col; c.lineWidth = 1.6;
    c.beginPath(); c.moveTo(-14 + 9 * t, 0); c.lineTo(1, 0); c.stroke();
    for (let j = -1; j <= 1; j++) {
      c.beginPath(); c.moveTo(3 + 6 * t, j * (2 + t * 4)); c.lineTo(10 + 6 * t, j * (5 + t * 4));
      c.strokeStyle = j ? col : "#fff4b1"; c.stroke();
    }
  }
  if (!e.target) burst(c, t, 6, 21, "#744033", 1.1);
  dot(c, 0, 0, 5 * (1 - t), "#ffdb77");
  dot(c, 0, 0, 3 * (1 - t), "#fff");
  c.restore();
}

export function promotion(c: C, age: number, level: number, max: number, aboveHealth: boolean) {
  const final = level === max, p = Math.min(1, age / 0.66);
  c.save();
  const accent = final ? "#b52f1c" : "#82501f";
  burst(c, p, final ? 24 : 12, final ? 72 : 51, accent);
  c.globalAlpha *= Math.min(1, (1 - p) * 4);
  if (p < 0.60) {
    c.beginPath(); c.arc(0, 0, 14 + p * 39, 0, tau);
    c.strokeStyle = sun; c.lineWidth = 4 * (1 - p); c.stroke();
  }
  c.translate(0, (aboveHealth ? -61 : -21) - 23 * Math.min(1, p * 2));
  c.rotate(final ? -0.12 : -0.05);
  const scale = 1 + Math.sin(Math.min(p * 4, 1) * Math.PI) * 0.26;
  c.scale(scale, scale);
  const w = final ? 68 : 50;
  c.fillStyle = accent;
  c.fillRect(-w / 2, -11, w, 22);
  c.strokeStyle = "#ffdb85"; c.lineWidth = 1;
  c.strokeRect(-w / 2 + 1.5, -9.5, w - 3, 19);
  c.textAlign = "center"; c.textBaseline = "middle";
  c.font = "900 14px " + serif; c.fillStyle = "#fff7d2";
  c.fillText(final ? "满级 · " + level : "↑ " + level + "级", 0, 1);
  c.restore();
}

export function ruin(c: C, pos: Point, elapsed: number, slot: number) {
  c.save();
  c.translate(pos.x, pos.y);
  const p = Math.max(0, Math.min(1, (elapsed - (slot % 5) * 0.024) / 0.86));
  burst(c, p, 12, 46, "#4f3631", 2.1);
  c.globalAlpha = 1 - p * p;
  for (let i = 0; i < 7; i++) {
    const angle = i * 2.4 + slot, x = Math.cos(angle), y = Math.sin(angle);
    c.save();
    c.translate(x * (16 + 50 * p), y * 20 - p * (65 + i * 7) + 144 * p * p);
    c.rotate(angle + p * 8);
    c.fillStyle = i % 2 ? "#7d4640" : "#492e2e";
    c.fillRect(-6, -4, 12, 8);
    c.fillStyle = "#cc9981"; c.fillRect(-6, -4, 12, 1.6);
    c.restore();
  }
  c.restore();
}
