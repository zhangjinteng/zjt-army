import {
  Battle,
  Card,
  FX,
  Point,
  Team,
  Unit,
  handPitch,
  openable,
  pitch,
  shovel,
  walkFrames,
} from "./Battle";
import { FormationView } from "./FormationView";
import { opening, promotion, impact, launchInk, ruin, burst, corners, trail, earth, sealScale, PatrolMotion } from "./BattleEffects";
import { CardMotion, Selection, anchor, campAt, clamp, easeOut, pantry, position, project, slotAt, travel } from "./CardMotion";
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
export function layout(w: number, h: number, wide = w / h >= 1.2) {
  return { wide, z: wide ? Math.min(w / 900, h / 570) : Math.min(w / 432, h / 960) };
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
  if (fill) {
    c.fillStyle = fill;
    c.fill();
  }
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
  private formation = new FormationView();
  private runners = [new PatrolMotion(), new PatrolMotion()];
  private lastTick = 0;
  private firstWave = false;
  private readyAt = -1;
  cards = new CardMotion();
  private trailingHp = [0, 0];

  reset() {
    this.formation.reset();
    this.runners = [new PatrolMotion(), new PatrolMotion()];
    this.firstWave = false;
    this.lastTick = 0;
    this.readyAt = -1;
    this.cards = new CardMotion();
    this.trailingHp = [0, 0];
  }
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
  draw(c: C, b: Battle, wide: boolean, sel?: Selection, ending = 0) {
    const dt = Math.max(0, b.time - this.lastTick);
    this.formation.update(b.units, Math.min(0.1, dt));
    this.lastTick = b.time;
    if (b.flights.some(f => !f.squad[0].team) || b.counts[0].some(Boolean)) this.firstWave = true;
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
    if (sel && selection?.kind === shovel)
      for (let i = 0; i < b.boards[0].length; i++) {
        const { x, y } = campAt(0, i, wide);
        if (b.boards[0][i] === undefined)
          box(c, x - 23, y - 23, 46, 46, openable(b.boards[0], i) ? "#e2ce6799" : "#fff1", "#7b705861", 1, 0);
      }
    const strikes = [0, 0];
    const steps = new Map<Card, number>();
    // Finish transient effects on the presentation clock, without advancing the match.
    const effects = ending ? b.effects.map(e => ({ ...e, time: e.time + ending })).filter(e => e.time < e.life) : b.effects;
    for (const e of effects) {
      if (e.style === "charge" && e.camp) steps.set(e.camp, e.time / e.life);
      if (e.style === "hit" && !e.target && e.side !== undefined)
        strikes[e.side] = Math.max(strikes[e.side], 1 - e.time * 5);
    }
    for (const team of [1, 0] as const) {
      c.save();
      const collapse = !b.hp[team] ? Math.min(1, ending / 0.54) : 0;
      if (collapse) c.globalAlpha = 1 - collapse;
      const kick = strikes[team] * 2.6;
      c.translate(kick * Math.sin(84 * kick), kick * Math.cos(43 * kick));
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
        const pulse = slot ? steps.get(slot) : undefined;
        const ready = !!slot && slot.charge + b.types[slot.kind].gain[slot.level - 1] >= fullCharge;
        const key = i + handSize;
        if (slot && ready && !team) {
          const glow = 0.55 + 0.25 * Math.sin(5 * this.cards.time + i);
          box(c, p.x - 23, p.y - 23, 46, 46, "", "rgba(255,214,82," + glow + ")", 5, 4);
        }
        this.cardAt(c, b, p, slot, team, pitch, sel?.key === key && !team, key, pulse, ready);
      });
      c.restore();
      if (collapse)
        cells.forEach((cell, i) => {
          if (cell !== undefined) ruin(c, campAt(team, i, wide), ending, i);
        });
    }
    for (const fx of effects) if (fx.style === "death" || fx.style === "rally") this.effect(c, fx, wide, b);
    // Paint all ground shadows first so a nearby soldier never darkens another's strokes.
    for (const u of b.units) {
      const p = project(this.formation.point(u), wide);
      const { foot, shadow } = fieldGlyphs[u.kind];
      const t = Math.min(1, u.age * 3);
      ellipse(c, p.x, p.y + foot, shadow * t, 2 * t, "#241f2540");
    }
    for (const u of b.units) this.soldier(c, u, wide, b.types[u.kind]);
    // The squad leaves the producing tile together and fans out before landing.
    for (const flight of b.flights) {
      const start = project(flight.origin, wide);
      const t = flight.age / flight.ticks;
      launchInk(c, start, t, flight.squad.length, !!flight.squad[0].team);
      if (!t) continue;
      for (const [index, u] of flight.squad.entries()) {
        const end = project(u, wide);
        const delay = index * 0.04;
        const travel = clamp((t - delay) / (1 - delay));
        if (!travel) continue;
        const x = start.x + (end.x - start.x) * travel;
        const y = start.y + (end.y - start.y) * travel;
        const lift = 4 * travel * (1 - travel) * (wide ? 26 : 44);
        ellipse(c, x, y + 13, 7 * travel, 2, "#241f2524");
        this.pose(c, u.kind, u.team, 1 + u.walk, x, y - lift,
          fieldGlyphs[u.kind].scale * Math.min(1, travel * 5) * (1 + 0.23 * Math.sin(travel * Math.PI)));
      }
    }
    for (const shot of b.shots) {
      const p = shot.time / shot.life,
        start = project(shot, wide),
        end = project(this.formation.point(shot.to), wide),
        dx = end.x - start.x,
        dy = end.y - start.y;
      c.save();
      c.translate(start.x + dx * p, start.y + dy * p - 14 * Math.sin(Math.PI * p));
      c.rotate(Math.atan2(dy - 44 * Math.cos(Math.PI * p), dx));
      path(c, "#fff9d9ae", "", 0, -42, 0, -10, -1.5, -2, 0, -10, 1.5);
      path(c, "", shot.team ? "#a135303c" : "#33232a42", 1, -28, 2, -12, 1);
      path(c, "", "#342920", 1.2, -19, 0, 1, 0);
      path(c, ink, "", 0, -4, -2.5, 4, 0, -4, 2.5);
      path(c, shot.team ? red : ink, "", 0, -14, 0, -21, -2.4, -19, 0, -21, 2.4);
      c.restore();
    }
    for (const team of [0, 1] as const) this.commander(c, b, team, wide);
    if (!this.firstWave && b.active && b.time < 18) opening(c, b, wide);
    const labels: Point[] = [];
    for (const fx of effects)
      if (fx.handSlot === undefined && !this.cards.handled.has(fx) &&
          fx.style !== "charge" && fx.style !== "death" && fx.style !== "rally")
        this.effect(c, fx, wide, b, labels);
    if (!wide && b.units.some(u => u.x < 55 && u.y > 610))
      box(c, -6, 630, 39, 110, "#fff8e9e8", "#947b5e66", 0.8, 5);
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
      this.cardAt(c, b, p, card, 0, handWidth, sel?.key === i, i);
      if (!sel && card && !this.cards.moves.has(i) && b.hand.some((_, j) => b.canMergeHand(i, j))) {
        c.save();
        c.globalAlpha = 0.54 + 0.24 * Math.sin(5 * this.cards.time);
        corners(c, p, handWidth - 3, gold, 2.4);
        c.restore();
      }
    });
    const stock = pantry(wide);
    const spend = Math.sin(Math.PI * clamp((this.cards.time - this.cards.dealtAt) / 0.21));
    bun(c, stock.x, stock.y, 1 + spend * 0.17);
    text(c, String(b.buns), stock.x, stock.y + 20 - spend * 4, 22 + spend * 4, "#ffdb36", 3.5);
    this.recruit(c, b, wide);
    this.movingCards(c, b, wide);
    // Keep fortress numbers above the paths of incoming reinforcements.
    for (const team of [0, 1] as const) {
      c.save();
      if (wide) c.translate((team ? 701 : 199) - 216, 0);
      const y = wide ? 32 : team ? 28 : 763;
      const hp = b.hp[team];
      this.trailingHp[team] = Math.max(hp, hp + (this.trailingHp[team] - hp) * Math.exp(-dt * 2.8));
      box(c, 157, y - 5, 121, 10, "#70303a", ink, 1.5);
      c.fillStyle = "#ffce70";
      c.fillRect(158, y - 4, 119 * this.trailingHp[team] / health, 8);
      c.fillStyle = "#e64a4a";
      c.fillRect(158, y - 4, 119 * hp / health, 8);
      if (strikes[team]) box(c, 157, y - 6, 121, 12, "rgba(255,201,98," + strikes[team] * 0.7 + ")", "", 0, 2);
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
    if (sel && selection) this.dragged(c, b, sel, selection, wide);
    c.restore();
  }
  private recruit(c: C, b: Battle, wide: boolean) {
    const empty = b.hand.filter(card => !card).length;
    const ready = b.active && empty > 0 && b.buns >= b.cost;
    if (!ready) this.readyAt = -1;
    else if (this.readyAt < 0) this.readyAt = this.cards.time;
    const age = this.cards.time - this.readyAt;
    const bounce = ready ? Math.sin(Math.PI * Math.min(1, age * 3)) : 0;
    const press = Math.sin(Math.PI * clamp((this.cards.time - this.cards.dealtAt) / 0.13));
    c.save();
    c.translate(wide ? 645 : 216, (wide ? 513 : 857) - 4 * bounce);
    c.scale(1 + bounce * 0.045 - press * 0.05, 1 + bounce * 0.045 - press * 0.12);
    if (ready) {
      c.save();
      c.shadowColor = "#ffad16";
      c.shadowBlur = 14 + 6 * Math.sin(age * 4);
      box(c, -75, -30, 150, 60, "#ffcd56", "#fff1aa", 2, 7);
      c.restore();
    }
    box(c, -73, -28, 146, 58, ready ? "#7e311c" : "#665042", ink, 1.8, 6);
    box(c, -72, -27, 144, 51, ready ? "#b94122" : "#675347", ready ? "#ffe18c" : "#f5deb3", 1.4, 5);
    box(c, -69, -24, 138, 45, "", ready ? "#f79e46" : "#94806b", 1, 3);
    if (!ready) {
      const width = 128 * Math.min(1, b.buns / b.cost);
      box(c, -64, 14, 128, 4, "#392a23", "", 0, 2);
      if (width > 2) box(c, -64, 14, width, 4, "#f8c060", "", 0, 2);
    }
    const baseline = ready ? -1 : -5;
    text(c, "招兵", -29, baseline, 21, "#fff6dd", 1);
    path(c, "", "#fcd39966", 1, 0, baseline - 11, 0, baseline + 11);
    bun(c, 17, baseline, 0.5);
    text(c, String(b.cost), 43, baseline, 17, "#ffe39a", 1);
    c.restore();
  }

  private cardAt(c: C, b: Battle, pos: Point, slot: Card | null, team: Team, size: number,
    selected: boolean, key: number, pulse?: number, ready = false) {
    const full = b.config.rules.fullCharge;
    const m = !team ? this.cards.moves.get(key) : undefined;
    const age = m ? this.cards.time - m.start : 0;
    const elapsed = m ? age - travel[m.action] : 0;
    if (m && elapsed < 0 && m.action !== "dig" && m.action !== "merge") {
      this.tile(c, pos, null, team, size, false, full);
      return;
    }
    const kick = pulse === undefined ? 0 : Math.sin(pulse * tau) * (1 - pulse);
    const pop = m?.action === "merge" ? sealScale(age) :
      m ? 1 + 0.16 * Math.sin(clamp(elapsed / 0.21) * tau) * (1 - clamp(elapsed / 0.21)) : 1;
    const dig = m?.action === "dig" && slot === null ? 0.62 + 0.38 * easeOut(age / 0.15) : 1;
    const shake = m?.action === "merge" && slot?.level === b.config.rules.maxLevel
      ? Math.sin(elapsed * 87) * 2 * (1 - clamp((elapsed - 0.08) / 0.22)) : 0;
    c.save();
    c.translate(pos.x + shake, pos.y - kick * 3);
    const border = Math.min(pop, size === pitch ? 1.11 : 1.05);
    c.scale(dig * border + 0.09 * kick, dig * border - 0.11 * kick);
    let visibleCharge = slot?.charge ?? 0;
    if (slot && pulse !== undefined) {
      const gain = b.types[slot.kind].gain[slot.level - 1];
      const t = easeOut(pulse * 2);
      // Wrap through full on the step that actually dispatches a squad.
      const before = slot.charge - gain;
      visibleCharge = before < 0
        ? (pulse < 0.3 ? full + before * (1 - easeOut(pulse / 0.3)) : slot.charge)
        : before + gain * t;
    }
    this.tile(c, { x: 0, y: 0 }, slot, team, size, false, full, visibleCharge, pop / border);
    if (slot && size === pitch && (visibleCharge || pulse !== undefined)) {
      const length = size - 8;
      box(c, -length / 2, 15, length, 4.5, "#4a4237", "", 0, 2);
      const bar = length * Math.min(1, visibleCharge / full);
      if (bar > 0) box(c, -length / 2, 15, Math.max(2, bar), 4.5, ready ? gold : "#69da85", "", 0, 2);
      if (pulse !== undefined) {
        c.globalAlpha *= 1 - pulse;
        const r = 21 + pulse * 6;
        box(c, -r, -r, 2 * r, 2 * r, "#fffac330", ready ? gold : "#78e792", 2.5, 3);
      }
    }
    if (selected) {
      c.globalAlpha = 1;
      const r = size / 2 - 1;
      box(c, -r, -r, 2 * r, 2 * r, "#fffaf1ac");
      corners(c, {x: 0, y: 0}, size - 2, gold, 3);
    }
    c.restore();
  }

  private movingCards(c: C, b: Battle, wide: boolean) {
    for (const [key, m] of this.cards.moves) {
      const age = this.cards.time - m.start;
      if (age < 0) continue;
      const action = m.action;
      const t = clamp(age / travel[action]);
      const p = position(m, t);
      if (t < 1) {
        trail(c, m, t);
        c.save();
        c.translate(p.x, p.y);
        const scale = action === "draw" ? 0.40 + 0.58 * easeOut(t) :
          action === "merge" ? 1.2 - 0.55 * t : 1.17 - 0.17 * t;
        c.scale(scale, scale);
        c.rotate((action === "dig" ? -0.72 : -0.16) * Math.sin(Math.PI * t));
        this.token(c, m.card);
        c.restore();
        continue;
      }
      c.save();
      c.translate(p.x, p.y);
      const settle = age - travel[action];
      if (action === "merge") {
        promotion(c, age, m.card.level + 1, b.config.rules.maxLevel, !wide && key < b.hand.length);
      } else if (action === "dig") {
        earth(c, settle / 0.39);
        if (settle < 0.17) {
          c.globalAlpha = 1 - settle / 0.17;
          c.rotate(settle * 5);
          c.translate(6, -6 - settle * 60);
          spade(c);
        }
      } else if (action !== "cancel") {
        const v = settle / 0.21;
        burst(c, v, 7, 33, action === "draw" ? "#bb761e" : ink, 0.8);
        c.globalAlpha = (1 - v) * 0.76;
        corners(c, {x: 0, y: 0}, 40 + v * 15, gold, 3);
      }
      c.restore();
    }
  }

  private token(c: C, card: Card) {
    ellipse(c, 1, 15, 14, 3, "#281c2430");
    if (card.kind === shovel) spade(c);
    else {
      this.pose(c, card.kind, 0, 0, 0, 0, 1.45);
      text(c, String(card.level), 17, -16, 12, digits[card.level - 1], 2.4);
    }
  }

  private dragged(c: C, b: Battle, sel: Selection, card: Card, wide: boolean) {
    const hand = b.hand.length;
    const colors = { store: "#27998b", deploy: "#38834a", swap: "#317fc5", dig: "#9b6229", merge: "#ec9b16" };
    const labels = { store: "收回", swap: "交换", merge: "合成", deploy: "放置", dig: "开垦" };
    const drag = this.cards.drag!;
    const lift = clamp((this.cards.time - drag.start) / 0.13);
    const scale = 1 + 0.14 * easeOut(lift) + 0.09 * Math.sin(lift * Math.PI);
    const width = handPitch(hand) - 4;
    for (let i = 0; i < b.boards[0].length + hand; i++) {
      const action = b.dropAction(sel.key, i);
      if (!action) continue;
      const p = anchor(i, wide, hand), hover = i === sel.hover;
      const size = i < hand ? width - 2 : pitch - 2;
      c.save();
      c.globalAlpha = hover ? 0.97 : action === "merge" ? 0.82 : 0.5;
      if (hover) {
        box(c, p.x - size / 2, p.y - size / 2, size, size, colors[action] + "36", "#fffae9", 2);
        if (wide || i >= hand) path(c, "", colors[action] + "ab", 1.8, p.x, p.y, sel.pos.x, sel.pos.y);
      }
      corners(c, p, size, colors[action], hover ? 4 : 2);
      c.restore();
    }
    const points = drag.points;
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1], d = points[i];
      const t = i / points.length;
      path(c, "", "#60402730", 1 + 5 * t, a.x, a.y, d.x, d.y);
      if (i % 2) ellipse(c, a.x - 4, a.y + 4, 1 + t, 1, "#6b453c60");
    }
    const p = sel.pos;
    c.save();
    c.translate(p.x, p.y);
    c.rotate(drag.tilt + 0.045 * Math.sin(Math.PI * lift));
    c.scale(scale, scale);
    c.shadowColor = "#43220966";
    c.shadowBlur = 7;
    c.shadowOffsetY = 5;
    this.tile(c, { x: 0, y: 0 }, card, 0, width - 2, true, b.config.rules.fullCharge);
    c.restore();
    const action = b.dropAction(sel.key, sel.hover);
    if (action) {
      const r = action === "merge" ? 43 : 25;
      const x = Math.max(r, Math.min((wide ? 900 : 432) - r, p.x));
      const y = Math.max(13, p.y - width * scale / 2 - 16);
      box(c, x - r, y - 12, 2 * r, 24, "#382a25", colors[action], 2, 5);
      const name = action === "merge" ? "合成 · " + (card.level + 1) + "级" : labels[action];
      text(c, name, x, y, 14, "#fff9df");
    }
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
    const runner = this.runners[team];
    const [base, expanded] = b.config.patrol[team];
    const faster = f.mode === "patrol" && expanded < base &&
      b.boards[team].filter(s => s !== undefined).length > b.config.rules.openCount;
    const glow = runner.step(c, p, b.time, right, faster);
    const frame = f.mode === "patrol" ? runner.frame : f.frame;
    const bob = Math.abs(Math.sin(tau * frame / 19));
    const dir = right ? 1 : -1;
    ellipse(c, p.x, p.y, 14 - bob * 3, 3 - bob * 0.75, "#331a144d");
    c.save();
    c.translate(p.x, p.y - 1.7 * bob);
    c.rotate(runner.lean * 0.058 - dir * runner.turn * 0.13);
    c.scale(1 - runner.turn * 0.13, 1 - runner.turn * 0.055);
    const x = -(right ? 44 : 36) + dir * hipShift[frame];
    if (glow) {
      c.globalAlpha = 0.32 * glow;
      c.drawImage(this.sheet, frame * 128, 1536 + row * 168, 128, 168, x - dir * 12, -96, 80, 108);
      c.globalAlpha = 1;
      c.shadowColor = "#ffb426";
      c.shadowBlur = 10 * glow;
    }
    c.drawImage(this.sheet, frame * 128, 1536 + row * 168, 128, 168, x, -96, 80, 108);
    c.restore();
  }
  private tile(c: C, p: Point, slot: Card | null, team: Team, size: number, selected: boolean,
    fullCharge: number, visibleCharge = slot?.charge ?? 0, glyphScale = 1) {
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
      if (size === pitch && visibleCharge) {
        const inner = size - 3;
        const height = inner * Math.min(1, visibleCharge / fullCharge);
        c.fillStyle = "#c6e9ab";
        c.fillRect(-inner / 2, inner / 2 - height, inner, height);
      }
      ellipse(c, 0, 13, 14, 3, "#130d132b");
      this.pose(c, slot.kind, team, 0, 0, 1, (size === 54 ? 1.51 : 1.39) * glyphScale);
      text(c, String(slot.level), r - 7, 8 - r, 12, digits[slot.level - 1], 2.2);
      if (size !== pitch && slot.charge) {
        const width = size - 12;
        box(c, -width / 2, r - 7, width, 4, "#563f38", "", 0, 2);
        c.fillStyle = "#93dc74";
        c.fillRect(1 - width / 2, r - 6, (width - 2) * Math.min(1, slot.charge / fullCharge), 2);
      }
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
    const pos = project(this.formation.point(u), wide);
    const aim = u.aim ? project(this.formation.point(u.aim), wide) : pos;
    const dx = aim.x - pos.x,
      dy = aim.y - pos.y;
    const d = Math.hypot(dx, dy) || 1;
    const frame = u.attack - spec.windup;
    const impact = u.aim ? Math.max(0, 1 - Math.abs(frame) / 6) : 0;
    const recoil = Math.max(0, (u.hurt - 1.05) / 0.2);
    const wind = u.aim && frame < 0 ? Math.sin(Math.PI * u.attack / spec.windup) : 0;
    const lunge = impact * (u.kind === 1 ? 6 : u.kind === 2 ? 7 : -2.5) - wind * (u.kind ? 2 : 4);
    const lift = (u.kind === 1 ? 5 : 1) * impact;
    c.save();
    c.translate(pos.x, pos.y);
    // Project only the impulse: keep the characters readable on both axes.
    c.save();
    c.translate(
      (dx / d) * lunge + recoil * 3 * (wide ? -u.knockY : u.knockX),
      (dy / d) * lunge + recoil * 3 * (wide ? u.knockX : u.knockY) - lift,
    );
    const knock = wide ? -u.knockY : u.knockX;
    c.rotate((dx / d) * (impact * 0.18 - wind * 0.12) + knock * recoil * 0.28);
    c.scale(1 + recoil * 0.12 + wind * 0.05, 1 - recoil * 0.15 - wind * 0.055);
    c.globalAlpha = 1 - recoil * 0.35;
    // Align the atlas hit pose with the configured windup, even for a longer swing.
    let cel = 1 + u.walk;
    if (u.attack >= 0) {
      const pose = frame < 0
        ? u.attack * (spec.atlasWindup / spec.windup)
        : spec.atlasWindup + frame * ((spec.atlasFrames - spec.atlasWindup) / Math.max(1, spec.frames - spec.windup));
      cel = 1 + walkFrames + Math.min(spec.atlasFrames - 1, Math.floor(pose));
    }
    if (u.kind === 2 && impact > 0.65) {
      c.save();
      c.globalAlpha = 0.25 * impact;
      this.pose(c, u.kind, u.team, cel, -dx / d * 6, -dy / d * 6, fieldGlyphs[u.kind].scale);
      c.restore();
    }
    this.pose(c, u.kind, u.team, cel, 0, 0, fieldGlyphs[u.kind].scale);
    if (recoil > 0.5) {
      c.globalAlpha = (recoil - 0.5) * 1.65;
      c.globalCompositeOperation = "lighter";
      this.pose(c, u.kind, u.team, cel, 0, 0, fieldGlyphs[u.kind].scale);
    }
    c.restore();
    if (u.kind === 1 && impact > 0.5) {
      c.save();
      c.rotate(Math.atan2(dy, dx));
      c.globalAlpha = impact * 0.8;
      c.beginPath();
      c.arc(4, 0, 9 + 5 * impact, -0.94, 0.94);
      c.strokeStyle = "#ffcc65";
      c.lineWidth = 2.8;
      c.stroke();
      c.restore();
    }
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
    const offset = e.target && this.formation.point(e.target);
    const origin = offset ? { x: e.x + offset.x - e.target!.x, y: e.y + offset.y - e.target!.y } : e;
    const pos = e.handSlot === undefined ? project(origin, wide) : slotAt(e.handSlot, wide, b.hand.length);
    c.translate(pos.x, pos.y);
    c.globalAlpha = Math.min(1, (1 - p) * 2);
    if (e.style === "rally") {
      const facing = e.side ? 1 : -1;
      c.rotate(wide ? (facing === 1 ? Math.PI : 0) : (facing * Math.PI) / 2);
      const radius = b.config.defense.radius * (1 - (1 - p) ** 3);
      c.globalAlpha *= 0.68;
      for (let i = 0; i < 25; i++) {
        const a = (i / 24 - 0.5) * 2.56;
        const r = radius * (0.79 + (i * 7 % 13) / 48);
        ellipse(c, Math.cos(a) * r, Math.sin(a) * r, 2.8 * (1 - p), 1.7, e.side ? red : ink);
      }
      for (let i = 0; i < 3; i++) {
        c.beginPath();
        c.arc(0, 0, radius * (1 - i * 0.11), -1.24 + i * 0.18, 1.24 - i * 0.18);
        c.strokeStyle = i === 1 ? "#fffbe7" : e.side ? red : ink;
        c.lineWidth = (1 - p) * (i === 0 ? 4 : 2);
        c.stroke();
      }
    } else if (e.style === "hit") {
      impact(c, e, wide);
      if (e.target && e.target.hp <= 0 && e.time < 0.23 &&
          b.effects.some(d => d.style === "death" && d.time === e.time && d.x === e.x && d.y === e.y)) {
        const t = e.time / 0.23;
        for (let i = -1; i <= 1; i++) {
          c.save();
          c.globalAlpha *= 1 - t;
          c.translate(i * 11 * t, -Math.sin(Math.PI * t) * (9 + i * 3));
          c.rotate(i * t * 0.9);
          c.beginPath();
          c.rect(i * 11 - 5.5, -19, 11, 38);
          c.clip();
          this.pose(c, e.target.kind, e.target.team, 0, 0, 0, 1);
          c.restore();
        }
      }
      // Fan out damage labels, skipping a number only when all nine positions are occupied.
      let x = pos.x,
        y = pos.y - 21 - p * 18;
      for (let i = 0; i < 9; i++) {
        x = pos.x + [0, -1, 1][i % 3] * 17;
        y = pos.y - 21 - p * 18 - Math.floor(i / 3) * 12;
        if (labels?.some(q => Math.abs(q.x - x) < 16 && Math.abs(q.y - y) < 11)) continue;
        labels?.push({ x, y });
        text(c, String(e.damage), x - pos.x, y - pos.y, 11, "#ffdc35", 2);
        break;
      }
    } else if (e.style === "dust") {
      earth(c, p);
    } else if (e.style === "death") {
      burst(c, clamp(e.time / 0.32), 10, 25, ink, 0.85);
      c.globalAlpha *= 0.38 * (1 - p);
      c.rotate(e.x * 0.13);
      for (let i = 0; i < 11; i++) {
        const d = i * 1.7 * easeOut(p * 6);
        const r = 7 / (1 + i * i * 0.06);
        ellipse(c, Math.sin(i * 26) * d, Math.cos(i * 26) * d, r, r * 0.85, ink);
      }
    } else if (e.style === "level") {
      // Leave the castle health strip between the reserve and the board readable.
      promotion(c, e.time, e.damage, b.config.rules.maxLevel, !wide && e.handSlot !== undefined);
    } else {
      const color = "#fcbd32";
      c.shadowColor = color;
      c.shadowBlur = 11;
      const r = 18 + 7 * p;
      box(c, -r, -r, r * 2, r * 2, "#fff2", color, 3);
      for (let i = 0; i < 8; i++) ellipse(c, Math.cos(i * 5) * 20, -p * 44 + Math.sin(i) * 16, 2, 4, "white");
    }
    c.restore();
  }
}
