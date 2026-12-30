import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { format } from "oxfmt";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import * as icons from "lucide-react";

const root = fileURLToPath(new URL("../../", import.meta.url));
const page = "designs/acceptance/";
const qa = "docs/qa-evidence/";
const out = qa + "acceptance/";
const read = (file) => readFileSync(resolve(root, file), "utf8");
const parse = (file) => JSON.parse(read(file));
const hash = (text) => createHash("sha256").update(text).digest("hex");
const main = qa + "usage-mainline/";
const snapshot = parse(main + "retest/evidence.json");
const history = parse(out + "previous.json");
const pilot = parse(qa + "r121/receipt.json");
const weekly = ["first", "fixed"].map((key) => read(qa + "r121/" + key + ".csv"));

function results(path) {
  const map = new Map();
  const lines = read(main + path + "README.md").split("\n");
  for (const [lineIndex, line] of lines.entries()) {
    if (!line.startsWith("| R")) continue;
    const cols = line
      .split("|")
      .slice(1, -1)
      .map((x) => x.trim());
    const id = cols[0];
    assert.match(id, /^R\d+\.\d+$/);
    assert(!map.has(id), id);
    map.set(id, { state: cols.at(-2), detail: cols.at(-1), line: lineIndex + 1 });
  }
  return map;
}
const initial = results("");
const latest = results("retest/");
assert.equal(initial.size, 64);
assert.equal(latest.size, 64);
const keyed = new Map(snapshot.mainline.map((x) => [x.id, x]));
assert.equal(keyed.size, 64);

function auditList() {
  const list = [];
  const sections = {};
  const clean = (s) =>
    s
      .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
      .replaceAll("`", "")
      .replaceAll("**", "");
  const lines = read("docs/developer/usage-checklist.md").split("\n");
  for (const [i, line] of lines.entries()) {
    const title = line.match(/^## (R\d+) (.*)/);
    if (title) sections[title[1]] = title[2];
    const match = line.match(/^- \[ \] (R\d+\.\d+) (分支 )?\*\*(.+?)\*\* (.*) → (.*)$/);
    if (!match) continue;
    const [, id, optional, name, action, expect] = match;
    const old = initial.get(id);
    const current = latest.get(id);
    const paired = keyed.get(id);
    assert.equal(old?.state, paired?.previous, id + " before");
    assert.equal(current?.state, paired?.result, id + " after");
    list.push({
      id,
      branch: !!optional,
      name,
      action: clean(action),
      expect: clean(expect),
      line: i + 1,
      old,
      current,
    });
  }
  const ids = new Set(list.map((i) => i.id));
  assert.equal(list.length, ids.size);
  for (const id of keyed.keys()) assert(ids.has(id), id);
  for (const [name, counts] of [
    ["old", snapshot.baseline],
    ["current", snapshot.counts],
  ]) {
    for (const [state, n] of Object.entries(counts)) {
      assert.equal(list.filter((item) => item[name]?.state === state).length, n);
    }
  }
  return { list, sections };
}

const { list, sections } = auditList();
const obs = snapshot.observations;
const displays = ["first", "fixed"].map((name, i) => {
  const { post, buildId, outputId, evidence, passed } = snapshot[name];
  const get = (id) => obs.find((o) => o.key === "file" && o.data.id === id).data.checksum;
  assert.equal(
    hash(weekly[i]),
    get(outputId),
    "isolated publication output must match archived bytes",
  );
  return {
    post,
    buildId,
    outputId,
    evidence,
    passed,
    buildHash: get(buildId),
    outputHash: get(outputId),
  };
});
assert.deepEqual(
  pilot.mutation.map((x) => x.exitCode),
  [0, 1, 0],
);
assert.equal(hash(read("scripts/pm/rework/fixtures/check.mjs.txt")), pilot.test);
assert.equal(hash(read("scripts/pm/rework/fixtures/report.mjs.txt")), pilot.runs[2].initial);
assert.equal(hash(read(qa + "r121/fixed.mjs.txt")), pilot.runs[4].initial);
for (const [i, r] of pilot.runs.filter((run) => run.role === "verify").entries()) {
  assert.deepEqual(
    r.actual.observation.actual,
    weekly[i].split("\n").map((row) => row.split(",")[0]),
  );
  assert.equal(r.initial, r.final);
}
function timing() {
  const base = qa + "p1-daily/performance/";
  const cont = parse(base + "continuous-search.json");
  function p95(times) {
    assert.equal(times.length, 30);
    assert(times.every(Number.isFinite));
    return [...times].sort((a, b) => a - b)[28];
  }
  return ["before", "after"].map((version) => {
    const cold = parse(base + version + "/samples.json");
    for (const field of ["browser", "viewport", "datasets", "search"])
      assert.deepEqual(cont[field], cold[field]);
    const match = (r) => r.layout === "table" && r.mode === "pm" && r.size === "large";
    const warm = cont.samples.find((r) => match(r) && r.version === version).times;
    const startup = cold.samples
      .filter(match)
      .flatMap((r) => r.measurements.filter((m) => m.phase === "search").map((m) => m.ms));
    return { version, continuous: p95(warm), cold: p95(startup), warm, startup };
  });
}

const data = {
  list,
  sections,
  history,
  displays,
  pilot,
  weekly,
  timing: timing(),
  context: {
    run: snapshot.run,
    platform: snapshot.checks.platform,
    versions: snapshot.checks.revisions,
    project: snapshot.timeline.project,
    task: snapshot.timeline.main,
    criteria: snapshot.timeline.initial.criteria,
    approval: snapshot.acceptance.main,
    control: snapshot.acceptance.control,
  },
};
const body = read(page + "view.html");
const style = read(page + "view.css");
const client = read(page + "view.js");
const logo = Buffer.from(read("assets/dovspace/dovspace.svg")).toString("base64");
const symbols = [
  "Layers3",
  "LayoutDashboard",
  "ClipboardCheck",
  "PanelsTopLeft",
  "FileText",
  "ChevronDown",
  "ChevronUp",
  "ChevronRight",
  "ChevronLeft",
  "ArrowRight",
  "ArrowUpRight",
  "ArrowLeft",
  "CircleCheck",
  "CircleX",
  "CircleDashed",
  "CircleMinus",
  "CircleAlert",
  "CircleDot",
  "CircleHelp",
  "Clock3",
  "TriangleAlert",
  "SquareCheckBig",
  "GitCompareArrows",
  "ListChecks",
  "RotateCcw",
  "Database",
  "FolderOpen",
  "FileSearch",
  "GitBranch",
  "Bug",
  "FileSpreadsheet",
  "History",
  "ScanEye",
  "BookOpen",
  "Workflow",
  "Eye",
  "X",
  "Info",
  "Check",
  "Table2",
  "PanelRight",
  "ReceiptText",
  "Monitor",
  "FileCode2",
  "Activity",
  "Link2",
  "CornerDownRight",
  "FlaskConical",
  "Waypoints",
  "ListFilter",
  "Files",
  "Box",
  "Search",
];
const sprite = symbols
  .map((name) => {
    assert(icons[name], name);
    const svg = renderToStaticMarkup(createElement(icons[name]));
    return (
      '<symbol id="da-icon-' +
      name +
      '" viewBox="0 0 24 24">' +
      svg.slice(svg.indexOf(">") + 1, svg.lastIndexOf("</svg>")) +
      "</symbol>"
    );
  })
  .join("");
const license = read("node_modules/lucide-react/LICENSE").replaceAll("--", "—");
const pack = body
  .replace("BRAND_MARK", logo)
  .replace("ICON_SET", sprite)
  .replace("ACCEPTANCE_MODEL", () => JSON.stringify(data).replaceAll("<", "\\u003c"))
  .replace("ACCEPTANCE_STYLE", () => style)
  .replace("ACCEPTANCE_VIEW", () => client);
const fragment = "<!-- Lucide icons · " + license + " -->\n" + pack;
const document = read(page + "document.html").replace("ACCEPTANCE_CONTENT", () => fragment);
const filename = resolve(root, out, "index.html");
const { code: standalone, errors } = await format(filename, document, parse(".oxfmtrc.json"));
assert.deepEqual(errors, []);
const bytes = Buffer.byteLength(standalone);
assert(bytes < 256 * 1024, "keep the offline page below 256 KiB");
if (process.argv[2] === "--check") {
  assert.equal(readFileSync(filename, "utf8"), standalone, "Rebuild the acceptance preview");
} else {
  assert.equal(process.argv.length, 2);
  writeFileSync(filename, standalone);
}
console.log(
  "Acceptance",
  bytes,
  "bytes ·",
  list.length,
  "items ·",
  keyed.size,
  "matched records ·",
  hash(standalone).slice(0, 12),
);
