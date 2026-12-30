import { offlineAppLimit } from "./offline-app-limit.mjs";
import assert from "node:assert/strict";
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { build, transform } from "esbuild";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import * as icons from "lucide-react";
import { recipes } from "./model.mjs";
import { render } from "./view.mjs";

const here = fileURLToPath(new URL(".", import.meta.url));
const read = (name) => readFileSync(new URL(name, import.meta.url));
const qa = "../../docs/qa-evidence/p1-daily/";
const sprites = ["projects", "navigation"].map(
  (name) => "data:image/webp;base64," + read(qa + name + "-390.webp").toString("base64"),
);
const cold = {};
for (const version of ["before", "after"]) {
  const source = JSON.parse(read(qa + "performance/" + version + "/samples.json"));
  assert.equal(source.samples.length, 80);
  for (const { size, mode, layout, measurements } of source.samples) {
    const key = [version, mode, size, layout].join("/");
    const ms = measurements.find((m) => m.phase === "cold").ms;
    assert.ok(Number.isFinite(ms));
    (cold[key] ??= []).push(ms);
  }
}
assert.equal(Object.keys(cold).length, 32);
for (const values of Object.values(cold)) assert.equal(values.length, 5);

const names = [
  ...recipes.map((r) => r.icon),
  "ArrowRight",
  "ChevronRight",
  "ArrowLeft",
  "ArrowUpRight",
  "Menu",
  "FileText",
  "Sparkles",
  "Play",
  "ArrowDownToLine",
  "RotateCcw",
  "X",
  "CircleCheck",
  "Layers",
  "CalendarDays",
  "BookOpen",
  "ScanLine",
  "ShieldCheck",
  "PanelsTopLeft",
  "CircleAlert",
  "AppWindow",
  "ClipboardCheck",
  "Clipboard",
  "WandSparkles",
];
const symbols = Object.fromEntries(
  names.map((name) => [
    name,
    renderToStaticMarkup(createElement(icons[name], { size: 17, strokeWidth: 1.8 })),
  ]),
);
const data = { cold, sprites, symbols };
const js = await build({
  stdin: {
    contents: 'import {start} from "./view.mjs"; start(' + JSON.stringify(data) + ");",
    resolveDir: here,
  },
  write: false,
  charset: "utf8",
  bundle: true,
  minify: true,
  target: "es2022",
});
const css = await transform(read("style.css").toString(), {
  loader: "css",
  minify: true,
  charset: "utf8",
});
const html = `<!doctype html><html lang="zh-CN"><head><meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'">
<title>交付体验 · Dovspace Workbench</title>
<style>${css.code}</style></head><body>
<div id="static">静态预览 · 在工作台中选择「信任并运行此文件」后可操作 8 个示例</div>
<div id="bench" inert>${render(data)}</div>
<script>${js.outputFiles[0].text.replace(/<\/script/gi, "<\\/script")}</script>
<!-- ${read("../../node_modules/lucide-react/LICENSE").toString().replaceAll("--", "—")} -->
</body></html>`;
assert.ok(Buffer.byteLength(html) <= offlineAppLimit, "Over PM offline app size limit");
const out = new URL("../../artifacts/workbench-demo/", import.meta.url);
mkdirSync(out, { recursive: true });
writeFileSync(new URL("workbench.html", out), html);
console.log(
  "workbench.html",
  Buffer.byteLength(html),
  "bytes",
  createHash("sha256").update(html).digest("hex"),
);
