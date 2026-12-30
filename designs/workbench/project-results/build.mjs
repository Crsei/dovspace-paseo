// Build with Node 24 from the verified PM sources and a copy of TASK-065's submitted report.
import { offlineAppLimit } from "../offline-app-limit.mjs";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createHash } from "node:crypto";
import { resolve } from "node:path";
import assert from "node:assert/strict";
import { catalog, filename } from "./catalog.mjs";
import { shell } from "./shell.mjs";
import { layout } from "./layout.mjs";
import { scope } from "./scope.mjs";
import { dates } from "./dates.mjs";
import { pins } from "./pins.mjs";
const root = fileURLToPath(new URL("../../../", import.meta.url));
const pm = resolve(process.env.WB_PM_SOURCE ?? resolve(root, "../project-management-agent-v4"));
const ui = "apps/web/src/features/pm/",
  home = ui + "service/home/";
const out = resolve(root, "artifacts/workbench-project-results");
const hash = (b) => createHash("sha256").update(b).digest("hex");
mkdirSync(out, { recursive: true });
const sources = {};
async function source(file) {
  const path = resolve(pm, file);
  sources[file] = hash(readFileSync(path));
  return import(pathToFileURL(path));
}
const { initialHome, fitPanels, resize, move, kinds, titles, putPin, keyOf, layoutSchema } =
  await source(home + "layout.ts");
const { homeRows, homeRestrictions } = await source(home + "session-scope.ts");
const { publications, resolvePin } = await source(home + "publications.ts");
const { pinnedDisplay } = await source(ui + "delivery/model.ts");
const { historicalDisplay } = await source(ui + "product-changes/story-model.ts");
const { parseTaskDisplay } = await source("packages/pm-markdown/task-display.ts");
const report = readFileSync(resolve(process.argv[2] ?? ".plans/wb-project-results/input.txt"));
const digest = hash(report);
assert.equal(digest, "79bae1dfd4fe126e6ac1ec7e2b94b5080a63255754baedc703116641718f2a48");
const rows = [...report.toString().matchAll(/^(\S+) → (\S+) (纳入|排除)$/gm)].map(
  ([, utc, date, r]) => ({ utc, date, expected: r === "纳入" }),
);
assert.equal(rows.length, 4);
function pinCases() {
  const first = {
    action: "核对 2 月 28 日",
    expected: "2 月 27 日 16:00 UTC 起，上海时间已进入 2 月 28 日。",
  };
  const last = {
    action: "核对 3 月 1 日",
    expected: "15:59:59 UTC 仍在范围内，下一秒就进入 3 月 2 日。",
  };
  const finish = { action: "对照导出日期", expected: "核对已选择的日期，再导出明细。" };
  function text(steps) {
    return [
      "```pm-display markdown 跨月周报",
      "<!--pm-layout " +
        JSON.stringify({ primary: { type: "FlowReplay", steps }, secondary: [] }) +
        "-->",
      "日期复核",
      "```",
    ].join("\n");
  }
  const a = {
    id: "a6c1ac81-99f1-4121-90cd-a00000000001",
    workspaceId: "sample",
    taskId: "TASK-001",
    projectId: "PRJ-001",
    deletedAt: null,
    version: 1,
    content: text([first, finish]),
  };
  const b = {
    ...a,
    id: "a6c1ac81-99f1-4121-90cd-a00000000002",
    content: text([{ action: "同名发布 B", expected: "另一条记录" }]),
  };
  const pin = {
    kind: "display",
    width: 6,
    project: a.projectId,
    task: a.taskId,
    display: a.id,
    version: 1,
  };
  const history = [
    { commentId: a.id, version: 1, action: "created", content: a.content },
    { commentId: a.id, version: 2, action: "updated", content: text([first, last, finish]) },
  ];
  layoutSchema.parse({ scope: "current", panels: [pin, { ...pin, version: "latest" }] });
  return { a, b, pin, history };
}
const data = pinCases();
// PM parses the finite set of fixture payloads at build time. No pasted or external input is accepted.
const parsed = [...data.history, data.b].map((x) => {
  const item = parseTaskDisplay(x.content);
  assert(item?.layout?.primary.type === "FlowReplay");
  return [x.content, item];
});
const views = {
  "TASK-065": [dates, {}, rows],
  "TASK-070": [scope, { homeRows, homeRestrictions }],
  "TASK-071": [layout, { initialHome, fitPanels, resize, move, kinds, titles }],
  "TASK-073": [
    pins,
    { resolvePin, putPin, publications, historicalDisplay, pinnedDisplay, keyOf, parseTaskDisplay },
    data,
  ],
};
const css = readFileSync(new URL("app.css", import.meta.url), "utf8");
const json = (x) => JSON.stringify(x).replaceAll("<", "\\u003c");
function build(meta) {
  const [view, core, input = null] = views[meta.id];
  // Ship the selected dependency-free functions from PM. Keep runtime schemas and app state out of the sandbox.
  const functions = Object.entries(core).map(([k, fn]) => {
    const expression = typeof fn === "function" ? fn.toString() : json(fn);
    const expr = k === "parseTaskDisplay" ? "text=>known.get(text)??null" : expression;
    return "const " + k + "=" + expr + ";";
  });
  const js = [
    "'use strict';",
    view === pins ? "const known=new Map(" + json(parsed) + ");" : "",
    ...functions,
    "(" +
      shell.toString() +
      ")(" +
      json({
        title: meta.title,
        id: meta.id,
        origin: meta.origin,
        boundary: meta.boundary,
        icon: meta.icon,
      }) +
      "," +
      view.toString() +
      ",{" +
      Object.keys(core).join(",") +
      "}," +
      json(input) +
      ',document.querySelector("main"));',
  ].join("\n");
  assert(
    !/<\/script|eval\(|new Function|https?:\/\/|fetch\(|localStorage|\/home\/|\/tmp\//i.test(js),
  );
  const page =
    '<!doctype html><html lang="zh-CN"><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' +
    meta.title +
    "</title><style>:root{--accent:" +
    meta.color +
    "}" +
    css +
    "</style><main inert>" +
    shell(meta, view, core, input) +
    "</main><script>" +
    js +
    "</script></html>";
  const bytes = Buffer.from(page);
  assert(bytes.length <= offlineAppLimit);
  const name = filename(meta.id);
  writeFileSync(resolve(out, name), bytes);
  return { id: meta.id, name, size: bytes.length, sha256: hash(bytes) };
}
const items = catalog.map(build);
writeFileSync(
  resolve(out, "build.json"),
  JSON.stringify({ sources, report: digest, items }, null, 2) + "\n",
);
console.log(items.map((i) => [i.id, i.size, i.sha256.slice(0, 10)]));
