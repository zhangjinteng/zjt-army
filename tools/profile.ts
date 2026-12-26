export const maximum = 30, fee = 5, interval = 5 * 60 * 1000;
export const generals = ["赤霄", "青羽", "镇岳", "霜华", "云策", "夜行"];
export const nameLimit = 8;
export const storageKey = "zjt-army.profile.v1";
export type Result = "win" | "loss" | "draw";
export type Match = {
  at: number; avatar: number; enemy: number; seconds: number; kills: number;
  own: number; rival: number; result: Result; retired: boolean;
};
export type Profile = {
  name: string; avatar: number; photo?: string; fullAt: number; matches: Match[];
  games: number; wins: number; draws: number;
};

// A single deadline preserves partial regeneration across purchases, reloads and offline time.
export function energy(fullAt: number, now: number) {
  const remaining = Math.min(maximum * interval, Math.max(0, fullAt - now));
  const missing = Math.ceil(remaining / interval);
  const points = maximum - missing;
  const next = missing ? remaining - (missing - 1) * interval : 0;
  return { points, next, remaining, wait: points >= fee ? 0 : next + (fee - points - 1) * interval };
}

export function spend(profile: Profile, now: number) {
  const { points, remaining } = energy(profile.fullAt, now);
  if (points < fee) return false;
  profile.fullAt = now + remaining + fee * interval;
  return true;
}

export function record(profile: Profile, match: Match) {
  profile.games++;
  if (match.result === "win") profile.wins++;
  if (match.result === "draw") profile.draws++;
  profile.matches.unshift(match);
  profile.matches.length = Math.min(profile.matches.length, 100);
}

function validAvatar(i: number) {
  return Number.isInteger(i) && i >= 0 && i < generals.length;
}

export function userName(value: string) {
  const name = value.trim();
  return Array.from(name).length <= nameLimit ? name : "";
}

export function cropAvatar(image: HTMLImageElement, canvas: HTMLCanvasElement) {
  const size = 256;
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const w = image.naturalWidth, h = image.naturalHeight, side = Math.min(w, h);
  ctx.fillStyle = "#f9efda";
  ctx.fillRect(0, 0, size, size);
  ctx.drawImage(image, (w - side) / 2, (h - side) / 2, side, side, 0, 0, size, size);
  return canvas.toDataURL("image/jpeg", 0.85);
}

export function decode(value: string | null): Profile {
  let data;
  try { data = value && JSON.parse(value); }
  catch { data = null; }
  const number = (n: number) => Number.isSafeInteger(n) && n >= 0 ? n : 0;
  return {
    name: (typeof data?.name === "string" && userName(data.name)) || "无名将军",
    avatar: validAvatar(data?.avatar) ? data.avatar : 0,
    photo: typeof data?.photo === "string" && data.photo.length <= 200000 &&
      /^data:image\/jpeg;base64,[a-zA-Z0-9+/]+={0,2}$/.test(data.photo) ? data.photo : undefined,
    fullAt: number(data?.fullAt), games: number(data?.games), wins: number(data?.wins), draws: number(data?.draws),
    matches: Array.isArray(data?.matches) ? data.matches.filter((m: Match) =>
      m && validAvatar(m.avatar) && validAvatar(m.enemy) && ["win", "draw", "loss"].includes(m.result)
      && [m.seconds, m.kills, m.own, m.rival, m.at].every(Number.isFinite)).slice(0, 100) : [],
  };
}
