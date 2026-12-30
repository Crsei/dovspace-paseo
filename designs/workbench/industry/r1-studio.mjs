import { editorMarkup, editorStyles, syncInk } from "./source-input.mjs";
import { html } from "./catalog.mjs";
import { icon } from "./shell.mjs";
import { bytes64, binary64 } from "./work-file.mjs";
import { csvText } from "./csv.mjs";

const starter = `import { readFileSync } from "node:fs";
import { formatReport } from "./format";

const quantity: number = Number(process.argv[2]);
if (!Number.isInteger(quantity) || quantity < 0) {
  console.error("数量无效");
  process.exitCode = 2;
} else {
  try {
    const data = readFileSync("templates/zh.json", "utf8");
    console.log(formatReport(JSON.parse(data), quantity));
  } catch (err) {
    console.error(err.code || err.message);
    process.exitCode = 1;
  }
}`;
const util = `type Template = { name: string; unit: string };

export function formatReport(t: Template, n: number) {
  return t.name + " · " + n + " " + t.unit;
}`;
const template = "templates/zh.json";
const expected = (n) => "巡检报告 · " + n + " 项完成";
const test = (arg, exit, out, err = "") => ({ arg: String(arg), exit, out, err });
const encoder = new TextEncoder();
const size = (text) => encoder.encode(text).byteLength;
const isCode = (path) => /\.(?:ts|js|cjs|mjs)$/i.test(path);
const bytes = (n) => (n < 1024 ? n + " B" : (n / 1024).toFixed(1) + " KiB");
const ratio = (rows) =>
  rows ? rows.filter((row) => row.passed).length + " / " + rows.length : "—";

export function project() {
  return {
    caseIndex: 3,
    entry: "report.ts",
    files: [
      { name: "report.ts", text: starter, pack: false },
      { name: "format.ts", text: util, pack: false },
      { name: template, text: '{\n  "name": "巡检报告",\n  "unit": "项完成"\n}', pack: false },
    ],
    tests: [test(12, 0, expected(12)), test(0, 0, expected(0)), test(-1, 2, "", "数量无效")],
    file: 0,
    tab: "source",
    selected: 0,
    minify: false,
    changed: false,
    stage: -1,
    result: null,
    issue: null,
    playing: false,
    history: [],
  };
}
function validPath(name) {
  return (
    name.length <= 150 &&
    name !== "report.cjs" &&
    !name
      .split("/")
      .some((p) => !p || p === "." || p === ".." || p === "node_modules" || p.startsWith(".")) &&
    /^[\p{L}\p{N}. /_-]+$/u.test(name) &&
    /\.(?:[cm]?js|ts|json|txt|csv|md|css|xml|html)$/i.test(name)
  );
}
export async function importProject(files, key, state) {
  if (state.caseIndex !== 3 || !files.length) throw Error("请先选择本地编译工程。");
  const directory = key === "directory";
  const selected = directory
    ? files.filter((f) => validPath(f.webkitRelativePath.split("/").slice(1).join("/")))
    : files;
  if (!selected.length) throw Error("目录中没有可用的 TypeScript、JavaScript 或文本文件。");
  if (selected.length > 100 || selected.reduce((total, f) => total + f.size, 0) > 1024 * 1024)
    throw Error("一次可处理 100 份文件、共 1 MiB。请选择源代码和文本资源，排除生成文件。");
  const decoder = new TextDecoder("utf8", { fatal: true });
  const items = [];
  for (const file of selected) {
    const name = directory ? file.webkitRelativePath.split("/").slice(1).join("/") : file.name;
    if (!validPath(name) || items.some((item) => item.name === name))
      throw Error("不支持或重复的文件名 · " + name);
    let text;
    try {
      text = decoder.decode(await file.arrayBuffer());
    } catch {
      throw Error(name + " 不是有效的 UTF-8 文本。");
    }
    if (text.includes("\0")) throw Error("请移除二进制文件 · " + name);
    items.push({ name, text, pack: !isCode(name) });
  }
  if (!items.some((item) => isCode(item.name)))
    throw Error("工程需要一个 .ts、.js、.cjs 或 .mjs 入口。");
  const first =
    items.find((item) => /(?:^|\/)(?:index|main|report)\.[cm]?[jt]s$/.test(item.name)) ??
    items.find((item) => isCode(item.name));
  const skipped = files.length - selected.length;
  return {
    action: "load-project",
    value: JSON.stringify({ files: items, entry: first.name }),
    message:
      "已导入 " +
      items.length +
      " 个文件" +
      (skipped ? "，忽略 " + skipped + " 个非工程文件" : "") +
      "。请核对入口和用例后运行。",
  };
}

let worker, running, timeout;
let binaries;
async function extract(id) {
  const stream = new Blob([binary64(document.getElementById("engine-" + id).textContent)])
    .stream()
    .pipeThrough(new DecompressionStream("gzip"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}
function cancel() {
  clearTimeout(timeout);
  running?.abort();
  running = null;
  worker?.terminate();
  worker = null;
}
async function startBuild(state, send) {
  const ticket = new AbortController();
  running = ticket;
  const finish = (action, value) => {
    if (running !== ticket) return;
    clearTimeout(timeout);
    ticket.abort();
    running = null;
    send(action, JSON.stringify(value));
  };
  const fatal = (message) => {
    if (running !== ticket) return;
    worker?.terminate();
    worker = null;
    finish("build-error", { message });
  };
  timeout = setTimeout(() => fatal("构建超时。已结束本次任务，请缩小工程或检查用例。"), 45000);
  try {
    let engines;
    if (!worker) {
      binaries ??= Promise.all(["worker", "esbuild", "quickjs"].map(extract));
      const [program, esbuild, quickjs] = await binaries;
      if (running !== ticket) return;
      const url = URL.createObjectURL(new Blob([program], { type: "text/javascript" }));
      try {
        worker = new Worker(url);
      } finally {
        URL.revokeObjectURL(url);
      }
      engines = { esbuild, quickjs };
    }
    const options = { signal: ticket.signal };
    worker.addEventListener(
      "error",
      (event) => fatal(event.message || "本机编译器启动失败。"),
      options,
    );
    worker.addEventListener(
      "message",
      ({ data }) => {
        if (running !== ticket) return;
        if (data.step) send("build-progress", String(data.step));
        else if (data.error) finish("build-error", data.error);
        else
          finish("build-result", {
            ...data.result,
            archive: bytes64(data.zip),
            bytes: data.zip.length,
          });
      },
      options,
    );
    const { tests, entry, files, minify } = state;
    worker.postMessage({ engines, job: { tests, entry, files, minify } }, []);
  } catch (err) {
    fatal(err.message);
  }
}
function pass(s) {
  return (
    !!s.result && s.result.tests.every((t) => t.passed) && s.result.local.every((t) => t.passed)
  );
}
function label(s) {
  if (s.stage >= 0)
    return ["正在加载编译器", "正在编译", "正在验证源码", "正在复验安装包"][s.stage];
  if (s.issue) return "构建失败";
  if (!s.result) return s.changed ? "等待重新构建" : "准备就绪";
  return pass(s) ? "用例全部通过" : "用例未通过";
}
function tab(s, key, title) {
  return `<button data-act="project-tab" data-val="${key}" aria-pressed="${s.tab === key}">${title}</button>`;
}
function folder(s) {
  const sample = s.files.some((f) => f.name === template);
  const groups = `<section class="ed-group project-folder">
    <div class="wb-bar"><h3>工程文件</h3><small>${s.files.length}</small></div>
    ${s.files.map((f, i) => `<button class="ed-row" data-act="project-file" data-val="${i}" aria-pressed="${s.file === i && s.tab === "source"}" title="${html(f.name)}">${icon("file")}<span>${html(f.name)}</span></button>`).join("")}
    <details><summary>打开本地工程</summary><div class="stack">
      <label>选择文件<input type="file" multiple data-import="files" accept=".ts,.js,.cjs,.mjs,.json,.txt,.csv,.md,.css,.xml,.html" aria-label="导入工程文件"></label>
      <label>保留目录结构<input type="file" multiple webkitdirectory data-import="directory" aria-label="导入目录"></label>
      <p class="sub">将替换当前文件和测试。可先保存节点。只选择可在本机保存的源码，不含任何私密配置。</p>
    </div></details>
  </section>`;
  const history = `<section class="ed-group project-history"><h3>最近构建</h3>${s.history.length ? s.history.map((h, i) => `<div><span class="${h.ok ? "good" : "bad"}">${h.ok ? "✓" : "×"}</span> #${s.count - i}　${html(h.title)}<small class="sub">${html(h.note)}</small></div>`).join("") : '<span class="sub">运行后记录通过数与摘要。</span>'}</section>`;
  return (
    groups +
    history +
    (sample
      ? ""
      : '<section class="ed-group"><span class="sub">本地源文件保存在此浏览器。</span></section>')
  );
}
function settings(s) {
  const current = s.files[s.file];
  return `<section class="ed-group">
   <h3>构建设置</h3>
   <label class="stack">入口文件<select data-act="entry">${s.files
     .filter((f) => isCode(f.name))
     .map(
       (f) =>
         `<option ${f.name === s.entry ? "selected" : ""} value="${html(f.name)}">${html(f.name)}</option>`,
     )
     .join("")}</select></label>
   <label><input type="checkbox" data-act="minify" ${s.minify ? "checked" : ""}> 压缩 JS</label>
   <h3>运行时资源</h3>
   ${s.files.map((f, i) => (isCode(f.name) ? "" : `<label class="project-asset"><input type="checkbox" data-act="include-${i}" ${f.pack ? "checked" : ""}> ${html(f.name)}</label>`)).join("") || '<span class="sub">无额外资源</span>'}
   <label class="stack">首个输入<input data-act="quantity" value="${html(s.tests[0].arg)}" maxlength="256"></label>
   <button data-act="project-tab" data-val="tests">编辑 ${s.tests.length} 条用例</button>
  </section>
  <section class="ed-group"><h3>当前文件</h3><div class="sub">${html(current.name)} · ${size(current.text)} B</div>
    <label class="stack">相对路径<input data-act="rename-file" maxlength="150" value="${html(current.name)}"></label>
    <button data-act="new-file">新增文件</button>
    <button data-act="remove-file" ${s.entry === current.name ? "disabled" : ""}>移除当前文件</button>
  </section>`;
}
function source(s) {
  const f = s.files[s.file];
  const issue = s.issue;
  const code = editorMarkup(f.text, issue?.file === f.name ? issue.line : null);
  return `<div class="wb-bar project-path"><code>${html(f.name)}</code><small class="sub">${f.text.split("\n").length} 行</small></div>
   ${code}
   ${issue ? `<div class="compile-issue" role="alert">${html([issue.file, issue.line ? "第 " + issue.line + " 行" : "", issue.message].filter(Boolean).join(" · "))}</div>` : ""}`;
}
function matrix(s) {
  return `<div class="project-tests">${s.tests
    .map(
      (t, i) => `<div class="test">
   <div class="wb-bar"><b>用例 ${i + 1}</b><button data-act="remove-test" data-val="${i}" ${s.tests.length < 2 ? "disabled" : ""}>删除</button></div>
   <div class="fields">${[
     ["arg", "输入参数"],
     ["exit", "退出码"],
     ["out", "预期 stdout"],
     ["err", "预期 stderr"],
   ]
     .map(
       ([key, title]) =>
         `<label>${title}<input data-act="test-${i}-${key}" value="${html(t[key])}" ${key === "exit" ? 'type="number" min="0" max="255"' : 'maxlength="512"'}></label>`,
     )
     .join("")}</div>
  </div>`,
    )
    .join(
      "",
    )}<button data-act="new-test" ${s.tests.length >= 16 ? "disabled" : ""}>＋ 添加用例</button></div>`;
}
function resultPanel(s) {
  const r = s.result;
  if (!r)
    return '<p class="sub project-placeholder">修改左侧源文件或用例，运行一次构建查看实际输出。</p>';
  const row = r.tests[s.selected] ?? r.tests[0];
  const original = r.local[s.selected] ?? r.local[0];
  const log = (
    item,
    title,
  ) => `<section><div class="wb-bar"><b>${title}</b><span class="${item.passed ? "good" : "bad"}">退出 ${item.actual.exit}</span></div><pre>${html(item.actual.out || item.actual.err || "无输出")}</pre>
   ${item.actual.out && item.actual.err ? `<pre class="bad">${html(item.actual.err)}</pre>` : ""}</section>`;
  return `<div class="project-results">
   <div class="wb-bar"><b>测试结果</b><span class="sub">${r.ms.toFixed(1)} ms</span></div>
   ${r.tests
     .map(
       (
         t,
         i,
       ) => `<button class="test-result" data-act="test-row" data-val="${i}" aria-pressed="${s.selected === i}">
    <span>${i + 1}　<code>${html(t.arg || "无输入")}</code></span><span class="${r.local[i].passed ? "good" : "bad"}">仓内 ${r.local[i].passed ? "✓" : "×"}</span>
    <span class="${t.passed ? "good" : "bad"}">包内 ${t.passed ? "✓" : "×"}</span></button>`,
     )
     .join("")}
   <div class="sub">预期退出 ${row.exit} · ${html(row.out || row.err || "无输出")}</div>
   ${log(original, "源目录") + log(row, "解压到空目录")}
   ${!row.passed && row.actual.err.includes("ENOENT") && s.files.some((f) => f.name === template && !f.pack) ? '<button class="primary" data-act="fix-build">补入模板并重试</button>' : ""}
 </div>`;
}
function archive(s) {
  const r = s.result;
  if (!r) return resultPanel(s);
  return `<section class="project-results">
  <div class="wb-bar"><b>report.zip</b><span class="sub">${bytes(r.bytes)}</span></div>
  ${r.manifest.map((m) => `<div class="wb-bar"><code>${html(m.path)}</code><span>${bytes(m.bytes)}</span></div>`).join("")}
  <p class="sub">包摘要 SHA-256</p><code class="sum">${r.digest}</code>
  <details><summary>查看编译后的 report.cjs</summary><pre>${html(r.code)}</pre></details>
  <p>在空目录解压，用 <code>node report.cjs 12</code> 运行内置工程。只执行自己审核过的代码。</p></section>`;
}
function buildHint(s, state) {
  if (s.stage >= 0) return state;
  if (s.issue) return "按行号修正源码后重新构建。";
  if (s.result) return "已在独立解释器复验。点结果行对照两次输出。";
  if (s.custom) return "在用例中填写预期输出。按 Ctrl / ⌘ + Enter 运行构建。";
  if (s.files.some((f) => f.name === template && !f.pack))
    return "样例缺少运行时模板。点「运行构建」查看失败并修复。";
  return "Ctrl / ⌘ + Enter 运行构建";
}
function buildSteps(s) {
  const r = s.result;
  return ["编译", "仓内测试", "打包", "解压复验"]
    .map((name, i) => {
      const trials = [null, r?.local, null, r?.tests][i];
      let mark = s.stage === i ? "active" : "sub";
      if (r) mark = trials?.some((t) => !t.passed) ? "bad" : "good";
      if (s.issue && i === 0) mark = "bad";
      const symbol = { good: "✓", bad: "×" }[mark] ?? i + 1;
      return `<button data-act="project-tab" data-val="${["source", "tests", "archive", "result"][i]}" class="${mark}"><span>${symbol}</span>${name}</button>`;
    })
    .join("");
}
function buildWarning(s) {
  const r = s.result;
  return r?.tests.some((t) => !t.passed && t.actual.err.includes("ENOENT"))
    ? "检测到缺失的运行时文件。"
    : s.issue?.message || (!r && s.stage < 0 ? "请运行构建，核对仓内和解压后的输出。" : "");
}
export function studioView(s) {
  const r = s.result;
  const state = label(s);
  const title = buildWarning(s);
  let tone = s.issue ? "bad" : "info";
  if (r) tone = pass(s) ? "ok" : "bad";
  const status = state + (title ? " · " + title : "");
  const body = { source, tests: matrix, result: resultPanel, archive }[s.tab](s);
  const facts = [
    ["入口", s.entry],
    ["仓内通过", ratio(r?.local)],
    ["包内通过", ratio(r?.tests)],
    ["包大小", r ? bytes(r.bytes) : "—"],
    ["构建摘要", r ? r.digest.slice(0, 12) : "—"],
  ];
  return {
    html: `<div class="project-body">
    <div class="wb-bar project-title"><div><h2>编译与安装测试</h2><span class="sub">esbuild 0.27.3 · QuickJS</span></div>
      <button data-act="${s.stage >= 0 ? "stop-build" : "run-build"}" class="primary">${icon(s.stage >= 0 ? "pause" : "play")}${s.stage >= 0 ? "停止" : "运行构建"}</button>
    </div>
    <div class="pipeline" aria-label="构建流水线">${buildSteps(s)}</div>
    <div class="wb-segment project-tabs">${tab(s, "source", "源码") + tab(s, "tests", "用例") + tab(s, "result", "结果") + tab(s, "archive", "产物")}</div>
    ${body}
    <div class="build-info">${buildHint(s, state)}</div>
   </div>`,
    left: folder(s),
    right: settings(s),
    tone,
    verdict: status,
    facts,
    evidence: `<div class="stack"><b>构建输入</b><p>在浏览器中用 esbuild 打包为 CommonJS，再用 QuickJS 运行两次。首次提供源目录，第二次只使用解压后的文件。可读取 UTF-8 文本，支持单个命令行参数和同步程序。此处不验证完整 Node.js 环境或静态类型。</p>${r ? `<p>参与编译 · ${html(r.inputs.join("、"))}</p><p>${html(r.warnings.join(" · "))}</p>${r.manifest.map((m) => `<div>${html(m.path)} · ${m.bytes} B<br><code class="sum">${m.digest}</code></div>`).join("")}` : "尚无本地构建。"}</div>`,
    handoff: [
      status,
      ...facts.map(([k, v]) => k + " · " + v),
      ...(r?.tests ?? []).map(
        (t, i) =>
          `用例 ${i + 1} · 输入 ${t.arg} · ${t.passed ? "通过" : "未通过"} · ${t.actual.err || t.actual.out}`,
      ),
    ].join("\n"),
  };
}

function invalidate(s) {
  if (s.stage >= 0) cancel();
  s.stage = -1;
  s.issue = null;
  s.result = null;
  s.changed = true;
}
function logBuild(s, ok, title, note) {
  s.count = (s.count || 0) + 1;
  s.history.unshift({ ok, title, note });
  s.history = s.history.slice(0, 8);
}
function buildAction(s, key, value) {
  if (key === "project-tab") {
    s.tab = value;
    return;
  }
  if (key === "project-file") {
    s.file = +value;
    s.tab = "source";
    return;
  }
  if (key === "test-row") {
    s.selected = +value;
    return;
  }
  if (key === "stop-build") {
    cancel();
    s.stage = -1;
    return;
  }
  if (key === "build-progress") {
    s.stage = Number(value);
    return;
  }
  if (key === "build-error") {
    s.stage = -1;
    s.issue = JSON.parse(value);
    s.tab = "source";
    const file = s.files.findIndex((f) => f.name === s.issue.file);
    if (file >= 0) s.file = file;
    logBuild(s, false, "未生成包", s.issue.message);
    return;
  }
  if (key === "build-result") {
    s.stage = -1;
    s.result = JSON.parse(value);
    s.changed = false;
    s.tab = "result";
    s.selected = Math.max(
      0,
      s.result.tests.findIndex((t, i) => !t.passed || !s.result.local[i].passed),
    );
    logBuild(
      s,
      pass(s),
      "包内 " + ratio(s.result.tests),
      "仓内 " + ratio(s.result.local) + " · " + s.result.digest.slice(0, 9),
    );
    return;
  }
}
function editFile(s, key, value) {
  if (key === "rename-file") {
    if (
      !validPath(value) ||
      s.files.some((f, i) => i !== s.file && f.name === value) ||
      (!isCode(value) && s.entry === s.files[s.file].name)
    )
      throw Error("请输入唯一的相对路径，保留有效入口后缀。");
    if (s.entry === s.files[s.file].name) s.entry = value;
    s.files[s.file].name = value;
    if (isCode(value)) s.files[s.file].pack = false;
  }
  if (key === "entry") s.entry = value;
  if (key === "minify") s.minify = value === "1";
  if (key === "source-code") s.files[s.file].text = value;
  if (key.startsWith("include-")) s.files[+key.slice(8)].pack = value === "1";
  if (key === "load-project") {
    const group = JSON.parse(value);
    Object.assign(s, project(), group, {
      tests: [test(12, 0, "")],
      file: group.files.findIndex((f) => f.name === group.entry),
      custom: true,
    });
  }
  if (key === "new-file") {
    if (s.files.length >= 100) throw Error("工程最多保留 100 个文件。");
    let n = 1;
    while (s.files.some((f) => f.name === "file-" + n + ".ts")) n++;
    s.files.push({ name: "file-" + n + ".ts", text: "", pack: false });
    s.file = s.files.length - 1;
    s.tab = "source";
  }
  if (key === "remove-file" && s.files[s.file].name !== s.entry) {
    s.files.splice(s.file, 1);
    s.file = 0;
    s.tab = "source";
  }
}
function editTest(s, key, value) {
  if (key === "quantity") {
    const t = s.tests[0];
    if (t.out === expected(t.arg)) t.out = expected(value);
    t.arg = value;
  }
  const row = /^test-(\d+)-(arg|exit|out|err)$/.exec(key);
  if (row) {
    if (row[2] === "exit" && (!/^\d+$/.test(value) || Number(value) > 255))
      throw Error("退出码需为 0 到 255 的整数。");
    s.tests[+row[1]][row[2]] = row[2] === "exit" ? +value : value;
  }
  if (key === "new-test" && s.tests.length < 16) s.tests.push(test("", 0, ""));
  if (key === "remove-test" && s.tests.length > 1) s.tests.splice(+value, 1);
}
export function editProject(s, key, value) {
  if (
    ["project-tab", "project-file", "test-row", "stop-build"].includes(key) ||
    key.startsWith("build-")
  )
    return buildAction(s, key, value);
  if (key === "source-code" && s.files[s.file].text === value) return;
  editFile(s, key, value);
  editTest(s, key, value);
  if (key === "run-build" || key === "fix-build") {
    if (s.files.reduce((sum, f) => sum + size(f.text), 0) > 1024 * 1024)
      throw Error("请将工程文本控制在 1 MiB 以内。");
    if (key === "fix-build") s.files.find((f) => f.name === template).pack = true;
    s.issue = null;
    s.result = null;
    s.stage = 0;
    return;
  }
  invalidate(s);
}

const editors = new WeakSet();
export function setupProject(body, s, send) {
  const editor = body.querySelector(".editor textarea");
  if (editor) syncInk(editor);
  if (editor && !editors.has(editor)) {
    editor.addEventListener("scroll", () => syncInk(editor));
    editors.add(editor);
    editor.addEventListener("keydown", (event) => {
      if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
        event.preventDefault();
        if (s.stage < 0) send("run-build", "");
      }
    });
  }
  if (s.stage === 0 && !running) void startBuild(s, send);
}
export function closeProject(s) {
  if (s.stage >= 0) s.stage = -1;
  cancel();
  binaries = undefined;
}
export function report(s) {
  const result = s.result;
  const details = result
    ? {
        summary: label(s),
        compiler: "esbuild 0.27.3",
        runtime: "QuickJS",
        entry: s.entry,
        archive: result.digest,
        bytes: result.bytes,
        compiledImports: result.inputs,
        manifest: result.manifest,
        sourceTests: result.local,
        packageTests: result.tests,
        warnings: result.warnings,
      }
    : null;
  return {
    name: "build-audit.json",
    label: "复验报告 · JSON",
    help: result ? "含包摘要、单文件摘要、每条输入的预期与实测结果。" : "请先运行一次构建。",
    text: details ? JSON.stringify(details, null, 2) : "",
  };
}
export function buildOutputs(s) {
  const files = [
    {
      name: "build-sources.json",
      label: "源码和用例 · JSON",
      text: JSON.stringify({ entry: s.entry, files: s.files, tests: s.tests }, null, 2),
      help: "包含源码、资源文件和用例，请核对后再分享。",
    },
  ];
  if (s.result) {
    const r = s.result;
    files.unshift(
      {
        name: "report.zip",
        label: "已编译安装包 · ZIP",
        bytes: binary64(r.archive),
        help: "解压后在 Node.js 运行 report.cjs。当前状态为「" + label(s) + "」，请先审核内容。",
        preview:
          r.manifest.map((f) => f.path + " · " + bytes(f.bytes)).join("\n") +
          "\n\nSHA-256\n" +
          r.digest,
      },
      {
        name: "build-tests.csv",
        label: "测试明细 · CSV",
        text: csvText([
          [
            "input",
            "expected exit",
            "expected stdout",
            "expected stderr",
            "local ok",
            "package ok",
            "exit",
            "stdout",
            "stderr",
          ],
          ...r.tests.map((t, i) => [
            t.arg,
            t.exit,
            t.out,
            t.err,
            r.local[i].passed,
            t.passed,
            t.actual.exit,
            t.actual.out,
            t.actual.err,
          ]),
        ]),
        help: "一行对应一条用例。",
      },
    );
  }
  return files;
}
export const projectStyles =
  editorStyles +
  `
.project-body{display:grid;gap:14px;grid-template-columns:minmax(0,1fr);font-size:13px}
.project-title,.project-results>.wb-bar,.project-tests .wb-bar{gap:10px;flex-wrap:wrap}
.project-title h2{font-size:17px;font-weight:620}
.project-title button{gap:6px}
.project-folder button,.project-asset{display:flex;min-width:0;gap:6px;overflow-wrap:anywhere;text-align:left;align-items:center}
.project-folder .ed-row span{min-width:0;text-overflow:ellipsis;overflow:hidden}
.project-folder .ed-row svg {flex:none}
.project-folder details{font-size:12px}
.project-folder details>div{margin-top:10px}
.project-history div{font-size:12px;overflow-wrap:anywhere;}
.project-history small{display:block;margin:4px 0 7px}
.project-body .pipeline{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px}
.project-body .pipeline button {border:none;background:var(--soft);border-radius:6px;display:flex;justify-content:center;gap:6px;flex-wrap:wrap;font-size:12px;padding:7px 3px;min-height:42px}
.project-body .pipeline span{font-family:var(--mono);font-weight:650;}
.project-body .pipeline button.active{background:var(--tint);outline:1px solid var(--ink)}
.project-body .pipeline button.bad{background:color-mix(in srgb,var(--bad) 7%,var(--paper));color:var(--bad)}
.project-body .project-tabs{display:flex;max-width:100%}
.project-tabs button{flex:1;min-width:0;padding-inline:3px}
.project-body .editor{border:1px solid var(--line);border-radius:10px;overflow:hidden;background:var(--ground)}
.project-body .editor textarea{display:block;width:100%;resize:vertical;border:0;padding:12px;font:13px/1.8 var(--mono);min-height:210px;height:clamp(240px,43dvh,490px);white-space:pre;overflow:auto;color:var(--ink);background:var(--ground);border-radius:10px}
.project-body .wb-bar{justify-content:space-between}
.project-path code{min-width:0;overflow-wrap:anywhere}
.project-path small{white-space:nowrap}
.project-body .editor textarea:focus{outline:1px solid var(--muted);outline-offset:-1px}
.project-body .compile-issue{border-left:3px solid var(--bad);color:var(--bad);padding:5px 8px;overflow-wrap:anywhere}
.project-tests .test,.project-results{display:grid;gap:9px;min-width:0;grid-template-columns:minmax(0,1fr)}
.project-tests .test{padding:10px 0 14px;border-bottom:1px solid var(--line);margin-bottom:10px}
.project-tests .fields{display:grid;gap:8px;grid-template-columns:repeat(2,minmax(0,1fr))}
.project-tests .fields label{display:grid;gap:5px;grid-template-columns:minmax(0,1fr);font-size:12px;color:var(--muted)}
.project-tests input{width:100%;min-width:0;color:var(--ink)}
.project-results pre{font:12px/1.7 var(--mono);background:var(--soft);padding:12px;border-radius:6px;margin:6px 0;overflow-wrap:anywhere;white-space:pre-wrap;max-height:300px;overflow:auto}
.project-results .test-result{display:grid;grid-template-columns:minmax(0,1fr) auto auto;gap:18px;align-items:center;justify-items:start;overflow-wrap:anywhere;text-align:left;min-height:42px;font-size:13px}
.project-results .test-result>span{min-width:0}
.project-results code,.r1 .sum{overflow-wrap:anywhere;white-space:pre-wrap}
.project-results .sum{padding:10px;background:var(--soft)}
.project-placeholder{padding:10px 0;}
.project-body .build-info{color:var(--muted);font-size:12px}
@container work (max-width:460px){
 .project-title h2{font-size:15px}
 .project-title .sub{font-size:11px}
 .project-body .pipeline button{flex-direction:column;gap:3px;align-items:center;font-size:11px}
 .project-body .project-tabs button{padding:4px;font-size:12px}
 .project-body .editor textarea{font-size:12px;padding:9px}
 .project-results .test-result{gap:7px}
}
`;
