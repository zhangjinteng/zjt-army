import { black, cell, red, flight, TAU, home, targetX, beats, release, counts } from "./motion";
import { C, rng, stroke } from "./ink";
import { Frames } from "./frames";

function line(c: C, x: number, y: number, x2: number, y2: number, w: number, col: string) {
  c.strokeStyle = col;
  c.lineWidth = w;
  c.beginPath();
  c.moveTo(x, y);
  c.lineTo(x2, y2);
  c.stroke();
}
function oval(c: C, x: number, y: number, rx: number, ry: number, col: string) {
  c.fillStyle = col;
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, 0, TAU);
  c.fill();
}
function shadow(c: C, x: number, y: number, w: number) {
  c.save();
  c.translate(x, y);
  c.scale(w, 1);
  const gr = c.createRadialGradient(0, 0, 0, 0, 0, 1);
  gr.addColorStop(0, "#4535275e");
  gr.addColorStop(1, "#49382000");
  c.scale(1, 13);
  oval(c, 0, 0, 1, 1, gr as any);
  c.restore();
}
function arrow(c: C, x: number, y: number, t: number, length = 110) {
  c.save();
  c.translate(x, y);
  c.rotate(t);
  c.scale(length / 110, length / 110);
  line(c, -106, 0, -10, 0, 4.6, black);
  line(c, -103, -1, -17, -1, 1, "#665546");
  c.fillStyle = black;
  c.beginPath();
  c.moveTo(0, 0);
  c.lineTo(-22, -7);
  c.lineTo(-16, 0);
  c.lineTo(-22, 7);
  c.fill();
  for (const j of [-1, 1]) {
    c.fillStyle = j === 1 ? "#48403a" : "#302c29";
    c.beginPath();
    c.moveTo(-75, 0);
    c.lineTo(-88, 7 * j);
    c.lineTo(-109, 7 * j);
    c.lineTo(-100, 0);
    c.fill();
  }
  for (let k = 0; k < 4; k++) line(c, -27 - k * 3, -2, -27 - k * 3, 2, 1.5, black);
  c.restore();
}
function wind(c: C, t: number) {
  const r = rng(432);
  c.save();
  c.strokeStyle = "#344747a8";
  c.lineWidth = 1.8;
  for (let i = 0; i < 6; i++) {
    let x = 366 + i * 22 + t * 24,
      y = 99 + r() * 35 + Math.sin(i + t * TAU) * 3,
      w = 6 + 7 * r();
    c.beginPath();
    c.moveTo(x - w, y - 3);
    c.quadraticCurveTo(x - 4, y - 6, x, y);
    c.quadraticCurveTo(x + 6, y - 7, x + w, y - 6);
    c.stroke();
  }
  for (let i = 0; i < 17; i++) {
    let x = ((r() * 1550 + t * 105) % 1300) - 72,
      y = r() * 439 + Math.sin(i + TAU * t) * 17;
    c.save();
    c.translate(x, y);
    c.rotate((t * 2 + i) * Math.PI);
    c.globalAlpha = 0.4 + 0.42 * r();
    stroke(c, [-6, 1, 0.5, 1, -1, 3.5, 8, -1, 0.6], i, r() > 0.38 ? red : "#a47838");
    c.restore();
  }
  c.restore();
}
export class Arena {
  constructor(
    public ctx: C,
    public frames: Frames,
  ) {}
  draw(g: number, a: number, frame: number, small: boolean) {
    const u = frame / counts[a];
    const c = this.ctx;
    c.setTransform(c.canvas.width / 1120, 0, 0, c.canvas.height / 504, 0, 0);
    c.drawImage(this.frames.plate, 0, 0, 1120, 504);
    wind(c, u);
    if (small) this.formation(g, a, u);
    else this.take(g, a, frame);
  }
  // A top-down formation keeps each glyph upright, independent of the
  // direction to its target. All timing and pose data comes from the solo clip.
  formation(g: number, a: number, u: number) {
    const c = this.ctx;
    c.fillStyle = "#ede4d2b8";
    c.fillRect(0, 0, 1120, 504);
    const group = a === 7 ? [3, 2, 3][g] : 10;
    for (let j = 0; j < group; j++) {
      const stagger = Math.floor(rng(637 + j * 113)() * 5);
      const f = Math.min(counts[a] - 1, Math.max(0, Math.floor(u * counts[a]) - (a === 7 ? 0 : stagger)));
      const lane = j - (group - 1) * 0.5;
      let x = 560 + lane * 57,
        y = 317 + (j % 2 ? 28 : -10);
      if (a === 1) y += 78 - u * 166;
      if (a === 7) {
        x = 560 + lane * 42 * Math.min(1, f / 7);
        y = 323;
      }
      c.save();
      c.translate(x, y);
      c.scale(0.3, 0.3);
      this.actor(g, a, f);
      c.restore();
    }
  }
  take(g: number, a: number, frame: number) {
    const u = frame / counts[a],
      c = this.ctx;
    const walk = a === 1;
    const x = home(g, a) + (walk ? [-34, 42, 90][g] * (u - 0.5) : 0);
    const y = (a === 2 || a === 3) && !g ? 399 : walk ? 380 - 145 * u : a === 7 ? 302 : 315;
    c.save();
    c.translate(x, y);
    this.actor(g, a, frame);
    c.restore();
  }
  private contact(x: number, y: number, row: number, k: number) {
    if (k < 0 || k >= 12) return;
    this.ctx.drawImage(this.frames.contact, k * 336, row * 336, 336, 336, x - 168, y - 168, 336, 336);
  }
  // Share exactly the same camera-relative actor, target and effects in the three views.
  actor(g: number, a: number, frame: number, review = false) {
    const c = this.ctx,
      duel = a === 2 || a === 3;
    const tx = review && !g ? -216 : targetX(g),
      ty = review && !g ? -684 : [-257, -129, -57][g];
    const beat = a === 3 ? 7 : beats[g],
      k = frame - beat;
    const pos = this.frames.position(g, a, frame);
    c.save();
    if (review && a === 3) c.translate(-tx, -ty);
    if (review && a === 7) c.translate(-pos.x, -pos.y);
    if (duel && (a !== 2 || !review)) {
      c.save();
      c.translate(tx, ty);
      shadow(c, 0, 75, 76);
      c.globalAlpha = [0.94, 0.78, 0.39, 0.1, 0.07, 0.28, 0.51, 0.69, 0.86, 0.96][k] ?? 1;
      c.drawImage(this.frames.targets, g === 1 ? cell : 0, 0, cell, cell, -120, -120, 240, 240);
      c.restore();
      if (k >= 0) this.health(tx, ty, k, true);
    }
    if (a !== 6 || frame < 6) shadow(c, pos.x, 75 + (a === 7 || a === 4 ? pos.y : 0), 62);
    this.frames.body(c, g, a, frame);
    if (duel) {
      if (!g) {
        const elapsed = k + beats[0] - release;
        if (elapsed >= 0 && k < 0) {
          // The split view tracks the original crop at six design units
          // per pixel. The full preview shortens the distance to fit the stage.
          const [x, y] = flight[elapsed];
          const [endX, endY] = flight[flight.length - 1];
          const t = elapsed / (flight.length - 1);
          // Preserve the nock's position at release even on the shorter stage.
          const [startX, startY] = flight[0];
          const ax = review ? x * 6 : startX * 6 + ((x - startX) * (tx - startX * 6)) / (endX - startX);
          const ay = review ? y * 6 : startY * 6 + ((y - startY) * (ty - startY * 6)) / (endY - startY);
          const length = 118 + Math.min(elapsed, 3) * 12;
          arrow(c, ax, ay, -Math.PI / 2 - 0.12 - 0.39 * t, length);
        }
      }
      if (a !== 2 || !review) this.contact(tx, ty, g, k);
    }
    if (a >= 4 && a <= 6) {
      const h = frame - (a === 5 ? 12 : 5);
      if (h < 0) {
        const tilt = a === 4 ? [0.035, -0.07, 0.018][g] : [0.12, 0.07, 0.41][g];
        const ay = h * (a === 5 ? 33 : 19) + 12;
        arrow(c, ay * tilt, ay, Math.PI / 2 - tilt, 139);
      }
      if (a === 4 && h >= 0) this.health(pos.x, pos.y, h, false);
      this.contact(0, 0, a === 5 ? 9 : a === 4 ? 3 + g : 6 + g, h);
    }
    c.restore();
  }
  private health(x: number, y: number, k: number, enemy: boolean) {
    const c = this.ctx;
    c.fillStyle = "#322a27";
    c.fillRect(x - 45, y - 90, 90, 10);
    c.fillStyle = enemy ? "#669d68" : "#a44645";
    c.fillRect(x - 44, y - 88, Math.max(26, 69 - k * 9), 6);
  }
}
