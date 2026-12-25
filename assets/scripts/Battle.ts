// All simulation distances use the 432 x 960 portrait field, independent of the viewport.
export const step = 1 / 30,
  duration = 900,
  health = 3000,
  walkFrames = 12,
  maxRecruitCost = 30,
  pitch = 46;
export const fullCharge = 300;
const troopKinds = [
  { name: "弓", gap: 1.42, siege: 0.06, windup: 9, cap: 30 },
  { name: "盾", gap: 1.1, siege: 0.09, windup: 5, cap: 20 },
  { name: "刀", gap: 0.84, siege: 0.11, windup: 8, cap: 24 },
];

function record(value: unknown, path: string) {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error(path + " 应为对象");
  return value as Record<string, unknown>;
}

export function parseBattleConfig(data: unknown) {
  const config = record(data, "battle-config.json");
  return troopKinds.map((kind) => {
    const name = kind.name + "兵";
    const row = record(config[name], name);
    function positive(value: unknown, field: string): number {
      if (typeof value !== "number" || !Number.isFinite(value) || value <= 0)
        throw new Error(name + "." + field + " 应为正数");
      return value;
    }
    function levels(field: string, limit?: number) {
      const values = row[field];
      if (!Array.isArray(values) || (values.length !== 5 && values.length !== 6))
        throw new Error(name + "." + field + " 需要 5 或 6 个等级");
      const levels = values.length === 5 ? values.concat(values[4]) : values;
      return levels.map((value, i) => {
        const key = field + " 第" + (i + 1) + "级";
        const n = positive(value, key);
        if (limit && (!Number.isInteger(n) || n > limit))
          throw new Error(name + "." + key + " 应为 1 到 " + limit + " 的整数");
        return n;
      });
    }
    const reduction = record(row.对目标减伤百分比, name + ".对目标减伤百分比");
    const multiplier = troopKinds.map((target) => {
      const key = target.name + "兵";
      const percent = reduction[key];
      if (typeof percent !== "number" || !Number.isFinite(percent) || percent < 0 || percent > 100)
        throw new Error(name + " 对 " + key + " 减伤应为 0 到 100");
      return (100 - percent) / 100;
    });
    return {
      ...kind,
      range: positive(row.攻击距离, "攻击距离"),
      attackSpeed: row.攻击速度 === undefined ? 1 : positive(row.攻击速度, "攻击速度"),
      speed: positive(row.移动速度, "移动速度"),
      gain: levels("每次巡营产兵进度", fullCharge),
      batch: levels("每批产兵数量", kind.cap),
      damage: levels("攻击力"),
      hp: levels("血量"),
      multiplier,
    };
  });
}
export type BattleConfig = ReturnType<typeof parseBattleConfig>;
export const shovel = 3;
export type Team = 0 | 1;
export type Phase = "fight" | "win" | "loss" | "draw";
export type Point = { x: number; y: number };
export type Card = { kind: number; level: number; wave: number; charge: number };
export type Slot = Card | null;
export type Cell = Slot | undefined; // undefined = terrain, null = open camp
export type Unit = Point & {
  team: Team;
  kind: number;
  level: number;
  id: number;
  lane: number;
  hp: number;
  age: number;
  walk: number;
  hurt: number;
  knockX: number;
  knockY: number;
  turn: number;
  turnTime: number;
  repel: number;
  drawDelay: boolean;
  wait: number;
  attack: number;
  aim: Unit | Point | null;
  attackers: number;
};
export type FX = Point & {
  style: "dust" | "hit" | "level" | "death" | "deploy" | "draw" | "rally";
  time: number;
  life: number;
  damage: number;
  side?: Team;
  handSlot?: number;
};
export type Shot = Point & { team: Team; to: Unit | Point; time: number; life: number; damage: number };
export const center = (team: Team, i: number) => ({
  x: 216 + ((i % 7) - 3) * pitch,
  y: team ? 108 + Math.floor(i / 7) * pitch : 730 - Math.floor(i / 7) * pitch,
});
export const handCenter = (i: number) => ({ x: 100 + 58 * i, y: 797 });
const card = (kind: number, level = 1): Card => ({ kind, level, wave: 0, charge: 0 });
const canMerge = (a: Cell, b: Cell) =>
  !!a && !!b && a.kind !== shovel && a.kind === b.kind && a.level === b.level && a.level < 6;
const initialCamp = [2, 4, 9, 10, 11];
const board = () =>
  Array.from({ length: 28 }, (_, i): Cell => (initialCamp.indexOf(i) >= 0 ? null : undefined));
// The first rear bow takes F552..565 to land, the front shield F666..676.
type Flight = { origin: Point; target: Point; age: number; ticks: number; squad: Unit[] };
export const counterRadius = 140;
const other = (team: Team): Team => (team ? 0 : 1);
function adjacent(i: number, j: number) {
  return Math.abs((i % 7) - (j % 7)) + Math.abs(Math.floor(i / 7) - Math.floor(j / 7)) === 1;
}
export function openable(cells: Cell[], i: number) {
  return (
    i >= 0 &&
    i < cells.length &&
    cells[i] === undefined &&
    cells.some((slot, j) => slot !== undefined && adjacent(i, j))
  );
}
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

function army(enemy = false) {
  const hand: Slot[] = [card(enemy ? 2 : 0), card(0), card(enemy ? 2 : 1), card(1), card(shovel)];
  return { hand, spent: 0, cost: 8 };
}
// The opening occupies source frames 105..255 inclusive at 30 Hz.
// This track observes the board. It never gates a battle tick or consumes RNG.
const introTicks = 151;
const home = 2;
const directions = [7, 1, -7, -1]; // forward, right, rear, left in camp space
// Exposure of the 19 HD cels during the first five strides, starting at F256.
// Repeated frames are holds in the recording. Turns do not restart the cycle.
const entryCels = [
  5, 6, 6, 7, 8, 9, 10, 11, 12, 13, 14, 14, 16, 17, 0, 1, 2, 3, 3, 5, 6, 7, 7, 8, 9, 10, 11, 12, 13, 14, 15,
  16, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 1, 1, 2, 3, 4, 5, 6, 6, 8, 9, 9, 10,
  11, 12, 13, 14, 15, 16, 17, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 0, 1, 2, 3,
  3,
];

// Stride boundaries measured in the captured patrol. Interpolate between
// them, then carry on at the mean cadence regardless of direction or speed.
const strideStarts = [
  345, 364, 383, 402, 421, 439, 457, 475, 495, 513, 533, 552, 571, 590, 608, 627, 646, 663, 682, 701, 720, 739,
];
const strideCels = [1, 2, 3, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 12, 13, 14, 16, 17, 18];
function runCel(t: number) {
  if (t < entryCels.length) return entryCels[t];
  const source = t + 256;
  const end = strideStarts.findIndex((n) => n > source);
  const start = strideStarts[end < 0 ? strideStarts.length - 1 : end - 1];
  const period = end < 0 ? 18.75 : strideStarts[end] - start;
  return strideCels[Math.round(((source - start) * 19) / period) % 19];
}

// A newly opened tile can close a loop while the runner is on the inside.
// Walk the outside from the rear-left corner to find its clockwise exit.
// The directed edge disambiguates spurs that have to be visited both ways.
function perimeterExit(cells: Cell[], at: number, incoming: number) {
  const start = cells.findIndex((slot) => slot !== undefined);
  let cell = start, heading = 0, first = -1, exit = -1;
  for (let edge = 0; edge < 4 * cells.length; edge++) {
    const dir = [3, 0, 1, 2].map((turn) => (heading + turn) % 4).find((dir) => {
      const next = cell + directions[dir];
      return cells[next] !== undefined && adjacent(cell, next);
    });
    if (dir === undefined || (cell === start && dir === first)) break;
    if (first < 0) first = dir;
    if (cell === at) {
      if (heading === incoming) return dir;
      exit = dir;
    }
    cell += directions[dir];
    heading = dir;
  }
  // If surrounded by a new ring of land, continue straight to its boundary.
  if (exit >= 0) return exit;
  const ahead = at + directions[incoming];
  return adjacent(at, ahead) && cells[ahead] !== undefined ? incoming : (incoming + 2) % 4;
}

class Commander {
  x = 216;
  y: number;
  mode: "intro" | "return" | "patrol" = "intro";
  frame = 0;
  facing: number;
  wideFacing: number;
  private cell = home;
  private heading = 0;
  private progress = 0;
  private next = 9;
  constructor(private team: Team) {
    this.y = team ? 333 : 507;
    this.facing = team ? 1 : -1;
    this.wideFacing = -this.facing;
  }

  tick(cells: Cell[], tick: number): number | undefined {
    const t = tick - introTicks;
    if (t < 0) {
      this.frame = tick;
      return;
    }
    this.frame = runCel(t);
    const travel = this.team ? 69 : 91;
    if (t <= travel) {
      this.mode = "return";
      this.facing = -1;
      this.wideFacing = this.team ? 1 : -1;
      const destination = center(this.team, home);
      const startY = this.team ? 333 : 508;
      // The capture advances slightly faster around the third stride.
      const boost = Math.max(0, 1 - Math.abs(t - 44) / 14);
      const ratio = (t + 1.4 * boost) / travel;
      this.x = 216 + (destination.x - 216) * ratio;
      this.y = startY + (destination.y - startY) * ratio;
      return t === travel ? home : undefined;
    }
    let arrived: number | undefined;
    this.mode = "patrol";
    // Measured time per cell before and after the first camp extension.
    const expanded = cells.some((slot, i) => slot !== undefined && initialCamp.indexOf(i) < 0);
    const span = this.team ? (expanded ? 13 : 14.5) : expanded ? 16.25 : 18.75;
    this.progress += 1 / span;
    if (this.progress >= 1) {
      this.progress -= 1;
      this.cell = this.next;
      arrived = this.cell;
      this.heading = perimeterExit(cells, this.cell, this.heading);
      this.next = this.cell + directions[this.heading];
    }
    const a = center(this.team, this.cell),
      b = center(this.team, this.next);
    this.x = a.x + (b.x - a.x) * this.progress;
    this.y = a.y + (b.y - a.y) * this.progress;
    this.facing = this.heading < 2 ? 1 : -1;
    if (a.y !== b.y) this.wideFacing = Math.sign(a.y - b.y);
    return arrived;
  }
}
export class Battle {
  constructor(readonly types: BattleConfig) {}

  time = 0;
  phase: Phase = "fight";
  hp = [health, health];
  kills = 0;
  armies = [army(), army(true)];
  flights: Flight[] = [];
  private rallyUntil = [0, 0];
  private rallyX = [216, 216];
  private nextCounter = [0, 0];
  boards = [board(), board()];
  get hand() {
    return this.armies[0].hand;
  }
  get cost() {
    return this.armies[0].cost;
  }
  units: Unit[] = [];
  effects: FX[] = [];
  shots: Shot[] = [];
  counts = [
    [0, 0, 0],
    [0, 0, 0],
  ];
  flags = [new Commander(0), new Commander(1)];
  private id = 0;
  private aiAt = 1;
  private opening = 0;
  private tickCount = 0;
  funds(team: Team) {
    return 1 + Math.floor(this.time) - this.armies[team].spent;
  }
  get buns() {
    return this.funds(0);
  }
  get active() {
    return this.phase === "fight";
  }
  recruit(team: Team = 0) {
    const a = this.armies[team],
      cells = this.boards[team];
    if (!this.active) return "";
    if (a.hand.every(Boolean)) return "手牌已满";
    if (this.funds(team) < a.cost) return "包子不足";
    const k = a.spent ? Math.floor(Math.random() * 3) : 2;
    const pick = [k, k, (k + 1) % 3, (k + 2) % 3];
    if (a.spent)
      for (let i = 3; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [pick[i], pick[j]] = [pick[j], pick[i]];
      }
    const slots: number[] = [];
    a.hand.forEach((v, i) => {
      if (!v) slots.push(i);
    });
    const needLand =
      !a.hand.some((c) => c?.kind === shovel) &&
      cells.some((_, i) => openable(cells, i)) &&
      (slots.length >= 3 || !cells.some((c) => c === null));
    a.spent += a.cost;
    a.cost = Math.min(maxRecruitCost, a.cost + 4);
    slots.forEach((i, j) => {
      a.hand[i] = card(needLand && j === slots.length - 1 ? shovel : pick[j % 4]);
      if (!team) this.handEffect(i, "draw");
    });
    return "";
  }
  private handEffect(handSlot: number, style: "draw" | "level") {
    const { x, y } = handCenter(handSlot);
    this.effects.push({
      x, y, handSlot, style,
      time: 0,
      life: style === "level" ? 0.78 : 0.36,
      damage: this.hand[handSlot]!.level,
    });
  }
  canMergeHand(from: number, to: number) {
    return this.active && from !== to && canMerge(this.hand[from], this.hand[to]);
  }
  mergeHand(from: number, to: number) {
    if (!this.canMergeHand(from, to)) return false;
    this.hand[from] = null;
    this.hand[to]!.level++;
    this.handEffect(to, "level");
    return true;
  }
  source(key: number, team: Team = 0) {
    return key < 5 ? this.armies[team].hand[key] : this.boards[team][key - 5];
  }
  legal(key: number, i: number, team: Team = 0) {
    const c = this.source(key, team),
      cells = this.boards[team];
    if (!this.active || !c || !Number.isInteger(i) || i < 0 || i >= cells.length || key === i + 5)
      return false;
    if (c.kind === shovel) return openable(cells, i);
    const dest = cells[i];
    return dest !== undefined && (!dest || key >= 5 || canMerge(c, dest));
  }
  place(key: number, i: number, team: Team = 0) {
    if (!this.legal(key, i, team)) return false;
    const cells = this.boards[team],
      c = this.source(key, team)!,
      dest = cells[i];
    const merge = canMerge(c, dest);
    if (key < 5) this.armies[team].hand[key] = null;
    else cells[key - 5] = merge ? null : dest;
    let style: FX["style"] = "deploy";
    if (c.kind === shovel) {
      cells[i] = null;
      style = "dust";
    } else if (dest && merge) {
      dest.level++;
      dest.charge = Math.max(dest.charge, c.charge);
      style = "level";
    } else {
      cells[i] = c;
    }
    const p = center(team, i);
    this.fx(p, style, style === "level" ? 0.78 : 0.45, merge ? dest!.level : 0);
    return true;
  }
  private opponent() {
    if (this.time < this.aiAt) return;
    const cells = this.boards[1],
      hand = this.armies[1].hand;
    this.aiAt = this.time + 2.4;
    // Split the opening blades; both placements consume real starting cards.
    if (this.opening < 2) {
      const index = this.opening++;
      if (this.place(index * 2, 9 + index * 2, 1)) return;
    }
    const threat = [0, 0, 0];
    for (const c of this.boards[0]) if (c) threat[c.kind] += c.level;
    // Shields screen bows; blades push a flank against a line of shields.
    const priority = [threat[2], threat[0] + 1, threat[1]];
    let from = -1,
      to = -1,
      best = -Infinity;
    const score = (key: number, i: number, value: number) => {
      if (value > best) {
        from = key;
        to = i;
        best = value;
      }
    };
    const room = cells.some((c) => c === null);
    hand.forEach((c, key) => {
      if (!c) return;
      cells.forEach((dest, i) => {
        if (!this.legal(key, i, 1)) return;
        const row = Math.floor(i / 7),
          side = Math.abs((i % 7) - 3);
        if (c.kind === shovel) {
          const neighbors = cells.filter((slot, j) => slot !== undefined && adjacent(i, j)).length;
          score(key, i, (room ? -15 : 15) + neighbors * 2 - side - row);
          return;
        }
        const position = c.kind === 0 ? -row * 4 - side : row * 3 + (c.kind === 1 ? -side : side);
        const faces = this.boards[0].some((v, j) => v && v.kind === [2, 0, 1][c.kind] && i % 7 === j % 7);
        score(key, i, position + Math.min(6, priority[c.kind]) + (faces ? 3 : 0) + (dest ? 9 : 0));
      });
    });
    if (from >= 0) {
      this.place(from, to, 1);
      return;
    }
    for (let i = 0; i < cells.length; i++) {
      const c = cells[i];
      if (!c || c.level >= 6) continue;
      const j = cells.findIndex((v, j) => j !== i && v?.kind === c.kind && v.level === c.level);
      if (j >= 0) {
        const keepFront = c.kind !== 0;
        const keepI = keepFront ? i > j : i < j;
        this.place(5 + (keepI ? j : i), keepI ? i : j, 1);
        return;
      }
    }
    if (this.recruit(1)) this.aiAt = this.time + 0.4;
  }
  private fx(p: Point, style: FX["style"], life: number, damage = 0, side?: Team) {
    this.effects.push({ x: p.x, y: p.y, style, time: 0, life, damage, side });
  }
  // An arrival is an edge, not occupancy. Reversing over a tile counts again.
  private visit(team: Team, slot: number) {
    const c = this.boards[team][slot];
    if (!c) return;
    const spec = this.types[c.kind];
    if (c.charge < fullCharge) c.charge += spec.gain[c.level - 1];
    if (c.charge < fullCharge) return;
    // A capped camp holds one ready batch until the next visit. Reserve
    // space for any batches already committed but not yet on the field.
    let room = spec.cap - this.counts[team][c.kind];
    for (const { squad } of this.flights)
      if (squad[0].team === team && squad[0].kind === c.kind) room -= squad.length;
    if (room <= 0) return;
    c.charge -= fullCharge;
    const amount = Math.min(spec.batch[c.level - 1], room);
    const squad: Unit[] = [];
    const cells = this.boards[team],
      dir = team ? 1 : -1;
    let left = 6,
      right = 0,
      row = 0;
    cells.forEach((c, i) => {
      if (c === undefined) return;
      left = Math.min(left, i % 7);
      right = Math.max(right, i % 7);
      row = Math.max(row, Math.floor(i / 7));
    });
    // Use the perimeter of the expanded camp, not the producer's tile, as the exit.
    const col = slot % 7,
      wing = Math.sign(col - 3) || (team ? -1 : 1);
    const exits = c.kind === 0 && c.level === 1 ? [-1, 1, 0] : [0, wing, -wing];
    const responding = this.time < this.rallyUntil[team];
    const side = responding ? 0 : exits[c.wave % 3];
    const offset = [6, 44, -14][c.kind];
    const middle = responding ? this.rallyX[team] : Math.max(40, Math.min(392, center(team, slot).x + pitch + offset));
    const edge = center(team, side < 0 ? left : right).x;
    const x = side ? Math.max(40, Math.min(392, edge + side * 72)) : middle;
    const advance = responding ? 38 : side ? 8 : c.kind === 0 ? 66 : 38;
    const y = center(team, row * 7).y + dir * advance;
    const lane = responding
      ? middle
      : side
        ? 216 + side * (c.kind === 2 ? 142 : 105)
        : 216 + (col - 3) * 30;
    // Larger configured waves spread into additional ranks inside the field.
    const width = Math.max(3, Math.ceil(Math.sqrt(amount)));
    const margin = 14 + (width - 1) * 9.5;
    const originX = Math.max(margin, Math.min(432 - margin, x));
    for (let j = 0; j < amount; j++) {
      const id = ++this.id;
      const rank = Math.floor(j / width);
      const file = (j % width) - (Math.min(width, amount - rank * width) - 1) / 2;
      const lead = rank ? (1 - rank) * 14 : (amount > 3 ? 17 : 0) + (1 - Math.abs(file)) * 6 + (id % 3) * 2;
      squad.push({
        team,
        x: originX + file * 19,
        y: Math.max(94, Math.min(744, y + dir * lead)),
        id,
        lane: lane + file * 21,
        kind: c.kind,
        level: c.level,
        hp: spec.hp[c.level - 1],
        age: 0,
        walk: id % walkFrames,
        hurt: 0,
        knockX: 0,
        knockY: 0,
        wait: 0.2,
        drawDelay: true,
        attack: -1,
        aim: null,
        attackers: 0,
        turn: 0,
        turnTime: 0,
        repel: 0,
      });
    }
    c.wave++;
    const origin = center(team, slot);
    this.flights.push({ origin, target: { x, y }, age: 0, ticks: slot < 7 ? 13 : 10, squad });
  }

  private land({ target, squad }: Flight) {
    const { team, kind } = squad[0];
    if (kind && this.time < this.rallyUntil[team] && this.time >= this.nextCounter[team])
      this.counter(team, target);
    this.units.push(...squad);
    this.counts[team][kind] += squad.length;
  }
  // A fresh melee squad can break a siege. Cancel committed swings,
  // but leave arrows that were already in flight alone.
  private counter(team: Team, origin: Point) {
    this.nextCounter[team] = this.time + 21;
    this.fx(origin, "rally", 0.55, 0, team);
    for (const v of this.units) {
      if (v.team === team || distance(v, origin) > counterRadius) continue;
      this.disengage(v);
      v.attack = -1;
      v.repel = 0.55;
      v.wait = Math.max(v.wait, 1.1);
    }
  }
  private disengage(u: Unit) {
    if (u.aim && "hp" in u.aim) u.aim.attackers--;
    u.aim = null;
  }
  private hit(from: Point & { team: Team }, to: Unit | Point, damage: number) {
    if ("hp" in to) {
      if (to.hp <= 0) return;
      to.hp -= damage;
      const d = distance(from, to) || 1;
      to.knockX = (to.x - from.x) / d;
      to.knockY = (to.y - from.y) / d;
      to.hurt = 1.25;
      if (to.hp <= 0) {
        this.disengage(to);
        if (from.team === 0) this.kills++;
        this.counts[to.team][to.kind]--;
        this.fx(to, "death", 1.55);
      }
    } else {
      const side = other(from.team);
      this.hp[side] = Math.max(0, this.hp[side] - damage);
      if (this.time >= this.rallyUntil[side]) {
        this.rallyUntil[side] = this.time + 6;
        this.rallyX[side] = to.x;
      }
    }
    this.fx(to, "hit", 0.48, damage, other(from.team));
  }
  private release(u: Unit, to: Unit | Point) {
    const spec = this.types[u.kind],
      range = distance(u, to);
    let damage = spec.damage[u.level - 1];
    if ("hp" in to) {
      if (to.hp <= 0) return;
      damage *= spec.multiplier[to.kind];
    } else damage = Math.max(1, damage * spec.siege);
    if (u.kind === 0) {
      this.shots.push({
        x: u.x,
        y: u.y,
        team: u.team,
        to,
        time: 0,
        life: Math.max(0.16, range / 187),
        damage: Math.round(damage),
      });
    } else if (range < spec.range + 18) this.hit(u, to, Math.round(damage));
  }
  // Steer around a friendly front rank instead of pushing it into the target.
  private flank(u: Unit, target: Unit, range: number) {
    const nx = (target.x - u.x) / range,
      ny = (target.y - u.y) / range;
    let left = 0,
      right = 0,
      blocked = false;
    for (const v of this.units) {
      if (v === u || v.team !== u.team || v.hp <= 0 || !v.kind) continue;
      const dx = v.x - u.x,
        dy = v.y - u.y;
      const ahead = dx * nx + dy * ny;
      if (ahead <= 0 || ahead >= range) continue;
      const side = dx * ny - dy * nx;
      if (Math.abs(side) > 32) continue;
      if (Math.abs(side) < 14 && ahead < 32) blocked = true;
      if (side > 0) right++;
      else left++;
    }
    if (!blocked) return 0;
    if (u.turnTime <= 0) {
      u.turn = left === right ? (u.id % 2 ? 1 : -1) : left > right ? 1 : -1;
      u.turnTime = 0.45;
    }
    return u.turn * Math.min(1.8, (80 - range) / 23);
  }
  private act(u: Unit) {
    const spec = this.types[u.kind];
    u.age += step;
    u.wait -= step;
    u.turnTime -= step;
    u.hurt = Math.max(0, u.hurt - step);
    if (u.attack >= 0) {
      // A fractional or fast swing can cross the impact frame without landing on it.
      const previous = u.attack;
      u.attack += spec.attackSpeed;
      if (previous < spec.windup && u.attack >= spec.windup && u.aim) this.release(u, u.aim);
      if (u.attack >= [24, 17, 20][u.kind]) {
        u.attack = -1;
        this.disengage(u);
      }
    }
    const dir = u.team ? 1 : -1;
    const defending = this.time < this.rallyUntil[u.team] && dir * (u.y - center(u.team, 0).y) < 217;
    let target: Unit | Point | undefined,
      best = Infinity,
      score = Infinity;
    let vx = 0,
      vy = 0,
      advance = spec.speed * (0.96 + ((u.id * 7) % 9) * 0.01);
    let pushX = 0,
      pushY = 0;
    for (const v of this.units) {
      if (v === u || v.hp <= 0) continue;
      const dx = u.x - v.x,
        dy = u.y - v.y,
        dd = dx * dx + dy * dy;
      if (dd > 165 * 165 && dd > spec.range * spec.range) continue;
      const dist = Math.sqrt(dd);
      const ally = u.team === v.team;
      // Soft personal space. A passing ally can slide by along the march axis;
      // close combat keeps a smaller core so stacked glyphs separate again.
      const passing = ally && u.kind !== v.kind && u.attack < 0 && v.attack < 0;
      const engaged = u.attack >= 0 || v.attack >= 0;
      const spacing = !ally ? 17 : engaged ? 16 : passing ? 15 : 19;
      if (dist < spacing) {
        const force = (spacing - dist) * (ally ? 4 : 7) + Math.max(0, 10 - dist) * 6;
        const lateral = Math.abs(dx) < 0.5 ? (u.id > v.id ? 1 : -1) : Math.sign(dx);
        const nx = dist > 0 ? dx / dist : lateral,
          ny = dist > 0 ? dy / dist : 0;
        if (ally) {
          pushX += nx * force;
          pushY += ny * force * (passing ? 0.12 : 1);
          if (passing && Math.abs(dx) < 8) pushX += lateral * (8 - Math.abs(dx)) * 1.6;
        } else {
          vx += nx * force;
          vy += ny * force;
        }
      }
      if (ally) continue;
      // A wing can pass a distant skirmish, but never ignore a foe in reach.
      const inReach = dist <= spec.range;
      const lateral = Math.abs(dx);
      const intercept = u.kind === 1 ? 84 : 60;
      const canIntercept = defending ? dist <= 155 : dist <= 120 && lateral <= intercept && dy * dir <= 42;
      if (!inReach && (!u.kind || !canIntercept)) continue;
      const preference =
        defending && v.aim && !("hp" in v.aim)
          ? -35
          : u.kind === 2 && v.kind === 0
            ? -18
            : v.kind === 1
              ? -5
              : 0;
      const weight = dist + v.attackers * (u.kind ? 9 : 16) + lateral * 0.22 + preference;
      const bestInReach = best <= spec.range;
      if (inReach !== bestInReach ? inReach : weight < score) {
        target = v;
        best = dist;
        score = weight;
      }
    }
    // Cap the combined nudge, not individual contacts, to avoid crowd launch.
    const nudge = Math.min(1, (u.attack >= 0 ? 17 : spec.speed * 0.55) / (Math.hypot(pushX, pushY) || 1));
    vx += pushX * nudge;
    vy += pushY * nudge;
    // Never switch to a closer wall while there is an eligible defender.
    if (!target) {
      const side = other(u.team);
      this.boards[side].forEach((cell, i) => {
        if (cell === undefined) return;
        const p = center(side, i);
        p.x += Math.max(-21, Math.min(21, u.x - p.x));
        p.y -= dir * 22;
        const d = distance(u, p);
        if (d < best) {
          target = p;
          best = d;
        }
      });
    }
    if (u.repel > 0) {
      u.repel = Math.max(0, u.repel - step);
      vy -= dir * 430 * u.repel;
    } else if (target && u.attack < 0) {
      if (best <= spec.range) {
        if (!u.kind && u.drawDelay) {
          u.drawDelay = false;
          u.wait = Math.max(u.wait, (((u.id * 5) % 13) * step) / spec.attackSpeed);
        }
        if (u.wait <= 0) {
          if ("hp" in target) target.attackers++;
          u.aim = target;
          u.attack = 0;
          // Slow wall attacks by one tick to keep the seeded siege within 180-240s.
          const siegeRecovery = "hp" in target ? 0 : step;
          u.wait = (spec.gap + ((u.id % 5) - 2) * step + siegeRecovery) / spec.attackSpeed;
        }
      } else {
        u.drawDelay = true;
        const dy = target.y - u.y;
        const marching = !("hp" in target) && dy * dir > 124;
        const dx = marching ? (u.lane - u.x) * Math.min(3, Math.abs(dy) / 78) : target.x - u.x;
        const side = u.kind && "hp" in target && best < 75 ? this.flank(u, target, best) : 0;
        const moveX = dx + dy * side,
          moveY = dy - dx * side;
        const speed = (dy * dir > 0 ? advance : spec.speed) / (Math.hypot(moveX, moveY) || 1);
        vx += moveX * speed;
        vy += moveY * speed;
        // One cel per moving simulation tick, independent of world speed.
        if (speed > 0) u.walk = (u.walk + 1) % walkFrames;
      }
    }
    u.x = Math.min(418, Math.max(14, u.x + vx * step));
    u.y = Math.min(744, Math.max(94, u.y + vy * step));
    // Stop crowd pressure pushing units into a staffed camp.
    for (const side of [0, 1] as const) {
      const column = 3 + Math.round((u.x - 216) / pitch);
      if (column < 0 || column >= 7) continue;
      for (let row = 3; row >= 0; row--) {
        const i = row * 7 + column;
        if (this.boards[side][i] === undefined) continue;
        const edge = center(side, i).y;
        u.y = side ? Math.max(u.y, edge + 31) : Math.min(u.y, edge - 31);
        break;
      }
    }
  }
  tick() {
    if (this.phase !== "fight") return;
    this.time = ++this.tickCount * step;
    this.opponent();
    for (let i = 0; i < this.flights.length; ) {
      const flight = this.flights[i];
      if (++flight.age < flight.ticks) i++;
      else {
        this.land(flight);
        this.flights.splice(i, 1);
      }
    }
    for (const team of [0, 1] as const) {
      const arrived = this.flags[team].tick(this.boards[team], this.tickCount);
      if (arrived !== undefined) this.visit(team, arrived);
    }
    this.effects = this.effects.filter((e) => (e.time += step) < e.life);
    this.shots = this.shots.filter((s) => {
      if ((s.time += step) < s.life) return true;
      this.hit(s, s.to, s.damage);
      return false;
    });
    // Alternate first mover to avoid favoring one camp in simultaneous melee.
    for (let k = 0; k < this.units.length; k++) {
      const u = this.units[this.tickCount % 2 ? k : this.units.length - 1 - k];
      if (u.hp > 0) this.act(u);
    }
    this.units = this.units.filter((u) => u.hp > 0);
    if (!this.hp[0] || !this.hp[1] || this.time >= duration)
      this.phase = this.hp[0] === this.hp[1] ? "draw" : this.hp[0] > this.hp[1] ? "win" : "loss";
  }
}
