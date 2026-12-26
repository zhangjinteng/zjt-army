import { BattleSound } from "../assets/scripts/BattleSound";
import { cropAvatar, decode, energy, fee, generals, maximum, nameLimit, record, spend, storageKey, userName, type Match } from "./profile";

const el = (id: string) => document.getElementById(id)!;
const button = (id: string) => el(id) as HTMLButtonElement;
const menu = el("menu-dialog") as HTMLDialogElement;
const nameInput = el("nickname") as HTMLInputElement;
const photoInput = el("photo-file") as HTMLInputElement;
const pad = (n: number) => String(n).padStart(2, "0");
const clock = (seconds: number) => pad(Math.floor(seconds / 60)) + ":" + pad(seconds % 60);
const countdown = (ms: number) => clock(Math.ceil(ms / 1000));
const results = { win: "胜利", loss: "战败", draw: "平局" };
const player = () => {
  if (!memoryOnly) {
    try { profile = decode(localStorage.getItem(storageKey)); }
    catch { memoryOnly = true; }
  }
  return profile;
};
let memoryOnly = false, failure = "", profile = decode(null);
function save() {
  if (!memoryOnly) {
    try { localStorage.setItem(storageKey, JSON.stringify(profile)); }
    catch { memoryOnly = true; }
  }
}

export const sound = new BattleSound(el("sound"));
function syncAudio() {
  const button = el("audio");
  button.dataset.muted = el("sound").dataset.muted;
  button.title = el("sound").title;
  button.setAttribute("aria-label", button.title);
}
el("audio").onclick = () => { el("sound").click(); syncAudio(); };

function portrait(node: HTMLElement, index: number, photo?: string) {
  node.style.backgroundImage = photo ? 'url("' + photo + '")' : "";
  node.style.backgroundSize = photo ? "cover" : "";
  node.style.backgroundPosition = photo ? "center" : (index % 3) * 50 + "% " + (index < 3 ? 0 : 100) + "%";
}
function face(index: number, photo?: string) {
  const node = document.createElement("span");
  node.className = "portrait";
  portrait(node, index, photo);
  return node;
}
function text(tag: string, value: string) {
  const node = document.createElement(tag);
  node.textContent = value;
  return node;
}
function refreshEnergy() {
  const { points, remaining, next, wait } = energy(profile.fullAt, Date.now());
  el("points").textContent = String(points);
  el("next-point").textContent = next ? "+1  " + countdown(next) : "";
  el("energy").setAttribute("aria-label", "体力 " + points + " / " + maximum);
  el("stock").textContent = points + " / " + maximum;
  el("stat-energy").textContent = points + "/" + maximum;
  el("recovery").textContent = next ? countdown(next) + " 后恢复 1 点，" + countdown(remaining) + " 后回满" : "体力已满";
  button("start").disabled = !failure && points < fee;
  button("reset").disabled = points < fee;
  el("balance").textContent = "体力 " + points + " / " + maximum + (wait ? "　" + countdown(wait) + " 后可再战" : "　再战消耗 " + fee + " 点");
  const message = failure || (wait ? "体力不足，" + countdown(wait) + " 后可开战" :
    memoryOnly ? "浏览器存储不可用，本次进度仅在当前页面有效" : "");
  if (el("lobby-note").textContent !== message) el("lobby-note").textContent = message;
}
function refreshProfile() {
  const { avatar, photo, name, games, wins } = player();
  portrait(el("my-avatar"), avatar, photo);
  el("my-name").textContent = name;
  el("summary").textContent = games + " 战　" + wins + " 胜";
  el("stat-games").textContent = String(games);
  el("stat-wins").textContent = String(wins);
  el("stat-rate").textContent = games ? Math.round(wins * 1000 / games) / 10 + "%" : "-";
  syncAudio();
  refreshEnergy();
}
refreshProfile();
setInterval(() => {
  if (!document.hidden && (!el("lobby").hidden || !el("balance").hidden)) refreshEnergy();
}, 1000);
addEventListener("storage", e => {
  if (e.key === storageKey || e.key === null) {
    refreshProfile();
    if (menu.open && !el("journal").hidden) historyList();
  }
});

function panel(id: string, title: string) {
  menu.dataset.panel = id;
  for (const key of ["choose", "journal", "manual", "stamina"]) el(key).hidden = key !== id;
  el("menu-title").textContent = title;
  el("back-menu").hidden = id !== "manual" && id !== "stamina";
  menu.showModal();
  menu.scrollTop = 0;
}
el("close-menu").onclick = el("back-menu").onclick = el("cancel-profile").onclick = () => menu.close();
el("guide").onclick = () => panel("manual", "演武兵法");
el("energy").onclick = () => { refreshEnergy(); panel("stamina", "体力"); };

let choice = { avatar: profile.avatar, photo: profile.photo };
function validateName() {
  const length = Array.from(nameInput.value.trim()).length;
  const error = !length ? "用户名不能为空" : length > nameLimit ? "用户名最多 " + nameLimit + " 个字" : "";
  el("name-count").textContent = length + " / " + nameLimit;
  el("name-error").textContent = error;
  nameInput.setAttribute("aria-invalid", String(!!error));
  button("save-profile").disabled = !!error || button("local-photo").disabled;
}
function select(index: number, photo?: string) {
  choice = { avatar: index, photo };
  portrait(el("avatar-preview"), index, photo);
  el("avatar-preview").setAttribute("aria-label", photo ? "自定义头像" : generals[index]);
  Array.from(el("portraits").children).forEach((item, i) => item.setAttribute("aria-pressed", String(!photo && i === index)));
  el("photo-status").textContent = "";
  button("local-photo").disabled = false;
  validateName();
}
generals.forEach((name, i) => {
  const option = document.createElement("button");
  option.title = name;
  option.append(face(i), text("span", name));
  option.onclick = () => select(i);
  el("portraits").append(option);
});
el("profile").onclick = () => {
  refreshProfile();
  nameInput.value = profile.name;
  select(profile.avatar, profile.photo);
  panel("choose", "个人详情");
};
el("local-photo").onclick = () => photoInput.click();
photoInput.onchange = async () => {
  const file = photoInput.files?.[0];
  if (!file) return;
  photoInput.value = "";
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 10 * 1024 * 1024) {
    el("photo-status").textContent = "请选择 10 MB 以内的 JPG、PNG 或 WebP 图片";
    return;
  }
  const previous = choice;
  const url = URL.createObjectURL(file);
  button("local-photo").disabled = button("save-profile").disabled = true;
  el("photo-status").textContent = "正在处理图片…";
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    // Discard a late result if another portrait was selected or the editor reopened.
    if (previous !== choice) return;
    select(previous.avatar, cropAvatar(image, document.createElement("canvas")));
  } catch {
    if (previous === choice) {
      button("local-photo").disabled = false;
      validateName();
      el("photo-status").textContent = "图片无法读取，请换一张";
    }
  } finally {
    URL.revokeObjectURL(url);
  }
};
nameInput.oninput = validateName;
el("save-profile").onclick = () => {
  const name = userName(nameInput.value);
  if (!name) return;
  Object.assign(player(), choice, { name });
  save();
  refreshProfile();
  menu.close();
};
nameInput.onkeydown = e => { if (!e.isComposing && e.key === "Enter") button("save-profile").click(); };

function historyList() {
  const { games, wins, draws, matches } = profile;
  el("score").textContent = games + " 场　" + wins + " 胜　" + (games - wins - draws) + " 负　" + draws + " 平";
  const list = el("matches");
  list.replaceChildren();
  if (!matches.length) list.append(text("p", "尚无对局记录"));
  for (const m of matches) {
    const date = new Date(m.at);
    const row = document.createElement("article");
    row.dataset.phase = m.result;
    const vs = document.createElement("div");
    vs.append(text("b", generals[m.enemy] + " · 电脑"), text("small",
      date.getFullYear() + "." + pad(date.getMonth() + 1) + "." + pad(date.getDate()) + " " + pad(date.getHours()) + ":" + pad(date.getMinutes())));
    const stats = document.createElement("div");
    stats.append(text("b", clock(m.seconds) + " · 歼敌 " + m.kills), text("small", "城防 " + m.own + " : " + m.rival));
    row.append(text("strong", m.retired ? "撤退" : results[m.result]), face(m.enemy), vs, stats);
    list.append(row);
  }
  if (games > matches.length) list.append(text("small", "仅展示最近 100 场"));
}
el("history").onclick = () => { historyList(); panel("journal", "对局记录"); };

let begin: (() => void) | undefined;
let mode: "home" | "search" | "ready" | "playing" | "result" = "home";
let enemy = 0, avatar = 0, name = "", ticket = 0;
let photo: string | undefined;
export function connect(start: () => void) {
  begin = start;
  if (failure) {
    failure = "";
    updateStart();
  }
  enter();
}
function updateStart() {
  const label = failure ? "重新加载" : "开始游戏";
  el("start-text").textContent = label;
  el("start").setAttribute("aria-label", label);
  el("start").querySelector<HTMLElement>(".fee")!.hidden = !!failure;
  refreshEnergy();
}
export function unavailable(message = "战场加载失败，请重新加载") {
  failure = message;
  updateStart();
  if (mode === "ready" || mode === "search") home();
}
export function home() {
  clearTimeout(ticket);
  mode = "home";
  el("lobby").hidden = el("lobby-menu").hidden = false;
  el("pairing").hidden = el("cards").hidden = true;
  el("profile").hidden = false;
  el("balance").hidden = true;
  refreshProfile();
}
function enter() {
  if (mode !== "ready" || !begin || document.hidden || menu.open) return;
  clearTimeout(ticket);
  // Debit only at the actual transition into a playable battle, never on a timer alone.
  if (!spend(player(), Date.now())) return home();
  save();
  mode = "playing";
  el("lobby").hidden = true;
  el("cards").hidden = false;
  begin();
}
function search() {
  if (mode !== "home") return;
  if (failure) return location.reload();
  refreshProfile();
  if (button("start").disabled) return;
  mode = "search";
  avatar = profile.avatar;
  photo = profile.photo;
  name = profile.name;
  enemy = (avatar + 1 + Math.floor(Math.random() * (generals.length - 1))) % generals.length;
  el("profile").hidden = el("lobby-menu").hidden = true;
  el("pairing").hidden = false;
  el("pairing").classList.remove("found");
  el("match-label").textContent = "正在匹配";
  portrait(el("hero"), avatar, photo);
  el("hero-name").textContent = name;
  el("enemy-name").textContent = "寻将中";
  ticket = window.setTimeout(() => {
    portrait(el("enemy"), enemy);
    el("enemy-name").textContent = generals[enemy];
    el("pairing").classList.add("found");
    el("match-label").textContent = "匹配成功";
    ticket = window.setTimeout(() => {
      mode = "ready";
      el("match-label").textContent = "点兵中…";
      if (!begin) ticket = window.setTimeout(() => {
        if (!begin) unavailable("战场加载超时，未扣体力");
      }, 60000);
      enter();
    }, 900);
  }, 1250);
}
el("start").onclick = search;
el("cancel-match").onclick = home;
menu.onclose = enter;
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) { refreshProfile(); enter(); }
});
addEventListener("keydown", e => {
  if (e.key === "Escape" && !menu.open && (mode === "search" || mode === "ready")) home();
});

export function finish(stats: Omit<Match, "at" | "avatar" | "enemy">) {
  if (mode !== "playing") return;
  mode = "result";
  record(player(), { ...stats, at: Date.now(), enemy, avatar });
  save();
  el("rivals").replaceChildren(face(avatar, photo), text("b", name), text("span", "对"), text("b", generals[enemy] + " · 电脑"), face(enemy));
  refreshEnergy();
}
el("home").onclick = el("reset").onclick = e => {
  if (mode !== "result") return;
  (el("battle-dialog") as HTMLDialogElement).close();
  home();
  if (e.currentTarget === el("reset")) search();
};
