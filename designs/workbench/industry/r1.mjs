import {
  buildOutputs,
  closeProject,
  editProject,
  importProject,
  project,
  projectStyles,
  report,
  setupProject,
  studioView,
} from "./r1-studio.mjs";
import capture from "./r1-data.json" with { type: "json" };

import { html as escape } from "./catalog.mjs";
import { icon as glyph } from "./shell.mjs";

const titles = ["编译", "仓内测试", "打包", "独立安装"];
const { builds, required, expected } = capture;

function short(id) {
  return id.slice(0, 10);
}

function inspect(state) {
  const build = builds[state.build];
  const missing = state.caseIndex === 1 && build.id === "B";
  const incoming = state.caseIndex === 2 ? builds[1] : build;
  const mismatch = incoming.launch.packageId !== build.digest;
  const launch = missing ? null : build.launch;
  const absent = required.find((file) => !build.files.some((f) => f.path === file));
  const success = launch?.exit === 0 && launch.out === expected && !absent;
  let reason = "文件已齐，未验证独立运行。";
  let tone = "warn";
  if (mismatch) {
    reason = "摘要不符，拒收 B 的日志。保留 A 的失败记录。";
    tone = "bad";
  } else if (success) {
    reason = "独立运行与预期输出一致，建议进入发布复核。";
    tone = "ok";
  } else if (!missing) {
    reason = absent ? "缺少 " + absent + "，退回补包。" : "报告与预期不符，退回核对。";
    tone = "bad";
  }
  return { build, incoming, mismatch, launch, success, reason, tone };
}

function icon(kind) {
  const symbol = { ok: "M6 11l3 3 7-7", bad: "M7 7l8 8M7 15l8-8", warn: "M11 6v5l3 2" }[kind];
  return `<svg aria-hidden="true" width="22" height="22" viewBox="0 0 22 22" stroke="currentColor" stroke-width="1.7" fill="none" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="9.5" fill="currentColor" fill-opacity=".08"/><path d="${symbol}"/></svg>`;
}

const panes = { log: "运行日志", diff: "打包差异", source: "源码" };

function explorer(s, { build, tone }) {
  const ci = [build.compile, build.test, build.pack];
  const steps = titles
    .map((title, i) => {
      const ciStatus = ci[i]?.exit ? "bad" : "ok";
      const result = i < 3 ? ciStatus : tone;
      const status = { ok: "通过", bad: "失败", warn: "缺记录" }[result];
      return `<button data-act="stage" data-val="${i}" aria-pressed="${s.stage === i && s.file == null && s.pane === "log"}">
      <span class="${result === "ok" ? "sub" : result}">${icon(result)}</span>${title}<span class="sub">${status}</span></button>`;
    })
    .join("");
  const files = required
    .map((file, i) => {
      const actual = build.files.find((f) => f.path === file);
      return `<button data-act="file" data-val="${i}" aria-pressed="${s.file === i || (s.file === null && s.pane === "source" && i === 0)}">
      ${glyph("file")}<code>${file}</code><span class="${actual ? "sub" : "bad"}">${actual ? actual.bytes + " B" : "缺失"}</span></button>`;
    })
    .join("");
  return `<div class="tree">
    <div class="group sub"><b>构建流程</b><span>CI ${ci.filter((r) => r.exit === 0).length}/3</span></div>
    <div class="steps" role="group" aria-label="构建流程">${steps}</div>
    <div class="group sub"><b>report-${build.id}.tar</b><span>${build.files.length}/${required.length} 件</span></div>
    <div class="files" role="group" aria-label="应有文件与包内状态">${files}</div>
  </div>`;
}

// Line numbers refer to this view. The recorded commands and output are unchanged.
function line(content, tone = "") {
  return `<div class="line ${tone}"><span>${content}</span></div>`;
}

function log(record, locate) {
  const cmd = line(
    `<strong class="${record.exit ? "bad" : "sub"}">退出 ${record.exit}</strong><b>$</b> ${escape(record.cmd)}`,
  );
  const output = record.err || record.out;
  if (!output) return cmd;
  const target =
    locate && record.err
      ? `<button data-act="locate" title="在打包清单中定位模板">${escape(output)} ${glyph("next")}</button>`
      : escape(output);
  return cmd + line(target, record.err ? "issue" : "output");
}

function editor(s, row) {
  const { build, launch, success } = row;
  if (s.pane === "source") {
    const json = s.file === 1;
    const code = json ? capture.template : capture.code;
    return {
      title: json ? "templates/zh.json" : "report.ts",
      dir: "源码目录",
      body: code
        .trimEnd()
        .split("\n")
        .map((v) => line(escape(v), v.includes(required[1]) ? "focus" : ""))
        .join(""),
      summary: json
        ? "模板在源码中存在。检查两份包的清单，确认是否随包交付。"
        : "第 3 行给出相对路径。交付脚本时要保留模板目录。",
      next: "diff",
    };
  }
  if (s.pane === "diff") {
    const [a, b] = builds;
    return {
      title: "report-A.tar → report-B.tar",
      dir: "归档清单",
      body:
        line(`  ${a.files[0].path}  ${a.files[0].bytes} B · 摘要未变`) +
        line(`+ ${b.files[1].path}  ${b.files[1].bytes} B`, "output") +
        line("− " + escape(a.pack.cmd), "issue") +
        line("+ " + escape(b.pack.cmd), "output"),
      summary: "B 增加了运行时模板。两份归档大小相同，均为 10 KiB。",
      next: "log",
    };
  }
  if (s.stage !== 3)
    return {
      title: titles[s.stage],
      dir: "源码目录",
      body: log([build.compile, build.test, build.pack][s.stage]),
      summary: [
        "从 report.ts 生成单文件脚本。运行时仍要读取中文模板。",
        "仓内有模板，同一命令在空目录解包后才会暴露缺件。",
        "打包成功。选择文件可核对它是否出现在打包命令中。",
      ][s.stage],
      next: ["source", "install", "diff"][s.stage],
    };
  const file = required[s.file];
  const present = build.files.some((f) => f.path === file);
  let summary = success ? "实际报告和预期逐字一致。" : "解包成功，启动时找不到模板。";
  if (file) summary = present ? "已列入打包清单。" : "模板未列入打包清单。";
  if (!launch) summary = "只有解包记录，缺少启动命令、退出码与输出。";
  return {
    title: file ? "打包规则 · " + file : titles[3],
    dir: file ? "打包与复验" : "空目录",
    body: (file ? log(build.pack) : "") + log(build.unpack) + (launch ? log(launch, !file) : ""),
    summary,
    next: file ? "source" : "diff",
  };
}

function stageDetails(s, row) {
  const { build, incoming, mismatch } = row;
  const { title, dir, body, summary, next } = editor(s, row);
  const related =
    s.pane === "log" && s.stage === 3 && !s.playing
      ? `<div class="related">
    <div class="group"><b>report.ts</b><span class="sub">模板引用 · 源码</span></div>
    <div class="terminal">${capture.code
      .split("\n")
      .slice(2, 5)
      .map((text, i) => line(escape(text), i === 0 ? "focus" : ""))
      .join("")}</div>
  </div>`
      : "";
  const tabs = Object.entries(panes)
    .map(
      ([id, name]) =>
        `<button data-act="pane" data-val="${id}" aria-pressed="${s.pane === id}">${name}</button>`,
    )
    .join("");
  const caution = mismatch
    ? `<p class="issue">目标 A · ${short(build.digest)}　传入 B · ${short(incoming.digest)}　摘要不符，保留原始 A。</p>`
    : "";
  return `<div class="trace">
    <div class="tabs" role="group" aria-label="检查内容">${tabs}</div>
    ${caution}
    <div class="group"><b>${title}</b><span class="sub">${dir}</span></div>
    <div class="terminal">${body}</div>
    ${related}
    <div class="follow">
      <span>${summary}</span>
      <button data-act="follow" data-val="${next}">${next === "install" ? "独立安装" : "查看" + panes[next]}${glyph("next")}</button>
    </div>
  </div>`;
}

function repro(s) {
  const build = builds[s.package ?? s.build];
  const name = "replay-" + build.id + ".sh";
  const text = `#!/bin/sh
set -eu
# 教学快照 · Node ${capture.versions.node} · esbuild ${capture.versions.esbuild} · ${capture.versions.tar}
work=$(mktemp -d)
echo "工作目录 $work"
cd "$work"
mkdir -p source/templates client
cd source
cat > report.ts <<'SOURCE'
${capture.code}SOURCE
cat > templates/zh.json <<'JSON'
${capture.template}JSON
${build.compile.cmd}
${build.test.cmd.replace(/12$/, String(s.quantity))}
${build.pack.cmd}
cd ../client
echo "${build.digest}  ../report-${build.id}.tar" | sha256sum -c -
${build.unpack.cmd}
echo '空目录运行，预期输出 ${expected.replace("12", s.quantity)}'
${build.test.cmd.replace(/12$/, String(s.quantity))}
`;
  return {
    name,
    text,
    help: `用 sh ${name} 在临时目录重建样包并校验，保留文件供核查。需 Node、esbuild ${capture.versions.esbuild}、GNU tar 和 sha256sum。`,
  };
}

function evidence(row) {
  const b = row.build;
  return `<div class="stack">
    <div>样例构建 ${b.id} · report-${b.id}.tar · ${b.size} B<br>Node ${capture.versions.node} · esbuild ${capture.versions.esbuild} · ${capture.versions.tar}</div>
    <div>源码、模板和打包清单联合摘要<br><code style="overflow-wrap:anywhere">${b.sourceId}</code></div>
    <div>归档 SHA-256<br><code style="overflow-wrap:anywhere">${b.digest}</code></div>
    ${b.files.map((f) => `<div>${f.path} · ${f.bytes} B<br><code style="overflow-wrap:anywhere">${f.sha256}</code></div>`).join("")}
    <div>同一输入 · 12　期望报告 · ${expected}<br>预先构建后在无文件的独立目录解包，使用 Node 执行。当前仅回放固定记录。缺件和错配场景只改变记录的可用性。</div>
    <details><summary>复查源码与模板</summary><pre style="white-space:pre-wrap;overflow-wrap:anywhere">${escape(capture.code)}\n${escape(capture.template)}</pre></details>
  </div>`;
}

function view(state) {
  const row = inspect(state);
  const { build, launch, reason, tone } = row;
  const replay = state.stage === 3 ? "逐步回放" : "继续回放";
  const plan = builds[state.package ?? state.build];
  const html = `<div class="switcher row">
    <div class="wb-segment" role="group" aria-label="构建版本">${builds.map((b, i) => `<button data-act="build" data-val="${i}" aria-pressed="${i === state.build}">构建 ${b.id}</button>`).join("")}</div>
    <code class="sub">${short(build.digest)}</code>
    <button class="play" data-act="play">${glyph(state.playing ? "pause" : "play")}${state.playing ? "暂停" : replay}</button></div>
    <div class="report">${stageDetails(state, row)}</div>
    <section class="r1-plan"><div class="wb-bar"><b>本地复现</b><span class="sub">${state.package == null && state.quantity === 12 ? "沿用原始参数" : "自定义参数"} · 推演</span></div>
    <pre>$ tar -cf report-${plan.id}.tar report.mjs${plan.id === "B" ? " templates/zh.json" : ""}
$ node report.mjs ${state.quantity}</pre>
    <samp class="${plan.id === "B" ? "good" : "bad"}">${plan.id === "B" ? expected.replace("12", state.quantity) : "ENOENT templates/zh.json"}</samp></section>`;
  const retest = {
    ok: "保留空目录回归用例，再复核其他语言。",
    warn: "请补充同包的空目录启动记录和结果。",
    bad: "把 templates/zh.json 列入打包规则后重新打包，并在新的空目录复验。",
  }[tone];
  const result = launch ? `退出 ${launch.exit}，${launch.err || launch.out}` : "运行记录缺失";
  return {
    html,
    left: `<div class="r1">${explorer(state, row)}</div>`,
    right: `<section class="ed-group"><h3>打包清单</h3><label><input type="checkbox" checked disabled> report.mjs</label>
      <label><input type="checkbox" data-act="package" ${plan.id === "B" ? "checked" : ""}> templates/zh.json</label>
      <label class="stack">报告数量<input type="number" min="1" max="9999" data-act="quantity" value="${state.quantity}"></label>
      <button data-act="defaults" ${state.package == null && state.quantity === 12 ? "disabled" : ""}>还原构建 ${build.id} 参数</button>
      <p class="sub">编辑更新下方推演和导出脚本。原始日志保留。</p></section>`,
    verdict: `构建 ${build.id} · ${reason}`,
    facts: [
      ["安装包", `构建 ${build.id}`],
      ["包内文件", `${build.files.length}/${required.length}`],
      ["运行退出码", launch ? String(launch.exit) : "缺记录"],
    ],
    tone,
    evidence: evidence(row),
    handoff: `独立安装回归 · 教学构建 ${build.id}\n包 SHA-256 · ${build.digest}\n步骤 · 把报告包放在新建空目录的上一级，在空目录运行 ${build.unpack.cmd}，随后执行 ${build.test.cmd}。\n预期 · 退出 0，${expected}\n实测 · ${result}\n${reason}${retest}`,
  };
}

function replayBuild(s, key) {
  if (key === "tick") {
    if (s.playing && s.stage < 3) s.stage++;
    if (s.stage === 3) s.playing = false;
    return;
  }
  if (key === "play") {
    s.playing = !s.playing;
    if (s.playing) {
      if (s.stage === 3) s.stage = 0;
      s.pane = "log";
      s.file = null;
    }
    return;
  }
}

function act(s, key, value) {
  if (["play", "tick"].includes(key)) return replayBuild(s, key);
  s.playing = false;
  if (key === "quantity") {
    if (value && Number.isInteger(+value) && +value > 0 && +value <= 9999) s.quantity = +value;
    return;
  }
  if (key === "package") {
    s.package = Number(value);
    return;
  }
  if (key === "build" || key === "defaults") {
    s.package = null;
    s.quantity = 12;
    if (key === "defaults") return;
  }
  if ((key === "pane" || key === "follow") && Object.hasOwn(panes, value)) {
    s.pane = value;
    return;
  }
  // Selecting a source keeps the editor open. Its log belongs to the selected package file.
  if (key !== "file" || s.pane !== "source") s.pane = "log";
  s.file = null;
  s.stage = 3;
  if (key === "build") s.build = Number(value);
  if (key === "stage") s.stage = Number(value);
  if (key === "file") s.file = Number(value);
  if (key === "locate") s.file = 1;
}

export const styles = () =>
  projectStyles +
  `
.r1 .switcher{padding-bottom:12px}
.r1 .play,.r1 .follow button,.r1 .tree button,.r1 .tabs,.r1 .group,.r1 .follow{display:flex;align-items:center;gap:8px}
.r1 .play,.r1 .tree button span:last-child{margin-left:auto}
.r1 .play svg,.r1 .tree svg,.r1 .trace svg{width:16px;height:16px}
.r1 .report{display:grid;grid-template-columns:minmax(0,1fr);border-block:1px solid var(--line);font-size:13px}
.r1 .group,.r1 .follow{justify-content:space-between;padding:12px 14px}
.r1 .group span{flex-shrink:0}
.r1 .tree{padding:2px 6px}
.r1 .tree .files button{flex-wrap:wrap;gap:3px;font-size:12px;overflow-wrap:anywhere}
.r1 .tree .files code{font:11px var(--mono)}
.r1 .tree button[aria-pressed=true]{background:var(--tint)}
.r1 .r1-plan{display:grid;gap:9px;padding:14px 12px 0;font-size:13px}
.r1 .r1-plan pre{padding:12px;background:var(--soft);border-radius:6px;font-size:12px;line-height:1.8}
.r1 .tree .group{padding:14px 8px 8px}
.r1 .tree button{width:100%;justify-content:flex-start;border:0;padding:8px;text-align:left}
.r1 .tree code{font-size:12px}
.r1 .steps{position:relative;margin-bottom:10px}
.r1 .steps:before{content:"";position:absolute;left:15.5px;top:16px;bottom:16px;border-left:1px solid var(--line);pointer-events:none}
.r1 .steps svg{position:relative;background:var(--paper);border-radius:50%}
.r1 .tree .steps+.group{border-top:1px solid var(--line)}
.r1 .trace{display:flex;flex-direction:column}
.r1 .tabs{border-bottom:1px solid var(--line);padding:0 10px;gap:4px}
.r1 .tabs button{border:0;border-radius:0;min-height:40px;color:var(--muted);padding:6px 10px}
.r1 .tabs button[aria-pressed=true]{color:var(--ink);background:var(--paper);box-shadow:inset 0 -2px var(--ink)}
.r1 .related{display:none}
@container work (min-width:700px){
 .r1 .related{display:block;border-top:1px solid var(--line);padding:0 0 10px;margin-top:22px}
 .r1 .related .terminal{counter-reset:ln 2}
 .r1 .steps button,.r1 .files button{min-height:42px}
}
.r1 .terminal{flex:1;counter-reset:ln;font:13px/1.8 var(--mono);overflow-wrap:anywhere}
.r1 .line{padding:5px 12px 5px 0;display:grid;grid-template-columns:46px minmax(0,1fr)}
.r1 .line:before{counter-increment:ln;content:counter(ln,decimal-leading-zero);color:var(--muted);text-align:center;font-size:12px}
.r1 .line>span{white-space:pre-wrap}
.r1 .line b{color:var(--muted)}
.r1 .line strong{float:right;font-weight:500;font-size:12px;padding-left:9px}
.r1 .issue,.r1 .output{color:var(--mark);background:color-mix(in srgb,var(--mark) 7%,var(--paper))}
.r1 .issue{--mark:var(--bad)}
.r1 .output{--mark:var(--good)}
.r1 p.issue{padding:9px 12px}
.r1 .focus{background:var(--soft)}
.r1 .issue button{color:inherit;background:none;border:0;padding:0;text-align:left;font:inherit;text-decoration:underline;text-underline-offset:4px;min-height:26px}
.r1 .follow{border-top:1px solid var(--line);flex-wrap:wrap;gap:6px 16px}
.r1 .follow button{font-size:12px;margin-left:auto}
@container work (max-width:660px){
  .r1 .report{grid-template-columns:minmax(0,1fr)}
  .r1 .tree{border:0;border-bottom:1px solid var(--line);padding:0 0 6px}
  .r1 .steps{display:grid;grid-template-columns:repeat(4,1fr);margin:6px 0}
  .r1 .steps:before,.r1 .steps button span:last-child,.r1 .tree .group:first-child{display:none}
  .r1 .steps button{padding:6px 2px;gap:4px;flex-wrap:wrap;justify-content:center;font-size:12px}
  .r1 .tree .steps+.group,.r1 .trace .group,.r1 .follow{padding:8px}
}
@container work (max-width:430px){
  .r1 .switcher code{display:none}
  .r1 .steps button{flex-direction:column}
  .r1 .tabs{padding:0;gap:0}
  .r1 .tabs button{padding:6px 8px}
  .r1 .line{grid-template-columns:32px minmax(0,1fr);padding-right:6px}
  .r1 .terminal{font-size:12px}
}
@media (pointer:coarse),(max-width:540px){.r1 .issue button,.r1 .tabs button{min-height:44px}}
`;

export default {
  initial: 3,
  title: "构建与安装复验",
  question: "仓内测试全绿，客户拿到的包能生成中文报告吗？",
  source: "本机编译与原始构建记录",
  instruction: "运行构建，比较仓内和解压后的输出，补入缺失的模板再复验。",
  material:
    "本地编译时打开「工程文件 → 打开本地工程」。支持 .ts、.js、.mjs、.cjs，资源为 UTF-8 文本，相对导入。用例给出一个 process.argv[2] 参数和退出码、标准输出、标准错误。读取资源时使用 node:fs.readFileSync(相对路径, 'utf8')。只运行同步代码，每条运行上限 500 ms，QuickJS 内存 32 MiB；工程上限 1 MiB。对照原始记录时，提供构建号、源码修订、预期文件清单、包内文件与 SHA-256。用同一输入分别在源码目录和空目录解包后执行，记录命令、退出码和输出。日志必须指向同一包摘要。",
  cases: ["两份原始记录", "B 缺启动记录", "A 混入 B 的日志", "本地编译 · TypeScript"],
  init(index = 0) {
    if (index === 3) return project();
    return {
      caseIndex: index,
      build: index === 1 ? 1 : 0,
      stage: 3,
      pane: "log",
      file: null,
      playing: false,
      quantity: 12,
      package: null,
    };
  },
  dirty: (s) => s.caseIndex === 3 && (s.changed || s.custom || !!s.result),
  readFiles: importProject,
  leave(s) {
    if (s.caseIndex === 3) closeProject(s);
  },
  resume(s) {
    if (s.caseIndex === 3) s.stage = -1;
  },
  setup(body, s, send) {
    if (s.caseIndex === 3) setupProject(body, s, send);
  },
  export: (s) => (s.caseIndex === 3 ? report(s) : repro(s)),
  outputs: (s) => (s.caseIndex === 3 ? buildOutputs(s) : []),
  interval: 1100,
  view: (s) => (s.caseIndex === 3 ? studioView(s) : view(s)),
  act: (s, k, v) => (s.caseIndex === 3 ? editProject(s, k, v) : act(s, k, v)),
};
