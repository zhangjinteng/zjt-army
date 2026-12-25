import {
  Battle,
  Card,
  FX,
  Point,
  Team,
  Unit,
  center,
  handPitch,
  handCenter,
  openable,
  pitch,
  shovel,
  walkFrames,
} from "./Battle";
type C = CanvasRenderingContext2D;
const ink = "#241b20",
  red = "#cb3440",
  gold = "#ffcb38";
const tau = Math.PI * 2;
// Screen-space measurements for 弓 / 盾 / 刀. Keep the card icons and combat ranges independent.
const fieldGlyphs = [
  { scale: 1.02, foot: 14, shadow: 9 },
  { scale: 1.03, foot: 14, shadow: 10 },
  { scale: 1.05, foot: 12, shadow: 9 },
];
// Horizontal travel of the pelvis relative to the grounded shadow, per running cel.
const hipShift = [2.8, 2.3, 1.6, 1.2, 0.6, 0.9, 1.3, 1.8, 2.4, 2.5, 2, 1.4, 0, 0.4, 1.1, 1.5, 2.2, 2.9, 3.8];
const levels = ["#fffdf8", "#c5eba9", "#b2e2ff", "#dfc6ff", "#ffdd99", "#ffa096"];
const digits = ["#fff", "#95e55d", "#6cbfff", "#c990ff", "#ffb84d", "#f15947"];
// Rotate coordinates only: calligraphy, health bars and pointer targets stay upright.
export function layout(w: number, h: number, wide = w / h >= 1.2) {
  return { wide, z: wide ? Math.min(w / 900, h / 570) : Math.min(w / 432, h / 960) };
}
function project(p: Point, wide: boolean) {
  return wide ? { x: 869 - p.y, y: 37 + p.x } : p;
}
export const campAt = (team: Team, i: number, wide: boolean) => project(center(team, i), wide);
export function slotAt(i: number, wide: boolean, count: number) {
  const p = handCenter(i, count);
  return wide ? { x: p.x + 192, y: 514 } : p;
}
export interface Selection {
  key: number;
  pos?: Point;
  hover: number;
}
function ellipse(c: C, x: number, y: number, w: number, h: number, color: string) {
  c.beginPath();
  c.ellipse(x, y, w, h, 0, 0, tau);
  c.fillStyle = color;
  c.fill();
}
function box(
  c: C,
  x: number,
  y: number,
  w: number,
  h: number,
  fill: string | CanvasGradient,
  line = "",
  size = 1,
  r = 2,
) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
  c.fillStyle = fill;
  c.fill();
  if (line) {
    c.strokeStyle = line;
    c.lineWidth = size;
    c.stroke();
  }
}
function path(c: C, fill: string, stroke: string, width: number, ...v: number[]) {
  c.beginPath();
  for (let i = 0; i < v.length; i += 2) c.lineTo(v[i], v[i + 1]);
  if (fill) {
    c.fillStyle = fill;
    c.fill();
  }
  if (stroke) {
    c.lineWidth = width;
    c.strokeStyle = stroke;
    c.stroke();
  }
}
function text(c: C, s: string, x: number, y: number, size: number, color: string, outline = 0) {
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.font = "900 " + size + "px Arial, sans-serif";
  if (outline) {
    c.strokeStyle = "#21171b";
    c.lineWidth = outline;
    c.strokeText(s, x, y);
  }
  c.fillStyle = color;
  c.fillText(s, x, y);
}
function bun(c: C, x: number, y: number, size: number) {
  c.save();
  c.translate(x, y);
  c.scale(size, size);
  const fill = c.createLinearGradient(0, -13, 0, 14);
  fill.addColorStop(0, "#fff");
  fill.addColorStop(0.65, "#fff8e7");
  fill.addColorStop(1, "#bf9b6d");
  c.beginPath();
  c.moveTo(-19, 4);
  c.bezierCurveTo(-18, -7, -9, -12, -4, -12);
  c.quadraticCurveTo(0, -18, 5, -12);
  c.bezierCurveTo(12, -11, 20, -3, 19, 6);
  c.bezierCurveTo(17, 16, -18, 17, -19, 4);
  c.closePath();
  c.fillStyle = fill;
  c.fill();
  c.strokeStyle = ink;
  c.lineWidth = 2;
  c.stroke();
  path(c, "", "#896149", 1.4, -8, -6, -1, -11, 4, -7, 5, -10, 10, -6);
  path(c, "", "#bc936c", 1, -2, -10, 1, -4);
  c.restore();
}
function spade(c: C) {
  c.save();
  c.rotate(0.73);
  box(c, -2, -14, 4, 21, "#956336", ink, 1.6);
  box(c, -6, -20, 12, 8, "#d6a165", ink, 1.6);
  box(c, -3, -18, 6, 3, ink);
  path(c, "#a6a3a0", ink, 1.7, -10, 2, 10, 2, 10, 13, 0, 21, -10, 13, -10, 2);
  path(c, "#dedbd7", "", 0, -8, 4, -2, 5, 0, 17, -8, 12);
  path(c, "", "#4a4343", 3, 0, 0, 0, 10);
  c.restore();
}
async function load(path: string) {
  const im = new Image();
  im.src = "art/" + path;
  await im.decode();
  return im;
}
export class BattleArt {
  private sheet: HTMLImageElement;
  private intro: HTMLImageElement;
  private mountains: HTMLImageElement;
  private grain: HTMLImageElement;
  private backdrop = document.createElement("canvas");
  async load() {
    [this.sheet, this.intro, this.mountains, this.grain] = await Promise.all([
      load("field.png"),
      load("banner/intro.png"),
      load("pass.png"),
      load("paper.png"),
    ]);
  }
  private paper(w: number, h: number, zoom: number) {
    const cv = this.backdrop;
    if (cv.width === w && cv.height === h) return;
    cv.width = w;
    cv.height = h;
    const c = cv.getContext("2d")!;
    c.fillStyle = "#e6dcd1";
    c.fillRect(0, 0, w, h);
    // Keep the playfield uncluttered. On wide screens the valley continues beyond the play area.
    if (w > zoom * 540) {
      c.save();
      c.filter = "saturate(0.5)";
      c.globalAlpha = 0.82;
      c.drawImage(this.mountains, 0, 0, w, h);
      c.restore();
      const fade = c.createLinearGradient(0, 0, w, 0),
        r = (210 * zoom) / w;
      fade.addColorStop(0, "#f2e8d900");
      fade.addColorStop(0.5 - r, "#e7ded4");
      fade.addColorStop(0.5 + r, "#e7ded4");
      fade.addColorStop(1, "#f2e8d900");
      c.fillStyle = fade;
      c.fillRect(0, 0, w, h);
    }
    if (w <= zoom * 540) {
      const layer = document.createElement("canvas");
      layer.width = w;
      layer.height = h;
      const edges = layer.getContext("2d")!;
      edges.filter = "grayscale(1)";
      const n = Math.min(w * 0.31, h * 0.14);
      for (let side = 0; side < 2; side++) {
        edges.drawImage(this.mountains, side ? 1400 : 50, 213, 250, 300, side ? w - n : 0, 0, n, n);
        edges.drawImage(this.mountains, side ? 1340 : 0, 611, 324, 326, side ? w - n : 0, h - n, n, n);
      }
      edges.filter = "none";
      edges.globalCompositeOperation = "destination-in";
      // Mask the four corner motifs into the paper.
      for (const x of [0, w])
        for (const y of [0, h]) {
          const g = edges.createRadialGradient(x, y, 0, x, y, n);
          g.addColorStop(0, "#000a");
          g.addColorStop(0.45, "#0006");
          g.addColorStop(1, "transparent");
          edges.fillStyle = g;
          edges.save();
          edges.beginPath();
          edges.rect(x ? w - n : 0, y ? h - n : 0, n, n);
          edges.clip();
          edges.fillRect(0, 0, w, h);
          edges.restore();
        }
      c.save();
      c.globalCompositeOperation = "multiply";
      c.drawImage(layer, 0, 0);
      c.restore();
    }
    c.globalAlpha = 0.19;
    c.fillStyle = c.createPattern(this.grain, "repeat")!;
    c.fillRect(0, 0, w, h);
  }
  draw(c: C, b: Battle, clock: number, wide: boolean, sel?: Selection) {
    const { width: w, height: h } = c.canvas,
      z = layout(w, h, wide).z;
    this.paper(w, h, z);
    c.drawImage(this.backdrop, 0, 0);
    c.save();
    c.translate(w / 2 - (wide ? 450 : 216) * z, h / 2 - (wide ? 285 : 480) * z);
    c.scale(z, z);
    c.lineJoin = c.lineCap = "round";
    const { health, fullCharge, handSize } = b.config.rules;
    const handWidth = handPitch(handSize) - 4;
    const selection = sel ? b.source(sel.key) : null;
    if (selection?.kind === shovel)
      for (let i = 0; i < b.boards[0].length; i++) {
        const { x, y } = campAt(0, i, wide);
        if (b.boards[0][i] === undefined)
          box(c, x - 23, y - 23, 46, 46, openable(b.boards[0], i) ? "#e2ce6799" : "#fff1", "#7b705861", 1, 0);
      }
    for (const team of [1, 0] as const) {
      const cells = b.boards[team];
      // Continuous tiled parapet around the actual perimeter, including the open notch.
      cells.forEach((slot, i) => {
        if (slot === undefined) return;
        const p = campAt(team, i, wide);
        box(c, p.x - 27, p.y - 27, 54, 54, "#623541", "#42212f", 1, 1);
        for (let side = 0; side < 4; side++) {
          c.save();
          c.translate(p.x, p.y);
          c.rotate((side * Math.PI) / 2);
          for (let n = -20; n <= 20; n += 10) {
            path(c, "#814b57", "#482331", 1, n - 5, -23, n - 5, -26, n, -30, n + 5, -26, n + 5, -23);
            path(c, "", "#b47b76", 0.8, n - 4, -26, n, -29);
          }
          c.restore();
        }
      });
      cells.forEach((slot, i) => {
        if (slot === undefined) return;
        const p = campAt(team, i, wide);
        this.tile(c, p, slot, team, pitch, sel?.key === i + handSize && !team, fullCharge);
      });
      if (!team && sel) {
        for (let i = 0; i < b.boards[0].length; i++)
          if (b.legal(sel.key, i)) {
            this.target(c, campAt(0, i, wide), 44, sel.hover === i + handSize);
          }
      }
    }
    for (const fx of b.effects) if (fx.style === "death" || fx.style === "rally") this.effect(c, fx, wide, b);
    // Paint all ground shadows first so a nearby soldier never darkens another's strokes.
    for (const u of b.units) {
      const p = project(u, wide);
      const { foot, shadow } = fieldGlyphs[u.kind];
      const t = Math.min(1, u.age * 3);
      ellipse(c, p.x, p.y + foot, shadow * t, 2 * t, "#241f2540");
    }
    for (const u of b.units) this.soldier(c, u, wide, b.types[u.kind]);
    // The squad leaves the producing tile together and fans out before landing.
    for (const flight of b.flights) {
      const start = project(flight.origin, wide);
      const t = flight.age / flight.ticks;
      if (!t) continue;
      for (const u of flight.squad) {
        const end = project(u, wide);
        const x = start.x + (end.x - start.x) * t;
        const y = start.y + (end.y - start.y) * t;
        const lift = 4 * t * (1 - t) * (wide ? 26 : 44);
        this.pose(c, u.kind, u.team, 1 + u.walk, x, y - lift, fieldGlyphs[u.kind].scale * Math.min(1, t * 5));
      }
    }
    for (const shot of b.shots) {
      const p = shot.time / shot.life,
        start = project(shot, wide),
        end = project(shot.to, wide),
        dx = end.x - start.x,
        dy = end.y - start.y;
      c.save();
      c.translate(start.x + dx * p, start.y + dy * p - 14 * Math.sin(Math.PI * p));
      c.rotate(Math.atan2(dy - 44 * Math.cos(Math.PI * p), dx));
      path(c, "", "#342920", 1.2, -19, 0, 1, 0);
      path(c, ink, "", 0, -4, -2.5, 4, 0, -4, 2.5);
      path(c, shot.team ? red : ink, "", 0, -14, 0, -21, -2.4, -19, 0, -21, 2.4);
      c.restore();
    }
    for (const team of [0, 1] as const) {
      this.commander(c, b, team, wide);
      c.save();
      if (wide) c.translate((team ? 701 : 199) - 216, 0);
      const y = wide ? 32 : team ? 28 : 763;
      box(c, 157, y - 5, 121, 10, "#70303a", ink, 1.5);
      box(c, 158, y - 4, (119 * b.hp[team]) / health, 8, "#e64a4a");
      path(
        c,
        "#ed4444",
        "#6f1d1a",
        1,
        159,
        y + 7,
        152,
        y,
        152,
        y - 5,
        156,
        y - 7,
        159,
        y - 4,
        163,
        y - 7,
        166,
        y - 5,
        166,
        y,
        159,
        y + 7,
      );
      text(c, b.hp[team] + "/" + health, 218, y, 13, "white", 2);
      c.restore();
    }
    const labels: Point[] = [];
    for (const fx of b.effects)
      if (fx.handSlot === undefined && fx.style !== "death" && fx.style !== "rally")
        this.effect(c, fx, wide, b, labels);
    for (let kind = 0; kind < 3; kind++) {
      const y = (wide ? 210 : 648) + kind * (wide ? 44 : 35);
      this.pose(c, kind, 0, 0, wide ? 42 : 14, y, wide ? 1.1 : 0.88);
      text(
        c,
        b.counts[0][kind] + "/" + b.types[kind].cap,
        wide ? 42 : 15,
        y + (wide ? 16 : 13),
        wide ? 12 : 10,
        "#fff",
        2,
      );
    }
    b.hand.forEach((card, i) => {
      const p = slotAt(i, wide, handSize);
      this.tile(c, p, card, 0, handWidth, sel?.key === i, fullCharge);
      if (sel && b.canMergeHand(sel.key, i)) this.target(c, p, handWidth - 2, sel.hover === i);
    });
    for (const fx of b.effects) if (fx.handSlot !== undefined) this.effect(c, fx, wide, b);
    c.save();
    if (wide) c.translate(192, -283);
    bun(c, 43, 791, 1);
    text(c, String(b.buns), 43, 811, 22, "#ffdb36", 3.5);
    c.restore();
    c.save();
    if (wide) c.translate(429, -344);
    box(c, 143, 829, 146, 58, "#754626", ink, 2, 5);
    box(c, 144, 829, 144, 51, "#c6bfba", "#fff6d6", 1.4, 4);
    box(c, 145, 830, 142 * Math.min(1, b.buns / b.cost), 49, "#f4b940", "", 0, 3);
    path(c, "", "#ffffff8c", 1, 147, 877, 285, 877);
    text(c, "招兵", 216, 846, 23, "#5ff1c0", 4);
    bun(c, 205, 868, 0.45);
    text(c, String(b.cost), 226, 869, 16, b.buns < b.cost ? "#ff3835" : "#fff7c2", 2.7);
    c.restore();
    if (!sel && b.active && !b.armies[0].spent && b.hand.every(Boolean) && b.hand.some(card => card?.kind !== shovel)) {
      const suggested = b.hand[2] && b.hand[2].kind !== shovel ? 2 : b.hand.findIndex(card => card?.kind !== shovel);
      const start = slotAt(suggested, wide, handSize),
        end = campAt(0, 9, wide);
      const p = (clock % 2.6) / 2.6;
      const t = Math.min(1, Math.max(0, (p - 0.15) / 0.64));
      c.save();
      c.globalAlpha = Math.min(1, p * 8, (1 - p) * 6);
      box(c, end.x - 21, end.y - 21, 42, 42, "#ffd35e50", "#cd8224", 2.8);
      box(c, start.x - 26, start.y - 26, 52, 52, "#fff1", "#cd8224", 2.8);
      const x = start.x + (end.x - start.x) * t,
        y = start.y + (end.y - start.y) * t;
      c.setLineDash([3, 6]);
      path(c, "", "#996227", 2.5, start.x, start.y, x, y);
      c.setLineDash([]);
      c.translate(x, y);
      path(c, "#fffaf0", ink, 1.6, 0, 0, 5, 20, 9, 15, 15, 25, 20, 22, 14, 12, 22, 11, 0, 0);
      c.restore();
    }
    if (sel?.pos && selection) {
      c.save();
      c.shadowColor = "#51290966";
      c.shadowBlur = 6;
      this.tile(c, sel.pos, selection, 0, handWidth - 2, true, fullCharge);
      c.restore();
    }
    c.restore();
  }
  private commander(c: C, b: Battle, team: Team, wide: boolean) {
    const f = b.flags[team],
      p = project(f, wide);
    if (f.mode === "intro") {
      // The paired sprites include the grounded shadow and the speech bubble.
      const index = 2 * f.frame + team;
      c.drawImage(
        this.intro,
        (index % 16) * 160,
        Math.floor(index / 16) * 144,
        160,
        144,
        p.x - 80,
        p.y - 127,
        160,
        144,
      );
      return;
    }
    const right = (wide ? f.wideFacing : f.facing) > 0;
    const row = team * 2 + Number(right);
    ellipse(c, p.x, p.y, 14, 2.8, "#331a144d");
    c.drawImage(
      this.sheet,
      f.frame * 128,
      1536 + row * 168,
      128,
      168,
      p.x - (right ? 44 : 36) + (right ? 1 : -1) * hipShift[f.frame],
      p.y - 96,
      80,
      108,
    );
  }
  private target(c: C, p: Point, size: number, hover: boolean) {
    box(
      c, p.x - size / 2, p.y - size / 2, size, size,
      hover ? "#ffdc6166" : "#fef7b52b",
      hover ? "#ffad0c" : "#cca132",
      hover ? 4 : 2,
    );
  }
  private tile(c: C, p: Point, slot: Card | null, team: Team, size: number, selected: boolean, fullCharge: number) {
    const r = size / 2;
    c.save();
    c.translate(p.x, p.y);
    box(
      c,
      -r + 0.6,
      -r + 0.6,
      size - 1.2,
      size - 1.2,
      slot ? (size === pitch ? "#fffdf8" : levels[slot.level - 1]) : size !== pitch ? "#fffdf8" : "#e6e4e5",
      size !== pitch ? "#57453e" : "#bfb5b6",
      1.4,
    );
    if (slot?.kind === shovel) spade(c);
    else if (slot) {
      if (size === pitch && slot.charge) {
        const inner = size - 3;
        const height = inner * Math.min(1, slot.charge / fullCharge);
        c.fillStyle = "#c6e9ab";
        c.fillRect(-inner / 2, inner / 2 - height, inner, height);
      }
      ellipse(c, 0, 13, 14, 3, "#130d132b");
      this.pose(c, slot.kind, team, 0, 0, 1, size === 54 ? 1.51 : 1.39);
      text(c, String(slot.level), r - 7, 8 - r, 12, digits[slot.level - 1], 2.2);
    } else if (size === pitch) {
      path(c, "", "#a09fa3", 5, -10, 0, 10, 0);
      path(c, "", "#a09fa3", 5, 0, -10, 0, 10);
    }
    if (selected) box(c, -r + 1, -r + 1, size - 2, size - 2, "#ffdb3933", gold, 4);
    c.restore();
  }
  private pose(c: C, k: number, team: number, f: number, x: number, y: number, scale: number) {
    const s = 51.2 * scale;
    c.drawImage(
      this.sheet,
      (f % 19) * 128,
      ((team * 3 + k) * 2 + Math.floor(f / 19)) * 128,
      128,
      128,
      x - s / 2,
      y - s / 2,
      s,
      s,
    );
  }
  private soldier(c: C, u: Unit, wide: boolean, spec: Battle["types"][number]) {
    const pos = project(u, wide);
    const aim = u.aim ? project(u.aim, wide) : pos;
    const dx = aim.x - pos.x,
      dy = aim.y - pos.y;
    const d = Math.hypot(dx, dy) || 1;
    const frame = u.attack - spec.windup;
    const impact = u.aim ? Math.max(0, 1 - Math.abs(frame) / 6) : 0;
    const recoil = Math.max(0, (u.hurt - 1.05) / 0.2);
    const lunge = impact * (u.kind === 1 ? 5 : u.kind === 2 ? 7 : -2.5);
    const lift = (u.kind === 1 ? 5 : 1) * impact;
    c.save();
    c.translate(pos.x, pos.y);
    // Project only the impulse: keep the characters readable on both axes.
    c.save();
    c.translate(
      (dx / d) * lunge + recoil * 3 * (wide ? -u.knockY : u.knockX),
      (dy / d) * lunge + recoil * 3 * (wide ? u.knockX : u.knockY) - lift,
    );
    c.rotate((dx / d) * impact * 0.17);
    c.scale(1 + recoil * 0.12, 1 - recoil * 0.15);
    c.globalAlpha = 1 - recoil * 0.48;
    // Align the atlas hit pose with the configured windup, even for a longer swing.
    let cel = 1 + u.walk;
    if (u.attack >= 0) {
      const pose = frame < 0
        ? u.attack * (spec.atlasWindup / spec.windup)
        : spec.atlasWindup + frame * ((spec.atlasFrames - spec.atlasWindup) / Math.max(1, spec.frames - spec.windup));
      cel = 1 + walkFrames + Math.min(spec.atlasFrames - 1, Math.floor(pose));
    }
    this.pose(c, u.kind, u.team, cel, 0, 0, fieldGlyphs[u.kind].scale);
    c.restore();
    if (u.kind === 2 && u.aim && frame >= -2 && frame <= 3) {
      c.save();
      c.rotate(Math.atan2(dy, dx) + (frame - 0.5) * 0.27);
      c.beginPath();
      c.moveTo(10, -13);
      c.quadraticCurveTo(29, 0, 10, 13);
      c.quadraticCurveTo(22, 0, 10, -13);
      c.fillStyle = u.team ? "#b7343bba" : "#25201fc4";
      c.fill();
      c.restore();
    }
    if (u.hurt > 0) {
      c.globalAlpha = Math.min(1, u.hurt * 4);
      box(c, -9, -19, 18, 2.6, ink);
      box(c, -8.5, -18.5, 17 * Math.min(1, u.hp / spec.hp[u.level - 1]), 1.6, u.team ? "#f8584e" : "#71cb77");
    }
    c.restore();
  }
  private effect(c: C, e: FX, wide: boolean, b: Battle, labels?: Point[]) {
    const p = e.time / e.life;
    c.save();
    const pos = e.handSlot === undefined ? project(e, wide) : slotAt(e.handSlot, wide, b.hand.length);
    c.translate(pos.x, pos.y);
    c.globalAlpha = Math.min(1, (1 - p) * 2);
    if (e.style === "rally") {
      const facing = e.side ? 1 : -1;
      c.rotate(wide ? (facing === 1 ? Math.PI : 0) : (facing * Math.PI) / 2);
      const radius = b.config.defense.radius * (1 - (1 - p) ** 3);
      c.globalAlpha *= 0.68;
      for (let i = 0; i < 3; i++) {
        c.beginPath();
        c.arc(0, 0, radius * (1 - i * 0.11), -1.24 + i * 0.18, 1.24 - i * 0.18);
        c.strokeStyle = i === 1 ? "#fffbe7" : e.side ? red : ink;
        c.lineWidth = (1 - p) * (i === 0 ? 4 : 2);
        c.stroke();
      }
    } else if (e.style === "draw") {
      const r = 25;
      box(c, -r, -r, 2 * r, 2 * r, "#fff6", "#fcbe46", 2);
    } else if (e.style === "hit") {
      if (p < 0.31) {
        c.beginPath();
        for (let i = 0; i < 18; i++) {
          const angle = (i * tau) / 18,
            r = i % 2 ? 3 : 6 + (i % 4);
          c.lineTo(Math.cos(angle) * r, Math.sin(angle) * r);
        }
        c.closePath();
        c.fillStyle = "#fff";
        c.fill();
        c.strokeStyle = "#262123";
        c.lineWidth = 0.8;
        c.stroke();
      }
      // Preserve separate damage events, fanning out only where hits overlap.
      let x = pos.x,
        y = pos.y - 21 - p * 18;
      for (let i = 0; i < 9; i++) {
        x = pos.x + [0, -1, 1][i % 3] * 17;
        y = pos.y - 21 - p * 18 - Math.floor(i / 3) * 12;
        if (!labels?.some((q) => Math.abs(q.x - x) < 16 && Math.abs(q.y - y) < 11)) break;
      }
      labels?.push({ x, y });
      text(c, String(e.damage), x - pos.x, y - pos.y, 11, "#ffdc35", 2);
    } else if (e.style === "death" || e.style === "dust") {
      const dust = e.style === "dust";
      c.globalAlpha *= dust ? 0.48 : 0.66;
      for (let i = 0; i < 19; i++) {
        const d = i * (dust ? 1.5 : 1.17) * Math.min(1, p * 4),
          r = dust ? 7 : 10 / (1 + i * 0.24);
        ellipse(
          c,
          Math.sin(i * 26) * d,
          Math.cos(i * 26) * d - p * (dust ? 24 : 0),
          r,
          r,
          dust ? "#b77b37" : "#302830",
        );
      }
    } else {
      const color = e.style === "level" ? "#63ebff" : "#fcbd32";
      c.shadowColor = color;
      c.shadowBlur = 11;
      if (e.style === "level") {
        text(c, "↑" + e.damage, 0, -18 - p * 21, 18, digits[e.damage - 1], 3);
      }
      const r = 18 + 7 * p;
      box(c, -r, -r, r * 2, r * 2, "#fff2", color, 3);
      for (let i = 0; i < 8; i++) ellipse(c, Math.cos(i * 5) * 20, -p * 44 + Math.sin(i) * 16, 2, 4, "white");
    }
    c.restore();
  }
}
