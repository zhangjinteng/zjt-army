import assert from "node:assert/strict";
import { build } from "esbuild";

await build({
  entryPoints: ["tools/profile.ts"], bundle: true, platform: "node", format: "esm", outfile: "temp/profile.mjs",
});
const { decode, energy, record, spend } = await import("../temp/profile.mjs");
const start = 1700000000000;
const minute = 60000;
const profile = decode(null);
assert.deepEqual(decode("{"), profile);
const current = (elapsed) => energy(profile.fullAt, start + elapsed);
assert.equal(current(0).points, 30);
assert.ok(spend(profile, start));
assert.equal(current(0).points, 25);
assert.ok(spend(profile, start + 2 * minute));
assert.equal(current(2 * minute).points, 20);
assert.equal(current(2 * minute).next, 3 * minute);
for (let i = 0; i < 4; i++) assert.ok(spend(profile, start + 2 * minute));
assert.equal(current(2 * minute).points, 0);
assert.equal(current(2 * minute).wait, 23 * minute);
assert.equal(current(5 * minute - 1).points, 0);
assert.equal(current(5 * minute).points, 1);
const fullAt = profile.fullAt;
assert.equal(spend(profile, start + 25 * minute - 1), false);
assert.equal(profile.fullAt, fullAt);
assert.equal(current(25 * minute).points, 5);
assert.equal(current(150 * minute).points, 30);
assert.equal(current(300 * minute).next, 0);

profile.avatar = 3;
profile.name = "将军";
for (let i = 0; i < 102; i++) {
  record(profile, {
    at: start + i, seconds: 10, avatar: 3, enemy: 2, own: 100, rival: 100, kills: i,
    result: ["win", "draw", "loss"][i % 3], retired: i % 3 === 2,
  });
}
const restored = decode(JSON.stringify(profile));
assert.deepEqual(restored, profile);
assert.equal(restored.matches.length, 100);
assert.equal(restored.matches[0].at, start + 101);
assert.equal(restored.matches[99].at, start + 2);
assert.deepEqual([restored.games, restored.wins, restored.draws], [102, 34, 34]);
assert.ok(spend(restored, start + 25 * minute));
assert.equal(energy(restored.fullAt, start + 25 * minute).points, 0);
console.log("体力扣除、连续恢复、离线恢复、头像和历史对局通过");
