import { Battle, Card, FX, Point, Team, center, handCenter } from "./Battle";

// Only project the anchors. Characters, card faces and labels always stay upright.
export function project(p: Point, wide: boolean) {
  return wide ? { x: 869 - p.y, y: 37 + p.x } : p;
}
export const campAt = (team: Team, i: number, wide: boolean) => project(center(team, i), wide);
export function slotAt(i: number, wide: boolean, count: number) {
  const p = handCenter(i, count);
  return wide ? { x: p.x + 192, y: 514 } : p;
}
export function anchor(key: number, wide: boolean, count: number) {
  return key < count ? slotAt(key, wide, count) : campAt(0, key - count, wide);
}
export const pantry = (wide: boolean) => wide ? { x: 235, y: 508 } : { x: 43, y: 791 };

export type Drop = NonNullable<ReturnType<Battle["dropAction"]>>;
export type Selection = { key: number; pos: Point; hover: number };
export const dealInterval = 0.07;
export const travel = { draw: 0.32, merge: 0.10, dig: 0.10, swap: 0.18, deploy: 0.115, store: 0.19, cancel: 0.17 };
export type Move = {
  action: keyof typeof travel;
  card: Card;
  from: Point;
  to: Point;
  start: number;
  arc: number;
  bend: number;
};

export const clamp = (t: number) => Math.min(1, Math.max(0, t));
export const easeOut = (t: number) => 1 - (1 - clamp(t)) ** 3;

export function position(m: Move, fraction: number) {
  const t = m.action === "draw" ? clamp(fraction) : easeOut(fraction);
  const { from, to } = m;
  const lift = 4 * t * (1 - t);
  const dx = to.x - from.x, dy = to.y - from.y;
  const bend = (m.bend * lift) / (Math.hypot(dx, dy) || 1);
  return { x: from.x + dx * t - dy * bend, y: from.y + dy * t + dx * bend - m.arc * lift };
}

// Battle commits commands immediately. This clock owns only their visual aftermath.
export class CardMotion {
  time = 0;
  dealtAt = -1;
  moves = new Map<number, Move>();
  handled = new WeakSet<FX>();
  drag?: { key: number; start: number; tilt: number; points: (Point & { at: number })[] };

  advance(dt: number) {
    this.time += dt;
    for (const [key, m] of this.moves) {
      const tail = m.action === "merge" ? 0.62 : m.action === "dig" ? 0.39 : 0.21;
      if (this.time - m.start > travel[m.action] + tail) this.moves.delete(key);
    }
    if (this.drag) {
      this.drag.tilt *= Math.exp(-dt * 13);
      while (this.drag.points.length > 1 && this.time - this.drag.points[0].at > 0.105) this.drag.points.shift();
    }
  }

  track(sel: Selection) {
    this.moves.delete(sel.key);
    if (this.drag?.key !== sel.key) this.drag = { key: sel.key, start: this.time, points: [], tilt: 0 };
    const { points } = this.drag;
    const last = points[points.length - 1];
    if (last) {
      const dx = sel.pos.x - last.x;
      if (Math.hypot(dx, sel.pos.y - last.y) < 2) return;
      this.drag.tilt = Math.max(-0.15, Math.min(0.15, this.drag.tilt + dx * 0.005));
    }
    points.push({ ...sel.pos, at: this.time });
    if (points.length > 7) points.shift();
  }

  deal(b: Battle, empty: number[], wide: boolean) {
    this.dealtAt = this.time;
    empty.forEach((key, i) => {
      const from = pantry(wide), to = slotAt(key, wide, b.hand.length);
      this.moves.set(key, {
        action: "draw", card: b.hand[key]!, from, to,
        start: this.time + i * dealInterval, arc: 34 + (to.x - from.x) * 0.115, bend: 0,
      });
    });
  }

  drop(b: Battle, sel: Selection, wide: boolean, card: Card, action: Drop | "cancel", firstFX: number) {
    // Replace only feedback emitted by this command; the opponent still uses simulation FX.
    for (let i = firstFX; i < b.effects.length; i++) this.handled.add(b.effects[i]);
    const key = action === "cancel" ? sel.key : sel.hover;
    const to = anchor(key, wide, b.hand.length), home = anchor(sel.key, wide, b.hand.length);
    const start = this.time;
    if (action === "swap") {
      this.moves.set(sel.key, { action, card: b.source(sel.key)!, from: to, to: home, start, arc: 5, bend: 14 });
    }
    this.moves.set(key, {
      action, card, from: sel.pos, to, start,
      arc: action === "store" ? 24 : action === "dig" ? 12 : 5, bend: action === "swap" ? 12 : 0,
    });
    this.drag = undefined;
  }
}
