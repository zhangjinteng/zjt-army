import { Battle, BattleConfig, parseBattleConfig, Point, shovel, pitch, step, handPitch } from "./Battle";
import { BattleArt, Selection, layout, campAt, slotAt } from "./BattleArt";

function el(id: string) {
  return document.getElementById(id)!;
}
const format = (t: number) => [Math.floor(t / 60), t % 60].map((n) => String(n).padStart(2, "0")).join(":");
function inside(p: Point, q: Point, half: number) {
  return Math.abs(p.x - q.x) <= half && Math.abs(p.y - q.y) <= half;
}
function tileAt(p: Point, wide: boolean, cells: number) {
  for (let i = 0; i < cells; i++) if (inside(p, campAt(0, i, wide), pitch / 2)) return i;
  return -1;
}
function sourceAt(p: Point, wide: boolean, rules: BattleConfig["rules"]) {
  for (let i = 0; i < rules.handSize; i++) if (inside(p, slotAt(i, wide, rules.handSize), handPitch(rules.handSize) / 2 - 1)) return i;
  const dest = tileAt(p, wide, rules.cells);
  return dest < 0 ? -1 : dest + rules.handSize;
}
async function loadConfig() {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 10000);
  try {
    const response = await fetch("battle-config.json", { cache: "no-store", signal: controller.signal });
    if (!response.ok) throw new Error("HTTP " + response.status);
    return parseBattleConfig(await response.json());
  } catch (error) {
    const reason = error instanceof SyntaxError ? "JSON 格式错误" : (error as Error).message;
    throw new Error("battle-config.json 加载失败：" + reason);
  } finally {
    clearTimeout(timeout);
  }
}

export function launchBattle(canvas: HTMLCanvasElement, upload: () => void) {
  (window as any).battleActive = true;
  const art = new BattleArt();
  let page: ReturnType<typeof startBattle>;
  Promise.all([loadConfig(), art.load()])
    .then(([types]) => {
      page = startBattle(canvas, upload, art, types);
      el("loading").hidden = true;
    })
    .catch((e) => {
      console.error(e);
      el("loading").textContent = e.message?.startsWith("battle-config.json") ? e.message : "战场载入失败，请重试";
    });
  return { tick: (dt: number) => page?.tick(dt) };
}

function startBattle(canvas: HTMLCanvasElement, upload: () => void, art: BattleArt, types: BattleConfig) {
  const { rules, economy } = types;
  const { duration, handSize } = rules;
  const c = canvas.getContext("2d")!;
  const modal = document.querySelector("dialog")!,
    timer = document.querySelector("time")!,
    notice = document.querySelector("output")!;
  const surface = el("GameDiv");
  let b = new Battle(types),
    speed = 1,
    clock = 0,
    accumulator = 0,
    last = -1,
    wide = false,
    z = 1;
  let sel: Selection | undefined,
    down: Point | undefined,
    pointer = -1,
    repeatTap = false;
  function clear() {
    repeatTap = false;
    sel = down = undefined;
    pointer = -1;
  }
  function resize() {
    clear();
    const w = innerWidth,
      h = innerHeight;
    const size = layout(w, h);
    wide = size.wide;
    z = size.z;
    el("cards").classList.toggle("wide", wide);
    last = -1;
    const dpi = Math.min(Math.max(1.5, devicePixelRatio), 2100 / w, 2048 / h);
    canvas.width = Math.round(w * dpi);
    canvas.height = Math.round(h * dpi);
    el("cards").style.setProperty("--scale", String(z));
  }
  resize();
  addEventListener("resize", resize);
  let hide = 0;
  function toast(message: string) {
    clearTimeout(hide);
    notice.hidden = !message;
    notice.textContent = message;
    hide = window.setTimeout(() => (notice.hidden = true), 1050);
  }
  function show(help = false) {
    if (modal.open) return;
    clear();
    notice.hidden = true;
    modal.querySelector("h2")!.textContent = help
      ? "演武兵法"
      : b.active
        ? "暂停"
        : b.phase === "win"
          ? "大获全胜"
          : b.phase === "loss"
            ? "城池失守"
            : "平分秋色";
    el("detail").textContent = help
      ? `拖动底部兵牌到我方加号格，也可以依次点选。扛旗小人每次走到兵营，绿色进度涨一格，蓄满出兵。\n手牌和营地内都能合并同字同级兵牌，最高 ${rules.maxLevel} 级。铲子开垦相邻土地，营地内可以换位。\n入场即计时，初始有 ${economy.initial} 个包子，每秒增加 ${economy.income} 个。招兵只补空位，首次消耗 ${economy.cost} 个，之后每次加 ${economy.increment}，最高 ${economy.maxCost} 个。\n攻破敌营即胜，时间到比较城防。`
      : "战时 " +
        format(Math.floor(b.time)) +
        "　歼敌 " +
        b.kills +
        " 人\n我方城防 " +
        b.hp[0] +
        "　敌方城防 " +
        b.hp[1];
    el("reset").hidden = help;
    el("resume").hidden = !b.active;
    el("resume").textContent = help ? "知道了" : "继续";
    modal.showModal();
  }
  el("reset").onclick = () => {
    b = new Battle(types);
    clear();
    toast("");
    last = -1;
    clock = accumulator = 0;
    speed = 1;
    el("speed").textContent = "1×";
    timer.textContent = format(duration);
    modal.close();
  };
  el("resume").onclick = () => modal.close();
  modal.oncancel = (e) => {
    if (!b.active) e.preventDefault();
  };
  el("pause").onclick = () => show();
  el("help").onclick = () => show(true);
  el("speed").onclick = () => {
    speed = speed === 1 ? 2 : speed === 2 ? 3 : 1;
    el("speed").textContent = speed + "×";
  };
  el("recruit").onclick = () => {
    clear();
    toast(b.recruit());
  };
  function point(e: PointerEvent): Point {
    return {
      x: (wide ? 450 : 216) + (e.clientX - innerWidth / 2) / z,
      y: (wide ? 285 : 480) + (e.clientY - innerHeight / 2) / z,
    };
  }
  function drop(key: number) {
    if (!sel) return;
    if (key < 0 || sel.key === key) {
      clear();
      return;
    }
    if (key < handSize) {
      if (b.mergeHand(sel.key, key)) toast("");
      else if (sel.key < handSize && b.hand[key]) toast("需要同兵种、同等级且未满级的兵牌");
      clear();
      return;
    }
    const i = key - handSize;
    if (b.place(sel.key, i)) {
      toast("");
      clear();
      return;
    }
    const source = b.source(sel.key);
    toast(
      source?.kind === shovel
        ? "请选择相邻空地"
        : b.boards[0][i] === undefined
          ? "请先用铲子扩地"
          : "需要同兵种、同等级",
    );
    sel.pos = undefined;
    sel.hover = -1;
  }
  surface.onpointerdown = (e) => {
    if (!b.active || !e.isPrimary || e.button !== 0 || modal.open) return;
    const p = point(e),
      key = sourceAt(p, wide, rules);
    if (sel && sel.key !== key && (key >= handSize || b.canMergeHand(sel.key, key))) {
      drop(key);
      return;
    }
    if (key < 0 || !b.source(key)) {
      clear();
      return;
    }
    notice.hidden = true;
    repeatTap = sel?.key === key;
    sel = { key, hover: -1 };
    down = p;
    pointer = e.pointerId;
    surface.setPointerCapture(pointer);
  };
  surface.onpointermove = (e) => {
    const p = point(e),
      key = sourceAt(p, wide, rules);
    surface.style.cursor =
      sel && (key >= handSize ? b.legal(sel.key, key - handSize) : b.canMergeHand(sel.key, key))
        ? "pointer"
        : key >= 0 && b.source(key)
          ? "grab"
          : "default";
    if (!sel || !down || pointer !== e.pointerId) return;
    if (sel.pos || Math.hypot(p.x - down.x, p.y - down.y) > 7) {
      sel.pos = p;
      sel.hover = key;
    }
  };
  surface.onpointerup = (e) => {
    if (pointer !== e.pointerId || !sel) return;
    const key = sourceAt(point(e), wide, rules);
    down = undefined;
    pointer = -1;
    if (sel.pos) drop(key);
    else if (repeatTap) clear();
  };
  surface.onpointercancel = clear;
  addEventListener(
    "keydown",
    (e) => {
      if (e.repeat || modal.open || !b.active) return;
      if (e.key === "Escape") {
        if (sel) clear();
        else show();
      }
      if (e.code === "Space") {
        e.preventDefault();
        el("recruit").click();
      }
      if (/^[1-6]$/.test(e.key) && Number(e.key) <= handSize) {
        const key = Number(e.key) - 1;
        if (sel && b.canMergeHand(sel.key, key)) drop(key);
        else if (b.hand[key]) {
          clear();
          sel = { key, hover: -1 };
        }
      }
    },
    true,
  );
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && b.phase === "fight") show();
  });

  return {
    tick(dt: number) {
      if (modal.open) return;
      const d = Math.min(0.2, dt);
      clock += d * speed;
      accumulator += d * speed;
      while (accumulator >= step) {
        b.tick();
        accumulator -= step;
        if (!b.active) break;
      }
      const remaining = format(Math.max(0, Math.ceil(duration - b.time)));
      if (timer.textContent !== remaining) timer.textContent = remaining;
      if (clock - last < 1 / 40 && b.active) return;
      last = clock;
      art.draw(c, b, clock, wide, sel);
      upload();
      if (!b.active) show();
    },
  };
}
