import { build } from "esbuild";
import { cpSync, readFileSync, writeFileSync } from "node:fs";

const lite = process.argv.includes("--lite");
const out = lite ? "build/lite" : "build/ink";
const bundle = { bundle: true, minify: true, format: "iife" };
await Promise.all([
  build({ ...bundle, entryPoints: ["tools/lite.ts"], outfile: "web/battle-lite.js" }),
  build({ ...bundle, entryPoints: ["assets/scripts/lab.ts"], globalName: "InkPreview", outfile: "web/lab.js" }),
]);
cpSync("web", out, { recursive: true });

if (lite) {
  const preview = readFileSync("web/index.html", "utf8");
  writeFileSync(out + "/index.html", preview.replace(/ *<script src="src\/[^>]+><\/script>\n/g, ""));
  const html = readFileSync("web/battle.html", "utf8");
  const start = html.indexOf('<script src="src/polyfills.bundle.js">');
  const end = html.indexOf("</body>");
  if (start < 0 || end <= start) throw new Error("Missing Cocos bootstrap");
  writeFileSync(out + "/battle.html", html.slice(0, start) + '<script src="battle-lite.js"></script>\n  ' + html.slice(end));
}
