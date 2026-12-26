import { build } from "esbuild";
import { execFileSync as run } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, rmSync, mkdirSync, renameSync } from "node:fs";
import { resolve } from "node:path";
import assert from "node:assert/strict";

const runtime = resolve("tools/cocos-runtime.zip");
const text = (file) => readFileSync(file, "utf8");
const inputs = ["assets/Studio.scene", "assets/Studio.scene.meta", "assets/scripts/Studio.ts.meta", "tools/options.json"];
const hash = createHash("sha256").update(JSON.parse(text("package.json")).creator.version);
for (const file of inputs) hash.update(text(file));
const fingerprint = hash.digest("hex");

if (process.argv.includes("--runtime")) {
  // Creator supplies the engine and serialized scene, never the previous game's script bundle.
  const dir = "build/ink";
  const registration = text(dir + "/assets/main/index.js").match(/\._RF\.push\(\{\},"([^"]+)","Studio"/);
  assert(registration, "Run npm run build using Creator 3.8.7 first");
  writeFileSync(dir + "/runtime.json", JSON.stringify({ fingerprint, studio: registration[1] }));
  const zip = resolve("build/runtime.zip");
  rmSync(zip, { force: true });
  run("zip", ["-qXr", zip, "runtime.json", "application.js", "index.js", "cocos-js", "src",
    "assets/internal", "assets/main/config.json", "assets/main/import", "-x", "*/.DS_Store"], { cwd: dir });
  run("unzip", ["-tq", zip]);
  renameSync(zip, runtime);
  rmSync(dir + "/runtime.json");
  process.exit(0);
}

const sha = process.env.GITHUB_SHA || run("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
assert.match(sha, /^[a-f0-9]{40}$/);
const out = "build/site";
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
run("unzip", ["-q", runtime, "-d", out]);
const meta = JSON.parse(text(out + "/runtime.json"));
assert.equal(meta.fingerprint, fingerprint, "Scene changed: run npm run build and npm run pack:runtime");
rmSync(out + "/runtime.json");
run(process.execPath, ["tools/web.mjs", "--site"], { stdio: "inherit" });

// Bind the freshly compiled component to the UUID referenced by the Creator scene.
await build({
  entryPoints: ["assets/scripts/Studio.ts"],
  outfile: out + "/assets/main/index.js",
  bundle: true, minify: true, format: "iife", globalName: "component", target: "es2019",
  tsconfigRaw: { compilerOptions: { experimentalDecorators: true, useDefineForClassFields: false } },
  external: ["cc"],
  banner: { js: `System.register("virtual:///prerequisite-imports/main", ["cc"], function (publish) {
    let cc;
    function require(name) { if (name !== "cc") throw Error(name); return cc; }
    return { setters: [function (engine) { cc = engine; }], execute: function () {
      cc.cclegacy._RF.push({}, ${JSON.stringify(meta.studio)}, "Studio", undefined);
      try {` },
  footer: { js: `publish("Studio", component.Studio);
      } finally { cc.cclegacy._RF.pop(); }
    }};
  });` },
});

function page(name, from, to) {
  const html = text("web/" + name);
  assert(html.includes(from) && html.includes("<head>"));
  return html.replace(from, to).replace("<head>", `<head>\n    <base href="/army-releases/${sha}/" />`);
}
const battle = page("battle.html", "index.html?hd", "/preview.html?hd");
for (const file of ["index.html", "battle.html"]) writeFileSync(out + "/" + file, battle);
writeFileSync(out + "/preview.html", page("index.html", 'href="battle.html"', 'href="/battle.html"'));
writeFileSync(out + "/version.json", JSON.stringify({ commit: sha }) + "\n");
console.log("army.irun.top", sha);
