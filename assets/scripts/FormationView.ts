import type { Point, Unit } from "./Battle";

type Display = Point & { dx: number; dy: number };

// Keep offsets in the 432 × 960 world so a resize rotates the entire formation.
export class FormationView {
  private positions = new WeakMap<Point, Display>();
  private points: Display[] = [];

  reset(): void {
    this.positions = new WeakMap();
    this.points.length = 0;
  }

  point(p: Point): Point {
    return this.positions.get(p) ?? p;
  }

  update(units: readonly Unit[], dt: number): void {
    const points = this.points;
    const decay = Math.exp(-6 * dt);
    const repel = 0.5 * (1 - Math.exp(-21 * dt));
    points.length = units.length;
    for (let i = 0; i < units.length; i++) {
      const unit = units[i];
      let p = this.positions.get(unit);
      if (!p) {
        p = { x: 0, y: 0, dx: 0, dy: 0 };
        this.positions.set(unit, p);
      }
      // Follow actual movement immediately. Only the visual spacing fades.
      p.x = unit.x + p.dx * decay;
      p.y = unit.y + p.dy * decay;
      points[i] = p;
    }

    // Two gentle passes spread pressure through a cluster of touching glyphs.
    const gap = 27; // Approximate ink diameter, independent of viewport and hit range.
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < points.length; i++) {
        const a = points[i];
        for (let j = i + 1; j < points.length; j++) {
          const b = points[j];
          const dx = a.x - b.x, dy = a.y - b.y;
          const d2 = dx * dx + dy * dy;
          if (d2 >= gap * gap) continue;
          const d = Math.sqrt(d2);
          const push = (gap - d) * repel;
          const x = d ? (dx * push) / d : push;
          const y = d ? (dy * push) / d : 0;
          a.x += x;
          a.y += y;
          b.x -= x;
          b.y -= y;
        }
      }
    }
    // Restrict displacements along the advance axis to keep the front readable.
    const maxStep = Math.min(5, 96 * dt);
    for (let i = 0; i < points.length; i++) {
      const p = points[i], u = units[i];
      const x = Math.max(-12, p.dx - maxStep, Math.min(12, p.dx + maxStep, p.x - u.x));
      const y = Math.max(-9, p.dy - maxStep, Math.min(9, p.dy + maxStep, p.y - u.y));
      p.x = Math.max(14, Math.min(418, u.x + x));
      p.y = Math.max(94, Math.min(744, u.y + y));
      p.dx = p.x - u.x;
      p.dy = p.y - u.y;
    }
  }
}
