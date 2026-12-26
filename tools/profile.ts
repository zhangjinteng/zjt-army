export const maximum = 30, fee = 5, interval = 5 * 60 * 1000;
export const generals = ["赤霄", "青羽", "镇岳", "霜华", "云策", "夜行"];
export const storageKey = "zjt-army.profile.v1";
export type Result = "win" | "loss" | "draw";
export type Match = {
  at: number; avatar: number; enemy: number; seconds: number; kills: number;
  own: number; rival: number; result: Result; retired: boolean;
};
export type Profile = {
  name: string; avatar: number; fullAt: number; matches: Match[];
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

export function decode(value: string | null): Profile {
  let data;
  try { data = value && JSON.parse(value); }
  catch { data = null; }
  const number = (n: number) => Number.isSafeInteger(n) && n >= 0 ? n : 0;
  return {
    name: typeof data?.name === "string" && data.name.trim() ? data.name.slice(0, 8) : "无名将军",
    avatar: validAvatar(data?.avatar) ? data.avatar : 0,
    fullAt: number(data?.fullAt), games: number(data?.games), wins: number(data?.wins), draws: number(data?.draws),
    matches: Array.isArray(data?.matches) ? data.matches.filter((m: Match) =>
      m && validAvatar(m.avatar) && validAvatar(m.enemy) && ["win", "draw", "loss"].includes(m.result)
      && [m.seconds, m.kills, m.own, m.rival, m.at].every(Number.isFinite)).slice(0, 100) : [],
  };
}
