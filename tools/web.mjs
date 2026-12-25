import { build } from "esbuild";
import { cpSync, readFileSync, writeFileSync } from "node:fs";

const lite = process.argv.includes("--lite");
const out = lite ? "build/lite" : "build/ink";
cpSync("web", out, { recursive: true });
await build({
  entryPoints: ["tools/lite.ts"],
  bundle: true,
  minify: true,
  format: "iife",
  outfile: out + "/battle-lite.js",
});

if (lite) {
  const html = readFileSync("web/battle.html", "utf8");
  const start = html.indexOf('<script src="src/polyfills.bundle.js">');
  const end = html.indexOf("</body>");
  if (start < 0 || end <= start) throw new Error("Missing Cocos bootstrap");
  writeFileSync(out + "/battle.html", html.slice(0, start) + '<script src="battle-lite.js"></script>\n  ' + html.slice(end));
}
