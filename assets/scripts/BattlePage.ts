import { BattleReport } from "./BattleReport";
import { BattleSound } from "./BattleSound";
import { Battle, BattleConfig, parseBattleConfig, Point, shovel, pitch, step, handPitch } from "./Battle";
import { BattleArt, Selection, layout, campAt, slotAt } from "./BattleArt";

function el(id: string) {
  return document.getElementById(id)!;
}
const format = (t: number) => [Math.floor(t / 60), t % 60].map((n) => (n < 10 ? "0" + n : String(n))).join(":");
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
  const sound = new BattleSound(el("sound"));
  let report = new BattleReport();
  let ending = 0;
  let b = new Battle(types),
    speed = 1,
    clock = 0,
    accumulator = 0,
    last = -1,
    wide = false,
    z = 1;
  let sel: Selection | undefined,
    rebound: { key: number; from: Point; start: number } | undefined,
    down: { key: number; start: Point; pointer: number; touch: boolean } | undefined;
  function clear() {
    rebound = undefined;
    surface.style.cursor = "default";
    sel = down = undefined;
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
  function show(help = false, result = false) {
    if (modal.open || (!b.active && !result)) return;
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
      ? `按住兵牌，在手牌和阵地间拖动，松开完成操作。拖到空手牌可收回，暂停产兵并保留进度。\n同字同级优先合成，最高 ${rules.maxLevel} 级。其他兵牌可在手牌与阵地间交换。铲子只能开垦相邻土地。\n扛旗小人踩到兵营时增加绿色进度，蓄满出兵。收回、换位和合成都免费。\n入场即计时，初始有 ${economy.initial} 个包子，每秒增加 ${economy.income} 个。招兵只补空位，首次消耗 ${economy.cost} 个，之后每次加 ${economy.increment}，最高 ${economy.maxCost} 个。\n攻破敌营即胜，时间到比较城防。`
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
    if (result) report.show(b);
    else report.clear();
    modal.showModal();
  }
  el("reset").onclick = () => {
    b = new Battle(types);
    report.clear();
    report = new BattleReport();
    art.reset();
    sound.reset();
    ending = 0;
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
    if (!b.active) return;
    const message = b.recruit();
    if (!message) sound.recruit();
    toast(message);
  };
  function point(e: PointerEvent): Point {
    return {
      x: (wide ? 450 : 216) + (e.clientX - innerWidth / 2) / z,
      y: (wide ? 285 : 480) + (e.clientY - innerHeight / 2) / z,
    };
  }
  function cancelDrag() {
    const back = sel?.pos ? { key: sel.key, from: sel.pos, start: performance.now() } : undefined;
    clear();
    rebound = back;
    if (back) sound.cancel();
  }
  function drop(key: number) {
    if (!sel) return;
    const action = b.dropAction(sel.key, key);
    const source = b.source(sel.key);
    if (action && source && b.moveCard(sel.key, key)) {
      const target = b.source(key);
      if (action === "merge" && target && sel.pos) art.merge(source, target, sel.pos, b.time);
      sound.drop(action, target?.level ?? 1, rules.maxLevel);
      toast("");
      clear();
      return;
    }
    if (key >= 0 && key !== sel.key) {
      if (b.source(sel.key)?.kind === shovel || b.source(key)?.kind === shovel)
        toast("铲子只能开垦相邻空地");
      else if (key >= handSize) toast("请先用铲子扩地");
      else toast("手牌之间只能合成同字同级、未满级的兵牌");
    }
    cancelDrag();
  }
  function preview(): Selection | undefined {
    if (!rebound) return sel;
    const { key, from, start } = rebound;
    const t = (performance.now() - start) / 170;
    if (t >= 1) {
      rebound = undefined;
      return sel;
    }
    const end = key < handSize ? slotAt(key, wide, handSize) : campAt(0, key - handSize, wide);
    const k = (1 - t) ** 3;
    return {
      key, hover: -1, returning: true, scale: 1 + 0.2 * k,
      pos: { x: end.x + k * (from.x - end.x), y: end.y + k * (from.y - end.y) },
    };
  }
  surface.onpointerdown = (e) => {
    if (!b.active || !e.isPrimary || e.button !== 0 || modal.open || down) return;
    const start = point(e),
      key = sourceAt(start, wide, rules);
    if (key < 0 || !b.source(key)) return;
    down = { key, start, pointer: e.pointerId, touch: e.pointerType === "touch" };
    surface.setPointerCapture(e.pointerId);
  };
  function updateDrag(p: Point) {
    if (!down) return;
    // A press alone must never highlight a card or enable a later tap to drop it.
    if (!sel && Math.hypot(p.x - down.start.x, p.y - down.start.y) <= 7) return;
    rebound = undefined;
    notice.hidden = true;
    if (!sel) sound.lift();
    // Hit testing always stays under the finger. Only the floating artwork lifts and snaps.
    const hover = sourceAt(p, wide, rules);
    const pos = { ...p };
    if (b.dropAction(down.key, hover)) {
      const center = hover < handSize ? slotAt(hover, wide, handSize) : campAt(0, hover - handSize, wide);
      const weight = 0.75 * Math.max(0, 1 - Math.hypot(center.x - p.x, center.y - p.y) / 31);
      pos.x += (center.x - p.x) * weight;
      pos.y += (center.y - p.y) * weight;
    }
    if (down.touch) pos.y -= Math.max(60, 46 / z);
    pos.y = Math.max(65, pos.y);
    sel = { key: down.key, pos, hover, scale: 1.20 };
  }
  surface.onpointermove = (e) => {
    if (down && down.pointer !== e.pointerId) return;
    const p = point(e);
    updateDrag(p);
    surface.style.cursor = sel ? "grabbing" : b.source(sourceAt(p, wide, rules)) ? "grab" : "default";
  };
  surface.onpointerup = (e) => {
    if (down?.pointer !== e.pointerId) return;
    updateDrag(point(e));
    if (sel) drop(sel.hover);
    else clear();
  };
  surface.onpointercancel = surface.onlostpointercapture = (e) => {
    if (down?.pointer === e.pointerId) cancelDrag();
  };
  addEventListener(
    "keydown",
    (e) => {
      if (e.repeat || modal.open || !b.active) return;
      if (e.key === "Escape") {
        if (down) clear();
        else show();
      }
      if (e.code === "Space") {
        e.preventDefault();
        el("recruit").click();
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
      if (!b.active) {
        // A finished simulation stays frozen, including its clock and patrol.
        ending += d;
        art.draw(c, b, wide, undefined, ending);
        upload();
        if (ending >= (b.hp.indexOf(0) >= 0 ? 0.95 : 0.25)) show(false, true);
        return;
      }
      clock += d * speed;
      accumulator += d * speed;
      while (accumulator >= step) {
        b.tick();
        report.observe(b);
        sound.observe(b);
        accumulator -= step;
        if (!b.active) break;
      }
      const remaining = format(Math.max(0, Math.ceil(duration - b.time)));
      if (timer.textContent !== remaining) timer.textContent = remaining;
      if (clock - last < 1 / 40 && b.active) return;
      last = clock;
      if (!b.active) {
        clear();
        sound.finish(b);
      }
      art.draw(c, b, wide, preview());
      upload();
    },
  };
}
