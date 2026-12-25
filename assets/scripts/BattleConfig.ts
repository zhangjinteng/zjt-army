// Optional settings inherit the original rules so older battle-config.json files still run.
const kinds = [
  { name: "弓", gap: 1.42, siege: 0.06, windup: 9, frames: 24, cap: 30 },
  { name: "盾", gap: 1.1, siege: 0.09, windup: 5, frames: 17, cap: 20 },
  { name: "刀", gap: 0.84, siege: 0.11, windup: 8, frames: 20, cap: 24 },
];
const names = ["弓兵", "盾兵", "刀兵", "铲子"];
function record(value: unknown, path: string) {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error(path + " 应为对象");
  return value as Record<string, unknown>;
}
function check(value: unknown, path: string, min: number, max = Number.MAX_SAFE_INTEGER, integer = false) {
  if (
    typeof value !== "number" ||
    !Number.isFinite(value) ||
    value < min ||
    value > max ||
    (integer && !Number.isInteger(value))
  ) {
    if (min === Number.MIN_VALUE) throw new Error(path + " 应为正数");
    const range = max === Number.MAX_SAFE_INTEGER ? "至少 " + min : min + " 至 " + max;
    throw new Error(path + " 应为" + range + (integer ? "的整数" : "的数值"));
  }
  return value;
}
function fields(path: string, value: unknown = {}) {
  const row = record(value, path);
  function num(key: string, fallback: number, min = 0, max?: number, integer = false) {
    const val = row[key] === undefined ? fallback : row[key];
    return check(val, path + "." + key, min, max, integer);
  }
  const int = (key: string, fallback: number, min = 0, max?: number) => num(key, fallback, min, max, true);
  return { row, num, int };
}

export function parseBattleConfig(data: unknown) {
  const config = record(data, "battle-config.json");
  const rule = fields("战斗规则", config.战斗规则);
  const cells = rule.int("战场格子数量", 28, 10, 28);
  const rules = {
    health: rule.int("城池血量", 3000, 1),
    duration: rule.int("对战时长", 900, 1),
    maxLevel: rule.int("最高等级", 6, 1, 6),
    fullCharge: rule.int("产兵所需进度", 300, 1),
    minSiege: rule.int("攻城最低伤害", 1),
    cells,
    openCount: rule.int("初始开放地块数量", 5, 2, cells),
    handSize: rule.int("手牌数量", 5, 1, 6),
  };
  const econ = fields("经济系统", config.经济系统);
  function hand(key: string, defaults: string[]) {
    const raw = econ.row[key] === undefined ? defaults : econ.row[key];
    if (!Array.isArray(raw) || raw.length > 6) throw new Error("经济系统." + key + " 应为最多 6 张牌的数组");
    return raw.map((name) => {
      const kind = names.indexOf(name);
      if (kind < 0) throw new Error("经济系统." + key + " 中有未知兵牌");
      return kind;
    });
  }
  const drawMode = econ.row.招兵模式 === undefined ? "原有组合" : econ.row.招兵模式;
  if (drawMode !== "原有组合" && drawMode !== "独立抽取") throw new Error("招兵模式应为原有组合或独立抽取");
  const weights = fields("经济系统.兵种出现权重", econ.row.兵种出现权重);
  const odds = names.slice(0, 3).map((name) => weights.num(name, 1));
  if (!odds.some((weight) => weight > 0)) throw new Error("兵种出现权重不能全为 0");
  const cost = econ.int("首次招兵费用", 8, 1);
  const economy = {
    initial: econ.int("初始包子", 1),
    income: econ.int("每秒获得包子", 1),
    cost,
    increment: econ.int("招兵费用增量", 4),
    maxCost: econ.int("招兵费用上限", 30, cost),
    hands: [
      hand("初始手牌", ["弓兵", "弓兵", "盾兵", "盾兵", "铲子"]),
      hand("敌方初始手牌", ["刀兵", "弓兵", "刀兵", "盾兵", "铲子"]),
    ],
    independent: drawMode === "独立抽取",
    odds,
    shovelChance: econ.num("铲子出现概率", 100, 0, 100),
    upgradeChance: econ.num("高等级兵种出现概率", 0, 0, 100),
    upgradeLevel: econ.int("高等级兵种等级", 2, 2, 6),
  };
  const flag = fields("帅旗巡营", config.帅旗巡营);
  const patrol = [
    [flag.num("玩家初始每格帧数", 18.75, 1), flag.num("玩家扩建每格帧数", 16.25, 1)],
    [flag.num("电脑初始每格帧数", 14.5, 1), flag.num("电脑扩建每格帧数", 13, 1)],
  ];
  const bot = fields("电脑AI", config.电脑AI);
  const opening =
    bot.row.开局布阵 === undefined
      ? [
          { 手牌序号: 1, 地块序号: 10 },
          { 手牌序号: 3, 地块序号: 12 },
        ]
      : bot.row.开局布阵;
  if (!Array.isArray(opening)) throw new Error("电脑AI.开局布阵 应为数组");
  const ai = {
    start: bot.num("首次行动时间", 1),
    interval: bot.num("行动间隔", 2.4, 1 / 30),
    retry: bot.num("重试间隔", 0.4, 1 / 30),
    merge: bot.num("同级合并评分加成", 9, -Number.MAX_SAFE_INTEGER),
    counter: bot.num("克制对位评分加成", 3, -Number.MAX_SAFE_INTEGER),
    opening: opening.map((item, index) => {
      const entry = record(item, "电脑AI.开局布阵[" + index + "]");
      return {
        from: check(entry.手牌序号, "手牌序号", 1, 6, true) - 1,
        to: check(entry.地块序号, "地块序号", 1, 28, true) - 1,
      };
    }),
  };
  const fort = fields("城防反击", config.城防反击);
  const defense = {
    rally: fort.num("集结时间", 6),
    cooldown: fort.num("冷却时间", 21),
    radius: fort.num("反击范围", 140),
    repel: fort.num("击退时间", 0.55),
    wait: fort.num("敌人最低攻击等待时间", 1.1),
  };

  const troops = kinds.map((kind, i) => {
    const name = names[i];
    const { row, num, int } = fields(name, record(config[name], name));
    function levels(key: string, limit?: number, scalar = false) {
      const value = row[key] === undefined && key === "攻击速度" ? 1 : row[key];
      const values = scalar && typeof value === "number" ? Array(6).fill(value) : value;
      if (!Array.isArray(values) || (values.length !== 5 && values.length !== 6))
        throw new Error(name + "." + key + " 需要 5 或 6 个等级");
      const all = values.length === 5 ? values.concat(values[4]) : values;
      return all.map((v, j) =>
        check(v, name + "." + key + " 第" + (j + 1) + "级", limit ? 1 : Number.MIN_VALUE, limit, !!limit),
      );
    }
    const reduction = record(row.对目标减伤百分比, name + ".对目标减伤百分比");
    const multiplier = names
      .slice(0, 3)
      .map((target) => (100 - check(reduction[target], name + " 对 " + target + " 减伤", 0, 100)) / 100);
    const cap = int("最大在场数量", kind.cap, 1);
    const windup = int("攻击前摇帧数", kind.windup, 1);
    return {
      name: kind.name,
      cap,
      windup,
      atlasFrames: kind.frames,
      atlasWindup: kind.windup,
      frames: int("攻击动作总帧数", kind.frames, windup),
      gap: num("基础攻击间隔", kind.gap, Number.MIN_VALUE),
      siege: num("攻城伤害系数", kind.siege),
      spawnWait: num("出生攻击等待", 0.2),
      arrowSpeed: num("箭矢飞行速度", 187, Number.MIN_VALUE),
      extraReach: num("近战命中距离补偿", 18),
      intercept: num("普通拦截横向范围", i === 1 ? 84 : 60),
      range: levels("攻击距离", undefined, true),
      attackSpeed: levels("攻击速度", undefined, true),
      speed: levels("移动速度", undefined, true),
      gain: levels("每次巡营产兵进度", rules.fullCharge),
      batch: levels("每批产兵数量", cap),
      damage: levels("攻击力"),
      hp: levels("血量"),
      multiplier,
    };
  });
  return { rules, economy, patrol, ai, defense, troops };
}
export type BattleConfig = ReturnType<typeof parseBattleConfig>;
