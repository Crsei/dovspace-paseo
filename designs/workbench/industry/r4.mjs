import {
  profileCsv,
  profileUpload,
  profileState,
  changeProfile,
  profileStyles,
  profileView,
  rawCsv,
} from "./r4-profile.mjs";
import archive from "./r4-data.json" with { type: "json" };
import { html } from "./catalog.mjs";

const { rows } = archive;
const flags = "g++ 16.1.0 · -O2 -std=c++20 -march=native -fopenmp";
const orders = { family: "输入族", time: "候选耗时", ratio: "加速比", work: "频次试算" };
const ms = (n) => n.toFixed(3);

const families = [...new Set(rows.map((row) => row.family))];

function results(s) {
  const paired = s.caseIndex !== 2;
  const items = rows.flatMap((r, i) => {
    if (s.family && r.family !== s.family) return [];
    const valid = r.status === "PASS" && i !== s.altered;
    const ratio = valid && paired ? r.baseline / r.time : null;
    return [{ ...r, i, valid, ratio, work: r.time * s.counts[i] }];
  });
  const picked = items.find((r) => r.i === s.active);
  const scope = s.order === "work" ? "work" : "time";
  const usable = items.filter((r) => r.valid);
  const total = usable.reduce((sum, r) => sum + r[scope], 0);
  const target = usable.sort((a, b) => b[scope] - a[scope])[0];
  if (s.order !== "family")
    items.sort(
      (a, b) => Number(b.valid) - Number(a.valid) || (b[s.order] ?? 0) - (a[s.order] ?? 0),
    );
  return { items, picked, paired, target, scope, total };
}

function decision(s, { target, paired, scope }) {
  if (!paired)
    return { tone: "warn", verdict: "演练 · 基线与候选硬件不同，耗时不可比。需同机重测。" };
  if (s.altered !== null)
    return {
      tone: "bad",
      verdict: `演练 · ${rows[s.altered].id} 逐位校验失败，先修复输出。${target.id} 仍可单独采样。`,
    };
  if (s.caseIndex === 1)
    return { tone: "warn", verdict: `缺少原始轮次与采样，先为 ${target.id} 补录调用栈。` };
  const caption = scope === "work" ? "按当前频次估算" : "各运行一次";
  return {
    tone: "info",
    verdict: `${s.family || "全部输入"}${caption}，${target.id} 最耗时（${ms(target[scope])} ms）。优先采样，再判断原因。`,
  };
}

function mark(row, paired) {
  if (!row.valid) return '<span class="bad">不一致</span>';
  if (!paired) return '<span class="warn">异机</span>';
  return `${row.ratio.toFixed(2)}×`;
}

function races(s, model) {
  const weighted = model.scope === "work";
  const showPair = !weighted && model.paired;
  const range = showPair ? 1100 : 350;
  const scale = weighted
    ? Math.ceil(Math.max(...model.items.map((r) => r.work)) / 100) * 100
    : range;
  const order = (key) =>
    `<button title="按${orders[key]}排列" data-act="order" data-val="${key}" aria-pressed="${s.order === key}" ${!model.paired && key === "ratio" ? "disabled" : ""}>${orders[key]}</button>`;
  const audit = [
    "历史同机 · 16 线程 · 每版 3 次",
    "仅有中位数 · 缺原始轮次",
    "硬件不同 · 仅绘候选",
  ][s.caseIndex];
  const unit = showPair ? "候选 / 基线" : "候选";
  const labels = weighted ? "估算总量" : unit;
  const lines = model.items
    .map((r) => {
      const amount = r[model.scope];
      const metric = weighted ? "估算总量" : "候选耗时";
      const invalid = r.valid ? "异机" : "输出不一致";
      const ratio = r.ratio == null ? invalid : "加速比 " + r.ratio.toFixed(2) + " 倍";
      const baseline = model.paired ? ms(r.baseline) : "—";
      return `<button aria-label="${r.id} ${r.family} ${metric} ${ms(amount)} ms，${ratio}" class="meter race" data-ok="${r.valid}" data-act="pick" data-val="${r.i}" aria-pressed="${r.i === s.active}">
      <span class="series"><code>${r.id}</code><span class="sub">${r.family}</span></span>
      <span class="track" aria-hidden="true" style="--elapsed:${(100 * amount) / scale}%;--base:${showPair ? (100 * r.baseline) / scale : 0}%"></span>
      <span class="base-col">${weighted ? s.counts[r.i] : baseline}</span>
      <b>${ms(amount)}</b><span>${mark(r, model.paired)}</span>
    </button>`;
    })
    .join("");
  return `<div class="row filter">

    ${order(weighted ? "time" : "work")}
    <span class="sub">${audit}</span><span class="${s.altered === null ? "sub" : "bad"}">${s.altered === null ? "9/9 输出一致" : "8/9 一致 · 1 例模拟错误"}</span>
  </div>
  <div class="races">
    <div class="meter spec">
      <span>${order("family")}</span>
      <span class="ticks sub"><span>0</span><span>${scale / 2}</span><span>${scale} ms</span></span>
      <span class="base-col sub">${weighted ? "次数" : "基线"}</span>
      ${order(weighted ? "work" : "time")}${order("ratio")}
    </div>
    ${lines}
  </div>
  <div class="row key sub">
    <span class="legend" data-pair="${showPair}">${labels} · ms</span>
    <span>${s.family || "全部"} · ${model.items.length} 组</span><span class="keys">↑ ↓ 逐行选择</span>
    <span>${weighted ? "估算总量" : "候选合计"} ${ms(model.total)} ms${s.altered == null ? "" : "（仅有效行）"}</span>
  </div>`;
}

function detail(s, { picked: r, paired, scope, total, target }) {
  const count = s.counts[r.i];
  let compare = `${ms(r.baseline)} ÷ ${ms(r.time)} = ${r.ratio?.toFixed(2)}×`;
  if (!paired) compare = `异机 · 基线 ${ms(r.baseline)} / 候选 ${ms(r.time)} ms`;
  if (!r.valid) compare = "模拟输出位 #17 不一致，倍率无效";
  const share = r.valid ? `占比 ${((100 * r[scope]) / total).toFixed(2)}%` : "未计入合计";
  return `<div class="inspect">
    <div class="row">
      <strong>${r.id} · ${r.family}</strong>
      <code class="${r.valid ? "" : "bad"}">${compare}</code>
      <span>${share}</span>
      <button data-act="target" ${target.i === r.i ? "disabled" : ""}>定位最慢项</button>
    </div>
    <div class="row frequency">
      <label>调用 ${count} 次 <input type="range" data-act="count" value="${count}" min="1" max="8" aria-label="调整选中输入的调用次数"/></label>
      <span class="sub">${r.valid ? "估算 " + ms(r.work) + " ms" : "需先复核输出"}</span>
      <button data-act="flip" aria-pressed="${s.altered !== null}">${s.altered === null ? "模拟逐位错误" : "清除模拟错误"}</button>
    </div>
  </div>`;
}

function sampling(s) {
  const { items, paired, target, scope, total } = results(s);
  const priority = paired ? "优先采样" : "同机重测";
  const sample = items.map((r) =>
    [
      r.id,
      r.family,
      ms(r.baseline),
      ms(r.time),
      r.ratio?.toFixed(2) ?? "",
      scope === "work" ? s.counts[r.i] : 1,
      r.valid ? ms(r[scope]) : "",
      r.valid ? "逐位一致" : "模拟第17位不一致",
      paired ? "同机" : "异机演练",
      r.i === target.i ? priority : "",
      s.budget,
      ms(s.budget - total),
    ].join(","),
  );
  return {
    name: "sampling-" + target.id + ".csv",
    text:
      [
        "输入,输入族,基线中位数ms,候选中位数ms,有效倍率,试算次数,估算耗时ms,输出,硬件,复测建议,单轮上限ms,整组剩余ms",
        ...sample,
      ].join("\r\n") + "\r\n",
    help: "用表格软件打开当前筛选和排序下的采样清单。毫秒值来自归档，试算与错误演练不改变原件。",
  };
}

function handoff(s, model, status) {
  const { target, paired, picked: r } = model;
  const next = [
    status.verdict,
    `采样范围 · ${s.family || "全部输入"} · ${model.items.length} 组${s.order === "work" ? "（按次数试算）" : "（各一次）"}`,
    `选中 ${r.id} · ${r.family} · 基线 ${ms(r.baseline)} ms · 候选 ${ms(r.time)} ms。`,
  ];
  if (s.altered !== null)
    next.push(`先查模拟的 ${rows[s.altered].id} 输出位 #17，纠正后与标准答案逐位对照。`);
  if (!paired) next.push("移除异机基线，重编两个版本后在同一台机器交错测试。");
  if (s.order === "work")
    next.push(
      "试算频次 · " + model.items.map((row) => row.id + " × " + s.counts[row.i]).join(" / "),
    );
  next.push(
    `复测目标 · ${target.id} / ${target.family}\n同一 CPU · 16 线程 · ${flags}\n逐位校验通过后，基线与候选交错执行各 3 次，保存全部原始轮次、输出和环境指纹。另录调用栈，区分采样开销。`,
  );
  return next.join("\n");
}

function view(s) {
  if (s.caseIndex === 3) return profileView(s);
  const model = results(s);
  const status = decision(s, model);
  const htmlBody = `${races(s, model)}

    <details><summary>测量条件与采样缺口</summary>
      <p>${flags}。同机交错执行，保留每组中位数。缺少原始轮次，无法核算 P95。没有调用栈，无法绘制火焰图或归因到函数。</p>
      <p>试算用候选中位数乘以各自调用次数。切回单次耗时后，各输入均按一次合计。${model.paired ? "" : "异机演练只分开显示两份记录。"}</p>
    </details>`;
  const evidence = `<div class="stack"><b>AI-All-Round-Bench · 数字电路仿真器加速</b><div>GPT 6.1 Sol · 公开评分摘要 · 未在本机重测。评测记录含 7/7 隐藏正确性输入和 9/9 性能输入通过。</div>
    <code style="overflow-wrap:anywhere">${archive.resultPath}</code>
    <div>原始报告 SHA-256<br><code style="overflow-wrap:anywhere">${archive.sha256}</code></div>
    <div>solution.cpp SHA-256<br><code style="overflow-wrap:anywhere">${archive.submission}</code></div>
    <table class="raw"><thead><tr><th>输入</th><th>基线 ms</th><th>候选 ms</th><th>原始状态</th></tr></thead><tbody>${rows.map((r) => `<tr><td>${r.id}</td><td>${ms(r.baseline)}</td><td>${ms(r.time)}</td><td>${r.status}</td></tr>`).join("")}</tbody></table>
    <details><summary>Wendystar · MIT 许可</summary><pre>${html(archive.license)}</pre></details>
  </div>`;
  const { picked } = model;
  const facts = [
    ["选中输入", picked.id],
    ["加速比", picked.ratio == null ? "不可比" : picked.ratio.toFixed(2) + "×"],
    ["频次试算", picked.valid ? ms(picked.work) + " ms" : "校验失败"],
  ];
  const family = families
    .map((f) => `<option ${f === s.family ? "selected" : ""}>${f}</option>`)
    .join("");
  const left = `<section class="ed-group"><h3>输入集</h3>
   <select aria-label="筛选输入族" data-act="family"><option value="">全部输入</option>${family}</select>
   <div>${model.items.map((r) => `<button class="ed-row" data-act="select-run" data-val="${r.i}" aria-pressed="${s.active === r.i}"><code>${r.id}</code><small>× ${s.counts[r.i]}</small></button>`).join("")}</div></section>
   <section class="ed-group"><h3>批量修改</h3><p class="sub">为这 ${model.items.length} 组设置相同次数</p>
   <div class="ed-line">${[1, 3, 5, 8].map((n) => `<button style="flex:1" data-act="bulk" data-val="${n}">${n}×</button>`).join("")}</div></section>`;
  const right = `<section class="ed-group"><h3>调用频次</h3>${detail(s, model)}</section>
  <section class="ed-group"><h3>采样预算</h3><label class="stack">单轮上限 (ms)<input type="number" min="1" max="99999" data-act="budget" value="${s.budget}"></label>
  <span class="${s.budget >= model.total ? "good" : "bad"}">${s.budget >= model.total ? "剩余" : "超出"} ${ms(Math.abs(s.budget - model.total))} ms</span></section>`;
  return {
    left,
    right,
    html: htmlBody,
    ...status,
    facts,
    evidence,
    handoff: handoff(s, model, status),
  };
}

function act(s, key, value) {
  if (s.caseIndex === 3) return changeProfile(s, key, value);
  if (key === "order" && Object.hasOwn(orders, value)) {
    if (s.caseIndex === 2 && value === "ratio") return;
    s.order = value;
    s.active = results(s).items[0].i;
  }
  if (key === "family" && (!value || families.includes(value))) {
    s.family = value;
    s.active = results(s).items[0].i;
  }
  if (key === "target") s.active = results(s).target.i;
  if (key === "budget" && +value >= 1 && +value <= 99999) s.budget = +value;
  if (key === "bulk") {
    for (const r of results(s).items) s.counts[r.i] = Number(value);
    s.order = "work";
  }
  if (key === "pick" || key === "select-run") s.active = Number(value);
  if (key === "count") {
    s.counts[s.active] = Number(value);
    s.order = "work";
  }
  if (key === "flip") s.altered = s.altered === null ? s.active : null;
}

function selectAdjacent(event) {
  const row = event.target;
  if (!row.matches(".race") || !["ArrowUp", "ArrowDown"].includes(event.key)) return;
  event.preventDefault();
  const next = event.key === "ArrowUp" ? row.previousElementSibling : row.nextElementSibling;
  if (!next?.matches(".race")) return;
  next.focus();
  next.click();
}

export const styles = () =>
  profileStyles +
  `
[data-editor="4"] .wb-properties .inspect{display:grid;gap:12px}
[data-editor="4"] .wb-properties .row{display:grid;grid-template-columns:minmax(0,1fr);gap:8px}
[data-editor="4"] .wb-properties .row code{font-size:12px}
[data-editor="4"] .wb-properties .row label{display:grid;gap:3px;font-size:13px}
[data-editor="4"] .wb-properties .row button{width:100%}

.r4 .filter{gap:8px 14px;padding-bottom:12px}
.r4 .filter span:first-of-type,.r4 .key span:last-child,.r4 .inspect button{margin-left:auto}
.r4 .meter{display:grid;grid-template-columns:158px minmax(40px,1fr) 78px 83px 66px;align-items:center;gap:12px;text-align:right;padding:0 10px;font-size:13px}
.r4 .spec{border-block:1px solid var(--line);background:var(--soft)}
.r4 .spec button{border:0;background:transparent;padding:5px 0;color:var(--muted);text-align:right;font-size:12px}
.r4 .spec>span:first-child{text-align:left}
.r4 .spec button[aria-pressed=true]{color:var(--ink)}
.r4 .spec button:after{content:" ↕"}
.r4 .spec button[aria-pressed=true]:after{content:" ↓"}
.r4 .spec button[data-val=family][aria-pressed=true]:after{content:" ↑"}
.r4 .spec button:hover{text-decoration:underline;text-underline-offset:3px}
.r4 .ticks,.r4 .series{display:flex;align-items:center;justify-content:space-between}
.r4 .race{font-family:var(--mono);width:100%;border:0;border-bottom:1px solid var(--line);border-radius:0}
.r4 .race[aria-pressed=true]{color:var(--ink);box-shadow:inset 2px 0 var(--ink);background:var(--soft)}
.r4 .base-col,.r4 .key,.r4 .inspect .sub{color:var(--muted)}
.r4 .race b{font-weight:550}
.r4 .race .sub{font:12px system-ui,sans-serif}
.r4 .track{display:block;position:relative;height:100%;background:linear-gradient(90deg,var(--line) 1px,transparent 1px) repeat-x 0 0/25% auto;border-right:1px solid var(--line)}
.r4 .track:before,.r4 .track:after{content:"";position:absolute;left:0;top:50%;transform:translateY(-50%);border-radius:2px}
.r4 .track:before{width:var(--base);height:8px;background:var(--line)}
.r4 .track:after{width:var(--elapsed);height:12px;background:var(--muted)}
.r4 .race[aria-pressed=true] .track:after{background:var(--ink)}
.r4 [data-ok=false] .track:after{background:var(--bad)}
.r4 .key{padding:8px 10px 14px}
@container work (min-width:720px){.r4 .race{min-height:clamp(34px,4.65dvh,46px)}}
.r4 .legend:before{content:"";display:inline-block;width:12px;height:9px;background:var(--muted);margin-right:6px}
.r4 .legend[data-pair=true]:before{box-shadow:10px 0 var(--line);margin-right:16px}
.r4 .inspect{border-top:1px solid var(--line);font-size:13px;padding:10px}
.r4 .inspect .row{gap:6px 15px}
.r4 .frequency{margin-top:6px}
.r4 .frequency label{display:flex;align-items:center;gap:11px}
.r4 .frequency input{width:136px}
.r4 details{font-size:13px;border-top:1px solid var(--line);padding:8px 10px}
.r4 details summary{color:var(--muted);font-weight:500}
@container work (max-width:625px){
 .r4 .meter{grid-template-columns:70px minmax(42px,1fr) 70px 56px;gap:6px;padding-inline:6px;font-size:12px}
 .r4 .series span,.r4 .base-col,.r4 .keys{display:none}
 .r4 .filter span:first-of-type,.r4 .inspect button{margin-left:0}
 .r4 .raw :is(th,td){white-space:nowrap;font-size:12px;padding-inline:3px}
 .r4 .key,.r4 .inspect,.r4 details{padding-inline:4px}
 .r4 .frequency input{width:90px}
}
@container work (max-width:420px){
 .r4 .ticks span:nth-child(2){display:none}
 .r4 .meter{grid-template-columns:62px minmax(41px,1fr) 65px 53px;gap:4px}
 .r4 .filter{gap:6px 10px}
 .r4 .ticks{font-size:11px}
 .r4 .spec button[aria-pressed=false]:after{content:""}
 .r4 .ticks span:last-child{white-space:nowrap}
 .r4 .legend{display:none}
 .r4 .key span:last-child{margin-left:0}
}
`;

export default {
  title: "性能采样与比较",
  initial: 3,
  interval: 48,
  question: "哪个操作拖慢了响应？",
  source: "本机计时 · CSV · 历史归档",
  instruction: "导入逐次耗时或运行本机实测。选择操作核对 P95、异常样本与复测预算。",
  material:
    "选择「逐次计时」。CSV 列名为 operation,version,environment,duration_ms,status，每次计时一行。可用 PASS、FAIL 或 HTTP 状态，环境应明确编译选项、硬件与线程。保留各轮样本和调用栈。没有原始轮次时只能引用已有摘要。先比同机结果，再用业务调用频次试算。",
  cases: ["归档 · 9 组输入", "缺少原始采样", "演练 · 硬件不一致", "逐次计时"],
  init(index = 0) {
    if (index === 3) return profileState();
    return {
      caseIndex: index,
      active: 1,
      family: "",
      budget: 2500,
      altered: null,
      order: "family",
      counts: rows.map(() => 1),
    };
  },
  export: (s) => (s.caseIndex === 3 ? profileCsv(s) : sampling(s)),
  outputs: (s) => (s.caseIndex === 3 ? rawCsv(s) : []),
  readFiles: profileUpload,
  dirty: (s) => !!(s.own || s.paste || s.bench),
  setup(body) {
    body.addEventListener("keydown", selectAdjacent);
  },
  view,
  act,
};
