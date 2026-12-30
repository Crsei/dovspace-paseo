import { html } from "./catalog.mjs";
import { icon } from "./shell.mjs";
import { csvText } from "./csv.mjs";
import { example, inspect, intervalReport, replaceKey } from "./r5-inspect.mjs";

const lower = (value, min, max) => Math.max(min, Math.min(max, Number(value) || min));
let cached;
function scan(s) {
  if (!cached || cached.source !== s.source || cached.bib !== s.bib) {
    cached = { source: s.source, bib: s.bib, result: inspect(s.source, s.bib) };
  }
  return cached.result;
}
export function documentState() {
  return {
    caseIndex: 3,
    filename: "extrema.tex",
    source: example,
    original: example,
    bib: "",
    tab: "paper",
    line: 17,
    notes: [],
    font: 17,
    note: "",
    annotating: false,
    active: -1,
    chosen: -1,
    baseTitle: "",
    title: "",
    issueIndex: 0,
    calc: { left: "0", right: "1", lc: false, rc: false, a: "-1", b: "1", c: "0" },
  };
}
export async function readManuscript(files, key, s) {
  if (s.caseIndex !== 3) throw Error("请切换到稿件审校。");
  const docs = files.filter((f) => /\.(?:tex|txt)$/i.test(f.name));
  const refs = files.filter((f) => /\.bib$/i.test(f.name));
  if (docs.length > 1 || refs.length > 1 || docs.length + refs.length !== files.length)
    throw Error("一次选择一份 UTF-8 TeX 原稿和一份可选的 BibTeX 文献表。");
  const data = {};
  for (const file of files) {
    if (file.size > 512 * 1024) throw Error("单份稿件上限 512 KiB，请分章导入。");
    let text;
    try {
      text = new TextDecoder("utf-8", { fatal: true })
        .decode(await file.arrayBuffer())
        .replaceAll(/\r\n?/g, "\n");
    } catch {
      throw Error("请用 UTF-8 保存文本。");
    }
    if (!text.trim() || text.includes("\0")) throw Error("文件为空或包含二进制内容。");
    if (file === docs[0]) {
      if (text.split("\n").length > 8000) throw Error("稿件超过 8,000 行，请分章节打开。");
      data.source = text;
      data.filename = file.name;
    } else data.bib = text;
  }
  return {
    action: "load-paper",
    value: JSON.stringify(data),
    message: docs.length ? "已打开稿件。可在问题列表中定位原文。" : "已更新参考文献表。",
  };
}
function left(s, doc) {
  const lines = doc.toc
    .slice(0, 180)
    .map(
      (it) =>
        `<button data-act="doc-line" data-val="${it.line}" class="ed-row" aria-pressed="${it.line === s.line}"><small>${it.line}</small> ${html(it.title)}</button>`,
    );
  return `<section class="ed-group doc-tools"><h3>文稿</h3>
    <label class="open-paper" title="导入 .tex 和可选的 .bib">${icon("file")} 打开本地稿件<input type="file" data-import="paper" aria-label="打开本地稿件" multiple accept=".tex,.txt,.bib"></label>
    <p class="sub">${html(s.filename)} · ${doc.lines.length} 行${s.bib ? " · 含文献" : ""}</p>
    <p class="sub">新稿会替换现稿，可先保存节点。</p>
  </section><section class="ed-group doc-tools"><h3>章节</h3>${lines.join("") || "<p class=sub>未识别章节命令。</p>"}</section>
  <section class="ed-group doc-tools"><h3>引用 · ${doc.refs.length}</h3>${doc.refs
    .slice(0, 120)
    .map(
      (r) =>
        `<button class="ed-row" data-act="doc-line" data-val="${r.line}"><small class="${r.target ? "" : "bad"}">${r.line}</small> ${html(r.key)}</button>`,
    )
    .join("")}</section>
  <section class="ed-group doc-tools"><h3>批注 · ${s.notes.length}</h3>${s.notes.map((n, i) => `<button class="ed-row" data-act="open-note" data-val="${i}">${n.done ? "✓" : "○"} ${n.detached ? "原文已变" : "L" + n.line} · ${html(n.text.slice(0, 36))}</button>`).join("") || '<p class="sub">选择正文行号作批注。</p>'}</section>`;
}

function panel(s, doc) {
  const index = Math.min(s.issueIndex, doc.issues.length - 1);
  const issue = doc.issues[index];
  const options = issue?.options ?? [];
  const mark = (className) => `<span class="${className}">${doc.issues.length}</span>`;
  const location = s.annotating ? s.anchor : { line: s.line, quote: doc.lines[s.line - 1] };
  const focused = location.quote?.trim() ?? "";
  const current = s.notes[s.active];
  const editor = `<section class="ed-group doc-review">
  <div class="wb-bar"><h3>${location.detached ? "原文已变" : `第 ${location.line} 行`}</h3><button data-act="doc-edit" data-val="${location.line}">编辑原文</button></div>
  <p class="sub">${html(focused.slice(0, 160))}</p>
  ${
    s.annotating
      ? `${location.detached || location.line !== s.line ? `<button data-act="attach-note">关联到当前第 ${s.line} 行</button>` : ""}<textarea data-entry="live" data-act="doc-note" rows="4" maxlength="1000" aria-label="审稿批注" placeholder="写下问题、依据或修改意见">${html(s.note)}</textarea>
  <div class="row"><button class="primary" data-act="add-note">保存批注</button><button data-act="cancel-note">取消</button></div>
  ${current ? `<div class="row"><button data-act="done-note">${current.done ? "重新打开" : "标为解决"}</button><button data-act="drop-note">删除</button></div>` : ""}`
      : '<button data-act="write-note">写批注</button>'
  }
  </section>`;
  const refs = doc.refs.filter((r) => r.line === s.line && r.target > 0);
  return `<section class="ed-group doc-review">
   <div class="wb-bar"><h3>检查问题 ${mark(issue ? "bad" : "good")}</h3><button data-act="doc-next" ${issue ? "" : "disabled"}>下一处</button></div>
   ${
     issue
       ? `<button class="doc-alert" data-act="jump-issue">${html(issue.kind)} · L${issue.line}<br>${html(issue.message)}</button>
      ${
        options.length
          ? `<label class="stack">引用改为<select data-act="replace-label" aria-label="选择替代键名"><option value="">选择已定义的键名</option>${options.map((k, i) => `<option value="${i}" ${s.chosen === i ? "selected" : ""}>${html(k)}</option>`).join("")}</select></label>
      <button class="primary" data-act="apply-label" ${options[s.chosen] ? "" : "disabled"}>替换并复查</button>`
          : ""
      }
      <button data-act="doc-edit-issue">定位到源码</button>`
       : '<p class="good">未发现引用、括号或已识别公式的格式问题。</p>'
   }
   ${refs.map((r) => `<button data-act="doc-line" data-val="${r.target}">查看 ${html(r.key)} · L${r.target}</button>`).join("")}
 </section>
 ${editor}
 <section class="ed-group doc-review"><h3>排版</h3><label class="stack">审阅标题<input type="text" data-act="heading" maxlength="88" value="${html(s.title || doc.title)}"></label>
 <label class="stack">字号 ${s.font} px<input type="range" min="14" max="22" value="${s.font}" data-act="doc-font"></label>
 <p class="sub">公式由 KaTeX 排版。数学论证仍需人工审阅。</p></section>`;
}
function manuscript(s, doc) {
  const issueLines = new Set(doc.issues.map((i) => i.line));
  const noteLines = new Set(s.notes.filter((n) => !n.detached && !n.done).map((n) => n.line));
  function marker(line) {
    if (issueLines.has(line)) return "bad";
    return noteLines.has(line) ? "good" : "";
  }
  return `<article class="doc-page" style="--doc-size:${s.font}px">
   <h2>${html(s.title || doc.title || s.filename)}</h2>
   ${
     doc.blocks
       .map(
         (
           b,
         ) => `<div class="doc-row ${b.kind}" data-doc-line="${b.line}" data-pointed="${s.line === b.line}">
    <button data-act="note-line" data-val="${b.line}" aria-label="批注第 ${b.line} 行" aria-pressed="${s.line === b.line}" class="${marker(b.line)}">${b.line}${noteLines.has(b.line) ? "•" : ""}</button>
    <div>${b.markup}</div></div>`,
       )
       .join("") || '<p class="sub">没有可预览的正文。打开源码核对。</p>'
   }
  </article>`;
}

function changes(s, doc) {
  const original = s.original.split("\n");
  let first = 0,
    tail = 0;
  while (first < original.length && original[first] === doc.lines[first]) first++;
  if (first === original.length && first === doc.lines.length)
    return '<p class="doc-blank sub">正文与导入时相同。修改源码或修复引用后可在这里对比。</p>';
  while (
    first + tail < Math.min(original.length, doc.lines.length) &&
    original.at(-1 - tail) === doc.lines.at(-1 - tail)
  )
    tail++;
  const blocks = [
    [original, "原稿", "bad", "−"],
    [doc.lines, "当前稿", "good", "+"],
  ];
  return `<div class="doc-diff"><p>从第 ${first + 1} 行到最后一次更改的对照</p>${blocks
    .map(
      ([rows, name, cls, sign]) =>
        `<section><b>${name} · ${rows.length} 行</b><pre class="${cls}">${html(
          rows
            .slice(first, rows.length - tail)
            .map((v, i) => sign + " " + (i + first + 1) + "  " + v)
            .join("\n") || "∅",
        )}</pre></section>`,
    )
    .join("")}
  <button data-act="doc-edit" data-val="${first + 1}">跳至更改处</button></div>`;
}

function lab(s) {
  const params = s.calc,
    info = intervalReport(params);
  const fields = [
    ["a", "a"],
    ["b", "b"],
    ["c", "c"],
    ["left", "左端"],
    ["right", "右端"],
  ];
  const controls = `<h3>二次函数 · f(x) = ax² + bx + c</h3>
  <div class="lab-fields">${fields.map(([key, name]) => `<label>${name}<input type="number" step="any" data-act="coef-${key}" value="${html(params[key])}"></label>`).join("")}</div>
  <div class="row"><label><input type="checkbox" data-act="coef-lc" ${params.lc ? "checked" : ""}> 包含左端点</label>
   <label><input type="checkbox" data-act="coef-rc" ${params.rc ? "checked" : ""}> 包含右端点</label></div>`;
  if (info.error) return controls + `<p role="alert" class="bad">${info.error}</p>`;
  const [l, r] = info.points;
  function attainment(result) {
    if (!result.attained) return "不能取到";
    return Number(params.a) === 0 && Number(params.b) === 0
      ? "每一点都能取到"
      : "取得于 x = " + result.at.join("、");
  }
  const low = Math.min(...info.points.map((i) => i.y)),
    high = Math.max(...info.points.map((i) => i.y));
  const px = (x) => 36 + ((x - l.x) * 370) / (r.x - l.x);
  const py = (y) => (low === high ? 108 : 188 - ((y - low) * 154) / (high - low));
  const point = (p) =>
    `<circle cx="${px(p.x)}" cy="${py(p.y)}" r="4.5" stroke="var(--blue)" stroke-width="2.5" fill="${p.open ? "var(--paper)" : "var(--blue)"}"></circle>`;
  const curve = Array.from({ length: 101 }, (_, i) => {
    const x = l.x + ((r.x - l.x) * i) / 100;
    return px(x) + "," + py(params.a * x * x + params.b * x + Number(params.c));
  }).join(" ");
  return `<div class="doc-lab">${controls}
   <svg viewBox="0 0 442 229" aria-label="多项式曲线，空心端点不在定义域内" role="img">
    <g fill="none" stroke="var(--line)">${[34, 72.5, 111, 149.5, 188].map((y) => `<path d="M36 ${y}H406"/>`).join("")}
      <path d="M36 22V195M406 22V195" stroke-dasharray="3 3"/>
      <polyline stroke="var(--blue)" stroke-width="2.5" points="${curve}"/>
    </g>${info.points.map(point).join("")}
    <g fill="var(--muted)" font-size="12" text-anchor="middle"><text x="36" y="215">${l.x}</text><text x="406" y="215">${r.x}</text></g>
    <text fill="var(--ink)" x="22" y="16" font-size="12">f(x)</text>
   </svg>
   <div class="bounds">${[
     [info.max, "上确界"],
     [info.min, "下确界"],
   ]
     .map(
       ([result, label]) =>
         `<div><span class="sub">${label}</span><strong>${result.bound}</strong><small>${attainment(result)}</small></div>`,
     )
     .join("")}</div>
   <p class="sub">在闭包上比较端点和区间内驻点，再检查取值点是否属于原区间。空心端点表示不包含。结果仅对应上面的参数。</p>
   <button data-act="insert-proof" class="primary">把算例写入稿件</button>
 </div>`;
}
function appendProof(s) {
  const p = s.calc,
    info = intervalReport(p);
  if (info.error) throw Error(info.error);
  const poly = `(${p.a})x^2+(${p.b})x+(${p.c})`;
  const statement = ([bound, word]) =>
    `${word}为 $${bound.bound}$，${bound.attained ? "在 $x=" + bound.at[0] + "$ 处取得" : "在原区间内不能取到"}。`;
  const text =
    "\n\\paragraph{极值核算}\n对 $f(x)=" +
    poly +
    "$，取 $I=" +
    (p.lc ? "[" : "(") +
    p.left +
    "," +
    p.right +
    (p.rc ? "]" : ")") +
    "$。\n比较闭包两端与内部驻点，再核对端点是否属于定义域。\n" +
    [
      [info.max, "上确界"],
      [info.min, "下确界"],
    ]
      .map(statement)
      .join("\n") +
    "\n";
  const end = s.source.lastIndexOf("\\end{document}");
  const at = end < 0 ? s.source.length : end;
  s.line = s.source.slice(0, at).split("\n").length + 1;
  updateSource(s, s.source.slice(0, at) + text + s.source.slice(at));
  s.tab = "paper";
  s.jump = true;
}
function updateSource(s, text) {
  s.source = text;
  const raw = text.split("\n");
  for (const note of s.annotating ? [...s.notes, s.anchor] : s.notes) {
    if (raw[note.line - 1] === note.quote) {
      note.detached = false;
      continue;
    }
    const first = raw.indexOf(note.quote);
    note.detached = first < 0 || first !== raw.lastIndexOf(note.quote);
    if (!note.detached) note.line = first + 1;
  }
  s.line = Math.min(s.line, raw.length);
  s.chosen = -1;
  s.issueIndex = 0;
}
function goto(s, line, tab = "paper") {
  s.line = lower(line, 1, scan(s).lines.length);
  s.tab = tab;
  s.jump = true;
}
function remarks(s, doc) {
  const entries = doc.issues.map((issue) => ["检查", issue.line, issue.kind, issue.message]);
  for (const n of s.notes) {
    const state = n.done ? "已解决" : "待复查";
    entries.push(["批注", n.line, n.detached ? "待重新定位" : state, n.text]);
  }
  return entries;
}
function navigate(s, key, value, issue) {
  const doc = scan(s);
  if (key === "heading") s.title = value.trim().slice(0, 88);
  if (key === "doc-font") s.font = lower(value, 14, 22);
  if (key === "doc-tab") s.tab = value;
  if (key === "doc-line") goto(s, +value);
  if (key === "doc-edit") goto(s, value ? +value : s.line, "source");
  if (key === "doc-edit-issue" && issue) goto(s, issue.line, "source");
  if (key === "jump-issue" && issue) goto(s, issue.line);
  if (key === "doc-next" && issue) {
    s.chosen = -1;
    s.issueIndex = (s.issueIndex + 1) % doc.issues.length;
    goto(s, doc.issues[s.issueIndex].line);
  }
  if (key === "replace-label") s.chosen = value !== "" ? Number(value) : -1;
  if (key === "apply-label" && issue) {
    const text = replaceKey(s.source, issue, issue.options[s.chosen]);
    updateSource(s, text);
    goto(s, issue.line);
  }
}
function editNote(s, key, value, doc) {
  if (
    s.annotating &&
    ["note-line", "write-note", "open-note", "done-note"].includes(key) &&
    s.note !== (s.notes[s.active]?.text ?? "")
  )
    throw Error("这条批注还未保存。请先保存或取消。");
  if (key === "note-line") goto(s, +value);
  if (key === "note-line" || key === "write-note" || key === "open-note") {
    const index =
      key === "open-note"
        ? Number(value)
        : s.notes.findIndex((n) => n.line === s.line && !n.detached);
    s.active = index;
    s.note = s.notes[index]?.text || "";
    s.annotating = true;
    s.focus = true;
    if (index !== -1) goto(s, s.notes[index].line);
    const n = s.notes[index];
    s.anchor = n
      ? { line: n.line, quote: n.quote, detached: n.detached }
      : { line: s.line, quote: doc.lines[s.line - 1], detached: false };
  }
  if (key === "attach-note")
    s.anchor = { line: s.line, quote: doc.lines[s.line - 1], detached: false };
  if (key === "doc-note") s.note = value;
  saveNote(s, key);
}
function saveNote(s, key) {
  if (key === "cancel-note" || key === "drop-note" || key === "add-note" || key === "done-note") {
    if (key === "add-note") {
      if (!s.note.trim()) throw Error("请先输入批注。");
      const data = { ...s.anchor, text: s.note.trim(), done: false };
      if (s.active < 0) s.notes.push(data);
      else s.notes[s.active] = data;
    }
    if (key === "drop-note") s.notes.splice(s.active, 1);
    if (key === "done-note") s.notes[s.active].done = !s.notes[s.active].done;
    s.note = "";
    s.active = -1;
    s.annotating = false;
    delete s.anchor;
  }
}
export function editManuscript(s, key, value) {
  const doc = scan(s);
  if (key === "load-paper") {
    const data = JSON.parse(value);
    if (data.source !== undefined)
      Object.assign(s, documentState(), data, { original: data.source, line: 1 });
    else s.bib = data.bib;
    s.chosen = -1;
    s.issueIndex = 0;
    return;
  }
  const issue = doc.issues[Math.min(s.issueIndex, doc.issues.length - 1)];
  if (key === "doc-raw") {
    updateSource(s, value);
    return;
  }
  if (key.endsWith("-note") || key === "note-line") return editNote(s, key, value, doc);
  navigate(s, key, value, issue);
  if (key.startsWith("coef-")) {
    const property = key.slice(5);
    if (Object.hasOwn(s.calc, property))
      s.calc[property] = ["lc", "rc"].includes(property) ? value === "1" : value;
  }
  if (key === "insert-proof") appendProof(s);
}
export function renderManuscript(s) {
  const doc = scan(s);
  const active = s.notes.filter((n) => !n.done || n.detached).length;
  const totals = doc.issues.length;
  const verdict = totals
    ? `发现 ${totals} 处需核对的格式或引用。${doc.issues[0].message}`
    : `已检查 ${doc.equations} 个公式、${doc.refs.length} 处引用。${active ? "还有 " + active + " 条批注待复核。" : "请继续复核数学论证。"}`;
  const facts = [
    ["原文行数", String(doc.lines.length)],
    ["公式", String(doc.equations)],
    ["待查问题", String(totals)],
    ["有效引用", doc.refs.filter((x) => x.target).length + " / " + doc.refs.length],
    ["待复核批注", String(active)],
  ];
  const changed = s.original !== s.source;
  const tabs = [
    ["paper", "预览"],
    ["source", "源码"],
    ["changes", "修订"],
    ["calc", "极值算例"],
  ];
  const src = `<textarea data-entry="live" data-act="doc-raw" class="doc-source" aria-label="LaTeX 源码" spellcheck="false" maxlength="524288">${html(s.source)}</textarea>`;
  let content;
  if (s.tab === "source") content = `<div class="doc-split">${src}${manuscript(s, doc)}</div>`;
  else if (s.tab === "calc") content = lab(s);
  else if (s.tab === "changes") content = changes(s, doc);
  else content = manuscript(s, doc);
  const color = active ? "warn" : "info";
  return {
    html: `<div class="doc-work"><div class="wb-bar doc-top"><div class="wb-segment">${tabs.map(([id, label]) => `<button data-act="doc-tab" data-val="${id}" aria-pressed="${s.tab === id}">${label}</button>`).join("")}</div>
    <button data-act="jump-issue" class="doc-issue" ${totals ? "" : "disabled"}>${totals ? icon("warn") + totals + " 处待查" : icon("ok") + "格式已核对"}</button>
    </div>${content}<div class="doc-bottom sub">${changed ? "有修订" : "原稿"}　·　${doc.lines.length} 行　·　${doc.equations} 个公式　·　${s.notes.length} 条批注</div></div>`,
    left: left(s, doc),
    right: panel(s, doc),
    tone: totals ? "bad" : color,
    verdict,
    facts,
    handoff: [
      s.title || doc.title || s.filename,
      verdict,
      ...remarks(s, doc).map(([type, line, kind, msg]) => `L${line} · ${type} · ${kind} · ${msg}`),
    ].join("\n"),
    evidence: `<div class="stack"><h3>审校记录</h3><p>检查当前稿内定义与引用、文献键名、常见花括号和环境配对，使用 KaTeX 解析识别的公式。外部宏、子文档、排版引擎和形式化证明工具未运行。</p>${remarks(
      s,
      doc,
    )
      .map(
        ([, line, k, m]) =>
          `<button data-act="doc-edit" data-val="${line}" class="ed-row">L${line} ${html(k + " · " + m)}</button>`,
      )
      .join("")}</div>`,
  };
}
export function saveManuscript(s) {
  return {
    name: "manuscript.tex",
    label: "当前稿件 · TeX",
    text: s.source,
    help: "保存当前 LaTeX 原文。批注与审阅标题记录在审稿单内。请先检查来源和宏，再使用本机编译器。",
  };
}
export function manuscriptOutputs(s) {
  const doc = scan(s);
  const files = [
    {
      name: "review.csv",
      label: "核对清单 · CSV",
      help: "逐行列出问题与批注状态。",
      text: csvText([["type", "line", "status", "text"], ...remarks(s, doc)]),
    },
    {
      name: "review.json",
      label: "审稿单 · JSON",
      help: "包括标题、标签、交叉引用、问题和批注原文。",
      text: JSON.stringify(
        {
          title: s.title || doc.title,
          filename: s.filename,
          issues: doc.issues.map(({ line, kind, message }) => ({ line, kind, message })),
          refs: doc.refs,
          notes: s.notes,
          interval: intervalReport(s.calc),
          parameters: s.calc,
        },
        null,
        2,
      ),
    },
    { name: "original.tex", label: "导入原稿 · TeX", help: "编辑前的原文。", text: s.original },
  ];
  if (s.bib)
    files.push({
      name: "citations.txt",
      label: "参考文献 · BibTeX 文本",
      help: "原始 BibTeX 文献表。",
      text: s.bib,
    });
  return files;
}
export function setupReview(root, s) {
  if (s.jump) {
    s.jump = false;
    const source = root.querySelector(".doc-source");
    if (source) {
      const line = source.value.split("\n");
      const first = line.slice(0, s.line - 1).reduce((n, v) => n + v.length + 1, 0);
      source.focus({ preventScroll: true });
      source.scrollIntoView({ block: "nearest" });
      source.setSelectionRange(first, first + (line[s.line - 1]?.length || 0));
      source.scrollTop = Math.max(
        0,
        (s.line - 4) * parseFloat(getComputedStyle(source).lineHeight),
      );
    } else root.querySelector(`[data-doc-line="${s.line}"]`)?.scrollIntoView({ block: "nearest" });
  }
  if (s.focus) {
    s.focus = false;
    root.closest(".wb-grid").querySelector('[data-act="doc-note"]')?.focus();
  }
}

export const docStyles = `
.doc-work {display:grid;grid-template-columns:minmax(0,1fr);gap:12px;background:var(--paper);font-size:13px}
.doc-top{flex-wrap:wrap;gap:8px}
.doc-top button{font-size:13px}
.doc-top .doc-issue{color:var(--warn);gap:5px;}
.doc-tools .ed-row{overflow-wrap:anywhere;justify-content:start;text-align:left;white-space:normal;gap:7px;min-width:0}
.doc-tools .ed-row small{min-width:16px;color:var(--muted);font:11px var(--mono)}
.doc-tools p,.doc-review p {overflow-wrap:anywhere}
.doc-tools .open-paper {position:relative;display:flex;align-items:center;justify-content:center;gap:6px;border:1px solid var(--line);border-radius:7px;padding:7px 2px;cursor:pointer}
.doc-tools .open-paper input{opacity:0;position:absolute;inset:0;width:100%;height:100%;cursor:pointer}
.doc-tools .open-paper:focus-within{outline:2px solid var(--accent);outline-offset:2px}
.doc-tools .open-paper:hover {background:var(--soft)}
.doc-page{padding:24px min(22px,2.2cqw);border:1px solid var(--line);box-shadow:var(--elevation);border-radius:9px;font:var(--doc-size)/1.78 Georgia,"Noto Serif CJK SC",serif;overflow-wrap:anywhere}
.doc-page h2{font-size:1.28em;text-align:center;margin:0 0 20px;font-weight:660}
.doc-row{display:grid;grid-template-columns:32px minmax(0,1fr);align-items:start;padding:3px 4px;gap:9px;border-radius:5px}
.doc-row.heading{margin:10px 0 4px;font-size:1.08em;font-weight:600;}
.doc-row[data-pointed=true]{background:var(--soft)}
.doc-row>button{font:11px var(--mono);align-self:start;min-width:unset;min-height:28px;padding:0 2px;color:var(--muted);background:transparent;border-color:transparent}
.doc-row>button.bad,.doc-ref.bad{color:var(--bad);background:color-mix(in srgb,var(--bad) 6%,var(--paper))}
.doc-row>button.good{color:var(--good)}
.doc-row>.doc-ref,.doc-ref{font:12px var(--mono);color:var(--blue)}
.r5 .doc-row.math{display:grid;font-style:normal;align-items:center;padding-block:13px;text-align:initial}
.doc-row>div{overflow:auto}
.doc-row math{font-size:1.04em}
.doc-bottom{display:flex;justify-content:flex-end;min-height:22px;flex-wrap:wrap}
.doc-review .doc-alert{text-align:left;justify-content:start;min-width:0;white-space:normal;overflow-wrap:anywhere;color:var(--bad);font-size:12px;line-height:1.65;padding:7px 9px}
.doc-review>.row{gap:5px;flex-wrap:wrap;}
.doc-review select{min-width:0}
.doc-review>.row button{flex:1 1 auto;}
.doc-review textarea{min-width:0;resize:vertical;width:100%}
.doc-source{padding:16px;background:var(--ground);color:var(--ink);width:100%;height:max(300px,62dvh);font:13px/1.8 var(--mono);resize:vertical;tab-size:2;border-radius:9px}
.doc-split{display:grid;grid-template-columns:minmax(0,1fr);min-width:0}
.doc-split .doc-page{display:none}
@container work (min-width:740px){
 .doc-split{grid-template-columns:1fr 1fr;gap:10px;}
 .doc-split .doc-page{display:block;min-width:0;max-height:max(300px,62dvh);overflow:auto;padding:12px}
}
@media(pointer:coarse),(max-width:540px){
 .doc-page .doc-row>button{min-height:44px;}
}
.doc-blank{padding:20px 3px}
.doc-diff section{margin:10px 0 18px}
.doc-diff pre{padding:12px;border-radius:8px;background:var(--soft);font:13px/1.8 var(--mono);white-space:pre-wrap;overflow-wrap:anywhere;max-height:32dvh;overflow:auto}
.doc-lab{display:grid;grid-template-columns:minmax(0,1fr);gap:14px}
.lab-fields{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:8px}
.lab-fields label{display:grid;gap:4px;font:13px/1.6 var(--mono);min-width:0}
.lab-fields input{width:100%;min-width:0}
.doc-lab svg{display:block;width:100%;max-height:36dvh;background:var(--ground);border-radius:8px}
.doc-lab>.row{flex-wrap:wrap}
.doc-lab .bounds{display:grid;grid-template-columns:1fr 1fr;gap:16px}
.doc-lab .bounds>div{display:grid;gap:3px;overflow-wrap:anywhere}
.doc-lab .bounds>div+div{padding-left:16px;border-left:1px solid var(--line)}
.doc-lab .bounds strong{font-size:23px;font-variant-numeric:tabular-nums}
.doc-lab .bounds small{font-size:12px}
@container work (max-width:450px){
 .doc-page{padding:16px 6px}
 .doc-row{gap:3px;grid-template-columns:24px minmax(0,1fr);}
 .doc-top>.wb-segment{width:100%}
 .doc-top>.wb-segment button{flex:1 1 auto;padding-inline:4px}
 .lab-fields{grid-template-columns:repeat(3,minmax(0,1fr))}
}
`;
