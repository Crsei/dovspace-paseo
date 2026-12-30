import { offlineAppLimit } from "../offline-app-limit.mjs";
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { build, transform } from "esbuild";
import { css, hash, out, read, snapshots } from "./capture.mjs";
import { name, title } from "./publication.mjs";
import { bill, sample } from "./bill.mjs";
const shots = snapshots();
const evidence = (f) => read("../../../docs/qa-evidence/r121/" + f);
const { revision, runs, mutation, test } = JSON.parse(evidence("receipt.json"));
const csv = ["first.csv", "fixed.csv"].map(evidence);
assert.deepEqual(
  runs.map((r) => r.role),
  ["plan", "implement", "verify", "implement", "verify", "report"],
);
assert.deepEqual(
  mutation.map((t) => t.exitCode),
  [0, 1, 0],
);
assert.equal(test, hash(read("../../../scripts/pm/rework/fixtures/check.mjs.txt")));
for (const [i, index] of [2, 4].entries()) {
  const r = runs[index];
  assert.deepEqual(r.actual, mutation[i + 1]);
  assert.deepEqual(
    r.actual.observation.checks,
    i ? [true, true, true, true, true] : [true, false, true, true, false],
  );
  assert.deepEqual(
    r.actual.observation.actual,
    csv[i].split("\n").map((row) => row.split(",")[0]),
  );
}
const history = {
  revision,
  test,
  csv,
  mutation,
  runs: runs.map(({ id, initial, final, startedAt, finishedAt, model, actual }) => ({
    id: id.slice(0, 8),
    initial: initial.slice(0, 8),
    final: final.slice(0, 8),
    startedAt,
    finishedAt,
    model,
    actual,
  })),
};
const dir = fileURLToPath(new URL(".", import.meta.url));
const js = (
  await build({
    stdin: {
      contents:
        'import {start} from "./client.mjs"; start(JSON.parse(document.querySelector("#data").textContent));',
      resolveDir: dir,
    },
    bundle: true,
    write: false,
    format: "iife",
    target: "es2022",
    charset: "utf8",
    minify: true,
    legalComments: "none",
  })
).outputFiles[0].text;
const style = (
  await transform(css + read("shell.css"), { loader: "css", minify: true, charset: "utf8" })
).code;
const key = hash(js + JSON.stringify(history) + shots.key);
const data = JSON.stringify({ history, key, shots }).replaceAll("<", "\\u003c");
const html = `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title}</title><style>${style}</style></head>
<body><main id="app"><section class="work">
<h1>Astra 交付回放</h1>
<p>聚餐分账 · 星光入篓 · 周报复验</p>
<p>当前为静态预览。确认来源后，选择「信任并运行此文件」切换轮次、试用版本或查看审查记录。</p>
<div class="preview" inert>${bill(sample(), 3)}</div>
</section></main>
<script type="application/json" id="data">${data}</script><script>${js}</script></body></html>`;
const bytes = Buffer.byteLength(html);
console.log(name, bytes, hash(html));
assert(bytes <= offlineAppLimit, "Exceeds PM offline app limit");
writeFileSync(new URL(name, out), html);
