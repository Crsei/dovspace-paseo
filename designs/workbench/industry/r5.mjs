import {
  docStyles,
  documentState,
  renderManuscript,
  editManuscript,
  manuscriptOutputs,
  readManuscript,
  saveManuscript,
  setupReview,
} from "./r5-paper.mjs";
import { html as escape } from "./catalog.mjs";

const interval = (closed) => (closed ? "[0, 1]" : "(0, 1)");
const fmt = (n) => (n / 100).toFixed(2);
const notes = (s) => s.notes[Number(s.closed)];

function paper(s) {
  const focus = s.focus !== 0;
  const number = (i) =>
    `<button class="number" data-act="annotate" data-val="${i}" aria-label="${notes(s)[i] ? "编辑" : "添加"}第 ${i} 行批注" title="批注第 ${i} 行" aria-pressed="${s.editing && i === s.line}" data-mark="${!!notes(s)[i]}">0${i}</button>`;
  return `<article class="paper" aria-label="论文节选">
    <header>实分析札记　/　第二节<span>${s.closed ? "修订稿 B" : "原稿 A"}</span></header>
    <div class="sheet" style="font-size:${s.font}px">
      <h2>${escape(s.heading)}</h2>
      <p>${number(5)}<b>定理 2</b>　设 <i>f</i> 在
        <button class="anchor" data-act="anchor" data-val="2" aria-pressed="${s.focus === 2}">I = ${interval(s.closed)}</button> 上连续。</p>
      <p>${number(6)}则实函数 <i>f</i> 在 <i>I</i> 上取得最大值。
        <span class="math">∃ c ∈ I,　∀ x ∈ I,　f(x) ≤ f(c).</span></p>
      <p class="${focus ? "active" : ""}">${number(7)}<b>证明</b>　由引理 1，<i>f</i> 在 <mark>[0, 1]</mark> 上有最大值。<span class="qed">□</span></p>
      <p class="${s.focus === 3 ? "active" : ""}">${number(8)}<b>推论 3</b>　取 −<i>f</i>，同理得最小值。</p>
    </div>
    ${s.deps ? dependencies(s) : ""}
  </article>`;
}

function compare(s) {
  const axis = (y, closed, label) => {
    const stroke = !closed && s.focus ? "var(--bad)" : "var(--accent)";
    const fill = closed ? stroke : "var(--paper)";
    return `<text x="13" y="${y - 20}" fill="var(--muted)">${label}</text>
      <path d="M31 ${y}H222" stroke="${stroke}" stroke-width="2.5"/>
      <g stroke="${stroke}" stroke-width="2"><circle cx="31" cy="${y}" r="5" fill="${fill}"/><circle cx="222" cy="${y}" r="5" fill="${fill}"/></g>
      <g fill="var(--ink)" text-anchor="middle"><text x="31" y="${y + 21}">0</text><text x="222" y="${y + 21}">1</text></g>`;
  };
  const note = s.closed ? "实心端点可以取值。" : "空心端点不在区间内。";
  return `<div class="example">
    <strong>前提对照</strong>
    <svg class="plot" viewBox="0 0 254 152" role="img" aria-label="正文为${s.closed ? "闭" : "开"}区间，第七行引用的引理适用于闭区间">
      ${axis(41, s.closed, "05　定理 2 · 正文")}
      ${axis(119, true, "07　引理 1 · 所需条件")}
    </svg>
    <p>${note}</p>
  </div>`;
}

function counterexample(s) {
  const x = s.point,
    y = (x + 100) / 2;
  const atEnd = x === 100;
  const endpoint = s.closed ? "var(--accent)" : "var(--paper)";
  const point = (p, c) =>
    `<circle cx="${38 + p * 1.82}" cy="${134 - p * 1.12}" r="4" stroke="var(--paper)" stroke-width="1.5" fill="${c}"/>`;
  const label = fmt(y);
  let explanation = `令 y = (x + 1) / 2，则 x &lt; y &lt; 1。任取 x 都有更大的函数值。`;
  if (s.closed)
    explanation = atEnd
      ? "f(1) = 1，是闭区间上的最大值。这个反例在修订稿中失效。"
      : "区间包含右端点。试一试 x = 1，检查还找得到更大的值吗？";
  return `<div class="example">
    <div class="row"><strong>代入 f(x) = x</strong>${s.closed ? '<button data-act="endpoint">取右端点</button>' : ""}</div>
    <svg class="plot" viewBox="0 0 254 160" role="img" aria-label="恒等函数在${interval(s.closed)}，x 为 ${fmt(x)}，y 为 ${label}">
      <g fill="none" stroke="var(--line)">
        <path d="M38 12V134H238M38 78H220M129 22V134"/>
        <path d="M38 22H220V134" stroke="var(--muted)" stroke-dasharray="3 4"/>
      </g>
      <g fill="var(--muted)"><text x="19" y="138">0</text><text x="19" y="26">1</text><text x="217" y="151">1</text><text x="236" y="151">x</text><text x="52" y="50">f(x) = x</text></g>
      <path d="M38 134L220 22" stroke="var(--accent)" stroke-width="2.3"/>
      <g stroke="var(--accent)" stroke-width="2" fill="${endpoint}"><circle cx="38" cy="134" r="5"/><circle cx="220" cy="22" r="5"/></g>
      <line x1="${38 + x * 1.82}" y1="${134 - x * 1.12}" x2="${38 + x * 1.82}" y2="134" stroke="var(--accent)" stroke-dasharray="3 2"/>
      ${atEnd ? "" : point(x, "var(--accent)") + point(y, "var(--warn)")}
    </svg>
    <div class="legend"><span>x = ${fmt(x)}</span><span class="warn">${atEnd ? "已达右端点" : `y = ${label}`}</span></div>
    <input type="range" data-act="point" min="${s.closed ? 0 : 10}" max="${s.closed ? 100 : 90}" step="10" value="${x}" aria-label="选择区间内的横坐标" aria-valuetext="${fmt(x)}"/>
    <p>${explanation}</p>
  </div>`;
}

function review(s) {
  const msg = {
    5: s.closed ? "修订稿补齐了两个端点。" : "原稿只给出开区间上的连续性。",
    6: "要找到区间内的取值点 c。只有上确界还不够。",
    7: s.closed
      ? "前提已补齐。推论 3 也需要同一闭区间。"
      : "引理 1 要求闭区间。第 5 行没有包含端点。",
    8: s.closed
      ? "请复查 −f 在闭区间上的连续性。"
      : "定理 2 的错误传到推论 3。f(x) = x 同样没有最小值。",
  };
  const note = notes(s)[s.line];
  let action = note ? "编辑批注" : "写批注";
  let content = note ? `<p class="remark">${escape(note)}</p>` : "";
  if (s.editing) {
    action = "收起批注";
    content = `<textarea data-act="note" rows="4" maxlength="600" aria-label="第 ${s.line} 行批注" placeholder="本稿批注，随交接单导出">${escape(note || "")}</textarea><div class="sub">仅保留在本次体验，清空文字即可移除。</div>`;
  }
  return `<div class="review">
    <div class="row"><strong>第 ${s.line} 行</strong>
      <button data-act="write" aria-expanded="${s.editing}">${action}</button></div>
    <p>${s.focus === 1 ? "引理 1 · 闭区间上的连续实函数必取得最大值和最小值。" : msg[s.line]}</p>
    ${content}
  </div>`;
}

function dependencies(s) {
  const relation = s.closed ? "同一闭区间" : "端点缺失";
  const node = (n, label) =>
    `<button data-act="focus" data-val="${n}" aria-pressed="${s.focus === n}">${label}</button>`;
  const edge = (label, flag) =>
    `<span class="edge ${flag ? "break" : ""}">${label}<i aria-hidden="true"></i></span>`;
  return `<div class="paths" role="group" aria-label="证明依赖">
    ${node(1, "引理 1")}${edge(relation, !s.closed)}${node(2, "定理 2")}${edge("应用", false)}${node(3, "推论 3")}
  </div>`;
}

// Keep review text in the document as literal text, including TeX special characters.
function literal(note) {
  const escaped = {
    "\\": "\\textbackslash{}",
    "^": "\\textasciicircum{}",
    "~": "\\textasciitilde{}",
  };
  return note.replace(/\p{Cc}/gu, " ").replace(/[\\^~$#%&_{}]/g, (c) => escaped[c] || "\\" + c);
}

function tex(s) {
  const edition = s.closed ? "B" : "A";
  const reason = s.closed
    ? String.raw`闭区间包含右端点，对 $f(x)=x$ 有 $f(1)=1$。仍需复查推论 3。`
    : String.raw`取 $f(x)=x$。对任意 $x\in (0,1)$，令 $y=(x+1)/2$，则 $x<y<1$，例如 $x=${fmt(s.point)}$，$y=${fmt((s.point + 100) / 2)}$。原命题不成立。请把定义域改为 $[0,1]$ 并复查推论 3。`;
  const comments = Object.entries(notes(s)).map(
    ([line, note]) => String.raw`\paragraph{第 ${line} 行} ${literal(note)}`,
  );
  return {
    name: "extrema-" + edition + ".tex",
    text: String.raw`\documentclass[UTF8]{ctexart}
\begin{document}
\section*{${literal(s.heading)}（稿件 ${edition}）}
\paragraph{定理 2} 设实函数 $f$ 在 $I=${interval(s.closed)}$ 上连续，则它在 $I$ 上取得最大值。
\[
 \exists c\in I,\quad \forall x\in I,\quad f(x)\leq f(c).
\]
\paragraph{证明} 由引理 1，$f$ 在 $[0,1]$ 上有最大值。
\paragraph{推论 3} 取 $-f$，同理得最小值。

\section*{审阅记录}
${reason}

${assessment(s).data} 未执行形式化检查。
${comments.join("\n")}
\end{document}
`,
    help: "用 XeLaTeX 编译当前稿件和逐行批注。需要 ctexart 文档类。该文件记录审阅意见，未执行形式化检查。",
  };
}

function assessment(s) {
  const onlyLog = s.caseIndex === 1;
  const attached = s.caseIndex === 2;
  let alignment = s.closed ? "条件一致" : "前提冲突";
  let tone = s.closed ? "ok" : "bad";
  let verdict = "条件一致，定理 2 可用引理 1。仍需复查推论 3。";
  if (!s.closed) verdict = "开区间上连续不足以保证取得最大值。请修改第 7 行或定理 2。";
  if (onlyLog) {
    alignment = "缺少声明";
    tone = "warn";
    verdict = "仅有编译记录，缺少目标声明与公理检查，机器结论未知。";
  }
  if (attached) {
    alignment = s.closed ? "声明相符" : "命题不一致";
    if (!s.closed) verdict = "命题不一致。所附声明只覆盖闭区间，不能用于原稿。";
  }
  const states = [
    ["文字审阅", s.closed ? "条件已补" : "需改稿"],
    ["命题一致性", alignment],
    ["机器检查", onlyLog ? "未知" : "未执行"],
  ];
  const data = [
    "按稿件文字与引理逐行核对。",
    "演练附件 · 仅“编译退出 0”，缺少目标声明和公理清单。",
    "演练附件 · 若 f 在 [0, 1] 上连续，则 f 在 [0, 1] 上取得最大值。",
  ][s.caseIndex];
  const audit = `<div class="audit">${states.map(([key, value]) => `<span>${key} <b>${value}</b></span>`).join("")}</div>${s.caseIndex ? `<p class="sub">${data}</p>` : ""}`;
  return { audit, tone, verdict, data };
}

function view(s) {
  const { audit, tone, verdict, data } = assessment(s);
  const manuscript = s.closed ? "修订稿 B" : "原稿 A";
  const html = `<div class="row tools">
      <div class="wb-segment" role="group" aria-label="稿件版本">
        <button data-act="edition" data-val="0" aria-pressed="${!s.closed}">原稿</button>
        <button data-act="edition" data-val="1" aria-pressed="${s.closed}">修订稿</button>
      </div>
      <span class="sub">点行号写批注</span>
      <button data-act="counter" aria-pressed="${s.counter}">${s.counter ? "对照区间" : "代入 f(x) = x"}</button>
    </div>
    <div class="spread">
      ${paper(s)}

    </div>
    ${audit}`;
  const x = fmt(s.point),
    y = fmt((s.point + 100) / 2);
  const test = s.closed
    ? "当 f(x) = x 时，右端点 1 已能取到最大值。一般结论依赖引理 1。"
    : `取 f(x) = x。任取 x ∈ (0, 1)，令 y = (x + 1) / 2，则 y ∈ (0, 1) 且 f(y) > f(x)。例如 x = ${x}，y = ${y}。`;
  const next = s.closed
    ? "请复查推论 3 的定义域与 −f 的连续性。"
    : "建议改为“设 f 在闭区间 [0, 1] 上连续”，并同步修订推论 3。";
  const evidence = `<div class="stack"><b>实分析札记 · 原创审稿练习</b>
    <p>引理 1 即闭区间极值定理。连续实函数在非空紧区间上的像为非空紧集，因此上下确界都是像中的元素。</p>
    <p>第 5 行 · 原稿 I = (0, 1)，修订稿 I = [0, 1]。第 6 行的逻辑形式相同，定义域随 I 改变。</p>
    <p>第 7 行引用引理 1。原稿只给出开区间上的连续性，甚至未要求函数在端点有定义。第 8 行用 −f 推出最小值，也需同一前提。</p>
    <p>当前材料 · ${data}</p>
    <p>没有实际编译 Lean 文件。形式化复核还须核对声明、类型与量词，确认没有占位证明，核查公理依赖及对应工具链。</p>
  </div>`;
  const handoff = `实分析札记 · ${manuscript} · 定理 2 / 第 7 行\n正文要求 f 在 ${interval(s.closed)} 上连续。引理 1 需要闭区间。\n${test}\n${next}\n${data}\n${verdict} 本练习未执行形式化检查。`;
  const annotations = Object.entries(notes(s)).map(([line, text]) => `第 ${line} 行批注 · ${text}`);
  const facts = [
    ["稿件", manuscript],
    ["定义域", interval(s.closed)],
    ["引理 1 前提", s.closed ? "符合" : "不符"],
  ];
  const left = `<section class="ed-group"><h3>文稿结构</h3><div>${["定理 2 · 条件", "结论", "证明", "推论 3"].map((name, i) => `<button class="ed-row" data-act="annotate" data-val="${i + 5}" aria-pressed="${s.line === i + 5}"><small style="margin-left:0">0${i + 5}</small>${name}</button>`).join("")}</div></section>
    <section class="ed-group"><h3>本稿批注 · ${annotations.length}</h3>${
      annotations.length
        ? Object.entries(notes(s))
            .map(
              ([n, note]) =>
                `<button class="ed-row" data-act="jump-note" data-val="${n}">${n}　${escape(note.slice(0, 32))}</button>`,
            )
            .join("")
        : '<span class="sub">选择行号添加批注</span>'
    }</section>
    <section class="ed-group"><h3>排版</h3>
    <label class="stack">标题<input type="text" data-act="heading" maxlength="60" value="${escape(s.heading)}"></label>
    <label class="stack">正文字号　${s.font} px<input type="range" data-act="font" aria-label="正文字号" value="${s.font}" min="14" max="22"></label>
    <button data-act="deps" aria-pressed="${s.deps}">显示推导关系</button></section>`;
  const right = `<div class="r5-controls">${review(s)}${s.counter ? counterexample(s) : compare(s)}</div>`;
  return {
    left,
    right,
    html,
    tone,
    verdict,
    facts,
    evidence,
    handoff: [s.heading, handoff, ...annotations].join("\n"),
  };
}

function annotate(s, key, value) {
  if (key === "annotate") {
    s.line = Number(value);
    s.focus = s.line === 8 ? 3 : 2;
  }
  if (key === "write" || key === "annotate") {
    s.editing = key === "annotate" || !s.editing;
    s.focusNote = s.editing;
  }
  if (key === "note") {
    if (value.trim()) notes(s)[s.line] = value;
    else delete notes(s)[s.line];
  }
}

function act(s, key, value) {
  if (key === "jump-note") key = "annotate";
  if (key === "heading") s.heading = value.trim().slice(0, 60) || "连续函数的极值";
  if (key === "font") s.font = +value;
  if (key === "deps") s.deps = !s.deps;
  if (key === "edition") {
    s.closed = value === "1";
    s.point = s.positions[Number(s.closed)];
    s.counter = false;
    s.focus = 2;
    s.line = 7;
    s.editing = false;
  }
  if (key === "anchor" || key === "focus") {
    s.focus = Number(value);
    s.line = s.focus === 3 ? 8 : 7;
    s.counter = false;
    s.editing = false;
  }
  if (key === "counter") {
    s.counter = !s.counter;
    s.focus = 2;
    s.line = 7;
    s.editing = false;
  }
  annotate(s, key, value);
  if (key === "point") s.point = s.positions[Number(s.closed)] = Number(value);
  if (key === "endpoint" && s.closed) s.point = s.positions[1] = 100;
  if (key === "counter" || key === "anchor" || key === "focus")
    s.reveal = key === "focus" ? ".review" : ".example";
}

export const styles = () =>
  docStyles +
  `
.r5 .tools{margin-bottom:12px}
.r5 .tools>button,.r5-controls .review button,.r5-controls .example button{margin-left:auto}
.r5 .spread{display:grid;grid-template-columns:minmax(0,1fr);border-block:1px solid var(--line)}
.r5 .paper{display:flex;flex-direction:column;padding:18px clamp(12px,2.5cqw,36px) 0}
.r5 .paper header,.r5-controls .legend{display:flex;align-items:center;justify-content:space-between;color:var(--muted);font-size:12px}
.r5 .paper header{letter-spacing:.8px;border-bottom:1px solid var(--line);padding-bottom:10px}
.r5 .sheet{font:clamp(15px,1.8cqw,18px)/1.85 "Noto Serif CJK SC","Songti SC",Georgia,serif;padding:0 0 20px 40px}
.r5 .sheet h2{text-align:center;margin:26px 0 22px -40px;font-size:1.25em;letter-spacing:.08em}
.r5 .sheet p{position:relative;margin:0 0 15px}
.r5 .sheet .number{position:absolute;left:-44px;top:-2px;width:36px;padding:0;color:var(--muted);font:12px var(--mono);border:0}
.r5 .number[data-mark=true]:before{content:"•";position:absolute;left:1px;color:var(--ink)}
.r5 .sheet i,.r5 .math,.r5 .anchor,.r5 .sheet mark{font:italic 1.1em Georgia,"Times New Roman",serif}
.r5 .anchor{display:inline-block;padding:2px 6px;border:0;border-radius:3px;background:var(--soft);text-decoration:underline;text-underline-offset:4px}
.r5 .math{display:block;text-align:center;line-height:1.7;padding:12px 0}
.r5 .sheet .active .number{color:var(--ink);font-weight:700}
.r5 .sheet mark{background:none;color:inherit}
.r5 .sheet .active mark,.r5 .sheet .anchor[aria-pressed=true]{background:var(--tint);font-weight:600}
.r5 .qed{float:right}
.r5-controls{font-size:13px;line-height:1.65}
.r5-controls button{font-size:12px;padding:4px 8px}
.r5-controls .example,.r5-controls .review{display:grid;grid-template-columns:minmax(0,1fr);gap:8px;padding:12px;border-bottom:1px solid var(--line)}.r5-controls input{width:100%}.r5-controls .plot{width:100%}
.r5-controls .example{border-bottom:1px solid var(--line)}
.r5-controls .example .plot{max-width:290px;justify-self:center}
.r5-controls .example text{font-size:13px}
.r5-controls .example .legend{font:600 13px var(--mono)}
.r5-controls .review textarea{min-height:98px;padding:10px}
.r5-controls .remark{padding-left:9px;border-left:2px solid var(--ink);white-space:pre-wrap}
.r5 .paths{display:grid;grid-template-columns:auto 1fr auto 1fr auto;align-items:center;gap:10px;padding:15px 0;margin-top:auto;border-top:1px solid var(--line)}
.r5 .edge{font-size:12px;text-align:center;line-height:1.4;color:var(--muted)}
.r5 .edge.break{color:var(--bad)}
.r5 .edge i{display:block;position:relative;margin:5px 1px;height:1px;background:currentColor}
.r5 .edge i:after{content:"";position:absolute;top:-3px;right:0;width:6px;height:6px;border:solid currentColor;border-width:1px 1px 0 0;transform:rotate(45deg)}
.r5 .paths button{padding-inline:7px}
.r5 .audit{display:flex;justify-content:space-between;gap:6px;color:var(--muted);font-size:12px;padding-block:10px}
.r5 .audit b{color:var(--ink);font-weight:550}
@container work (max-width:690px){
 .r5 .spread{grid-template-columns:minmax(0,1fr)}
 .r5 .paper{padding:12px 4px 0}
 .r5 .margin{border:0;border-top:1px solid var(--line)}
 .r5 .sheet{padding-bottom:0}
 .r5 .sheet h2{margin-block:15px}
 .r5 .sheet p{margin-bottom:12px}
 .r5-controls .example,.r5-controls .review{padding:12px}
 .r5 .paths{gap:6px}
}
@container work (max-width:415px){
 .r5 .tools .sub{display:none}
 .r5 .tools button,.r5 .paths button{font-size:12px;padding-inline:5px}
 .r5 .paths{gap:4px}
 .r5 .audit span{display:grid;gap:2px}
 .r5 .sheet{font-size:14px}
 .r5 .paper header{letter-spacing:0}
}
@media (pointer:coarse),(max-width:540px){
 .r5 .sheet .number{width:44px;left:-46px;top:-6px}
 .r5 .sheet p{min-height:44px;margin-bottom:4px}
 .r5-controls .review textarea{font-size:16px}
}
`;

export default {
  initial: 3,
  title: "LaTeX 稿件审校",
  question: "公式和引用能否准确指向稿件依据？",
  source: "本机 LaTeX 与极值算例",
  instruction: "定位未定义的公式引用，选用已定义的键名后复查，或打开自己的 TeX 稿件。",
  material:
    "打开本地 .tex 或 .txt 原稿，可同时打开 .bib 文献表。单份上限 512 KiB，原稿须在 8,000 行以内。用「源码」修改原文，用「预览」查看常见公式和章节，用「修订」对照导入前后，用「极值算例」核算并插入结果。行号用于批注。核查原有样例时，提供原稿、修订稿、定理与引理的编号、行号和依赖，保留符号与量词的定义域。若附件含 Lean 证明，另附实际工具链、编译日志、目标声明和公理检查记录。",
  cases: ["正文与修订稿", "仅编译日志 · 演练", "闭区间声明 · 演练", "本地稿件审校"],
  init(index = 0) {
    if (index === 3) return documentState();
    return {
      caseIndex: index,
      closed: false,
      heading: "连续函数的极值",
      font: 16,
      deps: true,
      focus: 0,
      counter: false,
      point: 40,
      positions: [40, 40],
      notes: [{}, {}],
      line: 7,
      editing: false,
    };
  },
  dirty: (s) =>
    s.caseIndex === 3
      ? s.notes.length > 0 || !!s.note || s.source !== s.original
      : s.notes.some((version) => Object.keys(version).length > 0),
  export: (s) => (s.caseIndex === 3 ? saveManuscript(s) : tex(s)),
  outputs: (s) => (s.caseIndex === 3 ? manuscriptOutputs(s) : []),
  readFiles: readManuscript,
  setup(body, s) {
    if (s.caseIndex === 3) return setupReview(body, s);
    const panel = body.closest(".wb-grid").querySelector(".wb-properties");
    if (s.reveal) {
      panel.querySelector(s.reveal).scrollIntoView({ block: "nearest" });
      s.reveal = "";
    }
    if (s.focusNote) {
      s.focusNote = false;
      panel.querySelector("textarea[data-act=note]")?.focus();
    }
  },
  view: (s) => (s.caseIndex === 3 ? renderManuscript(s) : view(s)),
  act: (s, k, v) => (s.caseIndex === 3 ? editManuscript(s, k, v) : act(s, k, v)),
};
