import type { BattleConfig } from "./BattleConfig";
export { parseBattleConfig } from "./BattleConfig";
export type { BattleConfig } from "./BattleConfig";

// All distances use the 432 x 960 portrait field.
export const step = 1 / 30, walkFrames = 12, pitch = 46;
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
  style: "charge" | "dust" | "hit" | "level" | "death" | "deploy" | "draw" | "rally";
  time: number;
  life: number;
  damage: number;
  side?: Team;
  handSlot?: number;
  camp?: Card;
  kind?: number;
  target?: Unit;
  angle?: number;
};
export type Shot = Point & { team: Team; to: Unit | Point; time: number; life: number; damage: number };
export const center = (team: Team, i: number) => ({
  x: 216 + ((i % 7) - 3) * pitch,
  y: team ? 108 + Math.floor(i / 7) * pitch : 730 - Math.floor(i / 7) * pitch,
});
export const handPitch = (count: number) => count > 5 ? 48 : 58;
export const handCenter = (i: number, count: number) => ({
  x: 216 + (i - (count - 1) / 2) * handPitch(count), y: 797,
});
const card = (kind: number, level = 1): Card => ({ kind, level, wave: 0, charge: 0 });
const canMerge = (a: Cell, b: Cell, maxLevel: number) =>
  !!a && !!b && a.kind !== shovel && a.kind === b.kind && a.level === b.level && a.level < maxLevel;
function combine(source: Card, dest: Card) {
  dest.level++;
  dest.charge = Math.max(dest.charge, source.charge);
}
// Grow a connected camp from the two cells used for the flag's first stride.
function board(rules: BattleConfig["rules"]) {
  const cells = Array<Cell>(rules.cells).fill(undefined);
  const order = rules.cells < 12 ? [2, 9, 3, 4, 10, 1, 0, 7, 8, 5, 6] : [2, 9, 10, 11, 4, 3, 1, 0, 7, 8, 5, 6, 12, 13];
  for (let i = 14; i < cells.length; i++) order.push(i);
  for (const i of order.filter(i => i < cells.length).slice(0, rules.openCount)) cells[i] = null;
  return cells;
}
// The first rear bow takes F552..565 to land, the front shield F666..676.
type Flight = { origin: Point; target: Point; age: number; ticks: number; squad: Unit[] };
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

function army(config: BattleConfig, team: Team) {
  const initial = config.economy.hands[team];
  const hand = Array.from({ length: config.rules.handSize }, (_, i): Slot =>
    initial[i] === undefined ? null : card(initial[i]));
  return { hand, spent: 0, cost: config.economy.cost };
}
function drawKind([bow, shield, blade]: number[]) {
  const roll = Math.random() * (bow + shield + blade);
  return roll < bow ? 0 : roll < bow + shield ? 1 : 2;
}
// Preserve the original seeded draw sequence at both probability endpoints.
function chance(percent: number) {
  return percent === 100 || (percent > 0 && Math.random() * 100 < percent);
}
// The opening occupies source frames 105..255 inclusive at 30 Hz.
// This track observes the board. It never gates a battle tick or consumes RNG.
const introTicks = 151;
const homeTravel = [91, 69];
export const returnTime = (introTicks + homeTravel[0]) * step;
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
  constructor(private team: Team, private cadence: number[], private openCount: number) {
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
    const travel = homeTravel[this.team];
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
    const expanded = cells.reduce((n, slot) => n + Number(slot !== undefined), 0) > this.openCount;
    const span = this.cadence[expanded ? 1 : 0];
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
  readonly types: BattleConfig["troops"];
  hp: number[];
  armies: ReturnType<typeof army>[];
  boards: Cell[][];
  flags: Commander[];
  private aiAt: number;
  constructor(readonly config: BattleConfig) {
    const { rules, troops, patrol, ai } = config;
    this.types = troops;
    this.hp = [rules.health, rules.health];
    this.armies = [army(config, 0), army(config, 1)];
    this.boards = [board(rules), board(rules)];
    this.flags = [new Commander(0, patrol[0], rules.openCount), new Commander(1, patrol[1], rules.openCount)];
    this.aiAt = ai.start;
  }

  time = 0;
  phase: Phase = "fight";
  kills = 0;
  flights: Flight[] = [];
  private rallyUntil = [0, 0];
  private rallyX = [216, 216];
  private nextCounter = [0, 0];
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
  private id = 0;
  private opening = 0;
  private tickCount = 0;
  funds(team: Team) {
    const { initial, income } = this.config.economy;
    return initial + Math.floor(this.time) * income - this.armies[team].spent;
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
    const economy = this.config.economy;
    const k = a.spent && !economy.independent ? drawKind(economy.odds) : 2;
    const pick = [k, k, (k + 1) % 3, (k + 2) % 3];
    if (a.spent && !economy.independent)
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
    a.cost = Math.min(economy.maxCost, a.cost + economy.increment);
    slots.forEach((i, j) => {
      if (needLand && j === slots.length - 1 && chance(economy.shovelChance)) {
        a.hand[i] = card(shovel);
      } else {
        const kind = economy.independent ? drawKind(economy.odds) : pick[j % 4];
        const level = chance(economy.upgradeChance) ? Math.min(economy.upgradeLevel, this.config.rules.maxLevel) : 1;
        a.hand[i] = card(kind, level);
      }
      if (!team) this.handEffect(i, "draw");
    });
    return "";
  }
  private handEffect(handSlot: number, style: "draw" | "level") {
    const { x, y } = handCenter(handSlot, this.hand.length);
    this.effects.push({
      x, y, handSlot, style,
      time: 0,
      life: style === "level" ? 0.78 : 0.36,
      damage: this.hand[handSlot]!.level,
    });
  }
  canMergeHand(from: number, to: number) {
    return this.active && from !== to && canMerge(this.hand[from], this.hand[to], this.config.rules.maxLevel);
  }
  mergeHand(from: number, to: number) {
    if (!this.canMergeHand(from, to)) return false;
    combine(this.hand[from]!, this.hand[to]!);
    this.hand[from] = null;
    this.handEffect(to, "level");
    return true;
  }
  source(key: number, team: Team = 0) {
    return key < this.hand.length ? this.armies[team].hand[key] : this.boards[team][key - this.hand.length];
  }
  // Only player drags may reorder the hand or exchange a reserve card with a camp.
  // Keep legal() restricted to the AI's deployment and merge rules.
  dropAction(from: number, to: number) {
    const handSize = this.hand.length;
    if (!this.active || !Number.isInteger(from) || !Number.isInteger(to) || from === to || to < 0)
      return null;
    const card = this.source(from);
    if (!card) return null;
    const target = this.source(to);
    if (from < handSize && to < handSize) {
      if (!target) return "move";
      return this.canMergeHand(from, to) ? "merge" : "swap";
    }
    if (card.kind === shovel) return this.legal(from, to - handSize) ? "dig" : null;
    if (target === undefined || target?.kind === shovel) return null;
    if (!target) return to < handSize ? "store" : "deploy";
    return canMerge(card, target, this.config.rules.maxLevel) ? "merge" : "swap";
  }
  moveCard(from: number, to: number) {
    const handSize = this.hand.length;
    const action = this.dropAction(from, to);
    if (!action) return false;
    if (from < handSize && to < handSize) {
      if (action === "merge") return this.mergeHand(from, to);
      [this.hand[from], this.hand[to]] = [this.hand[to], this.hand[from]];
      return true;
    }
    if (to >= handSize && (from >= handSize || action !== "swap")) return this.place(from, to - handSize);

    // Returning a camp leaves open land, preserving the patrol route.
    // Move the original objects so charge and wave order survive storage.
    const hand = to < handSize ? to : from;
    const slot = (to < handSize ? from : to) - handSize;
    const camp = this.boards[0][slot]!;
    if (action === "merge") {
      combine(camp, this.hand[hand]!);
      this.boards[0][slot] = null;
      this.handEffect(hand, "level");
    } else {
      this.boards[0][slot] = this.hand[hand];
      this.hand[hand] = camp;
      this.handEffect(hand, "draw");
      if (action === "swap") this.fx(center(0, slot), "deploy", 0.45);
    }
    return true;
  }
  legal(key: number, i: number, team: Team = 0) {
    const c = this.source(key, team),
      cells = this.boards[team];
    if (!this.active || !c || !Number.isInteger(i) || i < 0 || i >= cells.length || key === i + this.hand.length)
      return false;
    if (c.kind === shovel) return openable(cells, i);
    const dest = cells[i];
    return dest !== undefined && (!dest || key >= this.hand.length || canMerge(c, dest, this.config.rules.maxLevel));
  }
  place(key: number, i: number, team: Team = 0) {
    if (!this.legal(key, i, team)) return false;
    const cells = this.boards[team],
      c = this.source(key, team)!,
      dest = cells[i];
    const merge = canMerge(c, dest, this.config.rules.maxLevel);
    if (key < this.hand.length) this.armies[team].hand[key] = null;
    else cells[key - this.hand.length] = merge ? null : dest;
    let style: FX["style"] = "deploy";
    if (c.kind === shovel) {
      cells[i] = null;
      style = "dust";
    } else if (dest && merge) {
      combine(c, dest);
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
    const ai = this.config.ai;
    this.aiAt = this.time + ai.interval;
    if (this.opening < ai.opening.length) {
      const { from, to } = ai.opening[this.opening++];
      if (from < hand.length && this.place(from, to, 1)) return;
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
        score(key, i, position + Math.min(6, priority[c.kind]) + (faces ? ai.counter : 0) + (dest ? ai.merge : 0));
      });
    });
    if (from >= 0) {
      this.place(from, to, 1);
      return;
    }
    for (let i = 0; i < cells.length; i++) {
      const c = cells[i];
      if (!c || c.level >= this.config.rules.maxLevel) continue;
      const j = cells.findIndex((v, j) => j !== i && v?.kind === c.kind && v.level === c.level);
      if (j >= 0) {
        const keepFront = c.kind !== 0;
        const keepI = keepFront ? i > j : i < j;
        this.place(this.hand.length + (keepI ? j : i), keepI ? i : j, 1);
        return;
      }
    }
    if (this.recruit(1)) this.aiAt = this.time + ai.retry;
  }
  private fx(p: Point, style: FX["style"], life: number, damage = 0, side?: Team) {
    this.effects.push({ x: p.x, y: p.y, style, time: 0, life, damage, side });
  }
  // An arrival is an edge, not occupancy. Reversing over a tile counts again.
  private visit(team: Team, slot: number) {
    const c = this.boards[team][slot];
    if (!c) return;
    const spec = this.types[c.kind];
    const { fullCharge } = this.config.rules;
    if (c.charge < fullCharge) {
      c.charge += spec.gain[c.level - 1];
      this.effects.push({ ...center(team, slot), style: "charge", camp: c, side: team, time: 0, life: 0.42, damage: 0 });
    }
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
        wait: spec.spawnWait,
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
    const defense = this.config.defense;
    this.nextCounter[team] = this.time + defense.cooldown;
    this.fx(origin, "rally", 0.55, 0, team);
    for (const v of this.units) {
      if (v.team === team || distance(v, origin) > defense.radius) continue;
      this.disengage(v);
      v.attack = -1;
      v.repel = defense.repel;
      v.wait = Math.max(v.wait, defense.wait);
    }
  }
  private disengage(u: Unit) {
    if (u.aim && "hp" in u.aim) u.aim.attackers--;
    u.aim = null;
  }
  private hit(from: Point & { team: Team; kind?: number }, to: Unit | Point, damage: number) {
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
        this.rallyUntil[side] = this.time + this.config.defense.rally;
        this.rallyX[side] = to.x;
      }
    }
    // A shot carries no kind. Its contact happens here at impact, not at bow release.
    this.effects.push({
      x: to.x, y: to.y, style: "hit", life: 0.48, damage, side: other(from.team), time: 0,
      kind: from.kind ?? 0, target: "hp" in to ? to : undefined,
      angle: Math.atan2(to.y - from.y, to.x - from.x),
    });
  }
  private release(u: Unit, to: Unit | Point) {
    const spec = this.types[u.kind],
      range = distance(u, to);
    let damage = spec.damage[u.level - 1];
    if ("hp" in to) {
      if (to.hp <= 0) return;
      damage *= spec.multiplier[to.kind];
    } else damage = Math.max(this.config.rules.minSiege, damage * spec.siege);
    if (u.kind === 0) {
      this.shots.push({
        x: u.x,
        y: u.y,
        team: u.team,
        to,
        time: 0,
        life: Math.max(0.16, range / spec.arrowSpeed),
        damage: Math.round(damage),
      });
    } else if (range < spec.range[u.level - 1] + spec.extraReach) this.hit(u, to, Math.round(damage));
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
    const level = u.level - 1;
    const range = spec.range[level], attackSpeed = spec.attackSpeed[level], moveSpeed = spec.speed[level];
    u.age += step;
    u.wait -= step;
    u.turnTime -= step;
    u.hurt = Math.max(0, u.hurt - step);
    if (u.attack >= 0) {
      // A fractional or fast swing can cross the impact frame without landing on it.
      const previous = u.attack;
      u.attack += attackSpeed;
      if (previous < spec.windup && u.attack >= spec.windup && u.aim) this.release(u, u.aim);
      if (u.attack >= spec.frames) {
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
      advance = moveSpeed * (0.96 + ((u.id * 7) % 9) * 0.01);
    let pushX = 0,
      pushY = 0;
    for (const v of this.units) {
      if (v === u || v.hp <= 0) continue;
      const dx = u.x - v.x,
        dy = u.y - v.y,
        dd = dx * dx + dy * dy;
      if (dd > 165 * 165 && dd > range * range) continue;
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
      const inReach = dist <= range;
      const lateral = Math.abs(dx);
      const intercept = spec.intercept;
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
      const bestInReach = best <= range;
      if (inReach !== bestInReach ? inReach : weight < score) {
        target = v;
        best = dist;
        score = weight;
      }
    }
    // Cap the combined nudge, not individual contacts, to avoid crowd launch.
    const nudge = Math.min(1, (u.attack >= 0 ? 17 : moveSpeed * 0.55) / (Math.hypot(pushX, pushY) || 1));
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
      if (best <= range) {
        if (!u.kind && u.drawDelay) {
          u.drawDelay = false;
          u.wait = Math.max(u.wait, (((u.id * 5) % 13) * step) / attackSpeed);
        }
        if (u.wait <= 0) {
          if ("hp" in target) target.attackers++;
          u.aim = target;
          u.attack = 0;
          // Slow wall attacks by one tick to keep the seeded siege within 180-240s.
          const siegeRecovery = "hp" in target ? 0 : step;
          u.wait = (spec.gap + ((u.id % 5) - 2) * step + siegeRecovery) / attackSpeed;
        }
      } else {
        u.drawDelay = true;
        const dy = target.y - u.y;
        const marching = !("hp" in target) && dy * dir > 124;
        const dx = marching ? (u.lane - u.x) * Math.min(3, Math.abs(dy) / 78) : target.x - u.x;
        const side = u.kind && "hp" in target && best < 75 ? this.flank(u, target, best) : 0;
        const moveX = dx + dy * side,
          moveY = dy - dx * side;
        const speed = (dy * dir > 0 ? advance : moveSpeed) / (Math.hypot(moveX, moveY) || 1);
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
    if (!this.hp[0] || !this.hp[1] || this.time >= this.config.rules.duration)
      this.phase = this.hp[0] === this.hp[1] ? "draw" : this.hp[0] > this.hp[1] ? "win" : "loss";
  }
}
