import { build } from "esbuild";
import { cpSync, readFileSync, writeFileSync } from "node:fs";

const lite = process.argv.includes("--lite");
const site = process.argv.includes("--site");
const out = site ? "build/site" : lite ? "build/lite" : "build/ink";
if (site) cpSync("web", out, { recursive: true });
const target = site ? out : "web";
// A clean checkout has no temp/tsconfig.cocos.json. Match Creator's field initialization in CI.
const bundle = {
  bundle: true, minify: true, format: "iife",
  tsconfigRaw: { compilerOptions: { experimentalDecorators: true, useDefineForClassFields: false } },
};
await Promise.all([
  build({ ...bundle, entryPoints: ["tools/lobby.ts"], globalName: "ArmyLobby", outfile: target + "/lobby.js" }),
  build({ ...bundle, entryPoints: ["tools/lite.ts"], outfile: target + "/battle-lite.js" }),
  build({ ...bundle, entryPoints: ["assets/scripts/lab.ts"], globalName: "InkPreview", outfile: target + "/lab.js" }),
]);
if (!site) cpSync("web", out, { recursive: true });

if (lite) {
  const preview = readFileSync("web/index.html", "utf8");
  writeFileSync(out + "/index.html", preview.replace(/ *<script src="src\/[^>]+><\/script>\n/g, ""));
  const html = readFileSync("web/battle.html", "utf8");
  const start = html.indexOf('<script src="src/polyfills.bundle.js">');
  const end = html.indexOf("</body>");
  if (start < 0 || end <= start) throw new Error("Missing Cocos bootstrap");
  writeFileSync(out + "/battle.html", html.slice(0, start) + '<script src="battle-lite.js"></script>\n  ' + html.slice(end));
}
