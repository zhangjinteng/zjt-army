import assert from "node:assert/strict";
import { createCanvas, loadImage } from "@napi-rs/canvas";
import { build } from "esbuild";

await build({
  entryPoints: ["tools/profile.ts"], bundle: true, platform: "node", format: "esm", outfile: "temp/profile.mjs",
});
const { cropAvatar, decode, energy, record, spend, userName } = await import("../temp/profile.mjs");
const start = 1700000000000;
const minute = 60000;
const profile = decode(null);
assert.deepEqual(decode("{"), profile);
assert.equal(userName("  长安  "), "长安");
assert.equal(userName("   "), "");
assert.equal(userName("一二三四五六七八九"), "");
assert.equal(userName("一二三四五六七𠮷"), "一二三四五六七𠮷");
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
for (const path of ["web/art/lobby.jpg", "web/art/lobby-mobile.jpg"]) {
  const image = await loadImage(path);
  const photo = cropAvatar(image, createCanvas(1, 1));
  assert.equal(decode(JSON.stringify({ photo })).photo, photo);
  const thumbnail = await loadImage(photo);
  assert.deepEqual([thumbnail.width, thumbnail.height], [256, 256]);
}
// The outer thirds of this wide image must be cropped, not squeezed into the icon.
const sample = createCanvas(300, 100);
const context = sample.getContext("2d");
context.fillStyle = "red";
context.fillRect(0, 0, 300, 100);
context.fillStyle = "blue";
context.fillRect(100, 0, 100, 100);
const cropped = createCanvas(1, 1);
const photo = cropAvatar(await loadImage(sample.toBuffer("image/png")), cropped);
for (const x of [5, 128, 250]) assert.equal(cropped.getContext("2d").getImageData(x, 128, 1, 1).data[2], 255);
const edited = decode(JSON.stringify({ ...restored, name: "长安", photo }));
assert.deepEqual(edited, { ...restored, name: "长安", photo });
assert.equal(decode(JSON.stringify({ ...edited, photo: "https://example.org/a.jpg" })).photo, undefined);
edited.avatar = 1;
edited.photo = undefined;
assert.deepEqual(decode(JSON.stringify(edited)), { ...restored, name: "长安", avatar: 1 });
assert.ok(spend(restored, start + 25 * minute));
assert.equal(energy(restored.fullAt, start + 25 * minute).points, 0);
console.log("用户名、头像裁剪、存档兼容、体力扣除与恢复、历史对局通过");
