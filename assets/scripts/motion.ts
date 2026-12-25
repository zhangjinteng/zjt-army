export const cell = 640;
export const widePose = (g: number, a: number) => (g !== 0 && (a === 2 || a === 3)) || (g === 2 && a === 4);
export const actions = ["待机", "行走", "攻击", "命中", "受击", "格挡", "阵亡", "出场"];
export const ids = ["idle", "walk", "attack", "impact", "hurt", "guard", "fall", "spawn"];
export const counts = [60, 36, 48, 30, 27, 36, 42, 30];
export const names = ["弓兵", "盾兵", "刀兵"];
export const black = "#171c1b",
  red = "#b43b2f";
export const clamp = (u: number) => Math.min(1, Math.max(0, u));
export const smooth = (u: number) => clamp(u) ** 2 * (3 - 2 * clamp(u));
export const mix = (x: number, y: number, u: number) => x + (y - x) * u;
export const TAU = Math.PI * 2;
export const release = 9;
// Arrow tip relative to the archer in capture pixels (frames 1334–1357).
// The last samples are interpolated through the overlapping red formation.
export const flight: [number, number][] = [
  [-3, -17],
  [-3.5, -21],
  [-3.5, -31],
  [-4, -39],
  [-5, -43],
  [-6.5, -48],
  [-8, -54],
  [-10, -60],
  [-11.5, -65],
  [-13, -68],
  [-14.5, -71],
  [-15, -76],
  [-17, -80],
  [-20, -87],
  [-22, -90],
  [-23, -93],
  [-26, -97],
  [-27, -101],
  [-29, -105],
  [-31, -108],
  [-32, -110],
  [-34, -112],
  [-35, -113],
  [-36, -114],
];
export const beats = [32, 5, 8];
export const targetX = (g: number) => [-117, -144, 171][g];
export function home(g: number, a: number) {
  return a === 2 || a === 3 ? 560 - targetX(g) / 2 : 560;
}
