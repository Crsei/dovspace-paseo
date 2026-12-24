#!/usr/bin/env node
// Verify both recordings before comparing their timings. Keep incomplete runs out of reports.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";

const directory = process.argv[2] ?? "artifacts/projects";
const load = async (name) => JSON.parse(await readFile(path.join(directory, name), "utf8"));
const { started, resumed, samples, ...baseline } = await load("samples.json");
const {
  started: switchStart,
  resumed: switchResumed,
  samples: switches,
  ...sidebar
} = await load("switches.json");
assert.deepEqual(baseline, sidebar, "The sidebar and list builds or data sets differ");
assert.equal(samples.length, 80);
assert.equal(switches.length, 4);
assert.equal(baseline.search.length, 6);
const phases = { cold: 1, loaded: 1, search: baseline.search.length, scroll: 2, open: 1, back: 1 };
function check(sample, expected) {
  const counts = {};
  for (const { phase, ...metrics } of sample.measurements) {
    counts[phase] = (counts[phase] ?? 0) + 1;
    for (const key of [
      "ms",
      "requests",
      "api",
      "bytes",
      "longTasks",
      "longMs",
      "commits",
      "hostCommits",
    ]) {
      assert.ok(Number.isSafeInteger(metrics[key]) && metrics[key] >= 0, `Invalid ${phase}.${key}`);
    }
    assert.ok(metrics.ms > 0 && metrics.requests >= metrics.api);
  }
  assert.deepEqual(counts, expected);
}
// Nearest rank, including the two middle observations when reporting the median.
function percentile(numbers, p) {
  const sorted = numbers.toSorted((a, b) => a - b);
  const n = sorted.length;
  if (p === 50 && n % 2 === 0) return (sorted[n / 2 - 1] + sorted[n / 2]) / 2;
  return sorted[Math.ceil((n * p) / 100) - 1];
}
function value(events, phase, key = "ms", p = 50) {
  return percentile(
    events.filter((m) => m.phase === phase).map((m) => m[key]),
    p,
  );
}
console.log(`列表采样始于 ${started}。侧栏采样始于 ${switchStart}。\n`);
for (const [label, runs] of [
  ["列表", resumed],
  ["侧栏", switchResumed],
]) {
  for (const run of runs ?? [])
    console.log(`${label}保留前 ${run.after} 次记录，于 ${run.at} 续测。\n`);
}
console.log(
  "| 规模 | 入口 | 布局 | 冷开 | 进度就绪 | 热返回 | 搜索 P95 | 打开项目 | 滚动 | 请求 / API | MiB | 长任务 | PM / 宿主提交 |",
);
console.log(
  "| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |",
);
const extra = [];
for (const size of ["small", "large"])
  for (const mode of ["pm", "paseo"]) {
    const match = (item) => item.mode === mode && item.size === size;
    const label = [size === "small" ? "小" : "大", mode === "pm" ? "PM" : "内嵌"];
    for (const layout of ["cover", "browse", "table", "compact"]) {
      const group = samples.filter((item) => match(item) && item.layout === layout);
      assert.deepEqual(group.map((item) => item.trial).sort(), [0, 1, 2, 3, 4]);
      for (const item of group)
        check(item, layout === "compact" ? { ...phases, summary: 1 } : phases);
      const events = group.flatMap((item) => item.measurements);
      const cold = (key) => value(events, "cold", key);
      const cells = [
        ...label,
        layout,
        cold("ms"),
        value(events, "loaded"),
        value(events, "back"),
        value(events, "search", "ms", 95),
        value(events, "open"),
        value(events, "scroll"),
        `${cold("requests")} / ${cold("api")}`,
        (cold("bytes") / 1048576).toFixed(2),
        cold("longTasks"),
        `${cold("commits")} / ${cold("hostCommits")}`,
      ];
      console.log("| " + cells.join(" | ") + " |");
      if (layout === "compact") {
        const side = switches.filter(match);
        assert.equal(side.length, 1);
        check(side[0], { switch: 5 });
        extra.push([...label, value(side[0].measurements, "switch"), value(events, "summary")]);
      }
    }
  }
console.log("\n| 规模 | 入口 | 侧栏切项目 | compact 切摘要 |\n| --- | --- | ---: | ---: |");
for (const cells of extra) console.log("| " + cells.join(" | ") + " |");
