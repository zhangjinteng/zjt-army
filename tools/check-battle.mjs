import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { build } from "esbuild";
const { outputFiles } = await build({
  stdin: {
    contents: "export * from './assets/scripts/Battle';export * from './assets/scripts/FormationView';export * from './assets/scripts/CardMotion';",
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
  format: "esm",
});
const { Battle, parseBattleConfig, step, center, FormationView, returnTime, CardMotion, anchor, position } = await import(
  "data:text/javascript;base64," + Buffer.from(outputFiles[0].contents).toString("base64")
);
const liveTypes = parseBattleConfig(JSON.parse(readFileSync("web/battle-config.json", "utf8")));
if (process.argv.includes("--check-config")) {
  console.log("battle-config.json OK");
  process.exit(0);
}

// Reference timings and hit counts must remain reproducible as the live JSON changes.
const config = JSON.parse(readFileSync("tools/fixtures/original-balance.json", "utf8"));
const types = parseBattleConfig(config);
const { duration, health, fullCharge } = types.rules;
// Interleaving animations cannot delay commands or consume simulation ticks.
for (const wide of [false, true]) {
  const game = new Battle(types);
  const cards = new CardMotion();
  function move(key, hover) {
    const sel = { key, hover, pos: anchor(hover, wide, game.hand.length) };
    cards.track(sel);
    const action = game.dropAction(key, hover);
    const src = game.source(key), start = game.effects.length;
    assert.ok(game.moveCard(key, hover));
    cards.drop(game, sel, wide, src, action, start);
    assert.deepEqual(cards.moves.get(hover).from, anchor(key, wide, game.hand.length));
    assert.ok(game.effects.slice(start).every(fx => cards.handled.has(fx)));
  }
  const [bow, , shield] = game.hand;
  move(0, 2);
  assert.equal(cards.moves.get(0).card, shield);
  assert.equal(cards.moves.get(2).card, bow);
  move(2, 0); // Reverse a swap before it finishes.
  assert.equal(cards.moves.get(0).card, bow);
  assert.equal(cards.moves.get(2).card, shield);
  cards.advance(1);
  move(0, 1);
  cards.advance(0.11);
  move(3, 2);
  assert.equal(cards.moves.size, 2);
  assert.equal(game.time, 0);
  cards.advance(0.65);
  assert.deepEqual([...cards.moves.keys()], [2]);
  move(1, 7);
  move(2, 7);
  assert.equal(cards.moves.get(2).card, game.hand[2]);
  assert.equal(cards.moves.get(7).card, game.source(7));
  move(4, 8);
  assert.equal(cards.moves.get(8).action, "dig");
  for (let i = 0; i < 8 / step; i++) game.tick();
  cards.advance(1);
  const kept = game.hand[2];
  assert.equal(game.recruit(), "");
  cards.deal(game, [0, 1, 3, 4], wide);
  assert.equal(game.hand[2], kept);
  assert.ok(!cards.moves.has(2));
  const draw = cards.moves.get(0);
  assert.deepEqual(position(draw, 1), anchor(0, wide, 5));
  assert.ok(position(draw, 0.5).y < draw.to.y);
  cards.advance(0.05);
  move(0, 8);
  assert.ok(!cards.moves.has(0) && cards.moves.has(4));
  assert.equal(game.source(8), draw.card);
  cards.advance(1);
  assert.equal(cards.moves.size, 0);
  const cancelled = { key: 2, hover: -1, pos: { x: 260, y: 360 } };
  cards.track(cancelled);
  cards.drop(game, cancelled, wide, kept, "cancel", game.effects.length);
  assert.equal(cards.drag, undefined);
  assert.deepEqual(cards.moves.get(2).from, cards.moves.get(2).to);
  assert.equal(game.hand[2], kept);
  move(2, 0);
  assert.equal(cards.moves.size, 1);
  assert.equal(cards.moves.get(0).action, "move");
  assert.equal(cards.moves.get(0).card, kept);
  assert.equal(game.hand[2], null);
}

// Hand sorting preserves each card's production state and never spends or opens land.
{
  const game = field();
  const [bow, otherBow, shield, , shovel] = game.hand;
  Object.assign(bow, { level: 2, charge: 150, wave: 3 });
  const before = JSON.stringify(game);
  for (const [from, to] of [[0, 1], [1, 2], [2, 4], [4, 2], [2, 1], [1, 0]]) {
    const a = game.hand[from], b = game.hand[to];
    assert.equal(game.dropAction(from, to), "swap");
    assert.ok(game.moveCard(from, to));
    assert.equal(game.hand[to], a);
    assert.equal(game.hand[from], b);
  }
  assert.equal(JSON.stringify(game), before);
  assert.ok(game.moveCard(2, 3)); // Merge shields, then move the shovel into the vacancy.
  assert.equal(game.hand[3].level, 2);
  assert.equal(game.hand[2], null);
  assert.equal(game.moveCard(2, 1), false);
  assert.equal(game.dropAction(4, 2), "move");
  assert.ok(game.moveCard(4, 2));
  assert.deepEqual(game.hand, [bow, otherBow, shovel, game.hand[3], null]);
  assert.ok(!game.hand.includes(shield));
  assert.equal(game.dropAction(2, 7), null);
  game.time = 7;
  assert.equal(game.recruit(), "");
  assert.equal(game.hand[2], shovel);
  assert.equal(game.hand[4].kind, 2);
  assert.equal(game.dropAction(2, 8), "dig");
  assert.ok(game.moveCard(2, 8));
  assert.equal(game.hand[2], null);
  game.phase = "loss";
  assert.equal(game.moveCard(0, 1), false);
  assert.equal(game.moveCard(0, 2), false);
}
// Combining reserve cards frees only the source slot and does not deploy or spend.
const reserve = new Battle(types);
assert.ok(reserve.mergeHand(0, 1));
assert.ok(reserve.mergeHand(3, 2));
assert.deepEqual(reserve.hand.map(c => c && [c.kind, c.level]), [null, [0, 2], [1, 2], null, [3, 1]]);
assert.equal(reserve.buns, 1);
assert.equal(reserve.cost, 8);
assert.ok(!reserve.boards[0].some(Boolean));
assert.equal(reserve.units.length, 0);
assert.deepEqual(reserve.effects.map(e => [e.style, e.handSlot, e.damage]), [["level", 1, 2], ["level", 2, 2]]);
reserve.time = 7;
assert.equal(reserve.recruit(), "");
assert.ok(reserve.mergeHand(0, 3));
assert.equal(reserve.hand[3].kind, 2);
for (const i of [1, 2, 3]) {
  assert.ok(reserve.place(i, i + 8));
  assert.equal(reserve.boards[0][i + 8].level, 2);
}
assert.ok(reserve.place(4, 3));

const pair = new Battle(types);
for (const [from, to] of [[0, 0], [1, 2], [0, 4], [4, 0], [0, 5], [-1, 1]]) {
  assert.equal(pair.mergeHand(from, to), false);
}
for (let level = 1; level < 6; level++) {
  pair.hand[0] = { ...pair.hand[1] };
  assert.ok(pair.mergeHand(0, 1));
  assert.equal(pair.hand[1].level, level + 1);
  assert.equal(pair.mergeHand(0, 1), false);
  pair.hand[0] = { ...pair.hand[1], level };
  assert.equal(pair.mergeHand(0, 1), false);
  assert.equal(pair.hand[0].level, level);
}
pair.hand[0].level = 6;
assert.equal(pair.mergeHand(0, 1), false);
pair.phase = "loss";
assert.equal(pair.mergeHand(2, 3), false);
assert.ok(pair.hand.every(Boolean));

// The player's drag rules include exchanges without changing the AI's
// empty-slot search. Hand keys are 0..4, board key 7 is the first home tile.
{
  const game = field(), control = field();
  const bow = game.hand[0], shield = game.hand[2];
  assert.equal(game.dropAction(0, 7), "deploy");
  assert.ok(game.moveCard(0, 7));
  assert.ok(control.place(0, 2));
  for (let i = 0; i < 242; i++) {
    game.tick();
    control.tick();
  }
  assert.equal(bow.charge, 100);
  assert.equal(game.dropAction(7, 0), "store");
  assert.ok(game.moveCard(7, 0));
  assert.equal(game.boards[0][2], null);
  assert.equal(game.hand[0], bow);
  assert.equal(game.recruit(), "手牌已满");
  for (let i = 0; i < 300; i++) {
    game.tick();
    control.tick();
    assert.equal(bow.charge, 100);
    assert.equal(bow.wave, 0);
    assert.equal(game.units.length + game.flights.length, 0);
    assert.deepEqual(game.flags, control.flags);
    assert.equal(game.time, control.time);
    assert.equal(game.buns, control.buns);
    assert.equal(game.cost, control.cost);
  }
  assert.equal(control.boards[0][2].wave, 1);
  assert.ok(game.moveCard(0, 7));
  assert.equal(game.boards[0][2], bow);
  assert.equal(game.boards[0][2].charge, 100);
  const money = () => [game.time, game.buns, game.cost, game.armies[0].spent];
  const before = money();
  assert.equal(game.dropAction(7, 2), "swap");
  assert.ok(game.moveCard(7, 2));
  assert.equal(game.boards[0][2], shield);
  assert.equal(game.hand[2], bow);
  assert.equal(game.dropAction(2, 7), "swap");
  assert.ok(game.moveCard(2, 7));
  assert.equal(game.hand[2], shield);
  assert.equal(game.boards[0][2], bow);
  assert.deepEqual(money(), before);
  assert.equal(game.recruit(), "");
  assert.equal(game.buns, before[1] - 8);
  assert.equal(game.cost, 12);
  const blade = game.hand[0];
  const paid = money();
  assert.ok(game.hand.every(Boolean));
  assert.ok(game.moveCard(7, 0));
  assert.equal(game.boards[0][2], blade);
  assert.equal(game.hand[0], bow);
  assert.ok(game.moveCard(0, 7));
  assert.deepEqual(money(), paid);
  assert.equal(bow.charge, 100);
  for (let i = 0; i < 300 && !game.flights.length; i++) game.tick();
  assert.equal(bow.wave, 1);
  assert.equal(bow.charge, 0);
  assert.equal(game.flights[0].squad.length, 2);
  assert.ok(game.moveCard(7, 1)); // merge back into a hand card while the squad is airborne
  assert.equal(game.hand[1].level, 2);
  assert.equal(game.boards[0][2], null);
  for (let i = 0; i < 14; i++) game.tick();
  assert.equal(game.counts[0][0], 2);
  assert.ok(game.units.every(u => u.level === 1));
}
for (const [from, to] of [[7, 1], [1, 7], [0, 1]]) {
  const game = field();
  game.hand[0].charge = 200;
  game.hand[1].charge = 100;
  assert.ok(game.moveCard(0, 7));
  if (from === 0) assert.ok(game.moveCard(7, 0));
  assert.equal(game.dropAction(from, to), "merge");
  assert.ok(game.moveCard(from, to));
  assert.equal(game.source(from), null);
  assert.equal(game.source(to).level, 2);
  assert.equal(game.source(to).charge, 200);
  assert.equal(game.buns, 1);
}
{
  const game = field();
  assert.ok(game.moveCard(0, 7));
  for (const [from, to] of [[7, 4], [4, 7], [7, 8], [7, 7], [7, -1], [7, 33], [7, 1.5], [0, 7], [-1, 0]]) {
    const before = JSON.stringify(game);
    assert.equal(game.dropAction(from, to), null);
    assert.equal(game.moveCard(from, to), false);
    assert.equal(JSON.stringify(game), before);
  }
  assert.equal(game.dropAction(4, 8), "dig");
  assert.ok(game.moveCard(4, 8));
  assert.ok(game.moveCard(7, 8));
  assert.ok(game.moveCard(8, 4));
  assert.equal(game.boards[0][3], null);
  assert.equal(game.hand[4].kind, 0);
  game.phase = "loss";
  assert.equal(game.moveCard(4, 7), false);
}

// All four merge directions respect the same cap, including custom hand sizes.
for (const handSize of [3, 5, 6]) {
  const variant = structuredClone(config);
  variant.战斗规则 = { 手牌数量: handSize, 最高等级: 5 };
  const rules = parseBattleConfig(variant);
  const first = handSize + 2, second = handSize + 9;
  for (const [from, to] of [[0, 1], [0, second], [first, 1], [first, second]]) {
    for (const level of [4, 5]) {
      const game = new Battle(rules);
      game.hand[0].level = game.hand[1].level = level;
      game.hand[0].charge = 195;
      if (from === first) assert.ok(game.moveCard(0, first));
      if (to === second) assert.ok(game.moveCard(1, second));
      if (level === 4) {
        assert.equal(game.dropAction(from, to), "merge");
        assert.ok(game.moveCard(from, to));
        assert.equal(game.source(from), null);
        assert.equal(game.source(to).level, 5);
        assert.equal(game.source(to).charge, 195);
      } else {
        assert.equal(game.dropAction(from, to), "swap");
        assert.ok(game.moveCard(from, to));
        assert.equal(game.source(to).charge, 195);
        assert.equal(game.source(from).level, 5);
        assert.equal(game.source(to).level, 5);
      }
    }
  }
}

// Reproduce a narrow lane and a single durable defender without AI or new waves.
function field() {
  const game = new Battle(types);
  game.aiAt = Infinity;
  return game;
}
function soldier(game, team, kind, x, y) {
  const u = {
    id: game.units.length + 1,
    team,
    kind,
    level: 1,
    x,
    y,
    lane: x,
    hp: game.types[kind].hp[0],
    age: 1,
    walk: 0,
    hurt: 0,
    knockX: 0,
    knockY: 0,
    turn: 0,
    turnTime: 0,
    repel: 0,
    drawDelay: true,
    wait: 0,
    attack: -1,
    aim: null,
    attackers: 0,
  };
  game.units.push(u);
  game.counts[team][kind]++;
  return u;
}
// Display spacing must not move the real units, even in a pile-up or after a reset.
{
  const game = field(), view = new FormationView();
  const first = soldier(game, 0, 0, 216, 420);
  const second = soldier(game, 1, 2, 216, 420);
  const before = structuredClone(game.units);
  for (let i = 0; i < 10; i++) view.update(game.units, step);
  assert.deepEqual(game.units, before);
  assert.ok(Math.abs(view.point(first).x - view.point(second).x) > 18);
  view.reset();
  assert.equal(view.point(first), first);
}
// Measure real hit intervals, including the bow's arrow flight and skipped animation frames.
for (const [kind, spec] of types.troops.entries()) {
  const settings = structuredClone(config);
  const row = settings[spec.name + "兵"];
  delete row.攻击速度;
  assert.equal(parseBattleConfig(settings).troops[kind].attackSpeed[0], 1);
  row.攻击速度 = 0;
  assert.throws(() => parseBattleConfig(settings), /攻击速度/);
  for (const rate of [0.5, 1, 1.5, 2, 2.5]) {
    row.攻击速度 = rate;
    const game = new Battle(parseBattleConfig(settings));
    game.aiAt = Infinity;
    const attacker = soldier(game, 0, kind, 216, 420);
    const target = soldier(game, 1, kind, 216, 400);
    target.wait = Infinity;
    target.hp = 10000;
    const hits = [];
    for (let t = 0; t < 350 && hits.length < 4; t++) {
      const hp = target.hp;
      game.tick();
      const contact = game.effects.find(e => e.style === "hit" && !e.time && e.target === target);
      assert.equal(!!contact, target.hp < hp);
      if (target.hp === hp) continue;
      assert.equal(contact.kind, kind);
      assert.ok(Number.isFinite(contact.angle));
      assert.equal(hp - target.hp, spec.damage[0]);
      hits.push(t);
    }
    assert.equal(hits.length, 4);
    const expected = (spec.gap / step + (attacker.id % 5) - 2) / rate;
    for (let i = 1; i < hits.length; i++)
      assert.ok(Math.abs(hits[i] - hits[i - 1] - expected) <= 1.001, spec.name + " " + rate + "x");
  }
}

// Exercise overrides independently of the release balance.
{
  const variant = structuredClone(config);
  variant.战斗规则 = {
    城池血量: 320, 对战时长: 3, 最高等级: 2, 战场格子数量: 10, 初始开放地块数量: 3,
    手牌数量: 6, 产兵所需进度: 400, 攻城最低伤害: 7,
  };
  variant.经济系统 = {
    初始包子: 4, 每秒获得包子: 3, 首次招兵费用: 3, 招兵费用增量: 2, 招兵费用上限: 4,
    初始手牌: [], 敌方初始手牌: ["刀兵"], 招兵模式: "独立抽取",
    兵种出现权重: { 弓兵: 0, 盾兵: 1, 刀兵: 0 }, 铲子出现概率: 0,
    高等级兵种出现概率: 100, 高等级兵种等级: 3,
  };
  variant.电脑AI = { 首次行动时间: 0.5, 行动间隔: 1, 开局布阵: [{ 手牌序号: 1, 地块序号: 3 }] };
  variant.帅旗巡营 = { 玩家初始每格帧数: 4, 玩家扩建每格帧数: 3 };
  variant.城防反击 = { 反击范围: 40, 击退时间: 0.8, 冷却时间: 12, 敌人最低攻击等待时间: 2 };
  variant.盾兵.每次巡营产兵进度 = Array(5).fill(200);
  variant.盾兵.出生攻击等待 = 0.7;
  const game = new Battle(parseBattleConfig(variant));
  assert.deepEqual(game.hp, [320, 320]);
  assert.equal(game.boards[0].length, 10);
  assert.equal(game.boards[0].filter(c => c === null).length, 3);
  assert.equal(game.hand.length, 6);
  assert.equal(game.recruit(), "");
  assert.equal(game.cost, 4);
  assert.ok(game.hand.every(c => c.kind === 1 && c.level === 2));
  assert.ok(!game.mergeHand(0, 1));
  assert.ok(game.place(5, 2));
  assert.ok(game.place(6 + 2, 9));
  game.visit(0, 9);
  assert.equal(game.flights.length, 0);
  game.visit(0, 9);
  assert.equal(game.flights[0].squad[0].wait, 0.7);
  for (let t = 0; t < 14; t++) game.tick();
  assert.equal(game.boards[1][2], null);
  game.tick();
  assert.equal(game.boards[1][2].kind, 2);
  assert.equal(game.aiAt, 1.5);
  for (let t = 15; t < 30; t++) game.tick();
  assert.equal(game.buns, 4);
  for (let t = 30; t < 90; t++) game.tick();
  assert.equal(game.phase, "draw");
  const siege = new Battle(game.config);
  const enemy = soldier(siege, 1, 2, center(0, 9).x, center(0, 9).y - 36);
  for (let t = 0; t < 12; t++) siege.tick();
  assert.equal(siege.hp[0], 313);
  const distant = soldier(siege, 1, 2, enemy.x + 50, enemy.y);
  siege.counter(0, enemy);
  assert.equal(enemy.repel, 0.8);
  assert.equal(enemy.wait, 2);
  assert.equal(distant.repel, 0);
  assert.equal(siege.nextCounter[0], siege.time + 12);
  const flag = siege.flags[0];
  for (let t = 1; t < 400 && flag.mode !== "patrol"; t++) flag.tick(siege.boards[0], t);
  assert.equal(flag.progress, 0.25);
  siege.boards[0][4] = null;
  flag.tick(siege.boards[0], 401);
  assert.equal(flag.progress, 0.25 + 1 / 3);
  variant.经济系统.铲子出现概率 = 100;
  const draw = new Battle(parseBattleConfig(variant));
  draw.recruit();
  assert.equal(draw.hand[5].kind, 3);
  variant.经济系统.铲子出现概率 = 101;
  assert.throws(() => parseBattleConfig(variant), /铲子出现概率/);
  variant.经济系统.兵种出现权重.盾兵 = 0;
  assert.throws(() => parseBattleConfig(variant), /权重/);
  variant.战斗规则.手牌数量 = 7;
  assert.throws(() => parseBattleConfig(variant), /手牌数量/);
}

const custom = structuredClone(config);
custom.弓兵.攻击距离 = [100, 120, 140, 160, 220];
custom.弓兵.移动速度 = [10, 20, 25, 30, 40];
custom.弓兵.攻击速度 = [1, 1, 1, 1, 1, 1.6];
custom.弓兵.每次巡营产兵进度[4] = 150;
custom.弓兵.每批产兵数量[4] = 7;
custom.弓兵.血量[4] = 83;
custom.弓兵.攻击力[4] = 80;
custom.弓兵.对目标减伤百分比.盾兵 = 25;
const tuned = parseBattleConfig(custom);
assert.equal(tuned.troops[0].attackSpeed[5], 1.6);
const campTest = new Battle(tuned);
campTest.boards[0][2] = { kind: 0, level: 5, wave: 0, charge: 0 };
campTest.visit(0, 2);
assert.equal(campTest.flights.length, 0);
campTest.visit(0, 2);
const wave = campTest.flights[0].squad;
assert.equal(wave.length, 7);
assert.ok(wave.every(u => u.hp === 83));
const duelTest = new Battle(tuned);
duelTest.aiAt = Infinity;
const archer = soldier(duelTest, 0, 0, 216, 500);
archer.level = 5;
duelTest.tick();
assert.ok(Math.abs(500 - archer.y - 40 * 1.03 * step) < 1e-6);
const shield = soldier(duelTest, 1, 1, 216, 300);
for (let t = 0; t < 50; t++) duelTest.tick();
assert.equal(archer.aim, shield);
assert.equal(shield.hp, tuned.troops[1].hp[0] - 60);
custom.弓兵.对目标减伤百分比.盾兵 = 101;
assert.throws(() => parseBattleConfig(custom), /弓兵 对 盾兵/);
custom.弓兵.对目标减伤百分比.盾兵 = 0;
custom.刀兵.血量.pop();
assert.equal(parseBattleConfig(custom).troops[2].hp[5], custom.刀兵.血量[4]);
custom.刀兵.血量.pop();
assert.throws(() => parseBattleConfig(custom), /刀兵.血量/);

// Check the first landed hit for every matchup, including arrow travel and rounding.
for (const team of [0, 1]) {
  for (let level = 1; level <= 6; level++) {
    for (const [attack, spec] of types.troops.entries()) {
      for (const [defend, target] of types.troops.entries()) {
        const game = field();
        soldier(game, team, attack, 216, 420).level = level;
        const victim = soldier(game, 1 - team, defend, 216, team ? 440 : 400);
        victim.wait = 5;
        for (let t = 0; t < 45 && victim.hp === target.hp[0]; t++) game.tick();
        const matchup = spec.name + target.name;
        const reduction = { 弓盾: 30, 盾刀: 20, 刀弓: 15 }[matchup] ?? 0;
        const base = [10, 9, 18][attack] * (1 + 0.23 * (level - 1));
        assert.equal(target.hp[0] - victim.hp, Math.round(base * (100 - reduction) / 100),
          `team ${team}, level ${level}, ${spec.name} -> ${target.name}`);
      }
    }
  }
}
for (const team of [0, 1]) {
  const game = field(),
    dir = team ? 1 : -1;
  const guard = soldier(game, team, 1, 216, 420);
  const blade = soldier(game, team, 2, 216, 420 - 35 * dir);
  let near = Infinity;
  for (let i = 0; i < 250; i++) {
    game.tick();
    near = Math.min(near, Math.hypot(guard.x - blade.x, guard.y - blade.y));
  }
  assert.ok(near < 15 && near > 5, "brief overlap without stacking");
  assert.ok(dir * (blade.y - guard.y) > 20, "sword passes friendly shield");
  const swarm = field(),
    target = soldier(swarm, team ? 0 : 1, 1, 216, 410);
  target.hp = 800;
  const squad = [0, 1, 2, 3, 4].map((i) => soldier(swarm, team, 2, 216, 410 - dir * (40 + i * 17)));
  let most = 0;
  for (let t = 0; t < 180; t++) {
    swarm.tick();
    assert.equal(target.attackers, squad.filter((u) => u.hp > 0 && u.aim === target).length);
    most = Math.max(most, target.attackers);
  }
  assert.ok(most >= 4, "back ranks reach the target");
  assert.ok(
    squad.some((u) => u.x < target.x - 15) && squad.some((u) => u.x > target.x + 15),
    "both flanks engage",
  );
  const crowd = field();
  const bow = soldier(crowd, team, 0, 216, 420);
  const other = soldier(crowd, team, 0, 216, 420);
  for (let t = 0; t < 30; t++) crowd.tick();
  assert.ok(Math.hypot(bow.x - other.x, bow.y - other.y) > 12, "coincident bows separate");
}
// Replay the recording's opening. Input is applied after rendering that simulation tick.
const replay = field();
const moves = {
  292: [1, 2], 317: [0, 9], 344: [14, 2], 372: [2, 9], 393: [3, 9],
  420: [4, 3], 502: [2, 3], 802: [4, 1], 900: [0, 1], 912: [1, 1],
};
const visits = [], launches = [], landings = [];
for (let frame = 105; frame <= 1140; frame++) {
  const before = replay.boards[0].map((c) => c?.charge);
  if (frame > 105) replay.tick();
  replay.boards[0].forEach((c, i) => {
    if (c && c.charge !== before[i]) {
      assert.ok(replay.effects.some(e => e.style === "charge" && e.camp === c && e.time === step));
      visits.push([frame, i, c.charge]);
    }
  });
  const batch = replay.flights.find((f) => !f.age);
  if (batch) launches.push([frame, batch.squad[0].kind, batch.squad.length]);
  const landed = replay.units.filter((u) => u.age === step);
  if (landed.length) landings.push([frame, landed[0].kind, landed.length]);
  if (moves[frame]) assert.ok(replay.place(...moves[frame]));
  if (frame === 449) assert.equal(replay.recruit(), "");
}
assert.equal(returnTime, (visits[0][0] - 105) * step);
assert.deepEqual(visits.slice(0, 11), [
  [347, 2, 105], [455, 2, 210], [471, 9, 120], [536, 3, 100],
  [552, 2, 15], [568, 9, 240], [633, 3, 200], [650, 2, 120],
  [666, 9, 60], [731, 3, 0], [747, 2, 225],
]);
assert.deepEqual(launches.slice(0, 3), [[552, 0, 3], [666, 1, 2], [731, 0, 2]]);
assert.deepEqual(landings.slice(0, 3), [[565, 0, 3], [676, 1, 2], [744, 0, 2]]);
assert.deepEqual(visits.filter(([f, i]) => i === 2 && f >= 840 && f < 900), [[845, 2, 30], [877, 2, 135]]);
assert.deepEqual(launches.find(([, k]) => k === 2), [1121, 2, 3]);

// Separate visits can launch back-to-back despite a busy lane. The flight
// already committed must not change when its camp is moved or upgraded.
const exits = field();
exits.place(2, 9);
exits.place(3, 11);
const front = exits.boards[0][11];
const wing = exits.boards[0][9];
front.charge = wing.charge = fullCharge - 1;
soldier(exits, 0, 1, 216, 614);
const steps = [9, 11];
exits.flags[0].tick = () => steps.shift();
exits.tick();
assert.equal(front.wave, 0);
assert.equal(wing.wave, 1);
exits.tick();
assert.equal(exits.flights.length, 2);
assert.ok(exits.place(14, 11));
assert.equal(front.charge, 110);
for (let i = 0; i < 600; i++) exits.tick();
assert.equal(front.charge, 110, "no passive production");
assert.equal(exits.units.length, 3);
assert.ok(exits.units.every((u) => u.level === 1));

// Consecutive full camps in the late capture, F2408..2448. Simulate
// those arrivals independently of the earlier board/route choices.
const chain = field();
const sequence = [[2408, 2, 2, 3], [2421, 0, 1, 2], [2434, 1, 3, 3], [2448, 0, 2, 3]];
const chainSlots = [9, 10, 11, 4];
for (const [i, [, kind, level]] of sequence.entries())
  chain.boards[0][chainSlots[i]] = { kind, level, charge: fullCharge - 1, wave: 0 };
const produced = [];
for (let frame = 2408; frame <= 2462; frame++) {
  chain.flags[0].tick = () => chainSlots[sequence.findIndex(([f]) => f === frame)];
  chain.tick();
  for (const { age, squad } of chain.flights)
    if (!age) produced.push([frame, squad[0].kind, squad[0].level, squad.length]);
}
assert.deepEqual(produced, sequence);
assert.deepEqual(chain.counts[0], [5, 3, 3]);

const routes = field();
routes.place(0, 2);
routes.place(1, 2);
const groups = [];
for (let i = 0; i < 50 * 30; i++) {
  routes.tick();
  const batch = routes.units.filter((u) => u.age === step);
  if (batch.length) {
    assert.equal(batch.length, 3);
    assert.ok(new Set(batch.map((u) => u.y)).size > 1);
    groups.push(batch.map((u) => u.x));
  }
}
assert.equal(groups.length, 3);
assert.ok(groups[0].every((x) => x > 147 && x < 285));
assert.ok(groups[1].every((x) => x < 147));
assert.ok(groups[2].every((x) => x > 285));

const volley = field();
for (const x of [196, 216, 236]) soldier(volley, 0, 0, x, 500);
const defender = soldier(volley, 1, 1, 216, 365);
const releases = new Set();
let hits = [];
for (let i = 0; i < 47; i++) {
  volley.tick();
  if (volley.shots.some((s) => s.time === 0)) releases.add(i);
  hits.push(...volley.effects.filter((e) => e.style === "hit" && e.time === 0));
}
assert.equal(releases.size, 3, "bows stagger the first volley");
assert.deepEqual(
  hits.map((e) => e.damage),
  [7, 7, 7],
  "separate impacts with shield reduction",
);
assert.equal(defender.hp, types.troops[1].hp[0] - 21);
assert.ok(defender.hurt > 0 && defender.knockY < 0);

const split = field();
const runner = soldier(split, 0, 2, 75, 450);
soldier(split, 1, 1, 180, 398);
for (let i = 0; i < 60; i++) split.tick();
assert.ok(runner.x < 85 && runner.y < 400, "wing bypasses a distant central fight");

// All walkers take one animation step per tick, without normalizing their travel speeds.
for (const team of [0, 1]) {
  for (const kind of [0, 1, 2]) {
    const game = field();
    const unit = soldier(game, team, kind, 216, 420);
    for (let i = 1; i <= 24; i++) {
      game.tick();
      assert.equal(unit.walk, i % 12);
    }
    const travelled = (unit.y - 420) * (team ? 1 : -1);
    assert.ok(Math.abs(travelled - types.troops[kind].speed[0] * 1.03 * 24 * step) < 1e-6);
  }
}

// Frame 105 is the entry point of the captured opening. No input for 187 ticks.
const opening = new Battle(types);
for (let i = 105; i < 292; i++) opening.tick();
assert.equal(opening.buns, 7);
assert.equal(Math.ceil(duration - opening.time), 894);
assert.ok(opening.boards[1].some(Boolean));
for (const [frame, key, cell] of [
  [292, 1, 2],
  [317, 0, 9],
  [344, 14, 2],
  [372, 2, 9],
  [393, 3, 9],
  [420, 4, 3],
]) {
  for (let t = opening.tickCount; t < frame - 105; t++) opening.tick();
  assert.ok(opening.place(key, cell));
}
for (let t = opening.tickCount; t < 449 - 105; t++) opening.tick();
assert.equal(opening.buns, 12);
assert.equal(opening.recruit(), "");
assert.equal(opening.buns, 4);
assert.equal(opening.cost, 12);

for (const team of [0, 1]) {
  const game = field();
  const army = game.armies[team];
  for (const cost of [8, 12, 16, 20, 24, 28, 30, 30, 30]) {
    army.hand[0] = null;
    const seconds = cost - 1 - game.funds(team);
    for (let i = 0; i < 30 * seconds; i++) game.tick();
    assert.equal(game.recruit(team), "包子不足");
    assert.equal(army.cost, cost);
    for (let i = 0; i < 30; i++) game.tick();
    assert.equal(game.recruit(team), "");
    assert.equal(game.funds(team), 0);
    assert.equal(game.recruit(team), "手牌已满");
  }
}

// Mirror both ends of the arena, including point-blank archer shots at walls.
assert.equal(health, 3000);
for (const team of [0, 1]) {
  const enemy = 1 - team,
    dir = team ? 1 : -1;
  const gate = center(team, 10),
    y = gate.y + dir * 36;
  for (const kind of [0, 1, 2]) {
    const game = field();
    soldier(game, enemy, kind, 216, y);
    for (let t = 0; t < 32; t++) game.tick();
    assert.equal(health - game.hp[team], [1, 1, 2][kind], "single siege hit");
    assert.equal(game.hp[enemy], health);
  }

  const screen = field();
  const bow = soldier(screen, enemy, 0, 216, y);
  const guard = soldier(screen, team, 1, 280, y + dir * 45);
  for (let t = 0; t < 14; t++) screen.tick();
  assert.equal(bow.aim, guard, "fight the approaching guard instead of the closer wall");

  const relief = field();
  relief.armies[team].hand = new Battle(types).hand;
  const invader = soldier(relief, enemy, 2, 216, y);
  for (let t = 0; t < 12; t++) relief.tick();
  assert.equal(relief.hp[team], health - 2);
  const far = soldier(relief, enemy, 2, 216, y + dir * 185);
  assert.ok(relief.place(3, 9, team));
  assert.ok(relief.place(2, 9, team));
  const camp = relief.boards[team][9];
  camp.charge = fullCharge;
  relief.visit(team, 9);
  for (let i = 0; i < 10; i++) relief.tick();
  assert.ok(invader.repel > 0 && invader.aim === null && invader.attack === -1);
  assert.equal(far.repel, 0);
  const cooldown = relief.nextCounter[team];
  camp.charge = fullCharge;
  relief.visit(team, 9);
  for (let t = 0; t < 60; t++) relief.tick();
  assert.ok((invader.y - y) * dir > 35, "counter pushes away from camp");
  assert.equal(camp.wave, 2);
  assert.equal(relief.nextCounter[team], cooldown, "reinforcements cannot chain-stun");
  assert.equal(relief.hp[team], health - 2);
}
// Both sides reserve airborne units against the cap. Only a real arrival
// can release a ready camp, including at the zero-indexed corner.
for (const team of [0, 1]) {
  const capped = field();
  capped.boards[team][0] = null;
  if (team) capped.armies[team].hand = new Battle(types).hand;
  assert.ok(capped.place(0, 0, team));
  assert.ok(capped.place(1, 9, team));
  const corner = capped.boards[team][0], front = capped.boards[team][9];
  corner.charge = front.charge = fullCharge - 10;
  capped.counts[team][0] = types.troops[0].cap - 1;
  const queue = [0, 9];
  capped.flags[team].tick = () => queue.shift();
  capped.tick();
  capped.tick();
  assert.equal(capped.flights.length, 1);
  assert.equal(capped.flights[0].squad.length, 1);
  assert.equal(front.charge, fullCharge + 90);
  for (let n = 0; n < 20; n++) capped.tick();
  assert.equal(capped.counts[team][0], types.troops[0].cap);
  capped.counts[team][0] -= 2;
  capped.tick();
  assert.equal(front.wave, 0);
  queue.push(9);
  capped.tick();
  assert.equal(front.wave, 1);
  assert.equal(front.charge, 90);
}

const b = new Battle(types);
assert.equal(b.time, 0);
assert.equal(b.recruit(), "手牌已满");
assert.equal(b.phase, "fight");
assert.equal(b.armies[0].spent, 0);

// Frame 105 opens the battle; the two banners jump and taunt through frame 255.
// Early orders, including the opponent's, must not skip the opening or stall production.
for (const team of [0, 1]) {
  const game = field();
  if (team) game.armies[team].hand = new Battle(types).hand;
  const f = game.flags[team];
  const arrival = team ? 325 : 347;
  assert.ok(!game.place(0, 3, team));
  assert.ok(game.place(0, 2, team));
  assert.equal(game.boards[team][2].charge, 0);
  const passed = new Set();
  for (let i = 105; i <= 750; i++) {
    if (i > 105) {
      const { x, y } = f;
      game.tick();
      const moved = Math.hypot(x - f.x, y - f.y);
      if (i > 256) assert.ok(moved > 0 && moved < 4.1, "continuous motion, no teleport");
    }
    if (i < 256) {
      assert.equal(f.mode, "intro");
      assert.equal(f.frame, i - 105);
      assert.equal(f.y, team ? 333 : 507);
    } else {
      assert.ok(f.frame >= 0 && f.frame < 19);
      assert.equal(f.mode, i <= arrival ? "return" : "patrol");
      if (i === 256) assert.equal(f.frame, 5);
      if (i === 300) assert.equal(f.frame, 12);
      if (i === arrival) assert.deepEqual({ x: f.x, y: f.y }, center(team, 2));
      if (i > arrival) {
        assert.notEqual(game.boards[team][f.cell], undefined);
        assert.notEqual(game.boards[team][f.next], undefined);
        if (i > 520) passed.add(f.cell);
      }
    }
    if (i === 255) assert.equal(game.funds(team), 6);
    if (i === 405) assert.equal(game.boards[team][2].charge, 100);
    const order = { 292: [2, 9], 372: [3, 9], 420: [4, 3], 445: [1, 2], 512: [7, 9] }[i];
    if (order) {
      const before = { ...f };
      assert.ok(game.place(...order, team));
      assert.deepEqual({ ...f }, before, "board input does not issue a flag command");
    }
  }
  assert.deepEqual([...passed].sort((a, b) => a - b), [2, 3, 4, 9, 10, 11]);
}
// No opening move: traverse the U-shaped camp without walking through its missing tile.
const patrol = field();
for (let i = 0; i < 900; i++) {
  patrol.tick();
  for (const f of patrol.flags) if (f.mode === "patrol") {
    assert.notEqual(f.cell, 3);
    assert.notEqual(f.next, 3);
  }
}
const partial = new Battle(types);
const old = partial.hand.slice();
assert.ok(partial.place(1, 2));
for (let t = 0; t < 210; t++) partial.tick();
assert.equal(partial.recruit(), "");
for (const i of [0, 2, 3, 4]) assert.equal(partial.hand[i], old[i]);
assert.equal(partial.hand[1].kind, 2);
assert.equal(partial.buns, 0);
assert.equal(partial.recruit(), "手牌已满");
assert.equal(partial.buns, 0);

// On a U-shaped route the front camp is visited in both directions. Progress travels with a swap.
for (const team of [0, 1]) {
  const game = new Battle(types);
  game.aiAt = Infinity;
  if (team) game.armies[team].hand = new Battle(types).hand;
  for (const [key, i] of [
    [0, 2],
    [1, 2],
    [2, 9],
    [3, 9],
  ])
    assert.ok(game.place(key, i, team));
  const order = [];
  for (let t = 0; t < 600 && order.length < 2; t++) {
    game.tick();
    for (const f of game.flights) if (!f.age) order.push(f.squad[0].kind);
  }
  assert.deepEqual(order, [1, 0]);
  for (let t = 0; t < 15; t++) game.tick();
  assert.deepEqual(game.counts[team], [3, 2, 0]);
  const charge = game.boards[team][2].charge;
  assert.ok(game.place(7, 9, team));
  assert.equal(game.boards[team][9].charge, charge);
}
// The computer may only spend what it earned. Each level represents two equal camps.
const duel = new Battle(types);
duel.place(0, 4);
let purchases = 0;
for (let i = 0; i < 30 * 32; i++) {
  const spent = duel.armies[1].spent;
  duel.tick();
  const ai = duel.armies[1];
  if (ai.spent > spent) purchases++;
  assert.ok(duel.funds(1) >= 0);
  const expanded = duel.boards[1].filter((c) => c !== undefined).length - 5;
  const mass = duel.boards[1].reduce((n, c) => n + (c ? 2 ** (c.level - 1) : 0), 0);
  assert.equal(expanded + mass + ai.hand.filter(Boolean).length, 5 * (1 + purchases));
}
assert.ok(duel.armies[1].spent >= 8);
assert.equal(duel.armies[0].spent, 0);
assert.deepEqual(
  b.hand.map((c) => c.kind),
  [0, 0, 1, 1, 3],
);
assert.equal(b.boards[0].filter((c) => c === null).length, 5);
assert.ok(!b.place(0, 3));
assert.ok(!b.place(4, 27));
assert.ok(b.place(0, 2));
assert.ok(!b.place(2, 2));
assert.ok(b.hand[2]);
assert.ok(b.place(1, 2));
assert.equal(b.boards[0][2].level, 2);
assert.ok(b.place(2, 9));
assert.ok(b.place(3, 9));
assert.ok(b.place(4, 3));
assert.equal(b.boards[0][3], null);
assert.ok(b.place(7, 9));
assert.equal(b.boards[0][9].kind, 0);
assert.equal(b.boards[0][2].kind, 1);
assert.equal(b.recruit(), "包子不足");
for (let i = 0; i < 210; i++) b.tick();
assert.equal(b.buns, 8);
assert.equal(b.units.length, 0, "no instant spawns on merge");
assert.equal(b.recruit(), "");
assert.equal(b.buns, 0);
assert.equal(b.cost, 12);
assert.equal(b.hand.length, 5);
assert.ok(b.hand.some((c) => c.kind === 2));
for (let i = 0; i < 300; i++) b.tick();
assert.ok(b.units.some((u) => u.team === 1));
assert.ok(b.units.some((u) => u.team === 0));
for (const [hp, result] of [
  [[health, health], "draw"],
  [[health, 1], "win"],
  [[1, health], "loss"],
]) {
  const test = new Battle(types);
  test.hp = hp;
  test.tickCount = duration / step - 1;
  test.tick();
  assert.equal(test.phase, result);
  assert.ok(!test.place(0, 2));
}
let seed = 813;
const random = Math.random;
function simulate(roster) {
  for (const strategy of ["fixed", "patrol", "idle"]) {
    seed = 813;
    const deploy = strategy !== "idle";
    const period = strategy === "patrol" ? 30 : 15;
    const game = new Battle(roster);
    for (let t = 0; t < roster.rules.duration / step && game.active; t++) {
      if (deploy && t % period === 0 && t >= period) {
        if (game.buns >= game.cost) game.recruit();
        for (let k = 0; k < game.hand.length; k++) {
          const grid = game.boards[0];
          const merge = grid.findIndex((v, i) => v && game.legal(k, i));
          const i = merge >= 0 ? merge : grid.findIndex((_, i) => game.legal(k, i));
          if (i >= 0) assert.ok(game.place(k, i));
        }
        if (strategy === "patrol") {
          // Merge matching camps and move a strong, underrepresented troop
          // onto the next step. All moves go through normal player commands.
          const grid = game.boards[0];
          grid.forEach((camp, i) => {
            if (!camp || camp.level === roster.rules.maxLevel) return;
            const j = grid.findIndex((c, j) => i !== j && c?.kind === camp.kind && c.level === camp.level);
            if (j >= 0) assert.ok(game.place(j + game.hand.length, i));
          });
          const f = game.flags[0];
          if (f.mode !== "intro") {
            const next = f.mode === "patrol" ? f.next : 2;
            const scores = grid.map((c) => c
              ? c.level * 10 - [1, 2, 0].indexOf(c.kind) - game.counts[0][c.kind] * 3
              : -Infinity);
            const best = scores.indexOf(Math.max(...scores));
            if (scores[best] > scores[next]) assert.ok(game.place(best + game.hand.length, next));
          }
        }
      }
      game.tick();
      if (t % 30 === 0)
        for (const team of [0, 1])
          for (let kind = 0; kind < 3; kind++) {
            const n = game.units.filter((u) => u.kind === kind && u.team === team).length;
            assert.equal(n, game.counts[team][kind]);
            assert.ok(n <= roster.troops[kind].cap);
          }
    }
    assert.ok(game.hp.every(Number.isFinite) && !game.active);
    if (roster === types) {
      if (deploy) assert.ok(game.time >= 180 && game.time <= 240, "seeded offensive siege pace");
      assert.equal(game.phase, strategy === "patrol" ? "win" : "loss");
      assert.equal(game.hp[strategy === "patrol" ? 1 : 0], 0);
    }
    console.log(roster === types ? "baseline" : "live", strategy, game.phase, game.time, game.hp);
  }
}
try {
  Math.random = () => (seed = Math.imul(48271, seed) >>> 0) / 4294967296;
  simulate(types);
  simulate(liveTypes);
} finally {
  Math.random = random;
}
console.log("Battle checks passed");
