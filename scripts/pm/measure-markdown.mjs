// Compare enabled and disabled parsing on disposable, byte-identical PM workspaces.
// Set PM_BEFORE_REPO to exercise an older checkout without cache instrumentation.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, utimesSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
const repo = resolve(process.env.PM_REPO ?? "../project-management-agent-v4");
const previous = resolve(process.env.PM_BEFORE_REPO ?? repo);
const paths = [previous, repo].map((root) => join(root, "packages/pm-core/index.ts"));
const implementations = await Promise.all(paths.map((file) => import(pathToFileURL(file).href)));
const output = resolve(process.argv[2] ?? "artifacts/pm-open/markdown.json");
const report = {
  node: process.version,
  platform: process.platform,
  arch: process.arch,
  coreVersions: paths.map((file) => createHash("sha256").update(readFileSync(file)).digest("hex")),
  measure:
    "Two independent, identical Markdown roots. One warm-up after init. Twelve alternating paired refreshes. Compare snapshots outside the timer.",
  results: [],
};
const pairs = 12;
const pad = (n) => String(n).padStart(3, "0");
function seed(root, n) {
  for (const dir of ["projects", "work-items", "milestones"]) mkdirSync(join(root, dir));
  function record(dir, id, fields, title, body = "") {
    writeFileSync(
      join(root, dir, id + ".md"),
      "---\nschema: pm/v1\nid: " + id + "\n" + fields + "\n---\n# " + title + "\n\n" + body + "\n",
    );
  }
  for (let i = 0; i < n; i++) {
    const key = "PRJ-" + pad(i + 1),
      name = "项目 " + key + " · 交付";
    record(
      "projects",
      key,
      "entity: project\nstatus: active\ndue: 2027-02-01",
      name,
      "需求与验收记录。",
    );
    if (i % 3 !== 1)
      record(
        "milestones",
        "MS-" + pad(i + 1),
        "entity: milestone\nproject: " + key + "\nstatus: planned\ndue: 2027-02-01",
        "小组试用",
      );
    for (let j = 0; j < 3; j++) {
      const active = j % 2 ? "todo" : "in_progress";
      const status = j < i % 4 ? "done" : active;
      record(
        "work-items",
        "TASK-" + pad(i * 3 + j + 1),
        "entity: work_item\nproject: " + key + "\nkind: task\nstatus: " + status,
        name + " · 验收项 " + (j + 1),
      );
    }
  }
}
const median = (values) => {
  const v = values.toSorted((a, b) => a - b);
  const mid = v.length / 2;
  return Number(((v[mid - 1] + v[mid]) / 2).toFixed(2));
};
const round = (x) => Math.round(x * 10) / 10;
function verifyRead(metrics, enabled, files) {
  if (enabled) assert.equal(metrics.hits, files);
  else if (metrics.bypasses !== undefined) assert.equal(metrics.bypasses, files);
}
for (const projects of [24, 108]) {
  const roots = [mkdtempSync(join(tmpdir(), "pm-off-")), mkdtempSync(join(tmpdir(), "pm-on-"))];
  const ws = roots.map(
    (root, index) => new implementations[index].Workspace(root, index ? {} : { parseCache: false }),
  );
  const files = projects * 4 + (projects * 2) / 3;
  const rows = [];
  try {
    for (const [index, root] of roots.entries()) {
      seed(root, projects);
      await ws[index].init();
      await ws[index].rescan("refresh");
      assert.equal(ws[index].parseCacheStats?.().enabled ?? false, index === 1);
    }
    const snapshot = ws[0].snapshot();
    assert.equal(snapshot.files.length, files);
    assert.equal(snapshot.errors.length, 0);
    assert.deepEqual(ws[1].snapshot(), snapshot);
    const run = async (index, reason) => {
      const w = ws[index],
        s = w.parseCacheStats?.();
      const start = performance.now();
      await w.rescan(reason);
      const ms = round(performance.now() - start);
      if (!s) return { ms };
      const next = w.parseCacheStats();
      return {
        ms,
        hits: next.hits - s.hits,
        misses: next.misses - s.misses,
        evictions: next.evictions - s.evictions,
        rejected: next.rejected - s.rejected,
        bypasses: next.bypasses - s.bypasses,
        entries: next.entries,
        bytes: next.bytes,
      };
    };
    for (let i = 0; i < pairs; i++) {
      const row = { first: i % 2 ? "on" : "off" };
      for (const index of i % 2 ? [1, 0] : [0, 1]) {
        const v = await run(index, "refresh");
        verifyRead(v, index === 1, files);
        assert.deepEqual(ws[index].snapshot(), snapshot);
        row[index ? "on" : "off"] = v;
      }
      rows.push(row);
    }
    const off = median(rows.map((r) => r.off.ms)),
      on = median(rows.map((r) => r.on.ms));
    const summary = { offMedianMs: off, onMedianMs: on, reductionPct: round((1 - on / off) * 100) };
    const recovery = { off: await run(0, "fact-recovery"), on: await run(1, "fact-recovery") };
    assert.equal(recovery.on.hits, 0);
    assert.deepEqual(ws[0].snapshot(), ws[1].snapshot());
    const change = [];
    for (const [i, root] of roots.entries()) {
      const f = join(root, "work-items", "TASK-001.md"),
        time = new Date("2025-01-01T00:00:00Z");
      const raw = readFileSync(f, "utf8");
      utimesSync(f, time, time);
      await ws[i].rescan("refresh");
      const edited = raw.replace("验收项 1", "验收项 7");
      assert.notEqual(edited, raw);
      assert.equal(Buffer.byteLength(raw), Buffer.byteLength(edited));
      writeFileSync(f, edited);
      utimesSync(f, time, time);
      change.push(await run(i, "refresh"));
      assert.equal(ws[i].get("TASK-001").raw, edited);
    }
    assert.deepEqual(ws[0].snapshot(), ws[1].snapshot());
    assert.equal(change[1].misses, 1);
    assert.equal(change[1].hits, files - 1);
    const entry = {
      projects,
      files,
      summary,
      rows,
      recovery,
      sameLengthEdit: { off: change[0], on: change[1] },
    };
    report.results.push(entry);
    console.log(files, summary, change[1]);
  } finally {
    for (const w of ws) await w.close();
    for (const root of roots) rmSync(root, { recursive: true, force: true });
  }
}
mkdirSync(dirname(output), { recursive: true });
writeFileSync(output, JSON.stringify(report, null, 2) + "\n");
