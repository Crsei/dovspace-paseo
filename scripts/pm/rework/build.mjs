// Build an offline comparison from a completed pilot. Run only the checked-in
// test and an exact, single-comparison variation in a private scratch copy.
import { offlineAppLimit } from "../../../designs/workbench/offline-app-limit.mjs";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import assert from "node:assert/strict";
const read = (name) => readFileSync(new URL(name, import.meta.url), "utf8");
const hash = (s) => createHash("sha256").update(s).digest("hex");
const archived = !process.argv[2];
const input = archived
  ? fileURLToPath(new URL("../../../docs/qa-evidence/r121/", import.meta.url))
  : resolve(process.argv[2]);
const summary = JSON.parse(
  readFileSync(join(input, archived ? "runs.json" : "summary.json"), "utf8"),
);
const { runs, events } = summary;
const before = read("fixtures/report.mjs.txt"),
  after = readFileSync(
    join(input, archived ? "fixed.mjs.txt" : "weekly-report/report.mjs"),
    "utf8",
  );
assert.equal(after, before.replace("row.day < end", "row.day <= end"));
const test = read("fixtures/check.mjs.txt");
assert.deepEqual(
  runs.map((r) => r.role),
  ["plan", "implement", "verify", "implement", "verify", "report"],
);
assert(runs.every((r) => r.test === hash(test) && /^[a-f0-9-]{36}$/.test(r.id)));
assert.equal(new Set(runs.map((r) => r.id)).size, 6);
assert.equal(events.filter((e) => e.kind === "rework").length, 1);
assert.equal(runs[3].actions.filter((a) => a.name === "edit").length, 1);
assert.deepEqual(runs[3].actions.find((a) => a.name === "edit").args, {
  oldText: "row.day < end",
  newText: "row.day <= end",
});
assert.equal(runs[1].bot, runs[3].bot);
assert.equal(runs[2].bot, runs[4].bot);
assert.equal(runs[1].before, runs[1].after);
assert.equal(runs[2].after, runs[3].before);
assert.deepEqual(
  events.filter((e) => e.kind === "offered").map((e) => e.runId),
  runs.map((r) => r.id),
);
assert(runs[2].session && runs[4].session && runs[2].session !== runs[4].session);
const tmp = mkdtempSync(join(tmpdir(), "weekly-proof-"));
writeFileSync(join(tmp, "check.mjs"), test);
function exercise(source) {
  writeFileSync(join(tmp, "report.mjs"), source);
  const result = spawnSync(process.execPath, ["check.mjs"], {
    cwd: tmp,
    encoding: "utf8",
    env: { TZ: "Asia/Shanghai" },
    timeout: 12000,
  });
  if (result.error) throw result.error;
  assert([0, 1].includes(result.status) && result.stdout, result.stderr || "Missing test output");
  return { exitCode: result.status, observation: JSON.parse(result.stdout) };
}
const mutation = (() => {
  try {
    return [after, before, after].map(exercise);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
})();
assert.deepEqual(
  mutation.map((t) => t.exitCode),
  [0, 1, 0],
);
const data = ["2024-02-29", "2024-03-01", "2024-03-02"].map((day, i) => ({
  day,
  task: ["设计评审", "跨月验证", "下周计划"][i],
  hours: [4, 6, 2][i],
}));
const out = resolve(process.argv[3] ?? "artifacts/r121");
mkdirSync(out, { recursive: true });
const save = (name, s) => writeFileSync(join(out, name), s);
const esc = (s) => s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
const files = [before, after].map((source, i) => {
  const r = runs[2 + i * 2],
    a = runs[1 + i * 2];
  assert.equal(hash(source), r.before);
  assert.equal(r.before, r.after);
  assert.equal(a.after, r.before);
  assert.notEqual(a.bot, r.bot);
  const command = r.actions[0].detail;
  assert.equal(command.command, "node check.mjs");
  assert.deepEqual(JSON.parse(command.output), r.actual.observation);
  assert.equal(command.exitCode, r.actual.exitCode);
  assert.deepEqual(mutation[i + 1], r.actual);
  const lines = r.actual.observation.actual.map((day) => {
    const line = data.find((d) => d.day === day);
    return [day, line.task, line.hours];
  });
  const csv = lines.map((l) => l.join(",")).join("\n");
  save(i ? "fixed.csv" : "first.csv", csv);
  return { rows: lines, csv, digest: hash(source), exitCode: command.exitCode, csvHash: hash(csv) };
});
const html = files
  .map(
    ({ rows, csv, digest, exitCode }, i) =>
      '<article><div class="pair"><h3>' +
      (i ? "修复版" : "首版") +
      "</h3><small>report.mjs · " +
      digest.slice(0, 10) +
      '</small></div><p class="' +
      (i ? "good" : "bad") +
      '">独立核查 · 退出码 ' +
      exitCode +
      " · " +
      rows.length +
      " 行</p><table><thead><tr><th>日期</th><th>事项</th><th>工时</th></tr></thead><tbody>" +
      rows.map((r) => "<tr><td>" + r.join("</td><td>") + "</td></tr>").join("") +
      "</tbody></table><details><summary>查看 CSV</summary><pre>" +
      esc(csv) +
      "</pre></details></article>",
  )
  .join("");
const names = [
  "负责人规划",
  "开发助手交出首版",
  "独立核查失败",
  "原作者修复",
  "新会话独立复验",
  "负责人回传原卡",
];
const notes = [
  "原卡分配开发与独立核查，两步按依赖执行。",
  "开发助手误判为已包含结束日。保留原件，以实测为准。",
  "node check.mjs 退出 1。漏掉 3 月 1 日，单日查询也失败。",
  "只修改 report.mjs 的结束日比较，测试文件未改动。",
  "node check.mjs 退出 0。四项标准和单日查询均通过。",
  "交回同一工作卡，保留首版反例和新版本回执。",
];
const stamp = (t) =>
  new Date(t).toLocaleTimeString("zh-CN", { timeZone: "Asia/Shanghai", hour12: false });
const steps = runs
  .map(
    (r, i) =>
      '<div class="step"><div><strong>' +
      names[i] +
      "</strong><p>" +
      notes[i] +
      "</p><small>" +
      esc(r.model) +
      " · " +
      r.id.slice(0, 12) +
      "</small></div><time>" +
      stamp(r.startedAt) +
      " – " +
      stamp(r.finishedAt) +
      "</time></div>" +
      (i === 2
        ? '<div class="step bad"><strong>↳ 自动退回原作者 · 附失败反例</strong><time>' +
          stamp(events.find((e) => e.kind === "rework").at) +
          "</time></div>"
        : ""),
  )
  .join("");
const proof =
  "check.mjs  " +
  hash(test) +
  "\n" +
  files
    .map(
      (f, i) =>
        (i ? "修复版" : "首版") +
        "  " +
        f.digest +
        "\nCSV  " +
        f.csvHash +
        "\n" +
        f.csv +
        "\n" +
        JSON.stringify(runs[2 + i * 2].actual),
    )
    .join("\n");
const content = {
  STATIC: html,
  CARD: esc(summary.card.slice(0, 12)),
  REV: esc(summary.revision.slice(0, 12)),
  STEPS: steps,
  PROOF: esc(proof),
  DATA: JSON.stringify(data),
  MUTATION: JSON.stringify(mutation),
  ORIGINAL: before.slice(before.indexOf("export function") + 7),
  CORRECTED: after.slice(after.indexOf("export function") + 7),
};
const page = read("fixtures/replay.html.txt").replace(/__([A-Z]+)__/g, (_, k) => {
  assert(Object.hasOwn(content, k));
  return content[k];
});
assert(Buffer.byteLength(page) <= offlineAppLimit);
save("weekly-replay.html", page);
const receipt = {
  card: summary.card,
  revision: summary.revision.slice(0, 12),
  runs: runs.map(
    ({ role, id, model, startedAt, finishedAt, before: initial, after: final, actual }) => ({
      role,
      id,
      model,
      startedAt,
      finishedAt,
      initial,
      final,
      actual,
    }),
  ),
  test: hash(test),
  events: events.map((e) => e.kind),
  mutation,
  html: hash(page),
};
const serialized = JSON.stringify(receipt, null, 2) + "\n";
if (archived) {
  const expected = JSON.parse(readFileSync(join(input, "receipt.json"), "utf8"));
  assert.deepEqual(JSON.parse(serialized), expected);
  assert.equal(hash(readFileSync(join(input, "weekly-replay.html"))), receipt.html);
  for (const name of ["first.csv", "fixed.csv"])
    assert.deepEqual(readFileSync(join(input, name)), readFileSync(join(out, name)));
}
save("receipt.json", serialized);
console.log(
  "Verified",
  receipt.card,
  receipt.html,
  mutation.map((m) => m.exitCode),
);
