import { BattleReport } from "./BattleReport";
import { Battle, BattleConfig, parseBattleConfig, Point, shovel, pitch, step, handPitch } from "./Battle";
import { BattleArt, layout } from "./BattleArt";
import { CardMotion, Selection, campAt, slotAt } from "./CardMotion";

declare const ArmyLobby: typeof import("../../tools/lobby");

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
    // The production page has a versioned asset base; live tuning stays beside the page.
    const response = await fetch(new URL("battle-config.json", location.href), { cache: "no-store", signal: controller.signal });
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
    })
    .catch((e) => {
      console.error(e);
      ArmyLobby.unavailable(e.message?.startsWith("battle-config.json") ? e.message : undefined);
    });
  return { tick: (dt: number) => page?.tick(dt) };
}

function startBattle(canvas: HTMLCanvasElement, upload: () => void, art: BattleArt, types: BattleConfig) {
  const { rules, economy } = types;
  const { duration, handSize } = rules;
  const c = canvas.getContext("2d")!;
  const modal = document.getElementById("battle-dialog") as HTMLDialogElement,
    timer = document.querySelector("time")!,
    notice = document.querySelector("output")!;
  const surface = el("GameDiv");
  const sound = ArmyLobby.sound;
  let running = false, retired = false, confirming = false;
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
    down: { key: number; start: Point; pointer: number } | undefined;
  function clear() {
    art.cards.drag = undefined;
    surface.style.cursor = "default";
    sel = down = undefined;
  }
  function resize() {
    clear();
    art.cards = new CardMotion();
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
      ? `手牌可互换或移到空位，铲子也可换位。同字同级的兵牌优先合成，最高 ${rules.maxLevel} 级。\n兵牌可在手牌和阵地间交换。收回到空手牌时，暂停产兵并保留进度。铲子只能开垦相邻土地。\n扛旗小人踩到兵营时增加绿色进度，蓄满出兵。收回、换位和合成都免费。\n入场即计时，初始有 ${economy.initial} 个包子，每秒增加 ${economy.income} 个。招兵只补空位，首次消耗 ${economy.cost} 个，之后每次加 ${economy.increment}，最高 ${economy.maxCost} 个。\n攻破敌营即胜，时间到比较城防。`
      : "战时 " +
        format(Math.floor(b.time)) +
        "　歼敌 " +
        b.kills +
        " 人\n我方城防 " +
        b.hp[0] +
        "　敌方城防 " +
        b.hp[1];
    confirming = false;
    el("leave").textContent = "撤退";
    el("leave").hidden = result || help;
    el("reset").hidden = el("home").hidden = el("balance").hidden = !result;
    el("resume").hidden = !b.active;
    el("resume").textContent = help ? "知道了" : "继续";
    if (result) {
      running = false;
      report.show(b, retired);
    }
    else report.clear();
    modal.showModal();
  }
  function settle() {
    if (b.phase === "fight") return;
    ArmyLobby.finish({
      seconds: Math.floor(b.time), kills: b.kills, own: b.hp[0], rival: b.hp[1], result: b.phase, retired,
    });
  }
  el("leave").onclick = () => {
    if (!confirming) {
      confirming = true;
      el("battle-title").textContent = "撤出战场？";
      el("detail").textContent = "撤退计为战败，已消耗的体力不返还。";
      el("leave").textContent = "确认撤退";
      el("resume").textContent = "继续对战";
      return;
    }
    retired = true;
    b.phase = "loss";
    settle();
    modal.close();
    show(false, true);
  };
  ArmyLobby.connect(() => {
    running = true;
    retired = false;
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
  });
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
    const empty: number[] = [];
    b.hand.forEach((card, i) => { if (!card) empty.push(i); });
    const message = b.recruit();
    if (!message) {
      art.cards.deal(b, empty, wide);
      sound.recruit(empty.length);
    }
    toast(message);
  };
  function point(e: PointerEvent): Point {
    return {
      x: (wide ? 450 : 216) + (e.clientX - innerWidth / 2) / z,
      y: (wide ? 285 : 480) + (e.clientY - innerHeight / 2) / z,
    };
  }
  function cancelDrag() {
    if (sel) {
      art.cards.drop(b, sel, wide, b.source(sel.key)!, "cancel", b.effects.length);
      sound.cancel();
    }
    clear();
  }
  function drop(key: number) {
    if (!sel) return;
    const action = b.dropAction(sel.key, key);
    const source = b.source(sel.key);
    const firstFX = b.effects.length;
    if (action && source && b.moveCard(sel.key, key)) {
      const target = b.source(key);
      art.cards.drop(b, sel, wide, source, action, firstFX);
      sound.drop(action, target?.level ?? 1, rules.maxLevel);
      toast("");
      clear();
      return;
    }
    if (key >= 0 && key !== sel.key) {
      if (b.source(sel.key)?.kind === shovel || b.source(key)?.kind === shovel)
        toast("铲子只能开垦相邻空地");
      else if (key >= handSize) toast("请先用铲子扩地");
    }
    cancelDrag();
  }
  surface.onpointerdown = (e) => {
    if (!running || !b.active || !e.isPrimary || e.button !== 0 || modal.open || down) return;
    const start = point(e),
      key = sourceAt(start, wide, rules);
    if (key < 0 || !b.source(key)) return;
    down = { key, start, pointer: e.pointerId };
    surface.setPointerCapture(e.pointerId);
  };
  function updateDrag(p: Point) {
    if (!down) return;
    // A press alone must never highlight a card or enable a later tap to drop it.
    if (!sel && Math.hypot(p.x - down.start.x, p.y - down.start.y) <= 7) return;
    notice.hidden = true;
    if (!sel) sound.lift();
    sel = { key: down.key, pos: p, hover: sourceAt(p, wide, rules) };
    art.cards.track(sel);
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
      if (!running || e.repeat || modal.open || !b.active) return;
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
    if (running && document.hidden && b.phase === "fight") show();
  });

  return {
    tick(dt: number) {
      if (!running || modal.open) return;
      const d = Math.min(0.2, dt);
      art.cards.advance(d);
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
      if (clock - last < 1 / 40 && b.active && !sel && !art.cards.moves.size) return;
      last = clock;
      if (!b.active) {
        clear();
        settle();
        sound.finish(b);
      }
      art.draw(c, b, wide, sel);
      upload();
    },
  };
}
