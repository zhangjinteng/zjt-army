import { Battle, FX, Point, returnTime } from "./Battle";
import { Move, clamp, easeOut, position } from "./CardMotion";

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

export function corners(c: C, p: Point, size: number, color: string, width: number) {
  const r = size / 2, arm = size * 0.24;
  c.beginPath();
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
    const x = p.x + sx * r, y = p.y + sy * r;
    c.moveTo(x - sx * arm, y);
    c.lineTo(x, y);
    c.lineTo(x, y - sy * arm);
  }
  c.strokeStyle = color;
  c.lineWidth = width;
  c.stroke();
}

export function trail(c: C, m: Move, t: number) {
  if (m.action === "cancel" || m.action === "dig") return;
  const draw = m.action === "draw";
  const color = draw ? "#f1b129" : m.action === "swap" ? "#417a9e" : ink;
  c.save();
  const length = Math.min(t, draw ? 0.58 : 0.34);
  let last = position(m, t - length);
  for (let i = 1; i <= 8; i++) {
    const a = i / 8;
    const p = position(m, t - length * (1 - a));
    c.globalAlpha = a * (draw ? 0.85 : 0.35);
    c.beginPath();
    c.moveTo(last.x, last.y);
    c.lineTo(p.x, p.y);
    c.strokeStyle = color;
    c.lineWidth = 1 + a * 5;
    c.stroke();
    c.lineWidth = 0.6 + a * 1.5;
    c.strokeStyle = "#fff9d9";
    c.stroke();
    if (i % 3 === 0) dot(c, p.x + 3, p.y - 7, 1.8, color);
    last = p;
  }
  c.restore();
}

export function earth(c: C, t: number) {
  c.save();
  c.globalAlpha *= 1 - t;
  for (let i = 0; i < 14; i++) {
    const a = i * 2.4, dist = (13 + i % 6 * 4) * easeOut(t);
    const x = dist * Math.cos(a), y = dist * Math.sin(a) - (17 + i) * 4 * t * (1 - t) + 12 * t;
    dot(c, x, y, (3 + i % 5) * (1 - 0.65 * t), i % 3 ? "#c18a49a8" : "#88532d");
    dot(c, x - 1, y - 2, 1.6, "#ffdd93");
  }
  c.restore();
}

// Drive stride and dust from distance covered, not the display refresh rate.
export class PatrolMotion {
  private last?: Point;
  private direction = 0;
  private stride = 0;
  private dust: (Point & { time: number; dx: number; dy: number })[] = [];
  private boosted = false;
  private gleam = -1;
  lean = 0;
  turn = 0;
  frame = 0;

  step(c: C, p: Point, at: number, right: boolean, accelerated: boolean) {
    const prev = this.last ?? p;
    const dir = right ? 1 : -1;
    const dx = p.x - prev.x, dy = p.y - prev.y, dist = Math.hypot(dx, dy);
    if (dist > 60) this.dust.length = 0; // orientation change
    if (dist > 0 && dist <= 60) {
      const old = this.stride;
      this.stride += dist / 23;
      if (Math.floor(this.stride) !== Math.floor(old)) {
        this.dust.push({ ...p, time: at, dx: dx / dist, dy: dy / dist });
      }
      this.lean += (dx / dist - this.lean) * (1 - Math.exp(-dist / 8));
    }
    if (this.direction && this.direction !== dir) this.turn = 1;
    else this.turn *= Math.exp(-dist / 7);
    this.direction = dir;
    this.last = { x: p.x, y: p.y };
    this.frame = Math.floor((this.stride % 2) * 9.5);
    if (accelerated && !this.boosted) this.gleam = at;
    this.boosted = accelerated;
    const glow = 1 - clamp((at - this.gleam) / 0.68);
    while (this.dust.length && at - this.dust[0].time >= 0.29) this.dust.shift();
    c.save();
    for (const d of this.dust) {
      const t = (at - d.time) / 0.29;
      c.globalAlpha = (1 - t) * 0.45;
      for (let i = -1; i <= 1; i++) {
        const x = d.x - d.dx * t * 11 + i * (4 + t * 6), y = d.y - d.dy * t * 11 - t * (8 + 4 * i);
        dot(c, x, y, (1 - t) * 2.5 + 0.6, glow ? "#bf821e" : "#644937");
      }
    }
    if (glow) {
      c.globalAlpha = glow;
      c.strokeStyle = "#ffbc3b";
      c.lineWidth = 2;
      for (let i = 0; i < 3; i++) {
        const y = p.y - 13 - i * 8;
        c.beginPath();
        c.moveTo(p.x - dir * 7, y);
        c.lineTo(p.x - dir * (27 + (i % 2) * 12), y + 3);
        c.stroke();
      }
    }
    c.restore();
    return glow;
  }
}

export function sealScale(age: number) {
  if (age < 0.18) return 1 - 0.2 * clamp((age - 0.1) / 0.08);
  if (age < 0.30) return 0.8 + 0.49 * easeOut((age - 0.18) / 0.12);
  const t = clamp((age - 0.30) / 0.21);
  return 1 + 0.29 * Math.cos(t * tau) * (1 - t) ** 2;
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
  if (!e.target) {
    burst(c, t, 6, 21, "#744033", 1.1);
    for (let i = 0; i < 3; i++) {
      c.save();
      c.translate(-t * (12 + i * 4), (i - 1) * 19 * t);
      c.rotate(t * (i + 2));
      c.fillStyle = i === 1 ? "#965744" : "#76404a";
      c.fillRect(-2.5, -1.5, 5, 3.5);
      c.restore();
    }
  }
  dot(c, 0, 0, 5 * (1 - t), "#ffdb77");
  dot(c, 0, 0, 3 * (1 - t), "#fff");
  c.restore();
}

export function promotion(c: C, age: number, level: number, max: number, reserve: boolean) {
  const final = level === max;
  const accent = final ? "#e29b18" : level <= 2 ? "#339555" : level === 3 ? "#3c99da" : "#995bc2";
  const fade = clamp((age - 0.18) / 0.49);
  const strength = final ? 1 : Math.min(0.9, level / 5);
  if (fade >= 1) return;
  c.save();
  if (age < 0.18) {
    const inward = 1 - easeOut(age / 0.18);
    for (let i = 0; i < 8; i++) {
      const a = i * 2.4 + inward, r = 11 + 22 * inward;
      dot(c, Math.cos(a) * r, Math.sin(a) * r, 2.2, accent);
    }
    c.restore();
    return;
  }
  const flash = 1 - clamp(fade * 3.5);
  if (flash > 0) {
    c.globalAlpha *= flash * 0.8;
    dot(c, 0, 0, 18 + 13 * strength, "#fffef3");
    c.globalAlpha *= 0.8;
    dot(c, 0, 0, 10 + 20 * strength, accent);
  }
  c.restore();
  c.save();
  const r = 15 + (14 + strength * 11) * easeOut(fade * 1.8);
  c.globalAlpha *= 1 - fade;
  for (let i = 0; i < (level >= 4 || final ? 2 : 1); i++) {
    const a = fade * 2.8 + i * Math.PI;
    c.beginPath();
    c.arc(0, 0, r - 6 * i, a, a + 5.25);
    c.lineWidth = 4 * (1 - fade);
    c.strokeStyle = i ? "#fff5d6" : accent;
    c.stroke();
    dot(c, Math.cos(a) * r, Math.sin(a) * r, 2, "#fff");
  }
  burst(c, fade, final ? 22 : 6 + level * 2, 34 + strength * 20, accent);
  if (final || level >= 4) burst(c, fade, 7, 38, ink, 0.9);
  c.restore();
  c.save();
  c.globalAlpha *= Math.min(1, (1 - fade) * 4);
  // Clear the health strip on portrait reserve merges, and keep the new rank visible.
  c.translate(0, (reserve ? -59 : -27) - 14 * easeOut(fade * 2));
  c.rotate(final ? -0.12 : -0.04);
  const scale = 1 + (final ? 0.42 : 0.2) * (1 - easeOut(fade * 4));
  c.scale(scale, scale);
  const w = final ? 56 : 43;
  c.fillStyle = final ? "#ae3020" : "#352729";
  c.fillRect(-w / 2, -11, w, 22);
  c.strokeStyle = final ? sun : accent;
  c.lineWidth = 1.8;
  c.strokeRect(-w / 2 + 1.5, -9.5, w - 3, 19);
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.font = "900 14px " + serif;
  c.fillStyle = "#fff7d2";
  c.fillText(final ? "满级" : "↑" + level + "级", 0, 1);
  c.restore();
}

export function ruin(c: C, pos: Point, elapsed: number, slot: number) {
  c.save();
  c.translate(pos.x, pos.y);
  const p = Math.max(0, Math.min(1, (elapsed - (slot % 5) * 0.024) / 0.86));
  c.save();
  c.globalAlpha *= 0.36 * Math.sin(p * Math.PI);
  for (let i = 0; i < 6; i++) {
    const a = i * 2.4 + slot;
    dot(c, Math.cos(a) * p * 34, Math.sin(a) * p * 25 - p * 21, (8 + i * 2) * easeOut(p * 3), "#6e594d");
  }
  c.restore();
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
